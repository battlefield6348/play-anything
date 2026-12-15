<!-- PR title = squash commit message: Conventional Commits, English summary. -->

## Task

Refs: T-<!-- e.g. T-P1-03 -->

## Summary

<!-- What changed and why, in a few lines. -->

## Acceptance Criteria and Evidence

<!-- Copy each criterion from docs/development/backlog.md and attach evidence: command output, report path or CI link. -->

- [ ] Criterion 1 — evidence:
- [ ] Criterion 2 — evidence:

## Security Impact

<!-- See docs/architecture/security-design.md §4. Tick a box only after confirming the statement is true; if one cannot be ticked, explain below. -->

- [ ] Executes, imports or evaluates nothing from an analyzed repository
- [ ] Adds no file access outside `SafeFs` and no new subprocess
- [ ] Adds no network access and sends no source code to an external service
- [ ] Renders no repository-derived data as HTML
- [ ] Stores no source text in the IR beyond short identifiers (≤ 200 characters)
- [ ] Any new resource limit writes a diagnostic instead of crashing

## Schema Change

- [ ] No change to `schemas/` or the IR
- [ ] Changes the IR — `schemaVersion` bumped per SemVer, `schemas/graph.schema.json` regenerated, migration noted below

## Checklist

- [ ] Tests added or updated, and they fail when the feature is broken
- [ ] No tests skipped, deleted or weakened; no acceptance threshold lowered
- [ ] New dependencies are on the license allowlist (docs/engineering/development-standards.md §2)
