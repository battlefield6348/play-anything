# Discover fixture

Input for `packages/analyzer-core/src/discover.test.ts`: each file is either listed or excluded for one rule of `docs/architecture/repository-analysis.md` §1. The expected result is `packages/analyzer-core/test-data/discover.golden.json`. Files ignored by this directory's own `.gitignore` are committed with `git add -f`.
