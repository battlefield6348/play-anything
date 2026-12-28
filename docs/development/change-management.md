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
| CR-017 | 2026-12-21 | L1 | P2 報告 §13 與 progress.md 交給 T-P3-06 的兩項 spike 債：呼叫點分為「外部」與「無法判斷（`unresolved-call` + reason）」；回傳非 middleware 函式字面值的工廠不產生 edge | GT-CONVENTIONS §呼叫的 unknown／外部規則有十餘條（callback 參數、容器、`emit`、`any` 看宣告型別、`next` 的例外等），且 T-P4-02 的「GT 中所有 `expect: unknown` 出現在 `flow.unresolved`」直接依賴它；併入 T-P3-06 會讓移植與分類混在同一次審查；非 middleware 工廠的回傳函式是否為 symbol，GT-CONVENTIONS 未定義 | 全部留在 T-P3-06 | 新增 T-P3-12 承接兩項，T-P4-02 依賴 T-P3-12；T-P3-06 完成 `const g = load; g()` 與 workspace `dist/`→`src/`（inferred）兩項 | 無門檻變動；T-P3-06 範圍縮小、T-P3-12 新增 1 人日 | 否 | 工作拆解調整（AGENTS.md §4），由 Agent 記錄 |
| CR-018 | 2026-12-21 | L1 | T-P3-07 依賴 T-P3-06 `COMPLETED` | T-P3-06 的實作已審查通過（PR #29），只差在真實 repo 與保留測試集上跑分，須等負責人抽查 T-P3-11 後打 tag；CLI 只用到擷取的 API，不受分數影響 | 等 tag 後才開始 T-P3-07（拒絕：負責人要求盡快能試用） | T-P3-07 疊在 `feat/t-p3-06-extract` 上開發；PR 在 #29 合併後才合併；T-P3-06 的驗收仍照原標準 | 無 | 否 | Agent 依 AGENTS §4 調整順序 |
| CR-019 | 2026-12-21 | L1 | T-P5-02 依賴 P3 完成；驗收「載入所有 golden file」 | 負責人要求盡快能試用；P3 只差 T-P3-06 的真實 repo 跑分（等 T-P3-11 tag）與 T-P3-08..10。Viewer 骨架只依賴 IR 格式（T-P3-01 已完成） | 等 P3 完成（拒絕：同上） | T-P5-02 疊在 `feat/t-p3-07-cli` 上開發；在 golden file（T-P3-08）出現前，E2E 以 `play-anything analyze` 對 3 個 fixture 的即時輸出代替，T-P3-08 完成後改讀 golden file；CI 新增 Playwright Chromium 與 `pnpm test:e2e` | 無 | T-P3-08 完成後重跑 E2E | Agent 依 AGENTS §4 調整順序 |
| CR-020 | 2026-12-21 | L1 | §8 API：只有 `/api/source` 需要 token | graph.json 含私有程式碼的結構（檔名、symbol 名）；Host／Origin 檢查已擋其他網頁，再加 token 成本低 | 維持原設計 | `/graph.json` 也需 token，Viewer 把頁面查詢字串帶給 graph.json；T-P5-08 疊在 `feat/t-p5-02-viewer` 上開發（同 CR-019 的理由） | 無 | 否 | Agent（安全強化，不放寬） |
| CR-021 | 2026-12-21 | L1 | 地圖視圖只有 T-P5-03（依賴 P4 的 module 區域與 elkjs 版面） | 負責人要求盡快能試用；P4 未開始，Inspect（T-P5-05）需要可點選的圖 | 等 P4 + T-P5-03 | 新增 T-P5-13 臨時地圖：Cytoscape（ADR-0003）compound node，cose 版面（> 2000 節點改 grid），左側檔案清單；T-P5-03 完成時取代。T-P5-05 疊在 T-P5-08 上開發（需要 `/api/source`） | 臨時版面會重疊、不顯示 module 區域；大型 repo 只有 grid | 否 | Agent |
| CR-022 | 2026-12-22 | L1 | T-P5-13 以 cose 排版（CR-021） | 實際開啟時檔案方框大量重疊：約 200 個檔案的 repo 整張地圖是一片實心藍色，無法使用；原 E2E 只比對數量，沒有檢查重疊 | 等 T-P5-03（拒絕：負責人要試用） | 改為確定性的巢狀列排版（`packLayout.ts`，依路徑排序），移除 cose 與 > 2000 節點的 grid；E2E 新增「任兩個檔案方框不重疊」 | 驗收較原文嚴格；仍不顯示 module 區域，T-P5-03 完成時取代 | 否 | Agent |
| CR-027 | 2026-12-22 | L1 | testing-strategy §6：以 mock `child_process` 斷言沒有子程序；深層巢狀檔案由 fixture 的單行檔案代表 | (1) CLI 載入 `dist`，vitest 的 mock 攔不到；(2) 單行的 `deep-nesting.ts` 因平均行長被當成生成檔略過，掩蓋了真正的問題：同樣內容寫成多行時，約 1000 層就讓整個分析當掉（exit 2），tsconfig／JSON 亦同 | 維持 mock（拒絕：攔不到） | (1) 以 Node 權限模型執行 CLI（禁止子程序、worker、addon，只能寫暫存目錄）分析暫存副本，並記錄每次 `child_process` 呼叫，錯誤被 catch 也會失敗；(2) 超過 500 層的程式碼與 JSON 略過並寫 `file-too-deep`；被略過的檔案不再成為 import edge 的目標；新增多行與 JSON 案例；(3) 型別檢查器遞迴過深時略過該呼叫並寫 `types-too-deep`；(4) `pnpm test:security` 進 CI | 斷言較原文嚴格；真實程式碼中超過 500 項的 `a + b + …` 會被略過並警告 | 否 | Agent |
