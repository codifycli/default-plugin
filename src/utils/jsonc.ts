/**
 * Reads and edits JSON with comments (JSONC: `//` and `/* *\/` comments, trailing commas), the format of Windows
 * Terminal's settings.json and VS Code's. Edits replace, insert or remove the text of one property, so comments,
 * formatting and every other property stay as they were.
 */

export type JsonValue = boolean | JsonValue[] | null | number | string | { [key: string]: JsonValue };

interface Node {
  /** Offset of the first character of the value */
  start: number;
  /** Offset after the last character of the value */
  end: number;
}

interface PropertyNode {
  key: string;
  /** Offset of the key's opening quote */
  keyStart: number;
  value: ValueNode;
}

interface ObjectNode extends Node {
  kind: 'object';
  properties: PropertyNode[];
}

interface ArrayNode extends Node {
  kind: 'array';
  items: ValueNode[];
}

interface ScalarNode extends Node {
  kind: 'scalar';
}

type ValueNode = ArrayNode | ObjectNode | ScalarNode;

class JsoncParser {
  private at = 0;

  constructor(private readonly text: string) {}

  parse(): ValueNode {
    this.skip();
    const value = this.value();
    this.skip();
    if (this.at < this.text.length) {
      this.fail('Unexpected text after the end of the document');
    }

    return value;
  }

  private fail(message: string): never {
    const line = this.text.slice(0, this.at).split('\n').length;
    throw new Error(`${message} (line ${line})`);
  }

  /** Skips whitespace and comments */
  private skip(): void {
    for (;;) {
      const char = this.text[this.at];
      if (char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\uFEFF') {
        this.at++;
      } else if (this.text.startsWith('//', this.at)) {
        const end = this.text.indexOf('\n', this.at);
        this.at = end === -1 ? this.text.length : end;
      } else if (this.text.startsWith('/*', this.at)) {
        const end = this.text.indexOf('*/', this.at + 2);
        if (end === -1) this.fail('Unclosed comment');
        this.at = end + 2;
      } else {
        return;
      }
    }
  }

  private value(): ValueNode {
    const char = this.text[this.at];
    if (char === '{') return this.object();
    if (char === '[') return this.array();
    if (char === '"') {
      const start = this.at;
      this.string();
      return { end: this.at, kind: 'scalar', start };
    }

    const match = this.text.slice(this.at).match(/^(?:true|false|null|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?)/);
    if (!match) this.fail('Unexpected character');
    const start = this.at;
    this.at += match[0].length;
    return { end: this.at, kind: 'scalar', start };
  }

  private string(): string {
    const start = this.at;
    this.at++;
    while (this.at < this.text.length && this.text[this.at] !== '"') {
      this.at += this.text[this.at] === '\\' ? 2 : 1;
    }

    if (this.at >= this.text.length) this.fail('Unclosed string');
    this.at++;
    return JSON.parse(this.text.slice(start, this.at)) as string;
  }

  private object(): ObjectNode {
    const start = this.at;
    this.at++;
    const properties: PropertyNode[] = [];
    for (;;) {
      this.skip();
      if (this.text[this.at] === '}') {
        this.at++;
        return { end: this.at, kind: 'object', properties, start };
      }

      if (this.text[this.at] !== '"') this.fail('Expected a property name');
      const keyStart = this.at;
      const key = this.string();
      this.skip();
      if (this.text[this.at] !== ':') this.fail('Expected :');
      this.at++;
      this.skip();
      properties.push({ key, keyStart, value: this.value() });
      this.skip();
      if (this.text[this.at] === ',') {
        this.at++;
      } else if (this.text[this.at] !== '}') {
        this.fail('Expected , or }');
      }
    }
  }

  private array(): ArrayNode {
    const start = this.at;
    this.at++;
    const items: ValueNode[] = [];
    for (;;) {
      this.skip();
      if (this.text[this.at] === ']') {
        this.at++;
        return { end: this.at, items, kind: 'array', start };
      }

      items.push(this.value());
      this.skip();
      if (this.text[this.at] === ',') {
        this.at++;
      } else if (this.text[this.at] !== ']') {
        this.fail('Expected , or ]');
      }
    }
  }
}

/** Removes comments and trailing commas, leaving strings alone, then parses the JSON */
export function parseJsonc(text: string): JsonValue {
  const root = new JsoncParser(text).parse();
  return toValue(text, root);
}

function toValue(text: string, node: ValueNode): JsonValue {
  if (node.kind === 'object') {
    return Object.fromEntries(node.properties.map((property) => [property.key, toValue(text, property.value)]));
  }

  if (node.kind === 'array') {
    return node.items.map((item) => toValue(text, item));
  }

  return JSON.parse(text.slice(node.start, node.end)) as JsonValue;
}

/** The indentation unit of the file: the indentation of its first indented line, else 4 spaces */
function indentUnit(text: string): string {
  return text.match(/\n([\t ]+)["/}\]]/)?.[1] ?? '    ';
}

function lineIndent(text: string, offset: number): string {
  const lineStart = text.lastIndexOf('\n', offset - 1) + 1;
  return text.slice(lineStart, offset).match(/^[\t ]*/)![0];
}

/** A value as JSON, indented to sit at `indent` */
function stringify(value: JsonValue, unit: string, indent: string, eol = '\n'): string {
  return JSON.stringify(value, null, unit).replaceAll('\n', `${eol}${indent}`);
}

function lineEnding(text: string): string {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

/** The path's value, or undefined when a part of the path is missing */
export function getJsoncValue(text: string, path: string[]): JsonValue | undefined {
  let value: JsonValue | undefined = parseJsonc(text);
  for (const key of path) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || !(key in value)) {
      return undefined;
    }

    value = value[key];
  }

  return value;
}

/**
 * Sets the value at a path of object keys. An existing value is replaced where it is; a missing property is added at
 * the end of its object, with the objects on the way created as needed. Throws when a part of the path isn't an
 * object.
 */
export function setJsoncValue(text: string, path: string[], value: JsonValue): string {
  if (path.length === 0) {
    throw new Error('setJsoncValue needs a path');
  }

  const source = text.trim() === '' ? '{}\n' : text;
  const unit = indentUnit(source);
  let node = new JsoncParser(source).parse();
  if (node.kind !== 'object') {
    throw new Error('The settings file isn\'t a JSON object');
  }

  for (let depth = 0; depth < path.length; depth++) {
    const key = path[depth];
    const object: ObjectNode = node;
    const property = object.properties.findLast((candidate) => candidate.key === key);

    if (!property) {
      // Add the rest of the path as one new property, nested objects included
      let newValue = value;
      for (const outer of path.slice(depth + 1).reverse()) {
        newValue = { [outer]: newValue };
      }

      return insertProperty(source, object, key, newValue, unit);
    }

    if (depth === path.length - 1) {
      const indent = lineIndent(source, property.keyStart);
      return source.slice(0, property.value.start) + stringify(value, unit, indent, lineEnding(source)) + source.slice(property.value.end);
    }

    if (property.value.kind !== 'object') {
      throw new Error(`"${path.slice(0, depth + 1).join('.')}" isn't an object in the settings file`);
    }

    node = property.value;
  }

  return source;
}

function insertProperty(text: string, object: ObjectNode, key: string, value: JsonValue, unit: string): string {
  const closing = object.end - 1;
  const objectIndent = lineIndent(text, object.start === 0 ? 0 : object.start);
  const last = object.properties.at(-1);
  const eol = lineEnding(text);

  if (!last) {
    // An empty object: {} becomes a block with the property
    const indent = objectIndent + unit;
    const inner = `${eol}${indent}${JSON.stringify(key)}: ${stringify(value, unit, indent, eol)}${eol}${objectIndent}`;
    return text.slice(0, object.start + 1) + inner + text.slice(closing);
  }

  const indent = lineIndent(text, last.keyStart);
  // A comma after the last value, unless it already has a trailing one
  const afterLast = text.slice(last.value.end, closing);
  const hasTrailingComma = /^(?:\s|\/\/[^\n]*|\/\*[\S\s]*?\*\/)*,/.test(afterLast);

  // The new property goes after the last thing in the object (a comment on the last line included), before the }
  let insertAt = closing;
  while (insertAt > last.value.end && /\s/.test(text[insertAt - 1])) insertAt--;
  const property = `${eol}${indent}${JSON.stringify(key)}: ${stringify(value, unit, indent, eol)}`;

  let result = text.slice(0, insertAt) + property + text.slice(insertAt);
  if (!hasTrailingComma) {
    result = `${result.slice(0, last.value.end)},${result.slice(last.value.end)}`;
  }

  return result;
}

/** Removes the property at a path of object keys, with its comma and its line. Missing paths change nothing */
export function removeJsoncValue(text: string, path: string[]): string {
  if (text.trim() === '' || path.length === 0) {
    return text;
  }

  let node = new JsoncParser(text).parse();
  for (let depth = 0; depth < path.length; depth++) {
    if (node.kind !== 'object') {
      return text;
    }

    const index = node.properties.findLastIndex((candidate) => candidate.key === path[depth]);
    if (index === -1) {
      return text;
    }

    const property = node.properties[index];
    if (depth < path.length - 1) {
      node = property.value;
      continue;
    }

    let start = property.keyStart;
    let end = property.value.end;
    const after = text.slice(end).match(/^[\t ]*,/);
    if (after) {
      end += after[0].length;
    } else if (index > 0) {
      // The last property: the comma before it goes instead
      const previous = node.properties[index - 1].value.end;
      const comma = text.indexOf(',', previous);
      if (comma !== -1 && comma < start) start = comma;
    }

    // The whole line when the property is alone on it
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = text.indexOf('\n', end);
    if (text.slice(lineStart, start).trim() === '' && text.slice(end, lineEnd === -1 ? text.length : lineEnd).trim() === '') {
      start = lineStart;
      end = lineEnd === -1 ? text.length : lineEnd + 1;
    }

    return text.slice(0, start) + text.slice(end);
  }

  return text;
}
