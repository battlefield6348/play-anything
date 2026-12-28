# Backlog

> SSOT：所有 Task 的定義、驗收標準、**狀態**與證據。Phase 規格只引用 Task ID，不重複內容。
> 負責角色：PM 維護狀態；Developer 填 Evidence；Validator 確認後才可改為 `COMPLETED`。
> 更新時機：每次 Task 狀態改變時（同一個 PR 內更新）。
> 狀態定義見 `quality-gates.md` §1。Priority：**P0** = Phase 的必要條件；**P1** = 必要但可延後至 Phase 末；**P2** = 非必要（Should）。
> 平行性：Deps 欄中 `—` 表示同 Phase 內可立即開始；標 `∥` 的 Task 彼此可平行執行。
> Effort 單位：人日（假設見 `roadmap.md` §3）。依據欄位簡述估算理由。

## 層級結構

| Milestone | Phase | Epic |
|---|---|---|
| M0 | — | 負責人決策（`planning/open-questions.md`） |
| M1 | P0 | E0.1 授權與社群文件；E0.2 Monorepo 與工具鏈；E0.3 CI |
| M1 | P1 | E1.1 GT 格式；E1.2 合成 fixture；E1.3 真實 repo GT；E1.4 Eval Harness；E1.5 安全 fixture |
| M1 | P2 | E2.1 TS 分析 Spike；E2.2 對照基準；E2.3 量測與決策 |
| M2 | P3 | E3.1 IR；E3.2 安全檔案存取與探索；E3.3 Pipeline；E3.4 TS Analyzer；E3.5 CLI；E3.6 品質網 |
| M2 | P4 | E4.1 Express；E4.2 Flow；E4.3 分組與佈局 |
| M2 | P5 | E5.1 渲染選型；E5.2 Viewer 功能；E5.3 serve/export；E5.4 驗證 |
| M2 | P6 | E6.1 研究材料；E6.2 執行與分析 |
| M3 | P7 | E7.1 LLM 基礎；E7.2 摘要與驗證 |
| M3 | P8 | E8.1 品質強化；E8.2 文件與 Demo；E8.3 發布 |

---

## P0 專案治理與開發骨架

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort（依據） | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P0-01 | 記錄負責人決策 | 將 D1–D6、D8 的決定寫入 `open-questions.md`（已寫入，2026-12-15），對應 ADR 改狀態 | M0 | P0 | 更新後的 open-questions、ADR | 每個 🔴 決策有「決定 / 日期 / 決定者」；對應 ADR 狀態為 Accepted 或依決定修改 | Reviewer 比對 open-questions 與 ADR 狀態一致 | 0.5（文件修改） | COMPLETED | ca4ff70、da64553；Reviewer APPROVE；`reports/validation/T-P0-01-2026-12-15.txt` PASS |
| T-P0-02 | 授權與社群文件 ∥ | LICENSE（依 D5）、NOTICE；CODE_OF_CONDUCT、SECURITY、CONTRIBUTING 各有英文 `.md` 與 `.zh-TW.md`（見 development-standards §10.1） | T-P0-01 | P0 | 8 個檔案 | 檔案存在；LICENSE 全文與 SPDX 官方文字一致；CONTRIBUTING 連到 AGENTS.md 與 development-standards；SECURITY 有回報管道；每份雙語文件的兩版互相連結且章節標題數相同 | LICENSE 與 apache.org 官方檔逐位元組 `diff`，並與 SPDX 文字做空白正規化後的逐字 `diff`（SPDX 版不換行，直接 diff 必然不同；CR-001）；比對兩版標題數（`grep -c '^#'`）；Reviewer 檢查連結與譯文一致 | 1（範本為主） | COMPLETED | 02bf586、d5f5342；Reviewer APPROVE；`reports/validation/T-P0-02-2026-12-15.txt` PASS |
| T-P0-03 | pnpm monorepo 骨架 | 建立 `system-design.md` §13 的 package 目錄、`tsconfig.base.json`（strict）、`engines` 與 `.nvmrc`、每個 package 一個 smoke test | T-P0-01 | P0 | workspace 與 7 個 package | `pnpm install --frozen-lockfile && pnpm -r build && pnpm -r test` 成功；每個 package 有 1 個通過的測試 | 命令輸出 | 0.5（標準設定） | COMPLETED | 4755263、91b098c；Reviewer APPROVE（第二輪）；`reports/validation/T-P0-03-2026-12-15.txt` PASS |
| T-P0-04 | Lint 與安全 lint 規則 | ESLint + typescript-eslint + Prettier；自訂規則：禁止 `fs`（SafeFs 例外）、禁止 `child_process`（git.ts 例外）、viewer 禁 `innerHTML` | T-P0-03 | P0 | eslint 設定、`tests/lint-fixtures/` | `pnpm lint` 對 repo 零錯誤；**對 3 個刻意違規的 fixture 檔各回報至少 1 個錯誤**（測試會檢查 lint 結果） | `pnpm lint && pnpm test:lint-rules` | 1（含規則測試） | COMPLETED | 7f8b1ac、557e5cb、1aaec42；Reviewer APPROVE（第三輪）；`reports/validation/T-P0-04-2026-12-15.txt` PASS |
| T-P0-05 | 依賴方向檢查 ∥ | dependency-cruiser 規則對應 `system-design.md` §5 的 6 條 | T-P0-03 | P0 | `.dependency-cruiser.cjs`、違規範例測試 | `pnpm check:deps` 在 repo 上通過；對每條規則的違規範例都回報錯誤 | `pnpm check:deps && pnpm test:dep-rules` | 0.5 | COMPLETED | 5b6cb44、3b9fb4c；Reviewer APPROVE（第二輪）；`reports/validation/T-P0-05-2026-12-15.txt` PASS |
| T-P0-06 | CI | GitHub Actions：install、lint、typecheck、test、check:deps、授權白名單、`pnpm audit --prod` | T-P0-04, T-P0-05 | P0 | `.github/workflows/ci.yml` | 在 PR 上 CI 全綠；故意加入一個 GPL 依賴的測試分支 → 授權檢查 job fail | CI 連結 ×2（綠 / 預期失敗） | 1 | COMPLETED | 58771fe、b4e6441；綠：actions/runs/49509966190；預期失敗：actions/runs/49509145891；Reviewer APPROVE；`reports/validation/T-P0-06-2026-12-15.txt` PASS |
| T-P0-07 | Templates 與發布設定 ∥ | Issue / PR template、CODEOWNERS、release-please 設定（不發布） | T-P0-01 | P1 | `.github/` 檔案 | PR template 含 Task ID、驗收證據、安全影響、schema 變更欄位；CODEOWNERS 涵蓋 `schemas/`、`docs/development/acceptance-criteria.md` | Reviewer 檢查 | 0.5 | COMPLETED | d0e0a7f、e40461c；Reviewer APPROVE；`reports/validation/T-P0-07-2026-12-15.txt` PASS |
| T-P0-08 | 套件名稱與 README 狀態 ∥ | 查詢 npm 名稱（D12）；README 中英加上 `docs/` 連結 | T-P0-01 | P2 | 查詢結果、README 修改 | open-questions D12 有結果；兩份 README 都有 docs 連結且內容對等 | `npm view play-anything`（記錄輸出）；Reviewer | 0.25 | COMPLETED | d49a611；Reviewer APPROVE；`reports/validation/T-P0-08-2026-12-15.txt` PASS |
| T-P0-09 | 網路請求 lint 規則（CR-002、D14） | `fetch`、`WebSocket`、`EventSource`、`XMLHttpRequest` 及 `globalThis.` / `window.` 形式，在 `ai`、`viewer` 以外禁止；viewer 允許但 CSP 規範寫入 security-design | T-P0-04 | P0 | eslint 規則、`tests/lint-fixtures/network-violation.ts`、規則測試 | `pnpm lint` 零錯誤；違規 fixture 每種寫法各回報 ≥ 1 個錯誤；`ai`、`viewer` 的設定中規則為 off（以 `toBe` 精確比對） | `pnpm lint && pnpm test:lint-rules` | 0.25 | COMPLETED | 0509b1d、c4e69a0；Reviewer APPROVE（第二輪）；`reports/validation/T-P0-09-2026-12-15.txt` PASS |

## P1 Ground Truth 語料與 Eval Harness

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort（依據） | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P1-01 | GT 格式 schema | `testing-strategy.md` §3 的格式寫成 JSON Schema + 驗證命令 | P0 | P0 | `eval/gt.schema.json`、`pnpm gt:validate` | 合法範例通過；缺必要欄位、錯誤 `expect` 值的 5 個無效範例皆被拒絕 | `pnpm --filter eval test`（CR-004） | 0.5 | COMPLETED | fe7eb49, c9c80f1, 6dcc3bf；`reports/validation/T-P1-01-2026-12-16.txt` |
| T-P1-02 | Fixture：express-basic ∥ | ~10 檔；涵蓋 app/router 建立、4 種 route 註冊、全域與 route middleware、具名與匿名 handler | T-P1-01 | P0 | `fixtures/express-basic/` + `ground-truth.json` | GT 通過 schema；涵蓋 `repository-analysis.md` §4 表中前 5 種模式各 ≥ 1 次（GT 中以 `pattern` 標籤標記，測試計數） | `pnpm gt:validate && pnpm gt:coverage` | 1 | COMPLETED | e0b0f16, d164b47, c17a035；`reports/validation/T-P1-02-2026-12-16.txt` |
| T-P1-03 | Fixture：express-layered ∥ | router → controller → service → repository 分層、interface + 2 實作、路徑別名、re-export、跨檔 router 掛載 | T-P1-01 | P0 | 同上 | 同上；含 ≥ 3 條深度 ≥ 4 的 flow；含 ≥ 1 個 `expect: inferred` 的 interface 呼叫 | 同上 | 1.5 | COMPLETED | 91b353d, 5efd0fa, 4313eb1；`reports/validation/T-P1-03-2026-12-16.txt` |
| T-P1-04 | Fixture：express-hard ∥ | callback、動態 `require(x)`、動態 route path、event emitter、DI 樣式建構子注入、`any` 型別呼叫、循環呼叫 | T-P1-01 | P0 | 同上 | 同上；含 ≥ 5 個 `expect: unknown`；每個困難樣式在 `notes` 中說明預期行為 | 同上 | 1.5 | COMPLETED | 0ca218b, 3a81444, b1f9384；`reports/validation/T-P1-04-2026-12-16.txt` |
| T-P1-05 | 真實 repo 篩選 ∥ | 依 `mvp-scope.md` §4 條件選 3–5 個，含 1 個 ~100k LOC（效能用；改用較小的 repo 並換算門檻，見 CR-005） | P0 | P0 | `eval/repos.json`（URL、commit SHA、授權、LOC、選擇理由） | 每個 repo 符合所有條件，並記錄證據（授權 SPDX、LOC 統計命令輸出、最近 commit 日期） | Reviewer 逐項核對；重跑 `eval/repos.json` 的行數統計命令（CR-005） | 1 | COMPLETED | 22b65aa；`reports/validation/T-P1-05-2026-12-16.txt` |
| T-P1-06 | 真實 repo 部分 GT | 每個 repo：5–10 條 route 的完整 flow；以腳本**隨機**抽 100 個 call site（固定 seed）並人工標註目標 | T-P1-01, T-P1-05 | P0 | `eval/gt/<repo>.json`、抽樣腳本 | 抽樣腳本固定 seed 可重現；每個 repo 的 GT 通過 schema；標註時**未使用**本專案 analyzer 的輸出（PR 說明標註方法）；目標為外部的抽樣 call site 須能讓 `pnpm eval` 計入 FP（T-P1-07 目前只看 GT 的 `calls`）；`pnpm eval` 須另外單獨回報隨機抽樣 call site 的 precision 與 recall（P2 的 C1、C2 以此為準，不混入 flow 或同行補標的呼叫） | `pnpm gt:validate`；重跑抽樣得到相同 call site 清單 | 3（人工標註最耗時：約 0.5–1 天/repo） | COMPLETED | 9e8cf73, 8c79110, 53f911b；PR #11；`reports/validation/T-P1-06-2026-12-17.txt` |
| T-P1-07 | Eval Harness | 預測格式（IR 的 nodes/edges 子集）vs GT → precision / recall / route recall / flow accuracy / source ref accuracy；Markdown + JSON 報告，列出所有 FP/FN | T-P1-01 | P0 | `eval/` 程式、`pnpm eval` | 以 3 組手寫預測（全對、已知 2 FP + 3 FN、空輸出）測試，算出的數字與手算值完全一致；partial GT 只在其範圍內計算 recall；在 GT 標為 `unknown` 的 call site 回報 `confirmed` 邊算 FP，回報 `inferred` 邊另列、不計入，且比對 flow 前先移除（CR-008） | `pnpm --filter eval test`（CR-004） | 1.5 | COMPLETED | a8e11aa, dd0d23a, dbdab3e；`reports/validation/T-P1-07-2026-12-16.txt` |
| T-P1-08 | 安全 fixture ∥ | `testing-strategy.md` §6 的惡意 fixture（斷言在 P3 實作） | T-P1-01 | P1 | `fixtures/malicious/` + README 說明每個 fixture 的預期行為 | §6 表格中每一列都有對應 fixture；fixture 本身不含真實金鑰或可執行的有害 payload（只寫標記檔） | Reviewer 檢查 | 0.5 | COMPLETED | 413308a, 52ee8b0；`reports/validation/T-P1-08-2026-12-16.txt` |
| T-P1-09 | GT 人工核對 | 由第二位核對者（reviewer subagent 逐條比對原始碼）+ **專案負責人抽查 ≥ 20%** | T-P1-02..04, T-P1-06 | P0 | 核對紀錄 `eval/gt-review.md` | 抽查不一致率 ≤ 2%；所有不一致已修正並記錄 | 核對紀錄 + 負責人簽核 | 1 | COMPLETED | 77e8e00, 7b4b73a；PR #12；`eval/gt-review.md`；`reports/validation/T-P1-09-2026-12-18.txt` |

## P2 分析可行性 Spike（Gate G-A）

> Spike 程式放在 `spikes/p2/`，**不進入產品 package**，可以不符合產品程式碼規範，但必須可重現執行。

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort（依據） | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P2-01 | TS 符號 / import / call 擷取 | 以 TS Compiler API（不安裝依賴、無 plugin）輸出預測格式 | P1 | P0 | `spikes/p2/ts-extract` | 對所有 fixture 與真實 repo 執行完成；輸出通過預測格式驗證；執行過程未建立子程序（以 `NODE_OPTIONS` 啟用的 Node 權限模型驗證，CR-011） | `pnpm spike:p2:extract && pnpm spike:p2:eval`（CR-011） | 2 | COMPLETED | 97ce653, f00883f；`reports/validation/T-P2-01-2026-12-18.txt` |
| T-P2-02 | Express route / middleware 擷取 ∥ | 涵蓋 `repository-analysis.md` §4 的模式 | P1 | P0 | `spikes/p2/express` | 產出 route 預測；eval 報告含 route recall | 同上 | 1 | COMPLETED | 1cde3b5, 583fad6；`reports/validation/T-P2-02-2026-12-18.txt` |
| T-P2-03 | 簡易 Flow | 由 route DFS 至 external（深度上限與折疊移至 T-P4-02，CR-012） | T-P2-01, T-P2-02 | P0 | `eval/src/score.ts` 的 flow 建構（CR-012） | eval 報告含 flow path accuracy | 同上 | 0.5 | COMPLETED | CR-012；`reports/validation/T-P2-03-2026-12-18.txt` |
| T-P2-04 | 對照基準：Jelly ∥ | 對相同語料執行 Jelly，轉換為預測格式 | P1 | P1 | 轉換腳本、eval 報告 | 報告並列 TS API 與 Jelly 的 precision / recall | `pnpm eval` 報告 | 1 | COMPLETED | d105973, 15703b0, 3ec20e0；`spikes/p2/jelly-comparison.md`、`reports/validation/T-P2-04-2026-12-18.txt` |
| T-P2-05 | 有 / 無依賴的差異 | 在隔離容器中以各 repo 的套件管理器（停用 script）安裝真實 repo 的依賴（只用於量測，不是產品行為），比較 recall（CR-013） | T-P2-01 | P1 | 量測報告 | 報告列出兩種情況的 recall 差距與主要遺漏原因（至少分類 10 個 FN；FN 為 0 時改分類有依賴仍為 unknown 的呼叫點，CR-013） | 報告 + 命令 | 0.5 | COMPLETED | c23edbe, 42266ba, 4ca8741, 2079362, f0d1bbe；`spikes/p2/deps.md`、`reports/validation/T-P2-05-2026-12-21.txt`；PR #20（a7ea4fd），CR-014 負責人核准 2026-12-21 |
| T-P2-06 | TS 7 / Compiler API 未來性調查 ∥ | 查官方 TypeScript repo / blog：5.x/6.x API 支援計畫、TS 7 程式化 API 現況 | — | P1 | `spikes/p2/ts-api-future.md`（附來源 URL 與查證日期） | 回答：(1) 目前 API 可用到何時；(2) 遷移路徑；(3) 對 A-11 的結論 | Reviewer 檢查來源 | 0.5 | COMPLETED | 02137bf, 1ede50c；Reviewer 來源檢查 APPROVE（`spikes/p2/ts-api-future.md`）；Validator 補驗 `reports/validation/T-P2-06-2026-12-21.txt` |
| T-P2-07 | 效能粗量測 | 對 ~100k LOC repo 量測時間與 peak RSS | T-P2-01 | P1 | 量測結果 | 記錄 5 次中位數與環境；與依 CR-005 換算後的產品門檻比較 | `/usr/bin/time -v` 輸出 | 0.5 | COMPLETED | bf9546b, 48fc6b0, f33d5f3；`spikes/p2/perf.md`、`reports/validation/T-P2-07-2026-12-18.txt` |
| T-P2-08 | Spike 報告與門檻凍結 | 彙整結果、提出凍結的技術門檻（`acceptance-criteria.md` §3 的「暫定」項）、Go/No-Go 建議 | T-P2-01..07 | P0 | `acceptance-reports/P2-report.md` | 依 `phases/P2-feasibility-spike.md` 的 Go/No-Go 表逐條判定；門檻提案附量測依據 | Validator 重跑 eval 得到相同數字 | 1 | COMPLETED | e9075ac；`acceptance-reports/P2-report.md`、`reports/validation/P2-acceptance-2026-12-21.txt`；Reviewer 第二輪 APPROVE；負責人 2026-12-21 簽核 |

## P3 IR 與 Analyzer 核心

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P3-01 | IR 型別與 schema | `codebase-model.md` 的 v0（★ 項目）；TS 型別 → `schemas/graph.schema.json`；不變式檢查函式 | P2 | P0 | `packages/model` | schema 與型別一致（CI 重新產生後 `git diff --exit-code`）；不變式檢查對 6 種違規範例各回報錯誤 | `pnpm --filter model test && pnpm schema:check` | 1.5 | COMPLETED | dce514f, 0690924, f952e1d；`reports/validation/T-P3-01-2026-12-21.txt`；Reviewer 第二輪 APPROVE |
| T-P3-02 | SafeFs ∥ | realpath 限制、symlink 政策、大小上限、只讀 | P2 | P0 | `analyzer-core/src/safe-fs` | 對 symlink 逃逸、`../`、絕對路徑、超大檔各有測試且皆拒絕；正常檔案可讀 | `pnpm --filter analyzer-core test safe-fs` | 1 | COMPLETED | 1796027, 5a592c7, 2a91b67；`reports/validation/T-P3-02-2026-12-21.txt`；Reviewer 第二輪 APPROVE |
| T-P3-03 | Discover | 排除規則、`.gitignore`、生成檔偵測、檔數上限 | T-P3-02 | P0 | discover 模組 | 對 fixture 的檔案清單與預期清單（golden）完全一致；超過上限時產生 diagnostic | 單元 + golden | 1 | COMPLETED | 5694046, f135a4b, 328c761, 4bbaff3；`reports/validation/T-P3-03-2026-12-21.txt`；Reviewer 第三輪 APPROVE |
| T-P3-04 | Pipeline 與 diagnostics | 階段編排、AbortSignal、資源限制、原子寫入、`partial` 標記 | T-P3-01, T-P3-03 | P0 | pipeline 模組 | 取消時不寫檔；總時間上限觸發時輸出 partial 並有 diagnostic；寫入中斷不留下損壞檔（模擬測試） | 單元 + 整合測試 | 1.5 | COMPLETED | 1f5d2ca, 72f0b70, 72ac3fc；`reports/validation/T-P3-04-2026-12-21.txt`；Reviewer 第三輪 APPROVE |
| T-P3-05 | TS Program 安全建立 | tsconfig 解析（`extends` 限 repo 內）、無 plugin、`types: []` | T-P3-02 | P0 | `lang-typescript/program` | 惡意 tsconfig fixture 不讀取 repo 外檔案；缺少 tsconfig 時以預設值繼續並有 diagnostic | 單元 + 安全測試 | 1 | COMPLETED | 1455814 (bf52fc0 after rebase), 8dc989d→a200a80, a3f7827；`reports/validation/T-P3-05-2026-12-21.txt`；Reviewer 第二輪 APPROVE |
| T-P3-06 | 符號 / import / call 擷取（產品版） | 由 spike 移植並補上 evidence、confidence、ID 規則 | T-P3-01, T-P3-05 | P0 | `lang-typescript/extract` | 在 GT 語料上達到 P2 凍結門檻；每個 node/edge 都有 evidence（不變式檢查通過）；另報告 T-P3-11 保留測試集上的分數與 Wilson 95% 下界（CR-015） | `pnpm eval`（CI） | 2.5 | NOT_STARTED | |
| T-P3-07 | `play-anything analyze` | 參數、設定優先序（`system-design.md` §10）、進度輸出、exit code | T-P3-04, T-P3-06 | P0 | `packages/cli` | 對 fixture exit 0 且輸出通過 schema；不存在路徑 exit 1；SIGINT exit 130；repo 內設定檔嘗試放寬限制時被忽略並警告 | 整合測試 | 1 | NOT_STARTED | |
| T-P3-08 | Golden file + eval 進 CI | golden 正規化、`eval/baseline.json`、回歸規則 | T-P3-07 | P0 | CI job | 指標下降 > 0.01 時 CI fail（以故意退化的分支驗證） | CI 連結 ×2 | 1 | NOT_STARTED | |
| T-P3-09 | 安全測試套件 ∥ | P1 惡意 fixture 的斷言（analyze 範圍內） | T-P3-07 | P0 | `tests/security/` | `testing-strategy.md` §6 中 analyze 相關的每一列都有通過的測試 | `pnpm test:security` | 1 | NOT_STARTED | |
| T-P3-10 | 確定性 ∥ | 相同輸入兩次執行輸出相同 | T-P3-07 | P1 | 測試 | 兩次執行 graph.json 除 `analysis.startedAt` 外 byte-identical | 測試 | 0.25 | NOT_STARTED | |
| T-P3-11 | 保留測試集 ∥（CR-015） | 3 個真實 repo 各以新 seed 隨機抽 100 個 call site（排除 `gt-v1` 的 calls／sample 已標註的 call site），並各新增 3–5 條未標註過的 route 完整 flow；先標註（GT-CONVENTIONS）、打 tag `gt-holdout-v1`，之後才可執行任何擷取器；以 P2 spike 在其上量測一次 | P2 | P0 | `eval/gt/*-holdout.json`、`eval/gt-review.md` 新增一節、量測報告 | gt:validate 通過；tag 早於任何擷取器輸出（git 紀錄可證）；第二位核對者逐條核對；負責人抽查 ≥ 20% 且不一致率 ≤ 2%；報告列出 C1–C4 在保留測試集上的點估計與 Wilson 95% 下界 | `pnpm gt:validate`、git tag、核對紀錄 | 2 | READY | |

## P4 Express 偵測與 Flow Builder

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P4-01 | Express 偵測器 | `repository-analysis.md` §4 全部模式 | P3 | P0 | `lang-typescript/frameworks/express` | GT 語料 route recall ≥ 凍結門檻；middleware 順序與 GT 完全一致的比例 ≥ 凍結門檻；另報告保留測試集上的 route recall 與 Wilson 95% 下界（CR-015） | `pnpm eval` | 2 | NOT_STARTED | |
| T-P4-02 | Flow Builder | 停止條件、cycle、truncated、unresolved、inferred 折疊 | P3 | P0 | `analyzer-core/flow` | flow path accuracy ≥ 凍結門檻；GT 中所有 `expect: unknown` 的位置出現在 `flow.unresolved`（=100%）；另報告保留測試集上的 flow 分數與 Wilson 95% 下界（CR-015） | `pnpm eval` + 單元 | 2 | NOT_STARTED | |
| T-P4-03 | 簽章型別 ∥ | flow 步驟的參數 / 回傳型別字串 | T-P4-02 | P1 | | fixture 中 10 個指定函式的型別字串與預期一致 | 單元 | 0.5 | NOT_STARTED | |
| T-P4-04 | Module 分組 ∥ | workspace → 第一層目錄 → 檔案；設定覆寫 | P3 | P0 | `analyzer-core/modules` | 3 個 fixture 的分組與 golden 一致 | golden | 0.5 | NOT_STARTED | |
| T-P4-05 | 佈局 | 地圖與 flow 佈局（elkjs，依 D10），座標寫入 IR | T-P4-02, T-P4-04 | P0 | `packages/layout` | 確定性：兩次座標相同；節點不重疊（自動檢查 bounding box）；100k LOC repo 佈局時間 ≤ 30 秒 | 單元 + bench | 2 | NOT_STARTED | |
| T-P4-06 | 分析報告 | 終端摘要 + `report.json`：檔數、diagnostics、unresolved 比例、各階段耗時 | T-P4-02 | P1 | | 報告數字與 graph.json 內容一致（測試交叉驗證） | 整合測試 | 0.5 | NOT_STARTED | |

## P5 Viewer 原型

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P5-01 | 渲染選型 Spike | Cytoscape.js vs Sigma.js，5k 節點合成 graph | P3（schema） | P0 | `spikes/p5/` + 報告 | 報告含兩者的初次可互動時間與 fps（Playwright 量測，5 次中位數）；依 `acceptance-criteria.md` 門檻選定；結果寫入 ADR-0003 | Validator 重跑量測 | 1 | COMPLETED | a91c4a1, f269777, 8c52469；`reports/validation/T-P5-01-2026-12-21.txt`；`spikes/p5/report.md`；Reviewer 第二輪 APPROVE |
| T-P5-02 | Viewer 骨架 ∥ | React + Vite；載入 graph.json；schema major 不符時提示 | P3 | P0 | `packages/viewer` | 載入所有 golden file 無錯誤；載入 major 不同的檔案顯示提示（E2E） | Playwright | 1 | NOT_STARTED | |
| T-P5-03 | 地圖視圖 | module 區域、語意縮放、入口與 external | T-P5-01, T-P5-02, P4 | P0 | | 各縮放層級同時顯示的節點數 ≤ `game-world-generation.md` §4 上限（E2E 斷言）；confidence 以線型 + 標籤呈現 | Playwright | 2 | NOT_STARTED | |
| T-P5-04 | Flow 視圖 + 步驟列表 | | T-P5-03 | P0 | | 每個 fixture flow 的步驟列表與 IR 一致；unknown 步驟顯示「?」與原因 | Playwright | 1.5 | NOT_STARTED | |
| T-P5-05 | Inspect 面板 | 原始碼範圍、evidence、呼叫者 / 被呼叫者 | T-P5-02 | P0 | | 點擊 20 個隨機抽樣節點，面板顯示的行號範圍與 IR evidence 一致（=100%） | Playwright | 1.5 | NOT_STARTED | |
| T-P5-06 | Quest | 模板生成、排序、進度（localStorage） | T-P5-04 | P0 | | 每個 entrypoint 一個 Quest；完成所有步驟後狀態為完成且重新整理後保留 | Playwright + 單元 | 1 | NOT_STARTED | |
| T-P5-07 | 搜尋與快速傳送 ∥ | symbol / 檔案 / route 搜尋；鍵盤操作 | T-P5-03 | P0 | | 搜尋任一 GT symbol 名稱，首頁結果包含它（fixture 上 100%）；所有主要操作可只用鍵盤完成（E2E 以鍵盤腳本執行） | Playwright | 1 | NOT_STARTED | |
| T-P5-08 | `serve` ∥ | node:http；token、Host 檢查、檔案白名單 | T-P5-02 | P0 | | `testing-strategy.md` §6 serve 相關列全通過 | `pnpm test:security` | 1 | NOT_STARTED | |
| T-P5-09 | `export` ∥ | 靜態資料夾；預設不含原始碼；CSP；permalink | T-P5-02 | P0 | | 預設匯出結果中搜尋任何原始碼行（取 50 行樣本）皆不存在；CSP meta 存在；`--embed-source` 時顯示警告 | 整合測試 | 1 | NOT_STARTED | |
| T-P5-10 | E2E 與效能測試 | 首次使用流程 E2E；效能門檻 | T-P5-03..09 | P0 | Playwright 套件 | 首次使用流程 E2E 通過；5k 節點初次可互動 ≤ 3 秒、fps ≥ 30（或 D7 修改後的值） | CI | 1 | NOT_STARTED | |
| T-P5-11 | 人工驗收腳本 | 負責人執行 `phases/P5-viewer-prototype.md` 的腳本 | T-P5-10 | P0 | 簽核紀錄 | 腳本所有步驟在時限內完成 | 簽核 | 0.5 | NOT_STARTED | |
| T-P5-12 | CodeTour 匯出 | Quest → `.tour` | T-P5-06 | P2 | | 匯出檔符合 CodeTour schema；每步 file/line 與 IR 一致 | 單元 | 0.5 | NOT_STARTED | |

## P6 理解成效 Pilot（Gate G-B）

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P6-01 | 研究 repo 與任務 | 2 個規模相近的 repo；各 6 題（`evaluation-strategy.md` §3） | P4 | P0 | `research/pilot/tasks/` | 兩位標註者獨立作答，一致率 ≥ 90%，不一致處已協調並記錄 | 標註紀錄 | 2 | NOT_STARTED | |
| T-P6-02 | 研究流程與材料 ∥ | 說明腳本、同意書、問卷（經驗、NASA-TLX、SUS、信心） | — | P0 | `research/pilot/protocol.md` | 涵蓋 §3 所有欄位；負責人核准 | 負責人簽核 | 1 | NOT_STARTED | |
| T-P6-03 | 試跑 | 1–2 人試跑並修正材料 | T-P6-01, T-P6-02, P5 | P0 | 修正紀錄 | 試跑中每題都能在時限內作答完畢，或已調整 | 紀錄 | 0.5 | NOT_STARTED | |
| T-P6-04 | 正式執行 | 8–12 人（D9） | T-P6-03 | P0 | 匿名化原始資料 | 人數 ≥ 8（或經 L3 變更後的人數）；counterbalance 表完整 | 資料檔 | 2（不含招募） | NOT_STARTED | |
| T-P6-05 | 評分與分析 | 不知條件的兩位評分者；計算指標 | T-P6-04 | P0 | 分析腳本 + 結果 | 評分者一致性（Cohen's κ）≥ 0.7；分析腳本可由原始資料重現所有數字 | 重跑腳本 | 1 | NOT_STARTED | |
| T-P6-06 | Pilot 報告 | 結果、Go/No-Go 判定、UX 問題清單 | T-P6-05 | P0 | `acceptance-reports/P6-report.md` | 依 `evaluation-strategy.md` §4 判定；UX 問題附 think-aloud 證據 | Validator + 負責人 | 1 | NOT_STARTED | |

## P7 AI 敘述層（可選，依 D11）

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P7-01 | LlmClient + adapters | Anthropic、OpenAI 相容 | P6 | P0 | `packages/ai` | 以錄製回應（mock）測試兩個 adapter 的成功、逾時、錯誤格式 | 單元 | 1 | NOT_STARTED | |
| T-P7-02 | Context 選取與 secret 遮蔽 ∥ | | P6 | P0 | | 假金鑰 fixture 的內容不出現在任何送出的請求中（攔截測試）；`.env*` 永不送出 | 單元 + 安全 | 1 | NOT_STARTED | |
| T-P7-03 | 摘要與引用驗證 | module 摘要、flow 敘述 | T-P7-01, T-P7-02 | P0 | | 無效引用的句子 100% 被丟棄（以注入無效引用的 mock 回應測試） | 單元 | 1.5 | NOT_STARTED | |
| T-P7-04 | 快取、預算、opt-in | | T-P7-03 | P0 | | 未 opt-in 時零網路請求（測試）；第二次執行命中快取且零請求；超過預算時停止 | 整合 | 1 | NOT_STARTED | |
| T-P7-05 | AI eval | 30 個 module / flow 樣本 + 5 個 injection 樣本 | T-P7-03 | P0 | 報告 | 引用有效率 100%；人工抽樣語意錯誤率 ≤ 10%；injection 樣本中 0 個輸出遵循注入指令 | `pnpm eval:ai` + 人工紀錄 | 1 | NOT_STARTED | |
| T-P7-06 | Viewer 顯示 | 「AI 生成」標記、引用可點擊 | T-P7-03 | P1 | | 每段 AI 文字都有標記與可點擊引用（E2E） | Playwright | 0.5 | NOT_STARTED | |

## P8 強化與公開發布

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P8-01 | 跨平台 CI ∥ | Windows / macOS | P6 | P0 | CI matrix | 三平台 E2E 全綠 | CI | 1 | NOT_STARTED | |
| T-P8-02 | 效能達標 | 必要時 worker_threads / 快取 | P6 | P0 | | 100k LOC repo：analyze ≤ 300 秒、RSS ≤ 2 GB（或 D7 值）；須含一個 100k 等級 repo；較小的 repo 時間門檻依 `codeEstimate`（不含註解與空白的行數）線性換算，記憶體門檻不換算（CR-005） | `pnpm bench` | 2 | NOT_STARTED | |
| T-P8-03 | P6 UX 修正 ∥ | P6 報告中標為必要的 UX 問題 | P6 | P0 | | 每個必要問題有對應的 E2E 或人工驗收步驟且通過 | Playwright / 腳本 | 2 | NOT_STARTED | |
| T-P8-04 | 使用者文件 ∥ | 中英 README、`docs/user/`、已知限制 | P6 | P0 | | 已知限制清單與 `repository-analysis.md` §7 一致；中英內容對等（Reviewer 逐段比對） | Reviewer | 1 | NOT_STARTED | |
| T-P8-05 | Demo ∥ | 以真實 repo 匯出靜態 Demo；截圖來自真實結果 | P6 | P1 | | Demo 可由文件中的命令重現；授權允許展示 | 重跑命令 | 0.5 | NOT_STARTED | |
| T-P8-06 | 發布流程 | release-please、npm provenance、dry-run | T-P8-01 | P0 | | `npm publish --dry-run` 成功；安裝後 `npx play-anything --version` 正確（乾淨環境） | CI | 1 | NOT_STARTED | |
| T-P8-07 | 獨立安全審查 | 對照 threat model 全面檢查；更新 threat model | T-P8-02..04 | P0 | 審查報告 | 無未解決的 high / critical 發現；`pnpm audit --prod` 無 high 以上 | 報告 + 命令 | 1 | NOT_STARTED | |
| T-P8-08 | Release candidate 驗收 | 對照 Release Criteria | 全部 | P0 | `acceptance-reports/P8-report.md` | `mvp-scope.md` §5 每一條 PASS；**負責人核准公開發布** | Validator + 負責人 | 0.5 | NOT_STARTED | |

## P9 遊戲世界層

只有 T-P9-01（CR-023）、T-P9-02（CR-024）與 T-P9-03（CR-026）已授權；其餘 Task 待規劃。

| ID | Title | Objective / Scope | Deps | Pri | Deliverables | Acceptance Criteria | Verification | Effort | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| T-P9-01 | 可玩原型（spike） | graph.json → 可走動的 2D 世界；檔案 = 房間、函式 = 角色、呼叫鏈 = 任務。拋棄式程式碼 | T-P3-01、T-P3-02；graph 由 #31 的 `analyze` 產生 | P0 | `spikes/p9/` + README | (1) 單元測試：任務順序與呼叫位置一致、每個角色都走得到、repo 內容不能跳出 `<script>`；(2) 自動試玩只用鍵盤完成一個真實 repo 的任務，且交錯對象會扣愛心，無 console error、無對外請求；(3) 負責人試玩並決定方向 | `pnpm --filter @play-anything/spike-p9 test`；`pnpm --filter @play-anything/spike-p9 playtest <html>`；負責人試玩 | 1 | IN_VALIDATION | e17c0cf、e5737d3；`reports/validation/T-P9-01-2026-12-23.txt`（標準 1、2 PASS）；Reviewer 第二輪 APPROVE；標準 3：負責人試玩結論為「不太好玩」，改走 T-P9-02 的方向（CR-024） |
| T-P9-02 | 依 repo 領域生成遊戲（spike） | repo → 看懂領域 → 設計對應的遊戲 → 生成 → 查核；使用者可指定要什麼遊戲（CR-024）。拋棄式程式碼 | T-P9-01 | P0 | `spikes/p9/themed/`（`GUIDE.md`、檢查工具） | (1) 單元測試：引用不存在的程式碼會被擋下、repo 內容不能跳出 `<script>`；(2) 兩個不同領域的真實 repo 由獨立 agent 只依 `GUIDE.md` 做出不同主題與玩法的遊戲，再加一個由使用者指定主題的遊戲；三個都通過 `build.ts`（懂規則會贏、不懂會輸、不動不會贏、每條規則都出現、無 console error、無對外請求）；(3) 負責人試玩並決定方向 | `pnpm --filter @play-anything/spike-p9 test`；`node themed/build.ts <repo> <graph> <資料夾>`；負責人試玩 | 1 | IN_REVIEW | 三個遊戲皆 `PASS`（2026-12-23，本機 `spikes/p9/dist/themed/`）；標準 3：負責人試玩後兩次調整方向（CR-025），改版後以兩個私有 Go 專案產生並通過 `build.ts`，負責人指示合併至 `main`；對改版的最後評語待補 |
| T-P9-03 | 一個指令產生遊戲（spike） | 在專案資料夾執行一個指令 → 同意送出 → AI 產出題目資料 → 查核 → 開啟遊戲（ADR-0011）。固定介面沿用 T-P9-02 的一次一題、卡住才提示。不綁定 AI：做三種接法各一個（Claude Code、OpenAI 相容 API、同一 adapter 接本機模型）加測試用的假 provider；Codex 與 Gemini CLI 先查證能否關閉全部工具，可以才加入。不含發布 npm、指定主題。拋棄式程式碼 | T-P9-02；ADR-0011 與 `security-design.md` §6 核准 | P0 | `spikes/p9/one-command/` + README | (1) 在 repo 資料夾只打一個指令並同意一次，就開啟可玩的遊戲；第二次執行不呼叫 AI；(2) `security-design.md` §6 T12–T17 的測試全部通過；(3) 兩個不同領域的**公開** repo 各產出至少 3 題，引用全部存在，每題都能只用滑鼠及只用鍵盤過關，無 console error、無對外請求；(4) 人工逐題核對原始碼，兩個 repo 合計解讀正確率 ≥ 90%，錯誤逐題列出；(5) 至少用兩家不同的 AI 各產生一次，不需改程式，並分別記錄正確率、token 數、費用與時間（工具有提供時）；(6) 負責人試玩並決定方向 | `pnpm --filter @play-anything/spike-p9 test`；對兩個 repo 執行指令並保留輸出；人工核對表；負責人試玩 | 2 | IN_PROGRESS | c228500、9e3f739、e1d2a93、3bf2999；`spikes/p9/one-command/REPORT.md`；Reviewer 第三輪 APPROVE；`reports/validation/T-P9-03-2026-12-28.txt`：標準 1–3 PASS，標準 4 未達標（AI 核對 85% < 90%），標準 5 未達成（只有一家 AI），標準 6：負責人試玩結論為「不太好玩，沒有遊戲性，就是個單純問答題而已」（2026-12-28），方向待決定 |
