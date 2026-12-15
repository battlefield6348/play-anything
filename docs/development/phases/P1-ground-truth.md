# P1 Ground Truth 語料與 Eval Harness

> 規格狀態：DRAFT｜Milestone：M1｜Task：`backlog.md` §P1

| 欄位 | 內容 |
|---|---|
| 目標 | 建立「分析是否正確」的客觀量尺 |
| 為什麼需要 | 在 analyzer 存在之前建立 GT，才能避免以工具輸出當作標準答案（循環驗證、錨定效應） |
| 前置依賴 / 進入條件 | P0 PASS |
| 開發範圍 | GT schema、3 個合成 fixture、3–5 個真實 repo 的部分 GT、eval harness、惡意 fixture |
| 明確不包含 | 任何 analyzer 實作；Viewer |
| 工作順序 | T-P1-01 → (T-P1-02 ∥ T-P1-03 ∥ T-P1-04 ∥ T-P1-05 ∥ T-P1-07 ∥ T-P1-08) → T-P1-06 → T-P1-09 |
| 預期交付 | `fixtures/`、`eval/`、`pnpm eval`、`pnpm gt:validate` |
| 技術風險 | 人工標註錯誤（以第二人核對 + 負責人抽查緩解）；真實 repo 不易找到符合條件者（放寬條件需 L2 變更） |
| 測試策略 | Eval harness 以手算答案的假預測測試；GT 以 schema 與覆蓋率檢查 |
| 量化驗收標準 | 1) 所有 GT 通過 schema；2) 合成 fixture 覆蓋 `repository-analysis.md` §4 所有模式；3) harness 對 3 組假預測算出的數字與手算值完全一致；4) 負責人抽查 ≥ 20% GT，不一致率 ≤ 2%；5) 真實 repo ≥ 3 個且記錄選擇證據 |
| Definition of Done | 所有 P0 優先級 Task `COMPLETED`；報告 PASS |
| Go / No-Go | Go：1–5 全過。No-Go：任一不過 |
| 失敗處理 | 不一致率過高 → 重新核對全部 GT；找不到真實 repo → 提出放寬條件的 L2 變更 |
| 進入下一階段條件 | P1 報告 PASS；GT 版本已 tag（`gt-v1`），P2 期間不得修改 GT（發現 GT 錯誤需走 L2 變更並記錄） |
