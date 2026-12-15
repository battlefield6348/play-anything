# ADR-0001：Modular Monolith + Pipeline 架構

- 狀態：Proposed
- 日期：2026-12-15
- 相關：`architecture/system-design.md`

## Context
Play Anything 在使用者本機執行，把 repo 轉換為 IR 再呈現。沒有多租戶、獨立擴展或分散部署的需求。

## Decision Drivers
貢獻門檻低、可測試、模組邊界清楚、可擴充語言分析器、避免過度設計。

## Considered Options
1. Modular Monolith + Pipeline + 編譯期 plugin 註冊
2. Microservices（analyzer / layout / viewer 分服務）
3. Clean Architecture 完整分層
4. Event-driven

## Decision
選項 1。以 pnpm package 劃分模組，依賴方向由 dependency-cruiser 在 CI 強制執行。Hexagonal 只用於有多個實作的邊界（LLM、SafeFs、Viewer 資料來源）。

## Rationale
分析本質上是單向轉換；單機 CLI 不需要網路邊界；package 邊界與 CI 規則足以防止耦合。

## Consequences
+ 簡單、易測、易貢獻。− 未來若做 Hosted 服務需要重新包裝（analyzer 可以直接作為 worker 使用，影響有限）。外部 plugin 載入延後。

## Validation Criteria
P3：`pnpm check:deps` 通過；新增一個 FrameworkDetector 不需修改 analyzer-core（P4 Express 偵測器驗證）。
