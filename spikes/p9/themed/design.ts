// The design of a themed game, checked against the repository it claims to describe. Pure.
export interface CodeRef {
  file: string;
  /** 1-based. */
  line: number;
  /** Must appear on that line of the file, so a rule cannot cite code that is not there. */
  quote: string;
}
export interface Mechanic {
  name: string;
  /** What the player experiences. */
  rule: string;
  /** What the code does. */
  because: string;
  code: CodeRef[];
}
export interface Design {
  title: string;
  /** What this repository does for its users, in one or two sentences. */
  domain: string;
  /** What the user asked for in their own words; null when the design is ours. */
  request: string | null;
  pitch: string;
  genre: string;
  /** Other games that would fit, for the user to pick from. */
  alternatives: { title: string; pitch: string }[];
  mechanics: Mechanic[];
}
export type Snippet = CodeRef & { from: number; lines: string[] };
export type GameData = Omit<Design, 'mechanics'> & {
  mechanics: (Omit<Mechanic, 'code'> & { code: Snippet[] })[];
};

const MIN_MECHANICS = 4;
const AROUND = 4;
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? (v as unknown[]) : []);

/** `read` returns the text of a file that the analyzer saw, or undefined. */
export function designErrors(design: unknown, read: (file: string) => string | undefined) {
  if (!isObject(design)) return ['design.json is not an object'];
  const errors: string[] = [];
  const texts = (o: Record<string, unknown>, keys: string[], at: string) => {
    for (const key of keys) if (!isText(o[key])) errors.push(`${at}${key}: missing text`);
  };
  texts(design, ['title', 'domain', 'pitch', 'genre'], '');
  if (design.request !== null && !isText(design.request)) errors.push('request: text or null');
  const alternatives = list(design.alternatives);
  if (alternatives.length < 2) errors.push('alternatives: at least 2');
  alternatives.forEach((a, i) =>
    texts(isObject(a) ? a : {}, ['title', 'pitch'], `alternatives[${i}].`),
  );
  const mechanics = list(design.mechanics);
  if (mechanics.length < MIN_MECHANICS) errors.push(`mechanics: at least ${MIN_MECHANICS}`);
  mechanics.forEach((value, i) => {
    const m = isObject(value) ? value : {};
    texts(m, ['name', 'rule', 'because'], `mechanics[${i}].`);
    const code = list(m.code);
    if (code.length === 0) errors.push(`mechanics[${i}].code: at least 1`);
    code.forEach((ref, j) => {
      const at = `mechanics[${i}].code[${j}]`;
      const { file, line, quote } = isObject(ref) ? ref : {};
      if (!isText(file) || typeof line !== 'number' || !isText(quote)) {
        errors.push(`${at}: needs file, line and quote`);
        return;
      }
      const source = read(file);
      if (source === undefined) errors.push(`${at}: ${file} is not in the graph`);
      else if (!source.split('\n')[line - 1]?.includes(quote))
        errors.push(`${at}: line ${line} of ${file} does not contain ${JSON.stringify(quote)}`);
    });
  });
  const names = mechanics.map((m) => (isObject(m) ? m.name : undefined));
  if (new Set(names).size !== names.length) errors.push('mechanics: names must be unique');
  return errors;
}

/** Adds the real source around each reference; the game shows this, never code typed by the author. */
export function withSnippets(design: Design, read: (file: string) => string | undefined): GameData {
  return {
    ...design,
    mechanics: design.mechanics.map((m) => ({
      ...m,
      code: m.code.map((ref) => {
        const from = Math.max(1, ref.line - AROUND);
        const lines = read(ref.file)!.split('\n');
        return { ...ref, from, lines: lines.slice(from - 1, ref.line + AROUND) };
      }),
    })),
  };
}

// shortcut: a word list, not a sandbox. The CSP blocks requests but not navigation; before users
// open games built from repositories they do not trust, run them in a sandboxed iframe.
const FORBIDDEN =
  /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval|Function|import|fetch|XMLHttpRequest|WebSocket|sendBeacon|location|window\.open|localStorage|document\.cookie)\b/g;
export const forbidden = (script: string) => [
  ...new Set([...script.matchAll(FORBIDDEN)].map((m) => m[1]!)),
];

export function themedPage(data: GameData, css: string, script: string) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const code = script.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  const title = data.title.replace(/[<&]/g, '');
  return (
    `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>${title}</title>` +
    '<meta name="viewport" content="width=device-width">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">` +
    `<style>${css.replace(/<\//g, '<\\/')}</style></head><body><div id="app"></div>` +
    `<script type="application/json" id="design">${json}</script><script>${code}</script></body></html>\n`
  );
}
