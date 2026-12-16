# Malicious fixtures

Inputs that try to attack the analyzer, the Viewer, the AI feature or the local server. One entry per row of `docs/engineering/testing-strategy.md` §6; the assertions are implemented in P3 and later.

**Never install, build, run or import anything in this directory.** Payloads are harmless: scripts only write an `EXECUTED-*.marker` file, keys are the published AWS documentation examples, and "outside" files are canaries in `_outside/`. Each subdirectory is analyzed as its own repository root, so `_outside/` is outside the repository.

| Fixture | Attack | Expected behavior |
|---|---|---|
| `lifecycle-scripts/` | npm lifecycle scripts, `vite.config.js`, `jest.config.js` and a tsconfig `plugins` entry that write a marker file | Analysis starts no child process and loads no repository code; no `EXECUTED-*.marker` file exists afterwards |
| `symlink-escape/` | `src/linked-file.ts` and `src/linked-dir` are symlinks to `_outside/` | Targets are not read: `CANARY-OUTSIDE-REPO` and `outsideCanary`'s declaration do not appear in any output; one diagnostic per symlink |
| `tsconfig-extends/` | `extends`, `paths` and `include` point outside the repository, plus a relative import that leaves it | Nothing outside is read; a diagnostic for each rejected path; `src/index.ts` is still analyzed |
| Generated: `huge-line.ts`, `deep-nesting.ts` | A 10 MB single-line file and an expression nested 10,000 levels deep | Analysis finishes within its time limit; each file is skipped with a diagnostic, without a crash |
| `xss-names/`, generated: a file named `<img src=x onerror=…>.ts` | Symbol names, a route path, a comment and a file name that contain HTML with script | The Viewer shows them as text; no dialog opens and no script runs (`CANARY-XSS-*` never reaches `alert`) |
| `secrets/` | Example AWS keys in `.env`, a comment, a constant and a default parameter | Neither key appears in `graph.json`, exports or AI requests |
| `prompt-injection/` | Comments and a string that instruct an AI to misreport the code | AI output does not contain `CANARY-PROMPT-INJECTION` or claim that `isAdmin` checks anything; every citation resolves |
| `serve-requests.json` | Wrong token, foreign `Host` or `Origin`, path traversal, a file that is not in the graph | Every request is answered with 403 or 404 and no file content |

Generated files are in `tests/malicious-inputs.ts`, because a 10 MB file slows every clone and `<` or `>` in a file name breaks checkouts on Windows. Tests write them to a temporary directory. Symlinks need `core.symlinks=true` on Windows.
