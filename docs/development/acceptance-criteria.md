# 共用驗收規範

> SSOT：驗收標準的撰寫規則、共用指標定義與門檻設定依據。
> 各 Task 的具體標準寫在 `backlog.md`；各 Phase 的標準寫在 `phases/`。
> 負責角色：Architect；門檻變更須專案負責人確認（見 `change-management.md`）。

## 1. 撰寫規則

每條驗收標準必須包含：

1. **對象**：被驗收的產出物（命令、檔案、模組）。
2. **輸入**：指定版本的輸入（fixture repo + commit SHA、資料檔）。
3. **方法**：可重現的命令或人工驗收腳本。
4. **門檻**：數值或二元條件，以及**通過 / 失敗條件**。
5. **門檻依據**：為什麼是這個值（來源、基準量測或產品需求）。

### 禁用的模糊描述 → 改寫方式

| 禁止 | 改寫範例 |
|---|---|
| 功能正常 | `pa analyze fixtures/express-basic` exit code 0，輸出通過 `schemas/graph.schema.json` 驗證 |
| 分析正確 | 在 GT 語料上 `pnpm eval` 報告 call edge precision ≥ X、recall ≥ Y |
| 效能良好 | `pnpm bench` 在參考機器上 P95 analyze 時間 ≤ N 秒 |
| 使用者體驗良好 | 人工驗收腳本 S1–S5 全部在時限內完成；SUS ≥ 68 |
| 程式碼品質良好 | lint、typecheck 零錯誤；Reviewer `APPROVE`；依賴規則檢查通過 |
| 基本測試通過 | 列出具體測試檔與 CI job 名稱 |

## 2. 共用指標定義

| 指標 | 定義 | 計算方式 |
|---|---|---|
| Edge Precision | 工具輸出且標為某信心等級的 edge 中，存在於 GT 的比例 | TP / (TP + FP)，依 edge kind 與信心等級分開計算 |
| Edge Recall | GT edge 中被工具輸出的比例 | TP / (TP + FN)，依 edge kind 分開計算 |
| Entry Point Recall | GT 中的入口（HTTP route、CLI main、job handler）被偵測出的比例 | 以 (method, path, handler symbol) 三元組比對 |
| Source Reference Accuracy | Evidence 的 file + line range 確實包含所述語法結構的比例 | 自動比對 GT 的 range；容許誤差 0 行 |
| Flow Path Accuracy | 從入口到終點的路徑，與 GT 路徑的節點序列相符的比例 | 以完全相符 / 前綴相符分別報告 |
| Claim Grounding Rate | AI 產生的陳述中，所有引用都能解析到 IR 中既存 evidence 的比例 | 自動驗證引用 ID；另抽樣人工判斷語意正確性 |
| Analyze Time / Peak RSS | 在參考機器上 `pa analyze` 的 wall time 與最大記憶體 | `/usr/bin/time -v`，取 5 次中位數 |

**參考機器**：GitHub Actions `ubuntu-latest` 標準 runner（目前 4 vCPU / 16 GB）。選它是因為任何人都能重現；本機數字只作參考。

## 3. 門檻設定原則與初始值

門檻分兩類：

- **產品門檻**：由使用情境推導（例如使用者願意等待的分析時間）。須專案負責人確認。
- **技術門檻**：先由 P2 Spike **量測基準**，再於 P2 驗收報告中正式凍結。凍結前標為 `暫定`。

| 指標 | 初始值 | 狀態 | 依據 |
|---|---|---|---|
| `confirmed` 等級 call edge precision | ≥ 0.95 | **正式**（P2 凍結，2026-12-21） | 標為「確認」的資訊直接呈現為事實，錯誤成本高；TypeScript compiler 解析的直接呼叫理論上接近精確，0.95 預留 GT 標註誤差。P2 量測後凍結 |
| 專案內直接呼叫 recall（TS） | ≥ 0.80 | **正式**（P2 凍結，2026-12-21） | 動態呼叫、callback、DI 在 TS 專案中常見，無法全部靜態解析；缺漏會標為 unknown，不會呈現為錯誤資訊。P2 量測後凍結 |
| `inferred` 等級 edge precision | 報告即可，不設門檻 | 暫定 | 推論 edge 在 UI 中明確標示，用途是線索而非事實 |
| Express route recall | ≥ 0.95 | **正式**（P2 凍結，2026-12-21） | route 註冊是有限的語法模式；低於 0.95 代表核心使用情境（追蹤 request）無法成立 |
| Flow path 完全相符率（真實 repo 標註的 flow） | ≥ 0.70 | **正式**（P2 凍結，2026-12-21；P4 以 Flow Builder 實際輸出重驗，CR-012） | P2 量測 0.900（n=20）；見 `acceptance-reports/P2-report.md` §14 |
| Source reference accuracy | = 1.00 | **正式**（P2 凍結，2026-12-21） | 位置資訊直接來自 parser，任何錯誤都是 bug，不是精度問題 |
| Analyze 時間（100k LOC TS repo；較小的 repo 依 CR-005 換算） | ≤ 300 秒 | 產品門檻，**已確認**（負責人 2026-12-21） | 首次使用可接受的等待時間；與 clone + `npm install` 的常見時間同數量級 |
| Peak RSS（100k LOC TS repo；較小的 repo 不換算） | ≤ 2 GB | 產品門檻，**已確認**（負責人 2026-12-21） | 8 GB 筆電仍可同時開 IDE 與瀏覽器 |
| Viewer 初次載入（5k 節點 graph） | ≤ 3 秒至可互動 | 產品門檻，待確認 | 一般網頁互動期望；以 Playwright trace 量測 |
| Viewer 平移/縮放 | ≥ 30 fps（中階筆電） | 產品門檻，待確認 | 低於 30 fps 會明顯卡頓 |
| AI claim grounding rate | = 1.00（自動驗證） | 暫定 | 引用無法解析的陳述一律不顯示；這是機制保證，不是統計目標 |
| Pilot study（P6） | 見 `engineering/evaluation-strategy.md` §4 | 產品門檻，待確認 | |

## 4. 人工驗收腳本格式

人工驗收只用於自動化無法判定的項目（UX、理解成效）。腳本須包含：前置狀態、逐步操作、每步預期結果、時限、判定者、結果紀錄欄。範例見 `phases/P5-viewer-prototype.md`。
