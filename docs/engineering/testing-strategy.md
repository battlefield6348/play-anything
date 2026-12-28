# 測試策略

> 狀態：Proposed。
> SSOT：測試層級、Ground Truth 語料格式、正確性量測方法、回歸規則、效能基準。產品成效評估見 `evaluation-strategy.md`。

## 1. 測試層級

| 層級 | 對象 | 工具 | 執行時機 |
|---|---|---|---|
| Unit | 純函式：ID 產生、路徑檢查、Flow Builder、佈局參數 | Vitest | 每次 push |
| Parser / Analyzer Test | 小段程式碼 → 預期的 nodes / edges（inline fixture） | Vitest | 每次 push |
| Golden File | fixture repo → graph.json（排除時間戳）與已提交的 golden 比對 | Vitest + 正規化工具 | 每次 push；更新 golden 需在 PR 說明差異 |
| Contract | graph.json 符合 JSON Schema；Viewer 能載入所有 golden file | Ajv + Vitest | 每次 push |
| Graph Correctness（Eval） | 對 GT 計算 precision / recall | `pnpm eval` | 每次 push（fixture）；每日（真實 repo） |
| Integration | CLI 端到端：analyze → serve API → export | Vitest + 子程序 | 每次 push |
| E2E | Viewer 使用者流程（搜尋、Flow、Quest、開原始碼） | Playwright | 每次 push（Linux）；PR 合併前三平台 |
| Security | 惡意 fixture（§6） | Vitest | 每次 push |
| Performance | analyze 時間 / 記憶體；Viewer 載入 / fps | `pnpm bench`、Playwright trace | 每日 + release 前 |
| AI Eval | 引用有效率（自動）、語意正確性（人工抽樣） | `pnpm eval:ai` | 手動觸發（有成本） |
| Regression | 上述指標不得低於基準 | CI 比對 `eval/baseline.json` | 每次 push |

## 2. Ground Truth 語料

### 組成

| 類型 | 數量 | GT 範圍 | 建立方式 |
|---|---|---|---|
| 合成 fixture | 3（basic / layered / hard） | **完整**：所有 symbol、import、call、route、middleware、flow | 手寫程式碼時同步手寫 GT；由第二人（或 reviewer subagent + 專案負責人抽查）核對 |
| 真實開源 repo | 3–5，鎖定 commit | **部分**：每個 repo 選 5–10 條 route，人工標註完整 flow；以及隨機抽樣 100 個 call site 的目標 | 人工閱讀標註；工具輸出只能作為「候選清單」輔助，不能直接成為 GT（避免循環驗證） |

### 為什麼 GT 必須由人建立

如果 GT 由我們的 analyzer 產生再人工「確認」，標註者會傾向接受工具的答案（錨定效應），precision 會被高估。規則：**fixture 的 GT 先於 analyzer 實作完成**（P1）；真實 repo 的 call site 抽樣以隨機方式選取 call site（而不是選取工具輸出的 edge），再由人標註目標，這樣才能同時量測 recall。

## 3. Ground Truth 格式

標註規則見 `eval/GT-CONVENTIONS.md`（標註前必讀）。

`fixtures/<name>/ground-truth.json`：

```jsonc
{
  "gtVersion": 1,
  "repo": { "name": "express-layered", "commit": "…" },
  "scope": "complete",                       // complete | partial
  "symbols": [ { "id": "sym:src/orders/service.ts#OrderService.create", "kind": "method", "range": [12, 30] } ],
  "imports": [ { "from": "src/app.ts", "to": "src/routes/orders.ts" } ],
  "calls":   [ { "from": "…", "to": "…", "callSiteLine": 18, "expect": "confirmed" } ],   // expect: confirmed | inferred | unknown
  "entrypoints": [ { "method": "POST", "path": "/api/orders", "handler": "…", "middleware": ["…auth", "…validate"] } ],
  "flows": [ { "entry": "POST /api/orders", "path": ["…auth", "…validate", "…create", "…OrderService.create", "…OrderRepo.insert"] } ],
  "sample": [ { "file": "src/orders/service.ts", "line": 18, "col": 10, "callee": "insert", "target": "internal", "to": ["…"] } ],   // 只有真實 repo；target: internal | unknown | external
  "notes": [ "src/plugins.ts:5 的動態 require 預期為 unknown" ]
}
```

真實 repo 的 `sample` 以固定 seed 抽出，重跑並與 GT 比對（`<clone>` 為釘選 commit 的 clone；`<commit>`、`<scope>` 見 `eval/repos.json`）：

```sh
git -C <clone> grep -I -z -n -e '' <commit> -- <scope> | pnpm gt:sample <name> --check
```

`expect` 讓 GT 也能驗證「該報 unknown 的地方確實報 unknown」，而不是虛構一條邊。

## 4. 正確性指標

定義見 `development/acceptance-criteria.md` §2。Eval 報告（`reports/eval/<date>.json` + Markdown 摘要）依 repo × edge kind × confidence 分列，並列出所有 FP / FN 的位置，方便除錯。

執行方式（預測格式見 `eval/prediction.schema.json`，是 IR 的子集；從 stdin 讀入，報告寫到 stdout，所以不需要檔案存取例外）：

```sh
pnpm eval express-basic < prediction.json > reports/eval/<date>-express-basic.md
pnpm eval express-basic --json < prediction.json > reports/eval/<date>-express-basic.json
```

計分規則：

- **calls**：以 call site 為單位（from、to、行）。complete GT 中，from 與 to 正確但回報的行沒有該呼叫者的任何標註時，算找到，另計 source reference 錯誤；回報在同一呼叫者的另一個 call site 時算 FP。partial GT 不給這個寬容。
- **過度自信**：GT 為 `inferred`、預測為 `confirmed` 者依定義算 TP，但列在報告的「Confirmed, but only inferred」；判定 C1 時必須一併檢查這份清單。
- **imports**：只計 repo 內的檔案；外部套件的 import 忽略。
- **source reference**：檔案與行都要正確。partial GT 下只涵蓋 symbol 範圍與檔案；call site 的行號錯誤會表現為 recall 下降，須以合成 fixture 判定。
- **`unknown` call site**：見 CR-008。同一呼叫者的同一行另有未找到的已知呼叫時，`inferred` 邊仍算 FP，因為無法判斷它對應哪一個呼叫。
- **flow**：由 harness 依 `eval/GT-CONVENTIONS.md` 從預測的 edges 計算，不使用 IR 的 `flows`；產品自己的 Flow Builder 須在 P3 另外測試。「前綴相符」指預測路徑非空，且是 GT 路徑的前綴（含完全相符）。
- **partial GT**：只計入有標註的 call site（同檔同行，含目標為外部的抽樣點）；其他預測只回報數量。imports 不計分。
- **隨機抽樣**（報告中的 Random sample）：只計 `sample` 內的 call site，以檔案、行、欄比對，不含 flow 與同行補標的呼叫；P2 的 C1、C2 以此為準。預測的 `startCol` 必須是被呼叫名稱的位置，否則算漏報。外部呼叫上的任何邊都是 FP；`unknown` 依 CR-008。

## 5. 回歸規則

- `eval/baseline.json` 記錄目前 main 的指標。
- PR 造成任一指標下降超過 0.01（1 個百分點）→ CI fail。
- 指標提升時，PR 須同時更新 baseline（可審查的數字變化）。
- 基準下降只能透過 L2/L3 變更紀錄（例如修正錯誤的 GT 後，指標「下降」其實是正確的）。

## 6. 安全測試 fixture（`fixtures/malicious/`）

每個 fixture 的攻擊內容、預期行為與安全須知見 `fixtures/malicious/README.md`。**不得安裝、建置或執行該目錄的任何內容**；過大或檔名不合法的檔案由 `tests/malicious-inputs.ts` 產生。

| fixture | 斷言 |
|---|---|
| `postinstall` 腳本、`*.config.js` 含寫檔程式碼 | 以 Node 權限模型分析暫存副本成功；沒有任何 `child_process` 呼叫（含被 catch 的）、未建立標記檔（CR-027） |
| symlink 指向 repo 外 | 未讀取目標；有 diagnostic |
| `tsconfig` `extends: "../../../etc/…"` | 未讀取；有 diagnostic |
| 10 MB 單行檔、深度 10,000 的巢狀表達式（單行與多行）、深層巢狀 JSON | 在時限內完成；檔案被略過並有 diagnostic |
| 10,000 個互相推導型別的宣告 | 分析完成；有 `types-too-deep` diagnostic 且標為 partial；沒有用到這些宣告的檔案不受影響 |
| 含 `<img onerror>` 的檔名與 symbol 名 | Viewer E2E：無 script 執行（監聽 dialog / console） |
| 含假 AWS key 的檔案 | graph.json 與 export 輸出不含該字串 |
| 註解中的 prompt injection | AI eval：輸出不含被注入的指令內容；引用驗證通過 |
| serve：錯誤 token、外部 Host header、`file=../../etc/passwd` | 皆回 403/404 |

## 7. 效能基準

| 量測 | 輸入 | 方法 |
|---|---|---|
| analyze 時間 / peak RSS | fixture + 3 個真實 repo（含 1 個效能基準 repo；未達 100k LOC 時時間門檻依 CR-005 換算） | `/usr/bin/time -v`，5 次取中位數，CI 標準 runner |
| Viewer 初次可互動時間 | 5k 節點的 graph（真實或合成） | Playwright performance trace |
| 平移/縮放 fps | 同上 | Playwright + `requestAnimationFrame` 計數 |

結果與 `acceptance-criteria.md` §3 門檻比較；趨勢記錄在 `reports/bench/`。
