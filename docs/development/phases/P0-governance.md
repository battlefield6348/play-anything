# P0 專案治理與開發骨架

> 規格狀態：DRAFT（G2 時改為 FROZEN）｜Milestone：M1｜Task：`backlog.md` §P0

| 欄位 | 內容 |
|---|---|
| 目標 | 建立讓之後每個 Task 都能被客觀驗收的工程基礎 |
| 為什麼需要 | 沒有 CI、lint、依賴規則與授權檢查，後續的「通過」都只是宣稱 |
| 前置依賴 / 進入條件 | M0：D1–D6、D8 已由負責人決定（全部已於 2026-12-15 決定） |
| 開發範圍 | 授權與社群文件、pnpm monorepo、空 package、lint（含安全規則）、依賴規則、CI、templates |
| 明確不包含 | 任何分析或 Viewer 功能程式碼；npm 發布 |
| 工作順序 | T-P0-01 → (T-P0-02 ∥ T-P0-03 ∥ T-P0-07 ∥ T-P0-08) → (T-P0-04 ∥ T-P0-05) → T-P0-06；T-P0-09 在 T-P0-04 之後 |
| 預期交付 | 可在 PR 上執行完整品質檢查的空 monorepo |
| 技術風險 | 低。自訂 ESLint 規則的設定成本 |
| 測試策略 | 品質工具本身要被測試：刻意違規的 fixture 必須被抓到（lint、dep rules、授權） |
| 量化驗收標準 | 1) CI 在 main 上全綠；2) 3 個安全 lint 違規 fixture 各被抓到；3) 每條依賴規則的違規範例被抓到；4) GPL 依賴測試分支使授權 job fail |
| Definition of Done | 所有 P0 優先級 Task `COMPLETED`；`acceptance-reports/P0-report.md` 結論 PASS |
| Go / No-Go | Go：上述 4 條全過。No-Go：任何一條不過 |
| 失敗處理 | 修正設定後重新驗收；不影響範圍 |
| 進入下一階段條件 | P0 報告 PASS |
