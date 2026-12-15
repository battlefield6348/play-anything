# ADR-0006：純靜態分析，第一個目標為 TypeScript + Express

- 狀態：Accepted 方向（負責人 2026-12-15，D4）；技術可行性待 P2 驗證
- 日期：2026-12-15
- 相關：`research/technical-feasibility.md`、`architecture/repository-analysis.md`

## Context
需要在不執行不可信程式碼的前提下，取得足夠精確的入口與呼叫關係。

## Decision Drivers
正確性、安全（不執行程式碼）、可行性、使用者規模。

## Considered Options
- 分析技術：TS Compiler API；tree-sitter + 啟發式；SCIP indexer（多數需 build 或 npm install）；LSP；CodeQL（授權禁止整合）；LLM（建 call graph 明顯劣於靜態工具）。
- 首個語言：TS + Express；Python + FastAPI；Go。

## Decision
TS Compiler API（不安裝依賴、不載入 plugin）作為語意分析；tree-sitter 作為通用語法層；Express 偵測器自行實作；Jelly 作為 P2 對照基準。SCIP 只作為未來的「匯入」格式。

## Rationale
官方 compiler 正確性最高且不執行程式碼；Express 的 route 是有限語法模式；TS 與實作語言一致。

## Consequences
+ 高正確性、安全。− 外部套件型別無法解析；只支援一種語言與框架。

## Validation Criteria
P2 Go/No-Go 表（C1–C6）。
