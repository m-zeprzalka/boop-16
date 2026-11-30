import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

/** Root index.html, debug.html (if present) plus every apps/<name>/index.html, found automatically. */
export function findPages(root: string): Record<string, string> {
  const pages: Record<string, string> = { main: resolve(root, 'index.html') };
  const debugHtml = resolve(root, 'debug.html');
  if (existsSync(debugHtml)) {
    pages.debug = debugHtml;
  }
  const guideHtml = resolve(root, 'guide.html');
  if (existsSync(guideHtml)) {
    pages.guide = guideHtml;
  }
  const appsDir = resolve(root, 'apps');
  if (existsSync(appsDir)) {
    for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
      const html = resolve(appsDir, entry.name, 'index.html');
      if (entry.isDirectory() && existsSync(html)) {
        pages[`apps-${entry.name}`] = html;
      }
    }
  }
  return pages;
}
