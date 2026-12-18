# P2 分析可行性 Spike（Gate G-A）

> 規格狀態：DRAFT｜Milestone：M1｜Task：`backlog.md` §P2

| 欄位 | 內容 |
|---|---|
| 目標 | 以量測回答：TS Compiler API 能否在**不執行程式碼、不安裝依賴**的情況下，產出足夠精確的 route → 資料存取層 Flow？ |
| 為什麼需要 | A-03 是整個產品的前提；若不成立，P3 之後的工作都要改方向 |
| 前置依賴 / 進入條件 | P1 PASS；GT 已 tag `gt-v1` |
| 開發範圍 | 可丟棄的 spike 程式（`spikes/p2/`）、Jelly 對照、有/無依賴比較、TS API 未來性調查、效能粗量測、門檻凍結 |
| 明確不包含 | 產品級錯誤處理、IR 完整欄位、Viewer、任何 UI |
| 工作順序 | (T-P2-01 ∥ T-P2-02 ∥ T-P2-04 ∥ T-P2-06) → (T-P2-03 ∥ T-P2-05 ∥ T-P2-07) → T-P2-08 |
| 預期交付 | eval 報告（TS API vs Jelly）、量測結果、TS API 調查、P2 驗收報告（含凍結門檻提案） |
| 技術風險 | 真實 repo 大量使用 `any` 或動態樣式 → recall 低；TS API 長期支援不確定 |
| 測試策略 | 全部以 P1 的 eval harness 量測；spike 程式本身不要求單元測試 |
| Definition of Done | 所有 P0 優先級 Task `COMPLETED`；報告結論 + 負責人確認門檻 |

## Go / No-Go（以 `gt-v1` 語料量測）

| 條件 | Go | 有條件 Go | No-Go |
|---|---|---|---|
| C1 confirmed call edge precision（真實 repo） | ≥ 0.95 | 0.90–0.95，且 FP 原因可在 P3 修正（每個 FP 已分類） | < 0.90 |
| C2 專案內直接呼叫 recall（真實 repo，隨機 call site） | ≥ 0.80 | 0.65–0.80，且遺漏能以 unknown 呈現 | < 0.65 |
| C3 Express route recall | ≥ 0.95 | 0.85–0.95 | < 0.85 |
| C4 Flow path 完全相符率（真實 repo 標註的 flow） | ≥ 0.70 | 0.50–0.70 | < 0.50 |
| C5 執行過程未建立任何子程序 | 必須 | — | 任何一次 |
| C6 ~100k LOC repo 分析時間（基準 repo 未達 100k 時三欄門檻皆依 `eval/repos.json` 的 `codeEstimate`（不含註解與空白的行數）線性換算：134 / 269 秒，見 CR-005） | ≤ 300 秒 | ≤ 600 秒（P8 優化） | > 600 秒 |

門檻依據：C1–C3 見 `acceptance-criteria.md` §3；C2 的 No-Go 線 0.65 參考 PyCG 的 ~0.70 recall（Python 靜態分析的強基準），TS 有型別資訊不應明顯低於此；C4 是 C1–C3 的組合結果，暫定值，以 spike 量測後修正（修正須 L2 變更並記錄）。

**整體判定**：全部 Go → PASS；含有條件 Go 但無 No-Go → CONDITIONAL PASS（限制寫入報告並列入 P3 必修 Task）；任一 No-Go → FAIL。

## 驗收失敗時的處理（失敗分支）

| 失敗原因 | 選項（L3，由負責人決定） |
|---|---|
| C1 不過（給了錯的邊） | 調整 confidence 判定規則重測；若仍不過，只把「唯一宣告 + 同檔案」視為 confirmed，其餘降為 inferred |
| C2 / C4 不過（漏太多） | (a) 接受較低 recall 並強化 unknown 呈現；(b) 以 Jelly 補充；(c) 縮小產品承諾為「架構地圖 + 呼叫瀏覽」（`risk-register.md` §1） |
| C3 不過 | 檢查是否為 GT 未涵蓋的 Express 用法；擴充偵測規則後重測 |
| C5 不過 | 安全邊界問題：找出原因並修正，否則不得繼續 |
| C6 不過 | 不阻擋 P3；列入 P8 必修 |

## 進入下一階段條件

P2 報告為 PASS 或 CONDITIONAL PASS；凍結的門檻寫入 `acceptance-criteria.md`（狀態改為「正式」）；負責人確認（M1）。
