# ADR-0004：以 TypeScript / Node.js 實作

- 狀態：Accepted（負責人 2026-12-15，D6）；效能於 P2 驗證
- 日期：2026-12-15
- 相關：`research/technology-evaluation.md` §1

## Context
第一個支援的語言是 TypeScript（ADR-0006），其語意分析需要 TypeScript Compiler API（JS 套件）；Viewer 必然是 TS / JS。

## Decision Drivers
單一語言、貢獻門檻、發布便利、分析正確性、效能。

## Considered Options
TypeScript；Go（go-tree-sitter 需 cgo）；Rust；Python。

## Decision
全專案使用 TypeScript（Node.js LTS），tree-sitter 使用 `web-tree-sitter`（WASM），以 npm / npx 發布。

## Rationale
選其他語言會從第一天起成為雙語言專案，卻換不到 MVP 規模下需要的效能。

## Consequences
+ 一種語言、`npx` 一行執行、可分析自己。− 效能上限較低；其他語言的分析器可能要以子程序整合。

## Validation Criteria
P2：100k LOC 分析時間（C6）；T-P2-06 TS API 未來性調查無阻斷性結論。
