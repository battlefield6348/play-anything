# ADR-0005：統一 IR：JSON + JSON Schema，帶 Evidence 與 Confidence

- 狀態：Proposed
- 日期：2026-12-15
- 相關：`architecture/codebase-model.md`

## Context
需要整合多個分析來源，並讓每個事實可追溯、可分級。

## Decision Drivers
可信度、跨語言契約、零依賴、可嵌入靜態網站、可 diff。

## Considered Options
JSON 檔 + JSON Schema；SQLite；嵌入式圖資料庫（Kuzu，已於 2025 年封存；LadybugDB 太新）；Neo4j（GPL、需 server）。

## Decision
單一 `graph.json`，以 JSON Schema 定義與驗證；每個 node / edge 至少一筆 evidence；五級 confidence；SemVer 的 `schemaVersion`。不導入資料庫。

## Rationale
查詢模式是整張圖載入記憶體走訪；資料庫查詢引擎沒有用武之地，還會增加依賴與供應商風險。

## Consequences
+ 簡單、可攜、可審查。− 超大 repo 的檔案大小與載入時間（重新評估條件：> 100 MB 或需跨 commit 查詢 → 評估 SQLite）。

## Validation Criteria
P3：schema 與型別一致、不變式檢查通過；P5：5k 節點載入門檻。
