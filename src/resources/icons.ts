import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { RESOURCES_DIR, resourceDeclarations } from './resource-declarations.js';

export const ICON_FILE = 'icon.svg';

/** Icons are small brand logos: anything bigger is probably an illustration or has embedded data */
export const MAX_ICON_BYTES = 8 * 1024;

export interface ResourceIcon {
  /** The icon.svg used, relative to src/resources */
  file: string;
  svg: string;
  /** First 12 hex characters of the SHA-256 of the file: the uploaded name, so a changed logo gets a new URL */
  hash: string;
}

/**
 * The logo of each resource: the icon.svg next to its source, else the closest one in a parent folder (github-cli-auth
 * uses github-cli's). Resources without one are shown with letters.
 */
export function resourceIcons(): Map<string, ResourceIcon> {
  const icons = new Map<string, ResourceIcon>();
  for (const { file, id } of resourceDeclarations()) {
    for (let dir = path.dirname(file); dir !== '.' && dir !== ''; dir = path.dirname(dir)) {
      const iconFile = path.join(dir, ICON_FILE);
      const full = path.join(RESOURCES_DIR, iconFile);
      if (fs.existsSync(full)) {
        const svg = fs.readFileSync(full, 'utf8');
        icons.set(id, { file: iconFile, svg, hash: createHash('sha256').update(svg).digest('hex').slice(0, 12) });
        break;
      }
    }
  }

  return icons;
}

/**
 * What is wrong with an icon. The pages show it in an <img>, which never runs scripts, but the file is also served
 * on its own from plugins.codifycli.com, so it must stay a plain drawing.
 */
export function iconProblems(svg: string): string[] {
  const problems: string[] = [];
  if (!/^<svg[\s>]/.test(svg.trim())) {
    problems.push('must start with <svg>');
  }

  if (!/viewBox="[^"]+"/.test(svg)) {
    problems.push('needs a viewBox so it scales');
  }

  if (Buffer.byteLength(svg) > MAX_ICON_BYTES) {
    problems.push(`is larger than ${MAX_ICON_BYTES} bytes`);
  }

  if (/<(script|foreignObject|image|iframe|style)\b/i.test(svg) || /\son\w+\s*=/i.test(svg) || /href\s*=/i.test(svg)) {
    problems.push('may only draw shapes (no scripts, styles, links, images or event handlers)');
  }

  return problems;
}
