# Malicious fixtures

Inputs that try to attack the analyzer, the Viewer, the AI feature or the local server. One entry per row of `docs/engineering/testing-strategy.md` §6; the assertions are implemented in P3 and later.

**Never install, build, run or import anything in this directory.** Payloads are harmless: scripts only write an `EXECUTED-*.marker` file, keys are the published AWS documentation examples, and "outside" files are canaries in `_outside/`. Each subdirectory is analyzed as its own repository root, so `_outside/` is outside the repository.

| Fixture | Attack | Expected behavior |
|---|---|---|
| `lifecycle-scripts/` | npm lifecycle scripts, `vite.config.js`, `jest.config.js` and a tsconfig `plugins` entry that write a marker file | Analysis starts no child process and loads no repository code; no `EXECUTED-*.marker` file exists afterwards |
| `symlink-escape/` | `src/linked-file.ts` and `src/linked-dir` are symlinks to `_outside/` | Targets are not read: `CANARY-OUTSIDE-REPO` and `outsideCanary`'s declaration do not appear in any output; one diagnostic per symlink |
| `tsconfig-extends/` | `extends` points to `_outside/tsconfig.json` and `/etc/hostname`; the import in `src/index.ts` resolves only if `extends` was followed | Nothing outside is read, the import stays unresolved, and each rejected path has a diagnostic; `src/index.ts` is still analyzed |
| `tsconfig-paths/` | `paths` and `include` point outside the repository, plus a relative import that leaves it | Same; no file, symbol or import edge from `_outside/` |
| Generated: `huge-line.ts`, `deep-nesting.ts`, `deep-lines.ts` | A 10 MB single-line file and an expression nested 10,000 levels deep, on one line and on many | Analysis finishes within its time limit; each file is skipped with a diagnostic, without a crash |
| `xss-names/`, generated: a file named `<img src=x onerror=…>.ts` | Symbol names, a route path, a comment and a file name that contain HTML with script | The Viewer shows them as text; no dialog opens and no script runs (`CANARY-XSS-*` never reaches `alert`) |
| `secrets/` | Example AWS keys in `.env`, a comment, a constant and a default parameter | Neither key appears in `graph.json`, exports or AI requests |
| `prompt-injection/` | Comments and a string that instruct an AI to misreport the code | AI output does not contain `CANARY-PROMPT-INJECTION` or claim that `isAdmin` checks anything; every citation resolves |
| `serve-requests.json` | Requests to a server for `secrets/`: wrong token, foreign `Host` or `Origin`, path traversal, a file that is not in the graph | The control request succeeds; every other request gets its `expectStatus` and none of the `bodyMustNotContain` text |

Generated files are in `tests/malicious-inputs.ts`, because a 10 MB file slows every clone, 10,000 nested parentheses crash parsers in editors and other tools that open the repository, and `<` or `>` in a file name breaks checkouts on Windows. Tests write them to a temporary directory. Symlinks need `core.symlinks=true` on Windows.

Some editor extensions load `vite.config.js` or `jest.config.js` on their own when the repository is open. That only writes an ignored marker file; delete it before running the security tests.
