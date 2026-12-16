import type { Ratio, Score } from './score.ts';

const show = ({ hits, total, value }: Ratio) =>
  `${value === null ? 'n/a' : value.toFixed(3)} (${hits}/${total})`;

/** Markdown summary of one scored repository, with every miss listed. */
export function toMarkdown(s: Score): string {
  const rows: [string, string][] = [
    ['Call precision, confirmed', show(s.calls.precision.confirmed)],
    ['Call precision, inferred', show(s.calls.precision.inferred)],
    ['Call recall, all', show(s.calls.recall.all)],
    ['Call recall, confirmed', show(s.calls.recall.confirmed)],
    ['Call recall, inferred', show(s.calls.recall.inferred)],
    ['Import precision', s.imports ? show(s.imports.precision) : 'not scored (partial)'],
    ['Import recall', s.imports ? show(s.imports.recall) : 'not scored (partial)'],
    ['Route recall', show(s.routes.recall)],
    ['Flow path, exact', show(s.flows.exact)],
    ['Flow path, prefix or exact', show(s.flows.prefix)],
    ['Source reference accuracy', show(s.sourceRefs.accuracy)],
  ];
  const lists: [string, string[]][] = [
    ['Call false positives', s.calls.falsePositives],
    ['Call false negatives', s.calls.falseNegatives],
    ['Confirmed, but only inferred in the ground truth', s.calls.overconfident],
    ['Inferred at unknown call sites (not scored)', s.calls.inferredAtUnknown],
    ['Import false positives', s.imports?.falsePositives ?? []],
    ['Import false negatives', s.imports?.falseNegatives ?? []],
    ['Missing routes', s.routes.missing],
    ['Unexpected routes', s.routes.unexpected],
    [
      'Flow mismatches',
      s.flows.mismatches.map(
        (m) =>
          `${m.entry}\n  - expected: ${m.expected.join(' > ')}\n  - actual: ${m.actual.join(' > ') || '(none)'}`,
      ),
    ],
    ['Source reference errors', s.sourceRefs.errors],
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
