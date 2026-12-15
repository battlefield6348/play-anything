English | [繁體中文](SECURITY.zh-TW.md)

# Security Policy

## Supported Versions

Play Anything has no released version yet. Once releases start, only the latest minor version receives security fixes.

| Version | Supported |
|---|---|
| Unreleased (`main`) | Yes |

## Reporting a Vulnerability

**Do not open a public issue for security problems.**

Report privately through GitHub's private vulnerability reporting:
<https://github.com/battlefield6348/play-anything/security/advisories/new>

Please include the affected version or commit, steps to reproduce, and the impact you observed. Do not attach private source code from third-party repositories.

## Response Targets

- Acknowledge the report within 7 days.
- Fix or publicly disclose within 90 days, coordinated with the reporter.

## Scope

Play Anything analyzes **untrusted repositories** and must never execute their code. Issues that break this boundary are in scope, for example: code execution during analysis, reading files outside the analyzed repository, path traversal, script injection in the viewer or exported site, or leaking secrets to an AI provider. The threat model is in [`docs/architecture/security-design.md`](docs/architecture/security-design.md) (Traditional Chinese).
