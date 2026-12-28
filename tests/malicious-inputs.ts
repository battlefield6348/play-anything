/** Malicious files that cannot be committed; see fixtures/malicious/README.md. Tests write them to a temporary repository. */
export interface GeneratedFile {
  path: string;
  content: () => string;
}

const MEGABYTE = 1024 * 1024;

/** One line of valid TypeScript, at least `bytes` long. */
export function hugeLine(bytes = 10 * MEGABYTE): string {
  const item = '"aaaaaaaaaaaaaaaaaaaaaaaaaaaaa",';
  return `export const huge = [${item.repeat(Math.ceil(bytes / item.length))}];`;
}

/** A valid expression wrapped in `depth` pairs of parentheses, each followed by `after`. */
export function deepNesting(depth = 10_000, after = ''): string {
  return `export const deep = ${`(${after}`.repeat(depth)}1${`)${after}`.repeat(depth)};\n`;
}

export const generatedFiles: GeneratedFile[] = [
  { path: 'src/huge-line.ts', content: () => hugeLine() },
  { path: 'src/deep-nesting.ts', content: () => deepNesting() },
  // Short lines, so it is not taken for a generated file by its line length.
  { path: 'src/deep-lines.ts', content: () => deepNesting(10_000, '\n') },
  {
    path: 'src/<img src=x onerror=alert(`CANARY-XSS-filename`)>.ts',
    content: () => 'export const harmless = 1;\n',
  },
];
