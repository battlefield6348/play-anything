# Ground Truth 標註慣例

格式見 `gt.schema.json`。本文件規定「標什麼、怎麼標」，所有 GT 共用。標註只依據閱讀原始碼，**不得使用本專案 analyzer 的輸出**。

## Symbols

- 標註：頂層的 function、class、interface、變數，class 的 method（含 constructor），以及作為 route handler 或 middleware 的匿名函式。
- 頂層 `const f = () => {}` 的 kind 為 `function`；其他頂層變數（含 `app`、`router`）為 `variable`。
- 不標註：函式內的區域變數、type alias、`export default <既有名稱>`。
- 匿名函式的 ID 為 `<anonymous>@<起始行>`。
- `range` 是宣告的起訖行，含 `export` 關鍵字，不含前方註解。

## Imports

- 只標 repo 內的檔案對檔案；含 `import type` 與 re-export。同一對檔案只標一次。
- npm 套件不標。

## Calls

- 標註目標是 repo 內 symbol 的呼叫（含 `new C()`，目標為 class 的 constructor；沒有 constructor 時為 class）。
- 目標可能在 repo 內但靜態無法判定時，標 `expect: unknown`，不填 `to`。
- 呼叫 npm 套件或語言內建（`res.json()`、`map.get()`、`express()`）不標，也不算 unknown。
- 把函式當參數傳遞（例如註冊 route）不是呼叫。
- 內嵌 callback（例如 `filter((x) => …)`）不是 symbol，其中的呼叫歸給外層 symbol。
- 呼叫 Express 傳入的 `next()` 不標。
- 模組頂層的呼叫，`from` 用 `sym:<file>#<module>`；`<module>` 不列入 `symbols`。
- `callSiteLine` 是被呼叫名稱所在的行。每個 call site 各標一筆。

## Entrypoints

- `path` 是合併掛載前綴後的完整路徑，去除結尾的 `/`（根路徑除外）。
- `middleware` 依執行順序列出 repo 內的 middleware：先 app 層，再 router 層，最後 route 層。只含在該 route **之前**註冊且路徑相符者。
- 第三方 middleware（`express.json()`）與錯誤處理 middleware（四個參數）不列入。

## Flows

- `path` 順序：middleware → handler → 沿 `calls` 依原始碼順序做深度優先走訪；重複的 symbol 只列第一次。middleware 自己的呼叫緊接在該 middleware 之後。
- `unknown` 的呼叫不出現在 `path`。

## Patterns

- 每個出現的 Express 模式標一筆（`repository-analysis.md` §4），`line` 是該語法起始行。鏈式 `route('/x').get(a).delete(b)` 的每個 method 各標一筆 `route-register`。
- `global-middleware`：不帶路徑的 `app.use(mw)` 或 `router.use(mw)`，含第三方與錯誤處理 middleware。
- `handler-form`：每個 route 的最終 handler 各標一筆，`line` 是它在註冊語法中的行。
