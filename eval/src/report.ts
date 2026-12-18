import type { Ratio, Score } from './score.ts';

const show = ({ hits, total, value }: Ratio) =>
  `${value === null ? 'n/a' : value.toFixed(3)} (${hits}/${total})`;

const unscored = 'not scored (partial)';

// Backticks keep IDs such as `#<module>` from being rendered as HTML.
const code = (text: string) => `\`${text}\``;
const path = (ids: string[]) => (ids.length ? code(ids.join(' > ')) : '(none)');

/** Markdown summary of one scored repository, with every miss listed. */
export function toMarkdown(s: Score): string {
  const rows: [string, string][] = [
    ['Call precision, confirmed', show(s.calls.precision.confirmed)],
    ['Call precision, inferred', show(s.calls.precision.inferred)],
    ['Call recall, all', show(s.calls.recall.all)],
    ['Call recall, confirmed', show(s.calls.recall.confirmed)],
    ['Call recall, inferred', show(s.calls.recall.inferred)],
    ...(s.sample
      ? ([
          ['Random sample precision, confirmed', show(s.sample.precision.confirmed)],
          ['Random sample precision, inferred', show(s.sample.precision.inferred)],
          ['Random sample recall, all', show(s.sample.recall.all)],
          ['Random sample recall, confirmed', show(s.sample.recall.confirmed)],
          ['Random sample recall, inferred', show(s.sample.recall.inferred)],
        ] satisfies [string, string][])
      : []),
    ['Import precision, confirmed', s.imports ? show(s.imports.precision.confirmed) : unscored],
    ['Import precision, inferred', s.imports ? show(s.imports.precision.inferred) : unscored],
    ['Import recall', s.imports ? show(s.imports.recall) : unscored],
    ['Route recall', show(s.routes.recall)],
    ['Flow path, exact', show(s.flows.exact)],
    ['Flow path, prefix or exact', show(s.flows.prefix)],
    ['Source reference accuracy', show(s.sourceRefs.accuracy)],
  ];
  const lists: [string, string[]][] = [
    ['Call false positives', s.calls.falsePositives.map(code)],
    ['Call false negatives', s.calls.falseNegatives.map(code)],
    ['Confirmed, but only inferred in the ground truth', s.calls.overconfident.map(code)],
    ['Inferred at unknown call sites (not scored)', s.calls.inferredAtUnknown.map(code)],
    ['Random sample false positives', (s.sample?.falsePositives ?? []).map(code)],
    ['Random sample false negatives', (s.sample?.falseNegatives ?? []).map(code)],
    ['Import false positives', (s.imports?.falsePositives ?? []).map(code)],
    ['Import false negatives', (s.imports?.falseNegatives ?? []).map(code)],
    ['Missing routes', s.routes.missing.map(code)],
    ['Unexpected routes', s.routes.unexpected.map(code)],
    [
      'Flow mismatches',
      s.flows.mismatches.map(
        (m) => `${code(m.entry)}\n  - expected: ${path(m.expected)}\n  - actual: ${path(m.actual)}`,
      ),
    ],
    ['Source reference errors', s.sourceRefs.errors.map(code)],
  ];
  const scope =
    s.scope === 'partial'
      ? `partial; ${s.calls.outOfScope} predicted calls outside the annotated call sites were not scored`
      : 'complete';
  return [
    `# Eval: ${s.repo}`,
    '',
    `Ground truth: ${scope}`,
    '',
    '| Metric | Value |',
    '|---|---|',
    ...rows.map(([name, value]) => `| ${name} | ${value} |`),
    ...lists
      .filter(([, items]) => items.length)
      .flatMap(([title, items]) => ['', `## ${title}`, '', ...items.map((i) => `- ${i}`)]),
    '',
  ].join('\n');
}
