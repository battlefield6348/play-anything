import { createHash } from 'node:crypto';
import ts from 'typescript';

/** A sampled call: `line` and `col` (1-based) locate the called name. */
export interface CallSite {
  file: string;
  line: number;
  col: number;
  callee: string;
}

export interface Corpus {
  commit: string;
  scope: string;
  exclude?: string[];
}

/**
 * Rebuilds files from `git grep -z -n -e '' <commit> -- <scope>`: one
 * `<commit>:<path>NUL<line>NUL<text>` per line. Git skips symlinks and reads only the pinned commit.
 */
export function readCorpus(stream: string, { commit, scope, exclude = [] }: Corpus) {
  const files = new Map<string, string[]>();
  for (const record of stream.split('\n')) {
    if (!record) continue;
    const [name = '', , ...text] = record.split('\0');
    if (!name.startsWith(`${commit}:`)) throw new Error(`Not from commit ${commit}: ${name}`);
    const file = name.slice(commit.length + 1);
    // Same file set as `locMethod` in eval/repos.json.
    if (!file.startsWith(`${scope}/`) || !/\.[tj]s$/.test(file)) continue;
    if (/\/(node_modules|__tests__|tests?)\/|\.(test|spec)\.[^/]*$/.test(file)) continue;
    if (exclude.some((dir) => file.startsWith(`${dir}/`))) continue;
    const lines = files.get(file) ?? [];
    lines.push(text.join('\0'));
    files.set(file, lines);
  }
  return new Map([...files].map(([file, lines]) => [file, lines.join('\n')]));
}

/** Every call and `new` expression, except `require` and `import()` of a literal (imports, not calls). */
export function callSites(file: string, text: string): CallSite[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
  const sites: CallSite[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const name = calledName(node.expression);
      const callee = name.getText(source);
      const [argument] = node.arguments ?? [];
      const loads = callee === 'require' || callee === 'import';
      if (!(loads && argument && ts.isStringLiteralLike(argument))) {
        const { line, character } = source.getLineAndCharacterOfPosition(name.getStart(source));
        const label = callee.split('\n')[0]!.slice(0, 60);
        sites.push({ file, line: line + 1, col: character + 1, callee: label });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return sites;
}

function calledName(callee: ts.Expression): ts.Node {
  let target = callee;
  while (
    ts.isParenthesizedExpression(target) ||
    ts.isAsExpression(target) ||
    ts.isSatisfiesExpression(target) ||
    ts.isTypeAssertionExpression(target) ||
    ts.isNonNullExpression(target)
  ) {
    target = target.expression;
  }
  if (ts.isPropertyAccessExpression(target)) return target.name;
  return ts.isElementAccessExpression(target) ? target.argumentExpression : target;
}

/** The `size` sites with the lowest seeded hash, so the choice does not depend on input order. */
export function drawSample(sites: CallSite[], seed: string, size: number): CallSite[] {
  const at = (s: CallSite) => `${s.file}:${s.line}:${s.col}`;
  const hash = (s: CallSite) =>
    createHash('sha256')
      .update(`${seed}:${at(s)}`)
      .digest('hex');
  return sites
    .map((site) => ({ site, key: hash(site) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .slice(0, size)
    .map(({ site }) => site)
    .sort((a, b) =>
      a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || a.col - b.col,
    );
}
