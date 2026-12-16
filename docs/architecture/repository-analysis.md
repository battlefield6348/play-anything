# Repository Analysis 設計

> 狀態：Proposed（ADR-0006）。P2 Spike 驗證後更新。
> SSOT：各分析階段的具體做法與 TS/Express 的規則。能力邊界的研究見 `research/technical-feasibility.md`。

## 1. Discover

- 起點：`realpath(root)`；必須是目錄。
- 遵守 `.gitignore`；固定排除 `node_modules/`、`.git/`、`dist/`、`build/`、`coverage/`、`vendor/`、`*.min.js`、`.env*`、`*.pem`、`*.key`。
- 生成檔偵測：`.gitattributes` 的 `linguist-generated`、檔頭含 `@generated` / `DO NOT EDIT`、平均行長 > 300。
- 不跟隨 symlink（記錄 diagnostic）。
- 限制：單檔 ≤ 1 MB、檔數 ≤ 50,000（預設；可經 CLI flag 調整）。

## 2. Detect

- 語言：副檔名統計。
- 框架：讀 `package.json`（純文字解析 JSON）的 dependencies；`express` 存在即啟用 Express 偵測器。
- Workspace：`pnpm-workspace.yaml`、`package.json#workspaces`、`tsconfig` references → module 候選。

## 3. TypeScript 語意分析

- 尋找 `tsconfig.json`（含 workspace 內多個）；以 JSON 解析（`ts.parseConfigFileTextToJson`），`extends` 只允許 repo 內路徑或忽略（外部套件的 base config 不存在於未安裝依賴的情況，記錄 diagnostic 並以預設選項繼續）。
- 以 `ts.createProgram` 建立 Program：`noResolve: false`、`types: []`、`skipLibCheck: true`、`allowJs: true`；**不使用 Language Service plugin**；`node_modules` 不存在，外部 import 解析失敗 → 建立 `external` 節點（以 package 名稱）。
- 擷取：
  - 宣告 → `symbol` 節點（function、class、method、interface、頂層變數；完整清單見 `eval/GT-CONVENTIONS.md`）。
  - import / export / re-export → `imports` edge（解析到實際檔案；路徑別名依 `paths`）。
  - 呼叫表達式 → `TypeChecker.getResolvedSignature` / `getSymbolAtLocation`，跟隨 alias 到宣告：
    - 唯一宣告且在專案內 → `calls`（confirmed / semantic）。
    - 宣告在 interface / abstract method → 找所有實作 → `calls`（inferred / heuristic，附候選數）。
    - 宣告在外部套件 → `uses-external`。依賴未安裝時 compiler 回報 `any`；receiver 可追溯到外部 import、外部型別標註或 route handler 參數者仍算外部，不算 `unknown`（CR-007）。
    - 呼叫以參數傳入的函式（route handler / middleware 的 `next()` 除外，屬外部）或從集合取出的函式值、動態屬性呼叫（`obj[key]()`）、`emitter.emit` 且 repo 內有 listener、路徑非字面值的 `require` / `import()` → `unknown` + diagnostic，即使 compiler 回報了宣告（CR-007）。
    - 其他無法解析者（`any`、動態） → `unknown` + diagnostic。
  - `implements` / `extends`。
- 簽章型別：對 Flow 上的函式，以 `typeToString` 記錄參數與回傳型別（截斷至 200 字元），作為「輸入/輸出 shape」。

## 4. Express 偵測器

偵測的語法模式（P1 的 fixture 必須涵蓋每一條）：

| 模式 | 範例 | 輸出 |
|---|---|---|
| App 建立 | `const app = express()` | app 實例追蹤 |
| Router 建立 | `const r = express.Router()` / `Router()` | router 實例追蹤 |
| Route 註冊 | `app.get('/x', mw1, handler)`、`r.post(...)`、`app.all`、`app.route('/x').get(h).post(h)` | `entrypoint`（method, path）+ `middleware`（順序）+ `handles` |
| Router 掛載 | `app.use('/api', r)`、跨檔 `import r from './routes'` | 路徑前綴合併 |
| 全域 middleware | `app.use(mw)` | 加到之後註冊的所有 route（依註冊順序） |
| Handler 形式 | 具名函式、匿名 arrow（建立匿名 symbol，ID 用 disambiguator）、`controller.method`（經 TypeChecker 解析） | |
| 無法判定 | path 不是字面值（變數、模板字串含變數）→ path 標記 `dynamic` 並保留原始表達式文字；router 實例無法追蹤 → diagnostic | |

## 5. Flow Builder

- 起點：每個 `entrypoint`。
- 順序：middleware（依 order）→ handler → 沿 `calls` 依被呼叫名稱在原始碼中的位置做 DFS。
- 停止條件：到達 `external`、深度 > 12（預設）、循環（標記 cycle）、節點數 > 200。截斷必須記錄在 `flow.truncated`。
- inferred 邊：納入 Flow 但標示，同一 call site 的候選依檔案路徑、再依行號排序；候選 > 5 個時折疊為一個「多個實作」步驟。
- 每一步保留 `via` edge，Viewer 由此顯示 evidence（call site 行號）。

## 6. Module Grouping

依序：workspace package → `src/` 下的第一層目錄 → 檔案。可由 repo 內 `play-anything.json` 的 `modules` 覆寫（僅分組，不影響分析）。

## 7. 已知限制（會出現在使用者文件中）

- 不安裝依賴：外部套件的型別無法解析，經由外部套件回呼到專案程式碼的路徑（例如 ORM hook）會遺漏。
- 動態 route path、條件式註冊的 middleware 只能部分呈現。
- 非 Express 的 route 機制（NestJS、Fastify、Hono 等）在 MVP 不支援。
- 只分析單一 repo。
