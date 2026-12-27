import { parse, type DefaultTreeAdapterTypes as Tree } from 'parse5';
import { catalog, kits } from '../components/catalog';
import { renderInstance } from '../components/instances';
import type { Frame, Project } from '../model';
import { BOOTSTRAP_SHEET } from './bootstrap.generated';

const components = kits.flatMap(catalog);
const definitions = new Map(components.map(def => [def.id, def]));
type Scan = { used: string[]; bootstrap: boolean; sheet: boolean; headClose?: number; bodyOpen?: number };

/** Render a catalog instance with a fixed root id, deterministic descendant ids and
 * an element-id prefix so multiple instances on one page never collide. */
export function kit(
  id: string,
  elementId: string,
  values: Record<string, string> = {},
  variant = '',
  state: '默认' | '选中' | '禁用' = '默认',
): string {
  const def = definitions.get(id) ?? definitions.get(`kit-${id}`);
  if (!def) throw Error(`未知示例组件：${id}`);
  const rendered = renderInstance(def, { values, variant, state }, components, elementId);
  let rootSeen = false;
  let index = 0;
  return rendered.replace(/\sdata-ds-id="[^"]*"/g, match => {
    if (!rootSeen) {
      rootSeen = true;
      return match;
    }
    return ` data-ds-id="${elementId}-n${++index}"`;
  });
}

function scanHtml(html: string): Scan {
  const scan: Scan = { used: [], bootstrap: false, sheet: false };
  const root = parse(html, { sourceCodeLocationInfo: true });
  const visit = (parent: Tree.ParentNode) => {
    for (const node of parent.childNodes) {
      if (!('tagName' in node)) continue;
      const loc = node.sourceCodeLocation;
      if (node.tagName === 'head' && loc?.endTag) scan.headClose = loc.endTag.startOffset;
      if (node.tagName === 'body' && loc?.startTag) scan.bodyOpen = loc.startTag.endOffset;
      for (const attr of node.attrs) {
        if (attr.name === 'data-ds-component' && attr.value.startsWith('kit-')) scan.used.push(attr.value);
        else if (attr.name === 'data-ds-bs') scan.bootstrap = true;
        else if (attr.name === 'data-ds-bootstrap' && node.tagName === 'style') scan.sheet = true;
      }
      visit('content' in node ? node.content : node);
    }
  };
  visit(root);
  return scan;
}

function injectBootstrapSheet(html: string, scan: Scan): string {
  if (scan.sheet) return html;
  if (scan.headClose !== undefined) return html.slice(0, scan.headClose) + BOOTSTRAP_SHEET + html.slice(scan.headClose);
  if (scan.bodyOpen !== undefined) return html.slice(0, scan.bodyOpen) + BOOTSTRAP_SHEET + html.slice(scan.bodyOpen);
  return BOOTSTRAP_SHEET + html;
}

function fillLibraries(current: string[], required: string[], front: boolean): string[] {
  if (!required.length) return current;
  return [...new Set(front ? [...required, ...current] : [...current, ...required])];
}

type Page = { html: string; scan: Scan; write: (html: string) => void };

/** Register only the built-in kit definitions actually used by canvases and their
 * state pages, enable their libraries where explicitly listed, and add the offline
 * Bootstrap sheet once to each page that really uses Bootstrap. */
export function registerKits(p: Project): void {
  const used = new Set<string>();
  const framePages = new Map<Frame, Page[]>();
  const pages: Page[] = [];

  const collect = (html: string, write: (html: string) => void): Page => {
    const scan = scanHtml(html);
    for (const id of scan.used) used.add(id);
    const page = { html, scan, write };
    pages.push(page);
    return page;
  };

  for (const board of p.boards) {
    for (const frame of board.frames) {
      const list: Page[] = [];
      list.push(collect(frame.html, html => { frame.html = html; }));
      if (frame.states) {
        for (const key of Object.keys(frame.states)) {
          list.push(collect(frame.states[key], html => { if (frame.states) frame.states[key] = html; }));
        }
      }
      framePages.set(frame, list);
    }
  }

  const present = new Set(p.components.map(def => def.id));
  for (const def of components) {
    if (!used.has(def.id) || present.has(def.id)) continue;
    p.components.push(structuredClone(def));
    present.add(def.id);
  }

  const libraryOf = new Map<string, string>();
  for (const def of components) if (used.has(def.id)) libraryOf.set(def.id, def.library);
  const libraries = [...new Set(components.filter(def => used.has(def.id)).map(def => def.library))];
  if (Array.isArray(p.libraries)) p.libraries = fillLibraries(p.libraries, libraries, true);

  for (const board of p.boards) {
    const boardLibraries = new Set<string>();
    for (const frame of board.frames) {
      const frameLibraries = new Set<string>();
      for (const page of framePages.get(frame) ?? []) {
        for (const id of page.scan.used) {
          const library = libraryOf.get(id);
          if (library) frameLibraries.add(library);
        }
      }
      for (const library of frameLibraries) boardLibraries.add(library);
      if (frame.libraries !== undefined) {
        const required = libraries.filter(library => frameLibraries.has(library));
        frame.libraries = fillLibraries(frame.libraries, required, false);
      }
    }
    if (board.libraries !== undefined) {
      const required = libraries.filter(library => boardLibraries.has(library));
      board.libraries = fillLibraries(board.libraries, required, false);
    }
  }

  for (const page of pages) {
    if (page.scan.used.some(id => id.startsWith('kit-bootstrap-')) || page.scan.bootstrap) {
      const next = injectBootstrapSheet(page.html, page.scan);
      if (next !== page.html) page.write(next);
    }
  }
}
