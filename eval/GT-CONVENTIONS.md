# Ground Truth 標註慣例

格式見 `gt.schema.json`。本文件規定「標什麼、怎麼標」，所有 GT 共用。標註只依據閱讀原始碼，**不得使用本專案 analyzer 的輸出**。遇到沒有規則的寫法，先在此補規則再標。

## Symbols

| 寫法 | kind | 限定名稱 |
|---|---|---|
| 頂層 function、`const f = () => {}`、`const f = function () {}` | `function` | `f` |
| 頂層的其他變數（含 `app`、`router`） | `variable` | `x` |
| class、interface | `class`、`interface` | `C` |
| class method、constructor、值為函式的 class 屬性、interface method | `method` | `C.m`、`C.constructor` |
| 頂層物件字面值內的函式（`const c = { list() {} }`） | `method` | `c.list`（`c` 本身為 `variable`） |
| 函式內的具名函式，含 `const helper = () => {}` 與具名的 function expression | `function` | `outer.inner` |
| 匿名的 route handler、middleware，以及 middleware 工廠回傳的匿名函式 | `function` | `<anonymous>@<起始行>`；工廠內為 `factory.<anonymous>@<起始行>`，多層工廠逐層相接 |
| 匿名的 `export default` 函式或 class | 依種類 | `default` |
| `export default { … }` 物件字面值 | `variable` | `default`；其中的函式為 `default.m` |

- 同一行有多個匿名函式時，第二個起依出現順序加 `.2`、`.3`，例如 `<anonymous>@10.2`。
- 不標：其他區域變數、type alias、`export default <既有名稱>`、其他內嵌 callback（例如 `filter((x) => …)`），callback 內的呼叫歸給外層 symbol；在模組頂層時歸給 `<module>`。route handler 與 middleware 內的呼叫歸給該 handler，即使沒有列入 `entrypoints`；其中的具名函式仍依上表為獨立 symbol。
- `range` 是宣告的起訖行，含 `export`，不含前方註解。

## Imports

- 只標 repo 內的檔案對檔案；含 `import type`、re-export，以及路徑為字面值的 `require('./x')` 與 `import('./x')`。同一對檔案只標一次。
- npm 套件不標。路徑非字面值的動態載入不標在 `imports`，改標在 `calls`（見下）。

## Calls

每個 call site 各標一筆。`callSiteLine` 是被呼叫名稱所在的行。`new C()` 的目標是 constructor；沒有 constructor 時為 class。

| 情況 | `expect` | `to` |
|---|---|---|
| 靜態上只有一個 repo 內目標（含注入的參數或屬性，其型別為具體 class） | `confirmed` | 該 symbol |
| 透過 interface 或 abstract method 呼叫 | `inferred` | 每個 repo 內實作各一筆，`callSiteLine` 相同；只有一個實作時也是 `inferred`。不標 interface method 本身。repo 內沒有實作時標一筆 `unknown` |
| 路徑非字面值的 `require(x)`、`import(x)` | `unknown` | 不填 |
| `emitter.emit(…)`，且 repo 內有對應的 listener | `unknown` | 不填 |
| 呼叫以參數傳入的函式（`cb()`），route handler / middleware 的 `next()` 除外 | `unknown` | 不填 |
| 呼叫從集合或容器取出的函式值（`map.get(k)` 後的 `f()`） | `unknown` | 不填 |
| receiver 為 `any`、`unknown` 轉型或動態屬性（`obj[key]()`），且來源不是外部套件 | `unknown` | 不填 |
| 外部套件或語言內建 | 不標 | — |

- **優先順序**：表中 `require`、`emit`、callback 參數與下方容器規則，優先於外部套件規則。動態載入的回傳值（`require(x).install()`）視為 `any`，其呼叫為 `unknown`；`unknown` 呼叫結果上的語言內建 method（`fn().catch()`）不標。
- **外部套件的判定**：receiver 可追溯到 npm 或 Node 內建模組的 import、以這些套件的型別標註，或是 route handler / middleware 的參數（`req`、`res`、`next`，含 `next()` 本身），或是 repo 函式回傳的上述物件（`createApp().listen()`）。依賴沒有安裝，compiler 會把這些型別報成 `any`，但仍屬外部，不是 `unknown`。
- 以容器取得的物件（`container.get('x')`）依其靜態型別套用上表；型別為 `any` 時為 `unknown`。
- 把函式當參數傳遞（例如註冊 route）不是呼叫。
- 模組頂層的呼叫，`from` 用 `sym:<file>#<module>`，不列入 `symbols`；對應 IR 中以 file node 為來源的 `calls`。
- 遞迴與循環呼叫照常標註。
- `super(…)` 的目標是 repo 內基底 class 的 constructor；基底在套件或語言內建（`Error`）時不標。
- 立即執行的具名函式（IIFE）是一筆 `confirmed`，位置為 function expression 的起點。
- 呼叫 repo 工廠回傳的函式值（`const can = allow(…); can('publish')`），且工廠只有一個 `return <函式字面值>` 時，為 `confirmed`，目標是該函式；宣告型別為 `any` 時為 `unknown`。
- **參數的例外**：函式參數的值由外部套件或語言內建提供時（`new Promise` 的 `resolve`／`reject`，含存進變數後再呼叫；inline 傳給外部 API 的 callback 的參數），呼叫它屬外部。repo helper 的 `next` 參數只有標註為外部型別（`NextFunction`）時才屬外部；未標型別、`any` 或 `Function` 時為 `unknown`。
- **`any` 看宣告型別**，不從賦值推論：沒有型別標註的 `let` 或參數、標為 `any` 的常數，其呼叫為 `unknown`。但 `any` 上明顯是字串、陣列、Promise 等語言內建的 method（`message[0].includes(x)`）視為語言內建，不標。
- **interface 的實作**只計明確宣告者（`implements`、型別標註、`satisfies`），限 class 與頂層物件字面值，且自己定義該成員。只有結構相容的 class、函式回傳的物件字面值不算。當作契約使用的 object type alias 視同 interface。
- 呼叫從集合取出的物件上、型別為函式的屬性，為 `unknown`。
- 抽樣範圍外的 workspace 套件（`eval/repos.json` 的 `workspaceDeps`）視為外部。

## Entrypoints

- `path` 是合併掛載前綴後的完整路徑，去除結尾的 `/`（根路徑除外）。
- path 含非字面值時設 `dynamic: true`，非字面值的部分寫成 `${<原始表達式>}`，字面值照寫。掛載前綴與 route path 各自處理後相接：path 參數是 `base + '/x'` 時整個運算式寫成 `${base + '/x'}`；是模板字串 `` `${base}/x` `` 時寫成 `${base}/x`。
- `middleware` 依**請求實際經過的順序**列出 repo 內的 middleware。從 app 開始，在每一層的 stack 內依註冊順序判斷：
  - 掛載點或 route 之前、且路徑相符的 middleware 會執行。比較的是同一層 stack 內的位置；子 router 的 route 對 app 層而言，位置是 `app.use('/books', router)` 那一行，不是 route 自己註冊的時間。
  - `app.use('/x', mw, router)` 中，`mw` 在 `router` 之前。
  - 先掛載的 router 若前綴相符，即使其中沒有相符的 route，它的 `router.use(mw)` 仍會執行，需列入。
- 第三方 middleware（`express.json()`）、錯誤處理 middleware（四個參數）與 `app.param` 的 callback 不列入。
- 同一個 middleware 對一個請求執行兩次時只列一次，放在第一次出現的位置。
- 執行時才由 plugin 註冊的 middleware 無法列出，寫在 `notes`。
- handler 或 middleware 是呼叫的結果時：
  - 包裝：引數本身就是 handler 或 middleware（`asyncHandler(getBook)`，含內嵌匿名函式）→ 記為被包裝的函式。包裝函式回傳的函式不是 symbol，其中的 `fn(req, res, next)` 歸給包裝函式，標為 `unknown`。
  - 工廠：其他情況（`requireRole('admin')`、`requireRole(isAdmin)`）→ 記為工廠回傳的函式。
  - 包裝函式或工廠在 repo 內時，外層呼叫另外在 `calls` 標一筆，`from` 通常為 `<module>`；來自 npm 時不標。

## Flows

- `path` 順序：middleware → handler → 沿 `calls` 依原始碼順序做深度優先走訪（巢狀呼叫 `a(b())` 依名稱出現的位置，先 `a` 後 `b`）；重複的 symbol 只列第一次。middleware 自己的呼叫緊接在該 middleware 之後。
- 同一 call site 的多個 `inferred` 目標都列入，依檔案路徑、再依行號排序；每個目標之後緊接它自己的呼叫，再列下一個目標。候選超過 5 個的 flow 不選入 GT，因為 Flow Builder 會折疊。
- `unknown` 的呼叫不出現在 `path`。
- 同一個 method 與 path 註冊多次的 route 照常列入 entrypoints，但不選入 flows。
- flow 的深度以 handler 為 1，每深入一層呼叫加 1（同 `codebase-model.md` 的 `steps[].depth`）。

## Patterns

- 每個出現的 Express 模式標一筆（`repository-analysis.md` §4），`line` 是該語法起始行。鏈式 `route('/x').get(a).delete(b)` 的每個 method 各標一筆 `route-register`。
- `global-middleware`：`app.use(mw)` 或 `router.use(mw)`，無論是否帶路徑，含第三方與錯誤處理 middleware。`app.use('/x', mw, router)` 同時標 `router-mount`。
- `handler-form`：每個 route 的最終 handler 各標一筆，`line` 是它在註冊語法中的行。
- `dynamic`：每個 path 非字面值的 route，或無法追蹤的 router 掛載各標一筆。後者不標 `router-mount`，也不列任何 entrypoint。

## Partial scope（真實 repo）

- `symbols` 至少包含所有被 `calls`、`entrypoints`、`flows` 引用的 symbol；`imports` 可為空陣列，不計算 recall。
- 隨機抽樣的 call site 全部列在 `sample`（由 `pnpm gt:sample` 產生 `file`、`line`、`col`、`callee`，人工填 `target` 與 `to`），含目標為外部者。`target` 為 `internal` 或 `unknown` 的，呼叫本身另外照常標在 `calls`。
- 一行只要有一個 call site 被標註（含目標為外部的抽樣點），該行所有目標在 repo 內或 `unknown` 的呼叫都要標；`pnpm eval` 以行判斷標註範圍，漏標會被算成分析器的錯。
- 有標註的 flow，路徑上每個 symbol 的所有 repo 內呼叫與 `unknown` 呼叫都要標。
