# P6 理解成效 Pilot（Gate G-B）

> 規格狀態：DRAFT｜Milestone：M2｜Task：`backlog.md` §P6｜研究設計：`engineering/evaluation-strategy.md`

| 欄位 | 內容 |
|---|---|
| 目標 | 驗證 H-core：Play Anything 是否在客觀指標上優於「讀程式碼 + AI 助手」 |
| 為什麼需要 | 第二個可能讓專案轉向的問題；在投入公開發布與 AI 功能之前回答 |
| 前置依賴 / 進入條件 | P5 PASS；D7（Go 門檻）、D9（受測者）已決定 |
| 開發範圍 | 研究材料、試跑、正式執行、評分、分析、報告 |
| 明確不包含 | 新功能開發（UX 問題只記錄，修正在 P8）；遊戲世界比較（P9 的 RQ3） |
| 工作順序 | (T-P6-01 ∥ T-P6-02) → T-P6-03 → T-P6-04 → T-P6-05 → T-P6-06 |
| 預期交付 | P6 報告（含 Go/No-Go 與 UX 問題清單）、匿名資料與分析腳本 |
| 技術風險 | 樣本小導致結果不穩定；受測者招募不足（R-16）；novelty effect |
| 測試策略 | 不適用軟體測試；以研究方法控制（counterbalance、盲評、κ 一致性） |
| 量化驗收標準 | 1) 受測人數 ≥ 8；2) 評分 κ ≥ 0.7；3) 分析可由原始資料重現；4) 依 `evaluation-strategy.md` §4 判定 |
| Definition of Done | 所有 Task `COMPLETED`；負責人確認判定 |
| Go / No-Go | 見 `evaluation-strategy.md` §4 |
| 失敗處理 | 有條件 Go → 修正 UX 後重測一次；No-Go → `risk-register.md` §1 替代形態，由負責人決定（L3） |
| 進入下一階段條件 | P6 報告 PASS（Go）或重測後 PASS |

**注意**：P6 的「PASS」是研究執行品質（1–3）與結果（4）兩者都成立。研究執行良好但結果為 No-Go 時，報告結論為 FAIL，這是**有價值的結果**，不是工程失敗。
