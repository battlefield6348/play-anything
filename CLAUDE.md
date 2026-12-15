@AGENTS.md

## Claude Code 專用補充

- 角色分工使用 `.claude/agents/` 中的 subagent：`reviewer`（唯讀審查）、`validator`（只依驗收標準執行驗證）。主 Session 擔任 Architect / Project Manager / Developer。詳見 `docs/development/quality-gates.md` §4。
- 不要用 subagent 重做研究；研究結論已在 `docs/research/`。
