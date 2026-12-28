# 專案進度

> SSOT：目前階段、Phase 狀態、授權狀態、阻塞、下一個 Task、交接紀錄。Task 狀態以 `backlog.md` 為準，本文件不重複列出。
> 負責角色：PM。更新時機：每個 Session 結束、每個 Task 狀態改變、每個 Phase Gate。
> **以 Git commit、CI 結果與驗收報告為準**；本文件與它們不一致時，以它們為準並修正本文件。

最後更新：2026-12-28

## 1. 授權狀態

| 範圍 | 狀態 | 授權者 / 日期 |
|---|---|---|
| 前期研究與規劃 | 完成，負責人已確認 D1–D6、D8 | 負責人 / 2026-12-15 |
| P0–P2 開發 | **已授權**（D8） | 負責人 / 2026-12-15 |
| P3–P5 開發 | **已授權**（P2 Gate G-A 簽核後） | 負責人 / 2026-12-21 |
| P9 可玩原型（只有 T-P9-01、T-P9-02，CR-023–CR-025） | **已授權** | 負責人 / 2026-12-23 |
| P9 一個指令產生遊戲（只有 T-P9-03，CR-026） | **已授權** | 負責人 / 2026-12-28 |
| P6 以後（其餘） | 未授權 | — |

## 2. 目前階段

**P0–P2 完成（Gate G-A 通過，M1）；P3 開始。**

## 3. Phase 狀態

| Phase | 狀態 | 驗收報告 | 備註 |
|---|---|---|---|
| P0 | COMPLETED | `acceptance-reports/P0-report.md`（PASS，負責人 2026-12-15 簽核） | |
| P1 | COMPLETED | `acceptance-reports/P1-report.md`（PASS，負責人 2026-12-18 簽核） | GT 分工：合成 fixture 由 Claude 標註；真實 repo 以隨機抽樣標註；負責人抽查 ≥ 20% |
| P2 | COMPLETED | `acceptance-reports/P2-report.md`（PASS（樣本內），負責人 2026-12-21 簽核） | Gate G-A；門檻已凍結（`acceptance-criteria.md` §3） |
| P3 | IN_PROGRESS | — | 先做 T-P3-11 保留測試集（CR-015） |
| P4 | NOT_STARTED | — | |
| P5 | NOT_STARTED | — | |
| P6 | NOT_STARTED | — | Gate G-B |
| P7 | NOT_STARTED | — | 可選（D11） |
| P8 | NOT_STARTED | — | |
| P9 | NOT_STARTED | — | 遊戲世界層（D3，v0.2）；規格於 P8 結束時撰寫 |

## 4. 阻塞事項

| ID | 阻塞 | 影響 | 負責人 | 解除條件 |
|---|---|---|---|---|
| B-01 | T-P9-03 缺第二家 AI（API 金鑰或本機模型） | T-P9-03 標準 5 | 負責人 | 提供其中一種 |
| B-02 | CR-028 待核准（lint 例外、開啟瀏覽器） | T-P9-03 的 PR 合併 | 負責人 | 核准 CR-028 |

## 5. 已知問題 / 技術債

- `pnpm gt:validate` 不比對 GT 行號與原始碼是否相符；目前由 Reviewer 核對（CR-003 只允許讀 GT 檔）。
- `.claude/agents/`（reviewer、validator）被負責人的全域 gitignore 排除，依負責人決定不納入版本控制；其他 clone 需自行建立，定義內容見 `docs/development/quality-gates.md` §4。
- `CONTRIBUTING` 尚缺開發環境設定與新增 analyzer 的說明（development-standards §10），待 T-P0-03 與 analyzer 工作完成後補上。
- `CODE_OF_CONDUCT` 的回報聯絡方式為待辦佔位符；正式公開（P8）前須由負責人決定。
- `SECURITY` 指向 GitHub private vulnerability reporting（Reviewer 於 2026-12-15 確認已開啟）。
- Issue 範本使用的 label `analysis`、`analyzer` 尚未在 GitHub 建立（未建立時 GitHub 會略過）；負責人可自行建立。
- 每個 package 的 `tsconfig.json` 涵蓋測試檔（lint / `pnpm typecheck` 用），`tsconfig.build.json` 排除測試檔（build 用）；T-P0-06 的 CI 須執行 `pnpm typecheck`。
- 依賴規則的 npm 網路／檔案系統套件是 denylist，無法完整（如 `cross-fetch`、`isomorphic-ws` 不在清單）；packages 有 runtime 依賴後改為逐 package 的 allowlist。全域 `fetch` 由 T-P0-09 處理（3b9fb4c 的 commit 訊息說已由 557e5cb 涵蓋，該規則後來移除，以 CR-002 / T-P0-09 為準）。
- `exports` 的 `source` 條件指向 `src/`，不在 `files: ["dist"]` 內；packages 目前皆為 private，P8 發布前需重新檢查。
- CODEOWNERS 需開啟 branch protection 的「Require review from Code Owners」才生效；單一維護者自己的 PR 需管理員略過。
- 真實 repo 的隨機抽樣中，目標在 repo 內的只有 70 點（ClickStack 15、verdaccio 32、Actual 23）；recall 約 0.80 時誤差約 ±9 個百分點。T-P2-08 判定 C1 / C2 時須三個 repo 合併計算並附信賴區間，必要時加抽。

- IR v0（T-P3-01）：沒有任何 evidence 類型能支撐 `confidence: unknown`，所以 node 與 edge 不會是 unknown；無法解析的呼叫一律寫入 `diagnostics`（`code: unresolved-call`、`reason`）與 `flow.unresolved`。T-P3-06 不得輸出 unknown 的 calls edge。`codebase-model.md` §4 的「generated 只能附在 node 描述欄位」在 v0 等於不允許 LLM 證據（v0 沒有描述欄位）。
- T-P2-01 的分數是**樣本內**：擷取器以同一份語料調校，GT 慣例也隨這些 repo 演進（CR-009），沒有保留測試集。T-P2-08 須如此標示，並附 n 與 95% 下界（Wilson）：隨機抽樣 recall 合併 n=75、下界約 0.95，各 repo 約 0.80–0.89；confirmed precision 合併 n=482、下界約 0.99。只有標註行上的 edge 被計分（clickstack 約 3%）。擷取器不輸出 `unknown`，C2「遺漏以 unknown 呈現」尚無法驗證。凍結門檻前建議以新 seed 抽樣、先標註再執行，作為保留測試集（需 L2，負責人決定）。
- T-P2-01 spike 的已知遺漏（P3 移植時處理）：`const g = load; g()` 不產生 edge；回傳非 middleware 函式字面值的工廠不產生 edge；`ts.extensionFromPath` 不在 TS 公開型別內，T-P3-06 不可沿用。
- T-P2-02 route 偵測同為樣本內（GT route 共 35 條）；partial GT 不計 route precision，預測總數與字面註冊數的對照（clickstack 125/≈127、verdaccio 53/≈59、actual 68/≈56）不可當作 precision 證據。已知限制（T-P4-01 處理）：class 欄位上的 app（`this.app = express()`）不追蹤，整個 server 產生 0 條 route；無法追蹤的 router 靜默略過，未產生 diagnostic（§4 要求）；`next('router')` 只認無條件呼叫；dry run 成本為 O(creator 數 × 程式規模)，T-P2-07 效能量測須含此段。verdaccio 2 條 web flow 缺 `Auth.webUIJWTmiddleware`，因 `auth` 參數無型別（any）且不追蹤 class 實例值。
- typecheck 經 `customConditions: ["source"]` 直接讀其他 workspace package 的 `src`；vitest 沒有設定該條件，執行期 import 其他 package 時會載入 `dist`（需先 build，CI 已先 build）。第一個跨 package 的執行期 import 出現時，加共用 vitest 設定 `resolve.conditions`。
- Discover（T-P3-03）只讀取程式碼檔；其他檔案的大小上限在後續階段經 SafeFs 讀取時才檢查。
- Pipeline（T-P3-04）：分析階段多為同步，SIGINT handler 在同步階段執行中無法執行；T-P3-07 的 handler 須設旗標，由 `ctx.checkpoint()` 讀取（或改由 checkpoint 檢查），Ctrl-C 才會在下一個 checkpoint 生效。`writeFileAtomic` 的輸出路徑必須來自使用者（T-P3-07 審查須確認）。
- `writeFileAtomic`：被強制終止的執行會留下 `.<檔名>.<pid>.<hex>.tmp`，不會阻擋之後的寫入，但沒有清理；T-P3-07 可在寫入前清除同目錄中舊的暫存檔（只刪符合此格式且非本程序者）。

- 分析器（#29 的 `extract`）把同一檔案中同名的巢狀函式併成一個 ID（例：`spikes/p2/express/routes.ts` 的兩個 `walk`），位置與呼叫會對不上；T-P9-01 審查發現，待另開 Task。

## 6. 下一個 Task

**P9 原型**：T-P9-03 等負責人試玩；正確率 85% 未達 90%，試玩後決定是否加入第二次查核（見 `spikes/p9/one-command/REPORT.md`）。

**P3**：T-P3-11（等負責人抽查 `eval/gt-holdout-review.md` §3，之後打 tag `gt-holdout-v1` 並量測）∥ T-P3-06（擷取，移植 spike）→ T-P3-07（CLI）。

## 7. 交接紀錄（新的在上，每筆 ≤ 5 行）

| 日期 | Session / Agent | 內容 | Commit |
|---|---|---|---|
| 2026-12-28 | P9 Session | T-P9-03 原型可用：一個指令約 100 秒、US$0.5–0.6 產生 5 題，滑鼠與鍵盤試玩皆 PASS。Reviewer 第三輪 APPROVE（3bf2999 在其後）；Validator：標準 1–3 PASS，標準 4 未達標（85%），標準 5、6 待負責人。Codex、Gemini CLI 不符合 T17，不支援 | 3bf2999 |
| 2026-12-28 | P9 Session | 負責人核准 CR-026（ADR-0011、安全設計 §6、T-P9-03）；T-P9-03 開始，分支 `feat/t-p9-03-one-command` 疊在 PR #35 上 | 見本 commit |
| 2026-12-24 | P9 Session | 起草 CR-026：負責人選擇「一個指令、背後呼叫 AI」；ADR-0011、安全設計 §6、T-P9-03 皆待核准。兩款私有遊戲（本機）修正 Esc 卡死等問題，提示改為卡住才出現，`build.ts` PASS；`GUIDE.md` 未改 | 未 commit |
| 2026-12-23 | P9 Session | T-P9-02 改版（CR-025）：內容必須是 repo 的邏輯、一次一個問題；以兩個私有 Go 專案產生並通過 `build.ts` 與只點發亮處的操作測試（產物不納入版本控制）。負責人指示將 P9 spike 合併至 `main` | 見本 PR |
| 2026-12-23 | P9 Session | T-P9-02 IN_REVIEW（CR-024）：負責人要求依 repo 領域生成遊戲。`spikes/p9/themed` 的指南 + 檢查工具；三個獨立 agent 做出倉庫（堆高機對帳）、醫院（醫師調度）、使用者指定的太空射擊，都通過 `build.ts`。遊戲含第三方原始碼片段，不納入版本控制 | 見分支 `feat/p9-themed-games` |
| 2026-12-23 | P9 Session | T-P9-01 IN_VALIDATION（CR-023）：可玩原型 `spikes/p9`，檔案 = 房間、函式 = 角色、呼叫鏈 = 任務；3 個 repo 自動試玩通過。Reviewer 兩輪（第一輪 major：同一行多個呼叫會誤扣心）APPROVE，Validator 標準 1、2 PASS；標準 3 待負責人試玩 | e5737d3 |
| 2026-12-21 | P5 Session | T-P5-01 COMPLETED：5k 節點合成 graph，原生 Windows Chrome（Intel 內顯）下 Cytoscape.js canvas 2.7 秒／45.7 fps、Sigma.js 2.0 秒／60 fps，兩者都達標，依 ADR-0003 維持 Cytoscape.js；WSL2 經 Mesa D3D12 的 GPU 路徑會讓 canvas 2D 慢到 11 fps，不作判定依據（第一版報告曾因此誤選 Sigma.js，審查後更正）。風險：可互動時間接近 3 秒，T-P5-10 重量。 |
| 2026-12-21 | P3 Session | T-P3-04 COMPLETED：`runPipeline`（依序執行；取消時 reject 不寫檔；以時鐘判定總時間上限，各階段呼叫 `ctx.checkpoint()`，逾時回傳最後完成的狀態並標 partial + diagnostic）；`writeFileAtomic`（隨機暫存檔名 + `O_EXCL` + fsync + rename）。Reviewer 三輪（第一輪 blocker：計時器在同步階段永不觸發）APPROVE，Validator PASS（SIGKILL 測試）。屬安全邊界，PR 待負責人同意 | 72ac3fc |
| 2026-12-21 | P3 Session | T-P3-05 COMPLETED：TS Program 經虛擬根目錄 `/__repo__` 建立，repo 與 TypeScript lib 都只經 SafeFs 讀取（不使用 `ts.sys`）；extends／paths／include／baseUrl／rootDirs 指向外部時拒絕並寫 diagnostic；import 不能載入 Discover 排除的檔案；plugins／types 關閉。Reviewer 兩輪（第一輪 3 major）APPROVE，Validator 以權限模型與 fs 追蹤確認 0 次外部讀取。屬安全邊界，PR 待負責人同意 | a3f7827 |
| 2026-12-21 | P3 Session | T-P3-03 COMPLETED：Discover（巢狀 `.gitignore`、固定排除、`.gitattributes` linguist-generated 以線性 wildmatch 比對並對照 `git check-attr`、生成檔偵測、symlink 不跟隨、檔數上限）。Reviewer 三輪（第二輪抓到惡意 pattern 造成例外與指數回溯）APPROVE，Validator PASS。PR #23、#24 已合併；硬連結拒絕（CR-016）PR #25 待負責人同意 | 4bbaff3 |
| 2026-12-21 | P3 Session | T-P3-01 COMPLETED：IR v0 型別為 `schemas/graph.schema.json` 的來源（`schema:check` 進 CI）；不變式 20 種；Reviewer 兩輪（第一輪 4 major：LLM edge、contains、partial、字串上限）APPROVE，Validator PASS。PR 涉及 `schemas/`，待負責人同意合併 | f952e1d |
| 2026-12-21 | P2 Session | 負責人簽核 P2 報告（Gate G-A、M1），同意 CR-014、門檻照初始值凍結、建立保留測試集（CR-015）、確認 analyze ≤ 300 秒／RSS ≤ 2 GB、D10 接受 elkjs，授權 P3–P5（Session 回覆轉錄）；PR #20 已合併 | a7ea4fd |
| 2026-12-21 | P2 Session | T-P2-05 COMPLETED（PR #20）：Docker 重裝依賴（lockfile 逐項驗證）、分析斷網；recall 差距 0，unknown 候選 6.5–9.5 倍；CR-014（L3，spike 直接讀 node_modules）待負責人。T-P2-06 補 Validator PASS。T-P2-08 COMPLETED：P2 報告 PASS（樣本內），C3／C4 小樣本下界偏低，建議保留測試集；Reviewer 兩輪 APPROVE、Validator PASS | e9075ac |
| 2026-12-18 | P2 Session | T-P2-04 COMPLETED：Jelly 0.13.0（Docker、靜態、斷網）同語意對照；三 repo 合併 Jelly confirmed precision 0.960、call recall 0.726、抽樣 recall 0.747（TS spike 皆 1.000，樣本內）；verdaccio 差距來自 workspace 套件指向未 build 的 `build/`；Reviewer 第一輪指出轉換低估 Jelly，已修，第二輪 APPROVE；Validator PASS | 3ec20e0 |
| 2026-12-18 | P2 Session | T-P2-07 COMPLETED：clickstack-api 擷取中位數 2.21 s、peak RSS 468 MiB（門檻 134 s／2 GB）；本機非參考機器，結論依約 60 倍餘裕；未含 Flow Builder／layout／viewer；Reviewer APPROVE（第二輪），Validator PASS | f33d5f3 |
| 2026-12-18 | P2 Session | T-P2-06 COMPLETED：6.0 API 仍可用、無官方終止日；7.1（npm 7.1.2）新 API 非 drop-in，預設 spawn Go 執行檔，與 C5／CR-011 衝突（遷移須 L3 或待 WebAssembly 版）；A-11「部分成立」，狀態於 T-P2-08 更新 | 1ede50c |
| 2026-12-18 | P2 Session | T-P2-03 COMPLETED：沿用 `pnpm eval` 的 flow 建構（CR-012，L1）；C4 合併 flow exact 18/20 = 0.90（樣本內、無深度上限，P4 須以 Flow Builder 重驗）；Reviewer APPROVE，Validator PASS | ae229dc |
| 2026-12-18 | P2 Session | T-P2-02 COMPLETED：Express route / middleware 偵測（`spikes/p2/express`，抽象執行 setup 程式碼 + Express dispatch 模擬）；6 份 GT route recall 1.000（35/35），flow exact 1.000，verdaccio 4/6（無型別參數，見 §5）；Reviewer APPROVE（2 major 已修），Validator PASS | 583fad6 |
| 2026-12-18 | P2 Session | T-P2-01 COMPLETED：TS Compiler API 擷取器（`spikes/p2`），以 Node 權限模型執行（CR-011，負責人決定）；6 份 GT 的 call / import / 抽樣皆 1.000（樣本內，見 §5）；Reviewer APPROVE，Validator PASS | f00883f |
| 2026-12-18 | P1 Session | P1 驗收 PASS（main @ 3ca8d0e，Validator 最終重跑），負責人簽核；GT 打 tag `gt-v1`，P2 開始 | 見本 commit |
| 2026-12-18 | P1 Session | T-P1-09 COMPLETED：負責人抽查 229 / 1112（CR-010）0 筆不一致並簽核（Session 回覆轉錄）；Validator PASS。P1 報告草稿已備，待 #12 合併後定稿 | 7b4b73a |
| 2026-12-18 | P1 Session | 負責人同意後 squash 合併 PR #10（77719aa）、#11（2fc029c）；#11、#12 rebase 至 main 並改 base（內容不變） | 2fc029c |
| 2026-12-18 | P1 Session | T-P1-09 IN_REVIEW：5 個 reviewer 逐條核對 1722 筆 GT，verdaccio 漏標 11 筆工廠呼叫（0.64%）已補；修正經 Reviewer APPROVE。待負責人抽查 229 筆（20.6%）並簽核 | 77e8e00 |
| 2026-12-17 | P1 Session | T-P1-06 COMPLETED（PR #11，疊在 PR #10 上，#10 須負責人同意後先合併）：20 條 route、300 個抽樣點；Reviewer 兩輪，修正 7 筆呼叫來源；Validator PASS。CR-009：GT 新增 `sample`，`pnpm eval` 單獨回報隨機抽樣 | 見本 commit |
| 2026-12-16 | P1 Session | T-P1-05 COMPLETED：選定 ClickStack api、verdaccio、Actual sync-server；負責人選定以不含註解的行數換算效能門檻（134 / 269 秒，CR-005）。驗證報告中的 3ecfae1 為合併前的本機 commit；其後只改文字說明，行數與門檻未變 | 見本 commit |
| 2026-12-16 | P1 Session | T-P1-08 COMPLETED：`fixtures/malicious/` 涵蓋 §6 全部 8 列（Reviewer 兩輪，修正 3 個測不出防護缺失的 fixture）。P3 的 serve 測試必須先跑 `serve-requests.json` 的 `control` 請求 | 見本 commit |
| 2026-12-16 | P1 Session | T-P1-07 COMPLETED：`pnpm eval`（Reviewer 三輪，修正 4 個 major 計分問題；Validator 手算一致）。真實 repo 的 C1 / C2 須等 T-P1-06 支援隨機樣本單獨計分後才能判定 | 見本 commit |
| 2026-12-16 | P1 Session | T-P1-04 COMPLETED：express-hard，11 個 `unknown` call（Reviewer 獨立重標，GT 無誤；Validator PASS）。CR-008：DI 字串鍵為 `unknown`，並定義 `unknown` 處的計分規則 | 見本 commit |
| 2026-12-16 | P1 Session | T-P1-03 COMPLETED：express-layered（Reviewer 獨立重標 0 筆不符；Validator PASS）。修正標註慣例：`next()` 屬外部；flow 深度以 handler 為 1 | 見本 commit |
| 2026-12-16 | P1 Session | T-P1-02 COMPLETED：express-basic 與 GT 標註慣例（Reviewer 獨立重標 0 筆不符；CR-007；Validator PASS）。T-P1-05 在 `feat/t-p1-05-real-repos`，等負責人決定換算基準 | 見本 commit |
| 2026-12-16 | P1 Session | T-P1-01 COMPLETED，PR #4 合併（main 69cc699）。負責人核准 CR-003、CR-006（CI 綠且審查通過的 PR 由 Agent 合併）；commit 與 PR 不加 Claude 署名 | 69cc699 |
| 2026-12-15 | 規劃 Session | 負責人簽核 P0 報告（PASS）並同意合併 PR #3；同意 P1 分工：合成 fixture GT 由 Claude 標註，真實 repo 隨機抽樣標註，負責人抽查 ≥ 20% | 見本 commit |
| 2026-12-15 | 規劃 Session | 負責人同意後 squash 合併 PR #1（main 45d785b），main CI 綠（actions/runs/49510510681）。撰寫 P0 驗收報告，結論 PASS，待負責人簽核。`docs/planning` 分支保留（backlog 引用的 SHA 在其上） | 見本 commit |
| 2026-12-15 | 規劃 Session | T-P0-06 COMPLETED（PR #1 綠、GPL 測試 PR #2 預期失敗後關閉並刪分支；Reviewer 小問題已修：授權檢查 fail closed；Validator PASS）。負責人同意合併 PR #1 | 見本 commit |
| 2026-12-15 | 規劃 Session | 負責人決定 D15：以 `npx play-anything` 為唯一官方使用方式；同意 push `docs/planning` 並開 draft PR 驗收 T-P0-06 | 見本 commit |
| 2026-12-15 | 規劃 Session | T-P0-09 COMPLETED（Reviewer 第一輪補 window./self. 測試；Validator PASS）。T-P0-06 CI workflow 已 commit（58771fe），所有步驟本機通過；驗收需 push 與 PR，等待負責人同意 | 見本 commit |
| 2026-12-15 | 規劃 Session | T-P0-05 COMPLETED（Reviewer 第一輪 3 blocker：套件名稱解析、dist 排除、npm 網路套件，已修；Validator PASS） | 見本 commit |
| 2026-12-15 | 規劃 Session | T-P0-04 COMPLETED（Reviewer 三輪：補強繞過寫法、還原 pnpm release-age 政策、移除超出範圍的網路規則；Validator PASS）。負責人決定 D14 (a)，新增 T-P0-09 | 見本 commit |
| 2026-12-15 | 規劃 Session | 以 corepack 啟用 pnpm 12.29.0（負責人同意）。T-P0-03 COMPLETED（Reviewer 第一輪 1 major 已修；Validator PASS）。TypeScript 鎖 ~6.0.3（A-11 新證據） | 見本 commit |
| 2026-12-15 | 規劃 Session | T-P0-07 COMPLETED（Reviewer APPROVE，PR 範本安全清單已釐清；label 與 branch protection 交由負責人；Validator PASS） | 見本 commit |
| 2026-12-15 | 規劃 Session | T-P0-08 COMPLETED（Reviewer APPROVE，Validator PASS） | 見本 commit |
| 2026-12-15 | 規劃 Session | T-P0-02 COMPLETED（Reviewer APPROVE，3 項 minor 已處理；CR-001 澄清 LICENSE 驗證方式；Validator PASS）。T-P0-08 已提交待審。T-P0-03 等待 pnpm 安裝方式決定 | d49a611 |
| 2026-12-15 | 規劃 Session | T-P0-01 COMPLETED：Reviewer 兩輪（第一輪 4 項修正）後 APPROVE，Validator PASS | da64553 |
| 2026-12-15 | 規劃 Session | 負責人決定 D5 Apache-2.0、D6 TypeScript、D8 授權 P0–P2；ADR-0004、0010 改 Accepted；T-P0-01 進入 IN_REVIEW。規劃文件 commit 於分支 docs/planning（不含 .claude/） | 見分支 |
| 2026-12-15 | 規劃 Session | 負責人確定核心：D1 本機 CLI、D2 MVP 先 2D 互動圖、D3 遊戲世界為核心（新增 P9 遊戲世界層，v0.2 目標）、D4 TS + Express；已更新相關文件 | 未提交 |
| 2026-12-15 | 規劃 Session | 完成 Phase 0–10 研究與規劃文件、開發管理機制、AGENTS.md / CLAUDE.md、reviewer / validator subagent 定義。尚未提交；等待負責人審閱與 D1–D6、D8 決策 | 未提交 |
