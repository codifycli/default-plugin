/**
 * Small helpers for the INI files of the AWS CLI (~/.aws/config and ~/.aws/credentials). They edit one section and
 * leave every other line (comments included) as it was.
 */

interface Section {
  header: null | string;
  lines: string[];
}

const HEADER = /^\s*\[(.+)]\s*$/;

function splitSections(text: string): Section[] {
  const sections: Section[] = [{ header: null, lines: [] }];
  for (const line of text.split('\n')) {
    const match = line.match(HEADER);
    if (match) {
      sections.push({ header: match[1].trim(), lines: [line] });
    } else {
      sections.at(-1)!.lines.push(line);
    }
  }

  return sections;
}

function join(sections: Section[]): string {
  // Lines before the first section (comments) stay right above it; sections are separated by one blank line.
  const [preamble, ...rest] = sections.map((s) => s.lines.join('\n').replace(/\n+$/, ''));
  const body = rest.filter(Boolean).join('\n\n');
  const text = [preamble, body].filter(Boolean).join('\n');

  return text ? text + '\n' : '';
}

/** The section header of a profile in ~/.aws/config: [default] or [profile <name>]. */
export function configProfileHeader(profile: string): string {
  return profile === 'default' ? 'default' : `profile ${profile}`;
}

export function ssoSessionHeader(name: string): string {
  return `sso-session ${name}`;
}

/** The key/value pairs of a section, or null when the file has no such section. */
export function readSection(text: string, header: string): null | Record<string, string> {
  const section = splitSections(text).find((s) => s.header === header);
  if (!section) {
    return null;
  }

  const values: Record<string, string> = {};
  for (const line of section.lines.slice(1)) {
    const match = line.match(/^\s*([^#;=\s][^=]*?)\s*=\s*(.*?)\s*$/);
    if (match) {
      values[match[1]] = match[2];
    }
  }

  return values;
}

/** Sets keys in a section, creating it at the end of the file if needed. Other keys in the section are kept. */
export function setSectionValues(text: string, header: string, values: Record<string, string>): string {
  const sections = splitSections(text);
  let section = sections.find((s) => s.header === header);
  if (!section) {
    section = { header, lines: [`[${header}]`] };
    sections.push(section);
  }

  // Drop trailing blank lines so new keys go right under the existing ones.
  while (section.lines.length > 1 && section.lines.at(-1)!.trim() === '') {
    section.lines.pop();
  }

  for (const [key, value] of Object.entries(values)) {
    const index = section.lines.findIndex((line, i) => i > 0 && line.match(/^\s*([^=]+?)\s*=/)?.[1] === key);
    const line = `${key} = ${value}`;
    if (index === -1) {
      section.lines.push(line);
    } else {
      section.lines[index] = line;
    }
  }

  return join(sections);
}

export function removeSection(text: string, header: string): string {
  return join(splitSections(text).filter((s) => s.header !== header));
}

/** Names of the profiles in ~/.aws/config whose sso_session is the given session. */
export function profilesUsingSsoSession(text: string, session: string): string[] {
  return splitSections(text)
    .filter((s) => s.header === 'default' || s.header?.startsWith('profile '))
    .filter((s) => readSection(text, s.header!)?.sso_session === session)
    .map((s) => (s.header === 'default' ? 'default' : s.header!.slice('profile '.length)));
}
