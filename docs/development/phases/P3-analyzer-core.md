# P3 IR 與 Analyzer 核心

> 規格狀態：DRAFT｜Milestone：M2｜Task：`backlog.md` §P3

| 欄位 | 內容 |
|---|---|
| 目標 | 產品級的 `play-anything analyze`：IR v0、SafeFs、pipeline、TS 分析，具備安全、錯誤處理與回歸防護 |
| 為什麼需要 | Spike 程式不安全、不完整、沒有測試；之後所有功能都建立在 IR 與 analyzer 上 |
| 前置依賴 / 進入條件 | P2 PASS / CONDITIONAL PASS；技術門檻已凍結；D10 已決定（P4 需要） |
| 開發範圍 | `model`、`analyzer-core`（SafeFs、discover、pipeline）、`lang-typescript`（program、extract）、`cli analyze`、golden、eval CI、安全測試、確定性 |
| 明確不包含 | Express 偵測、Flow、佈局（P4）；Viewer（P5） |
| 工作順序 | (T-P3-11 ∥ T-P3-01 ∥ T-P3-02) → (T-P3-03 ∥ T-P3-05) → (T-P3-04 ∥ T-P3-06) → T-P3-07 → (T-P3-08 ∥ T-P3-09 ∥ T-P3-10) |
| 預期交付 | 可對 TS repo 產出合法 graph.json 的 CLI |
| 技術風險 | IR 設計不足以支撐 P4/P5（以 schema minor 版本擴充緩解）；spike 程式移植時引入差異（以 eval 回歸檢查） |
| 測試策略 | 單元、golden、contract、eval（CI）、安全、確定性（`testing-strategy.md`） |
| 量化驗收標準 | 1) eval 指標 ≥ P2 凍結門檻；2) 不變式檢查在所有 fixture 與真實 repo 上通過；3) `test:security` analyze 相關列全過；4) 確定性測試通過；5) 回歸機制以故意退化分支驗證會 fail；6) lint / typecheck / check:deps 零錯誤 |
| Definition of Done | 所有 P0 優先級 Task `COMPLETED`；Reviewer 無未解決 blocker；報告 PASS |
| Go / No-Go | Go：1–6 全過。No-Go：任一不過 |
| 失敗處理 | 指標低於 spike 結果 → 比對 spike 與產品版輸出差異，修正；若 IR 設計需重大調整 → L3 |
| 進入下一階段條件 | P3 報告 PASS；`eval/baseline.json` 已建立 |
