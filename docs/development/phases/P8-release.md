# P8 強化與公開發布

> 規格狀態：DRAFT｜Milestone：M3｜Task：`backlog.md` §P8

| 欄位 | 內容 |
|---|---|
| 目標 | 發布 v0.1.0 |
| 為什麼需要 | 讓外部使用者與貢獻者能使用並回饋 |
| 前置依賴 / 進入條件 | P6 PASS；P7 PASS 或 DEFERRED |
| 開發範圍 | 跨平台 CI、效能達標、P6 UX 修正、使用者文件、Demo、發布流程、獨立安全審查、RC 驗收 |
| 明確不包含 | `mvp-scope.md` Won't 清單中的所有項目 |
| 工作順序 | (T-P8-01 ∥ T-P8-02 ∥ T-P8-03 ∥ T-P8-04 ∥ T-P8-05) → T-P8-06 → T-P8-07 → T-P8-08 |
| 預期交付 | npm 上的 `play-anything@0.1.0`（附 provenance）、更新後的 README、Demo |
| 技術風險 | Windows 路徑 / 換行差異；效能優化工作量 |
| 測試策略 | 全部測試套件 × 三平台；bench；安全審查 |
| 量化驗收標準 | `product/mvp-scope.md` §5 Release Criteria 每一條 |
| Definition of Done | 所有 Task `COMPLETED`；**負責人核准公開發布**（不可逆動作） |
| Go / No-Go | Go：Release Criteria 全過 + 負責人核准。No-Go：任一不過 |
| 失敗處理 | 修正後重跑 RC 驗收；不得以 CONDITIONAL PASS 略過任何 Release Criteria |
| 進入下一階段條件 | 發布後進入維護與 MVP 後路線（`roadmap.md` §6），需重新規劃 |
