# P7 AI 敘述層（可選）

> 規格狀態：DRAFT｜Milestone：M3｜Task：`backlog.md` §P7｜設計：`architecture/ai-integration.md`

| 欄位 | 內容 |
|---|---|
| 目標 | 可選的 module 摘要與 Flow 敘述，保證每句引用有效 |
| 為什麼需要 | 增加可讀性；但不是核心價值（A-08） |
| 前置依賴 / 進入條件 | P6 PASS；D11 決定納入 v0.1.0（否則整個 Phase 標為 DEFERRED） |
| 開發範圍 | `ai` package、secret 遮蔽、引用驗證、快取、預算、opt-in、AI eval、Viewer 顯示 |
| 明確不包含 | 自然語言問答、AI 建立結構 edge、風險 / 漏洞判斷、Agent 工具呼叫 |
| 工作順序 | (T-P7-01 ∥ T-P7-02) → T-P7-03 → (T-P7-04 ∥ T-P7-05 ∥ T-P7-06) |
| 預期交付 | `play-anything analyze --ai` |
| 技術風險 | 語意錯誤（引用有效但描述錯誤）；成本 |
| 測試策略 | mock 回應單元測試、網路攔截測試、AI eval（自動 + 人工抽樣） |
| 量化驗收標準 | 1) 引用有效率 100%；2) 人工抽樣語意錯誤率 ≤ 10%（依據：超過一成的錯誤會讓使用者對整個工具失去信任；R-05 觸發線）；3) injection 樣本 0 個遵循；4) 未 opt-in 時零網路請求 |
| Definition of Done | 所有 P0 優先級 Task `COMPLETED`；報告 PASS |
| Go / No-Go | Go：1–4 全過。No-Go：任一不過 → 不納入 v0.1.0 |
| 失敗處理 | 語意錯誤率過高 → 縮小範圍（只做 module 摘要）重測一次；仍失敗 → DEFERRED（L2） |
| 進入下一階段條件 | PASS 或 DEFERRED（P8 不依賴 P7） |
