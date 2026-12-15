# ADR-0009：GT 優先、Stage Gate、開發與驗收分離

- 狀態：Proposed
- 日期：2026-12-15
- 相關：`development/quality-gates.md`、`engineering/testing-strategy.md`

## Context
專案預計主要由 AI Coding Agent 協助開發。Agent 容易在缺乏客觀標準時自行宣稱完成。

## Decision Drivers
可驗證、可重現、可交接、降低自我驗收偏差。

## Considered Options
1. 人工 GT 先行 + CI 仲裁 + reviewer / validator subagent + 人工關卡
2. 只靠 Agent 自我測試
3. 完整的多 Agent 管理架構（Agent Teams 等）

## Decision
選項 1。驗收標準在實作前寫入 backlog；CI 是最終仲裁；GT 由人建立並抽查；reviewer 只看 diff；涉及產品方向的關卡由負責人簽核。不依賴實驗性的多 Agent 協作功能。

## Rationale
最強的偏差防護來自不可被 Agent 修改的外部標準（CI、GT、人工簽核），而不是更多 Agent。

## Consequences
+ 可信的進度。− 流程成本較高；負責人需要參與 GT 抽查與關鍵 Gate。

## Validation Criteria
P0：品質工具能抓到刻意違規；P1：GT 抽查不一致率 ≤ 2%。
