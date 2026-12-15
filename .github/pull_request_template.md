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

<!-- See docs/architecture/security-design.md §4. Answer each; explain any "yes". -->

- [ ] Executes, imports or evaluates anything from an analyzed repository: no
- [ ] Adds file access outside `SafeFs` or a new subprocess: no
- [ ] Adds network access or sends source code to an external service: no
- [ ] Renders repository-derived data as HTML: no

## Schema Change

- [ ] No change to `schemas/` or the IR
- [ ] Changes the IR — `schemaVersion` bumped per SemVer, `schemas/graph.schema.json` regenerated, migration noted below

## Checklist

- [ ] Tests added or updated, and they fail when the feature is broken
- [ ] No tests skipped, deleted or weakened; no acceptance threshold lowered
- [ ] New dependencies are on the license allowlist (docs/engineering/development-standards.md §2)
