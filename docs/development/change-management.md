# 變更管理

> SSOT：計畫、規格、驗收標準、架構決策的變更流程與變更紀錄。
> 負責角色：PM 記錄；Architect 評估；必要時專案負責人核准。

## 1. 變更分級

| 等級 | 範例 | 核准者 | 紀錄位置 |
|---|---|---|---|
| L1 一般 | Task 拆分/合併、同 Phase 內順序調整、Effort 重估 | PM 自行處理 | 本文件 §3 |
| L2 中度 | 新增/刪除 Task、Phase 間移動工作、暫定門檻改為正式門檻 | Architect + PM，事後通知負責人 | 本文件 §3 |
| L3 重大 | 產品方向、核心架構、安全邊界、付費服務、核心驗收門檻放寬、不可逆決策、Phase 順序重排 | **專案負責人事前核准** | 本文件 §3 + ADR |

**放寬任何驗收門檻一律屬於 L3。** 收緊門檻屬於 L2。

## 2. 變更流程

1. 提出變更請求（CR），填寫 §3 欄位。
2. 評估影響：受影響的 Phase / Task / ADR；已完成的 Phase 是否需重新驗收。
3. 依等級核准。L3 在核准前，相關工作狀態設為 `BLOCKED`。
4. 更新受影響文件（backlog、phases、ADR），並在 CR 中列出 commit。

## 3. 變更紀錄

| CR | 日期 | 等級 | 原始計畫 | 變更原因與新證據 | 替代方案 | 影響範圍 | 驗收標準調整 | 需重新驗收 | 核准 |
|---|---|---|---|---|---|---|---|---|---|
| CR-000 | 2026-12-15 | — | — | 初始規劃建立 | — | — | — | — | 待負責人確認規劃 |
| CR-001 | 2026-12-15 | L1 | T-P0-02 驗證寫「`diff` LICENSE 與 SPDX 官方文字」 | SPDX 文字不換行，直接 diff 必然失敗（Reviewer 發現）；改為與 apache.org 官方檔逐位元組比對 + 與 SPDX 空白正規化逐字比對 | 只做逐字比對 | T-P0-02 驗證方式 | 澄清，未放寬：仍要求全文逐字一致 | 否 | 主 Session（L1） |
| CR-002 | 2026-12-15 | L2 | T-P0-04 只涵蓋 fs、child_process、innerHTML | 安全規則 6（只有 ai 可連網）目前只有 dependency-cruiser 檢查 import，全域 `fetch` / `WebSocket` 與 `globalThis.fetch` 無人檢查；viewer 是否可連本機 serve 待 D14 | 不處理，只靠 Reviewer | 新增 lint 規則（network globals）與規則測試 | 新增任務，不改既有門檻 | 否 | D14 已決定 (a)（負責人，2026-12-15）；排為 T-P0-09 |
| CR-003 | 2026-12-15 | L3 | lint 禁止 SafeFs 以外所有檔案存取 | GT 驗證需讀本 repo 的 GT JSON；SafeFs 尚未存在 | 經 stdin 傳入（不適用多檔）；等 SafeFs 實作 | 僅 `eval/src/gt-*.ts` 可 import fs；子程序、網路、loader 禁令不變；讀第三方 repo 的工具須經 SafeFs 或另開 CR；security-design §4 規則 3 加註 | 無門檻變更 | 否 | 負責人核准（2026-12-16）。原標 L2 且未事前核准，經 Reviewer 指出後縮小範圍並改為 L3 再送核准 |
| CR-004 | 2026-12-15 | L1 | T-P1-01、T-P1-07 驗證命令 `pnpm test --filter eval` | 該寫法會把 `--filter eval` 傳給根目錄 script 底下的 vitest 而失敗；pnpm 正確語法為 `pnpm --filter eval test` | — | 兩個 Task 的驗證命令文字 | 澄清，未放寬 | 否 | 主 Session（L1） |
| CR-005 | 2026-12-16 | L3 | T-P1-05 驗證寫「`cloc` 輸出」；效能基準為「100k LOC 等級」 | cloc 未安裝且以 npx 下載被權限系統拒絕，改以 find + grep 計非空白行。一個規模接近 100k 行的合格候選依負責人決定排除；其餘查過的候選都不符合條件（見 `eval/repos.json` 的 `rejected`） | 負責人安裝 cloc 後補正式輸出；改用超過 100k 上限的 repo | T-P1-05 驗證方式；效能基準改為 ClickStack api（不含註解約 44,795 行；含註解 59,471 行）；P2 C6、T-P2-07、T-P8-02 與 acceptance-criteria 加註換算方式；P8 另找 100k 等級 repo 驗證 | 時間門檻依 `codeEstimate`（不含註解與空白的行數）線性換算：300 s / 100k → 約 134 s，C6 的 600 s → 約 269 s。日後補上 cloc 輸出也不改變基準；記憶體門檻不換算；2k–100k 門檻不變 | 否 | 負責人核准更換 repo（2026-12-16）；換算基準原採含註解的行數（約 178 s），說明其較寬鬆後，負責人選定不含註解的行數（約 134 s，2026-12-16） |
| CR-006 | 2026-12-16 | L2 | 每個 PR 合併前須負責人逐一同意 | 負責人希望加快流程（提議直接推 main，討論後改採此方案） | 直接推 main（CI 變成事後檢查，放棄合併前關卡） | AGENTS.md §0；development-standards §3：CI 綠燈且 Reviewer/Validator 通過的 PR 由 Agent 自行合併；安全、門檻、授權、schemas 仍須負責人同意 | 無門檻變更；仍禁止直接 push main | 否 | 負責人同意（2026-12-16） |
| CR-007 | 2026-12-16 | L2 | `any` 呼叫一律為 `unknown`；`calls` 來源只能是 symbol；GT 無標註慣例 | 依賴不安裝，所有 Express 呼叫都會變成 `any`，照原規則會全部報 unknown；模組頂層呼叫沒有來源可用（Reviewer 發現） | 安裝依賴（違反安全規則） | repository-analysis §3；codebase-model §3；新增 `eval/GT-CONVENTIONS.md` | 無門檻變更 | 否 | 主 Session（L2） |
| CR-008 | 2026-12-16 | L2 | codebase-model §4 將「DI 容器字串鍵」列為 `inferred` 的例子 | 與 GT 標註慣例（`unknown`）矛盾，分析器照規格做會被判錯（Reviewer 發現）；v0 沒有字串鍵比對的設計 | 在 v0 實作字串鍵比對並改 GT | codebase-model §4；repository-analysis §3 補動態屬性呼叫；T-P1-07 驗收標準新增 `unknown` call site 的計分規則 | 無門檻變更。`unknown` 處的 `inferred` 邊不再算 FP（`inferred` precision 本來就沒有門檻），`confirmed` 邊仍算 FP | 否 | 主 Session（L2） |
| CR-009 | 2026-12-17 | L2 | GT 標註慣例寫明抽樣清單存在另外的抽樣紀錄檔；`pnpm eval` 只看 GT 的 `calls` | 外部 call site 不在 `calls`，分析器在那裡虛構的邊不會被扣分；flow 的呼叫混入後也不再是隨機樣本。標註真實 repo 時另遇到 `super`、IIFE、工廠回傳函式等沒有規則的寫法 | 抽樣清單另存一檔（兩份檔案容易不一致） | GT 格式新增可選的 `sample`；`pnpm eval` 單獨回報隨機抽樣的 precision / recall；GT-CONVENTIONS 補規則；testing-strategy §3、§4 | 無門檻變更；抽樣行上的外部呼叫現在會計入 FP（較嚴） | 合成 fixture 的 GT 不受影響 | 主 Session（L2） |
| CR-010 | 2026-12-18 | L1 | P1 驗收標準 4、T-P1-09「負責人抽查 ≥ 20% GT」未定義單位 | 以全部條目（1743）或計分標註（1112）為分母，結果不同（Validator 發現）；symbols、flows 由 calls 推導，且第二位核對者已逐條核對全部條目 | 以全部條目為分母（需 349 筆） | 單位定為計分標註：calls、imports、entrypoints、sample（`eval/gt-review.md` §2） | 澄清，未放寬；229 / 1112 = 20.6%（sample 與 calls 重疊 84 筆，去重後 22.3%） | 否 | 負責人決定（2026-12-18） |
| CR-011 | 2026-12-18 | L1 | T-P2-01「以 `NODE_OPTIONS` 預載的攔截器驗證未建立子程序」；驗證命令 `pnpm eval --input spikes/p2/out` | 攔截器須 import `child_process`，違反 lint 安全規則 1；`diagnostics_channel` 實測抓不到同步的 `spawnSync`／`execSync`。`pnpm eval` 沒有 `--input`，一次只評一份 GT | 攔截器 + 放寬 lint（放寬安全規則） | 以 Node 權限模型執行：`NODE_OPTIONS="--permission --allow-fs-read=<repo>"`，子程序、worker、原生模組與 repo 外讀檔一律拒絕；`spike:p2:extract` 每次先跑對照（子程序與 repo 外讀檔必須被拒）。驗證命令改為 `pnpm spike:p2:extract && pnpm spike:p2:eval`（T-P2-01..03） | 澄清，較原文嚴格 | 否 | 負責人決定（2026-12-18） |
| CR-012 | 2026-12-18 | L1 | T-P2-03 交付 `spikes/p2/flow`：由 route DFS 至 external / 深度上限 | `pnpm eval` 的 `scoreFlows`（`eval/src/score.ts`）本來就由預測的 route + call 做 DFS 並計 flow path 分數；另寫 `spikes/p2/flow` 只會重複同一段邏輯，其輸出也不被計分 | 另寫 spike 並輸出 flow 節點 | T-P2-03 交付改為沿用 eval 的 flow 建構；證據為 T-P2-02 驗證報告中的 flow path accuracy。深度上限與候選折疊（GT 已排除超過 5 個候選的 flow）屬 P4 Flow Builder（T-P4-02），不在 spike 量測；T-P4-02 須實作 GT-CONVENTIONS「Flows」的排序規則（目前只在 `scoreFlows`），且截斷的深度上限會讓完全相符變成前綴相符，凍結的 C4 門檻須在 P4 以 Flow Builder 實際輸出重驗 | 無門檻變更；C4 仍以同一 eval 數字判定 | 否 | 主 Session（L1） |
| CR-013 | 2026-12-18 | L2 | T-P2-05「以 `npm ci --ignore-scripts` 安裝」「至少分類 10 個 FN」 | 三個 repo 都用 yarn／pnpm（無 npm lockfile）；yarn repo 的 `.yarnrc.yml` 以 `yarnPath`、plugin 執行 repo 內附程式碼。有／無依賴在 GT 上的 call FN 都是 0（樣本內），無法照字面分類 FN。另外，自訂 yarn 設定須帶入與 lockfile 一致的 `compressionLevel` 並用 `--immutable`，lockfile 才會逐項比對（2026-12-21 重裝後成立，見 `spikes/p2/deps.md`） | 照字面以 npm 安裝（無 lockfile，結果不可重現）；不做分類 | 改用各 repo 的套件管理器，script 一律停用，並以 `YARN_IGNORE_PATH`、自訂 `YARN_RC_FILENAME` 阻止 repo 內附的 yarn 與 plugin；改為分類 12 個「有依賴仍為 any」的呼叫點（產品會顯示為 unknown 的位置） | 不改門檻；分類對象由 FN 換成 unknown 候選，事後通知負責人 | 否 | 主 Session（L2），已通知負責人（2026-12-21） |
| CR-014 | 2026-12-21 | L3 | security-design §4 規則 3（CR-003）：讀第三方 repo 的工具必須經 SafeFs 或另開 CR | T-P2-05 量測時，spike 擷取器（`PA_DEPS`）以 `ts.sys` 直接讀取已安裝依賴的 `node_modules`（含 pnpm symlink 的 realpath），不經 SafeFs（SafeFs 屬 P3，尚未存在）；Reviewer 指出 CR-013 未涵蓋 | 以 stdin 餵入 node_modules 內容（無法處理 pnpm symlink 的 realpath）；不做 T-P2-05 | 僅限 spike 量測、不進產品：讀取範圍由 Node 權限模型限制為本 repo 與該 repo 的依賴副本（`--allow-fs-read`），禁止子程序，分析時斷網（`unshare -rn`，每次先做對照）；產品仍不讀 `node_modules` | 不改門檻、不改產品安全邊界 | 否 | 負責人核准（2026-12-21） |
| CR-015 | 2026-12-21 | L2 | P2 報告 §12.2：所有分數為樣本內，C3／C4 小樣本下界低於 Go | 擷取器以同一份語料調校；凍結門檻缺少未調校資料的證據 | 不做，直接以樣本內語料驗收 P3／P4 | 新增 T-P3-11 保留測試集：先標註、打 tag，再執行任何擷取器；T-P3-06、T-P4-01、T-P4-02 須另外報告保留測試集上的分數與 Wilson 下界 | 不改門檻值；驗收證據較原文嚴格 | 否 | 負責人同意（2026-12-21） |
| CR-016 | 2026-12-21 | L2 | T-P3-02 審查：repo 內的硬連結可指向 repo 外的檔案，SafeFs 會讀到其內容 | git clone 的工作樹不含硬連結，但分析本機資料夾時可能有；realpath 無法看出另一個名稱在哪裡 | 照常讀取 | SafeFs 拒絕 `nlink > 1` 的檔案（錯誤碼 `hard-link`，由呼叫端寫 diagnostic）；更新 `security-design.md` T2；測試檔可經 `vi.importActual` / `vi.mock` 使用真實 fs 建立暫存 fixture，其他檔案由 lint 禁止 | 極少數合法的硬連結檔案會被略過 | 否 | 負責人決定（2026-12-21） |
| CR-023 | 2026-12-23 | L3 | 遊戲世界層（P9）排在 P8 之後，P6 以後未授權 | 負責人試用 #34 的互動圖後指出「我要的是把專案變成遊戲」。遊戲是否好玩、是否有助理解是核心風險，照原順序到最後才會驗證 | 維持原順序；直接開始 P9 正式實作 | 新增 T-P9-01：`spikes/p9` 可玩原型（拋棄式）。只授權此 Task；P9 正式實作與 Phase 順序待負責人試玩後決定（CR-017–022 在尚未合併的分支） | 無門檻變更 | 否 | 負責人核准（2026-12-23，Session 回覆「請開始做」） |
| CR-024 | 2026-12-23 | L3 | T-P9-01 的玩法固定：任何 repo 都是同一個「走到被呼叫的函式」遊戲 | 負責人試玩後回覆「不太好玩」，並指定方向：像 Game-Anything 一樣先看懂 repo 的功能，再設計對應的遊戲（醫院系統 → 醫院遊戲、倉儲系統 → 倉庫遊戲），使用者也可以自己指定要什麼遊戲 | 只在固定玩法上換皮；工具內建 LLM 直接生成 | 新增 T-P9-02：`spikes/p9/themed`，由使用者自己的 coding agent 依 `GUIDE.md` 設計並撰寫遊戲，工具查核規則引用的原始碼並自動試玩。正式採用時須修改 ADR-0008（AI 目前只能寫敘述）與安全設計（agent 會讀不可信的 repo、頁面會執行生成的程式碼），另送負責人核准 | 無門檻變更 | 否（正式採用時需要） | 負責人指定方向（2026-12-23，Session） |
| CR-025 | 2026-12-23 | L3 | CR-024 的遊戲可以為了張力自行加入規則，畫面同時顯示很多資訊 | 負責人試玩後回覆：不是要真的做遊戲，而是要結合 repo 的邏輯；另一次試玩回覆資訊太多，不知道從哪看起 | 維持自由設計玩法；只刪減畫面 | `GUIDE.md` 改為：遊戲只是外殼、內容是 repo 的邏輯，不加程式碼沒有的規則；一次一個問題、只標出下一步；列出未涵蓋的功能。`build.ts` 的 graph 參數可用 `-`，供分析器尚未支援的語言使用（引用仍逐行比對原始碼） | 無門檻變更 | 否（正式採用時需要，同 CR-024） | 負責人指定方向（2026-12-23，Session） |
| CR-026 | 2026-12-24 | L3 | T-P9-02 需要使用者自己啟動 coding agent，並執行 agent 寫的遊戲程式 | 負責人試玩後回覆「我預期是一個指令，不應該啟動到 agent」 | 純程式分析（不用 AI，但做不出依業務規則的題目）；指令在背後啟動 agent 寫整個遊戲 | 指令直接呼叫 AI，AI 只寫題目資料，介面固定；不綁定 AI 廠商，由使用者決定用哪個（ADR-0011）；`security-design.md` 新增 §6；新增 T-P9-03 原型。使用雲端模型會產生費用，並送出部分原始碼 | 無門檻變更 | 是（ADR-0011） | 方向：負責人選擇（2026-12-24，Session 回覆「B」；「不要限制，應該看使用者用哪個 AI」）；ADR-0011、安全設計 §6 與 T-P9-03：負責人核准（2026-12-28，Session 回覆「同意」） |
| CR-028 | 2026-12-28 | L3 | 啟動子程序、對外連線與直接使用 `fs` 只允許在產品程式的指定模組 | T-P9-03 是 spike，須依 ADR-0011 與 `security-design.md` §6 規則 9 啟動 AI 工具、呼叫 AI API、開啟結果頁面 | 放寬整個 `spikes/p9`（拒絕：範圍過大） | lint 例外只給兩個檔案：`one-command/llm.ts`（子程序、網路）、`one-command/system.ts`（建立自己的資料夾、開啟自己產生的頁面）；讀取 repo 仍只經 `SafeFs`。**待負責人同意**：開啟瀏覽器也是子程序，現行規則 1、9 沒有列出；ADR-0011 已寫明「完成後開啟瀏覽器」，建議在規則 9 補上「以固定程式開啟本工具產生的頁面」。CR-027 在尚未合併的 #36 | 無門檻變更 | 否 | **待核准**（隨 T-P9-03 的 PR） |
