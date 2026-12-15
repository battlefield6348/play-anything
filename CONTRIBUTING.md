English | [繁體中文](CONTRIBUTING.zh-TW.md)

# Contributing to Play Anything

Thanks for your interest. Play Anything is in its **planning stage**: there is no product code yet, and only phases P0–P2 are authorized. See [`docs/development/progress.md`](docs/development/progress.md) for the current state.

> Most internal documents under `docs/` are written in Traditional Chinese with English technical terms.

## Before You Start

- Read the project vision in [`README.md`](README.md).
- Pick a task from [`docs/development/backlog.md`](docs/development/backlog.md). Work only on tasks whose status is `READY`; each has acceptance criteria and a verification method.
- For larger changes, open an issue first.

## Workflow

1. Create a feature branch from `main`. Never push directly to `main`.
2. Make the change together with its tests.
3. Run the commands listed in the task's verification method and keep their output.
4. Open a pull request (using the template once it exists, task T-P0-07) and include the task ID and the evidence.
5. Pull requests are squash-merged; the PR title becomes the commit message.

Git, commit, code, dependency and license rules are in [`docs/engineering/development-standards.md`](docs/engineering/development-standards.md). In short:

- Commits follow [Conventional Commits](https://www.conventionalcommits.org/) with an English summary and a `Refs: T-xx` line.
- Do not lower acceptance thresholds or weaken tests to make a change pass.
- Never execute code from a repository being analyzed.

## AI Coding Agents

AI agents (Claude Code, Codex, Cursor, etc.) must follow [`AGENTS.md`](AGENTS.md).

## Security

Report vulnerabilities privately; see [`SECURITY.md`](SECURITY.md).

## Code of Conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing, you agree that your contributions are licensed under the [Apache License 2.0](LICENSE).
