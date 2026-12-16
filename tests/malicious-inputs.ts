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

/** A valid expression wrapped in `depth` pairs of parentheses. */
export function deepNesting(depth = 10_000): string {
  return `export const deep = ${'('.repeat(depth)}1${')'.repeat(depth)};\n`;
}

export const generatedFiles: GeneratedFile[] = [
  { path: 'src/huge-line.ts', content: () => hugeLine() },
  { path: 'src/deep-nesting.ts', content: () => deepNesting() },
  {
    path: 'src/<img src=x onerror=alert(`CANARY-XSS-filename`)>.ts',
    content: () => 'export const harmless = 1;\n',
  },
];
