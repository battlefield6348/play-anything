# Codebase Model（統一中間表示，IR）

> 狀態：v0 已實作（T-P3-01）：欄位的正式定義是 `packages/model/src/graph.ts`，`schemas/graph.schema.json` 由它產生（`pnpm schema:generate`，CI 以 `pnpm schema:check` 檢查一致）。本文件說明設計理由；兩者不一致時以型別為準。
> SSOT：IR 的 Node / Edge 類型、Evidence、Confidence、Provenance、版本規則。

## 1. 為什麼需要統一 IR

- **多來源**：TypeScript compiler、tree-sitter、框架偵測器、未來的 SCIP 與 OpenTelemetry trace、可選的 LLM，各自產出不同格式。呈現層不應知道資料從哪個 analyzer 來。
- **可信度**：每個事實都要帶證據與信心等級，這需要所有來源共用同一套欄位。
- **重用**：README 的「Useful even without the game」原則：IR 本身就是可交付的產品（可匯出、可被其他工具使用）。

不需要的東西：IR **不是**完整的 AST 或 CFG。只保留理解架構與流程所需的抽象層級；細節在需要時回到原始碼查。

## 2. 頂層結構

```jsonc
{
  "schemaVersion": "0.1.0",          // IR schema 的 SemVer
  "repository": {
    "name": "example-api",
    "commit": "9f44c8d…",            // 分析時的 HEAD；工作目錄有未提交變更時 dirty=true
    "dirty": false,
    "root": "."                      // 一律以 repo 相對路徑表示，不存絕對路徑（隱私）
  },
  "analysis": {
    "tool": "play-anything",
    "toolVersion": "0.1.0",
    "startedAt": "2026-12-15T08:00:00Z",
    "analyzers": [ { "id": "ts-compiler", "version": "…" }, { "id": "express-detector", "version": "…" } ],
    "config": { "include": ["src/**"], "exclude": ["**/*.test.ts"] }
  },
  "nodes": [ /* Node[] */ ],
  "edges": [ /* Edge[] */ ],
  "flows": [ /* Flow[] */ ],
  "diagnostics": [ /* 無法分析的檔案、未解析的呼叫、超出限制等 */ ]
}
```

## 3. Node 與 Edge 類型

### Node kinds（v0 只實作標 ★ 者）

| kind | 說明 | 範例 |
|---|---|---|
| ★ `repository` | 根節點 | |
| ★ `module` | 架構層級的分組（package、workspace、頂層目錄群組） | `packages/api` |
| ★ `file` | 原始碼檔案 | `src/orders/service.ts` |
| ★ `symbol` | function / class / method / interface / variable（`symbolKind` 子欄位） | `OrderService.create` |
| ★ `entrypoint` | 執行入口：`http-route`、`cli-main`、`job`、`event-handler`（`entryKind`） | `POST /orders` |
| ★ `external` | 專案外部的依賴：npm 套件、外部 HTTP API、資料庫 | `pg`、`stripe` |
| `resource` | 資料表、queue topic、環境變數、設定鍵 | `orders` table |
| `test` | 測試案例 | |

### Edge kinds

| kind | 來源 → 目標 | v0 |
|---|---|---|
| `contains` | repository→module、module→module（巢狀分組）、module→file、file→symbol、class→method | ★ |
| `imports` | file → file / external | ★ |
| `calls` | symbol → symbol；模組頂層的呼叫以 file 為來源 | ★ |
| `handles` | entrypoint → symbol（route 到 handler） | ★ |
| `middleware` | entrypoint → symbol，帶 `order` 序號 | ★ |
| `uses-external` | symbol → external | ★ |
| `implements` / `extends` | symbol → symbol | ★ |
| `reads` / `writes` | symbol → resource | 後續 |
| `publishes` / `subscribes` | symbol → resource（queue） | 後續 |
| `tests` | test → symbol | 後續 |

### Flow

Flow 是從一個 `entrypoint` 出發、沿著 `handles` / `middleware` / `calls` 走出的**有序路徑集合**，由 Flow Builder 根據 graph 計算，不是 analyzer 直接輸出。

```jsonc
{ "id": "flow:POST /orders", "entry": "ep:…", "steps": [ { "node": "sym:…", "via": "edge:…", "depth": 1 } ],
  "truncated": { "reason": "max-depth", "at": "sym:…" },   // 截斷必須明示
  "unresolved": [ { "at": "sym:…", "callSite": { /* Location */ }, "reason": "dynamic-dispatch" } ] }
```

## 4. Identity、Location、Evidence、Confidence、Provenance

### Symbol Identity

`id = <kind>:<repo-relative-path>#<qualified-name>[@<disambiguator>]`，例如 `sym:src/orders/service.ts#OrderService.create`。

- 前綴依 node kind：`repo:`、`mod:`、`file:`、`sym:`、`ep:`、`ext:`（`ID_PREFIX`）。
- 由路徑 + 限定名稱決定，**不含行號**，這樣在檔案編輯後 ID 仍保持穩定，可以做 diff 與增量分析。
- 同名重載或匿名函式：用 disambiguator（宣告順序或起始行）區分，並標記 `stableId: false`。
- 若未來引入 SCIP，保留 `scipSymbol` 欄位做對照，不取代我們自己的 ID。

### Location

```jsonc
{ "file": "src/orders/service.ts", "startLine": 42, "startCol": 3, "endLine": 58, "endCol": 4 }   // 1-based，含頭尾
```

### Evidence 與 Confidence

每個 Node 與 Edge 都必須有 `evidence[]`（至少一筆），每筆：

```jsonc
{ "type": "syntax",                 // 見下表
  "location": { /* Location */ },   // 支撐此事實的原始碼位置（如 call site）
  "analyzer": "ts-compiler@5.x",
  "detail": "resolved via TypeChecker.getResolvedSignature" }
```

| Confidence | Evidence type | 意義 | UI 呈現 |
|---|---|---|---|
| `confirmed` | `syntax` | 直接存在於原始碼（宣告、import 語句、route 註冊字面值） | 實線、無標記 |
| `confirmed` | `semantic` | 由 compiler / type checker 解析出唯一目標 | 實線 |
| `inferred` | `heuristic` | 規則推論，可能有多個候選或依賴命名慣例（如 interface 的所有實作；DI 容器字串鍵在 v0 為 `unknown`，CR-008） | 虛線 + 「推論」標記，顯示候選數 |
| `observed` | `runtime` | 由 runtime trace 觀察到（未來） | 實線 + trace 標記 |
| `generated` | `llm` | AI 產生的摘要或推論，**只能附著在 node 的描述欄位，不能建立 edge** | 獨立樣式 + 「AI 生成」標記 + 引用 |
| `unknown` | — | 已知存在但無法解析（動態呼叫、反射） | 以「?」節點呈現在 Flow 中，絕不省略 |

**規則**：

1. LLM 不得產生 `calls` / `imports` / `handles` 等結構 edge（研究依據：LLM 建 call graph 明顯劣於靜態工具，見 `research/technical-feasibility.md` §4）。
2. 同一事實有多筆 evidence 時，confidence 取最高者，但全部保留。
3. 無法解析的呼叫寫入 `flow.unresolved` 與 `diagnostics`，不得靜默丟棄。這是「沒有虛構的呼叫關係」與「讓使用者知道哪裡不完整」的共同基礎。

### Provenance

`analysis.analyzers[]` 記錄每個 analyzer 的 ID 與版本；每筆 evidence 的 `analyzer` 欄位指回它。這樣可以在回歸測試中定位是哪個 analyzer 的變更造成差異。

## 5. 儲存格式與版本

| 決策 | 內容 | 依據 |
|---|---|---|
| MVP 格式 | 單一 JSON 檔（`.play-anything/graph.json`），大於 5 MB 時用 gzip | 零依賴、可 diff、可直接嵌入靜態 HTML、瀏覽器原生解析。見 ADR-0005 |
| 驗證 | JSON Schema（`schemas/graph.schema.json`），CI 對所有 golden file 驗證 | 跨語言契約；未來的非 TS analyzer 可以用任何語言產出 |
| 不採用 | Graph DB（Neo4j / Kuzu）、MVP 階段的 SQLite | 查詢模式是「載入整張圖 → 在記憶體中走訪」，不需要資料庫查詢引擎；Kuzu 已於 2025 年封存，佐證嵌入式圖資料庫的供應商風險。 |
| 重新評估條件 | 單一 repo 的 graph.json > 100 MB，或需要跨 commit 查詢 | 屆時評估 SQLite（含 WASM 版）|
| 版本規則 | `schemaVersion` 使用 SemVer：新增可選欄位 = minor；刪除/改名/語意改變 = major。Viewer 拒絕載入 major 不同的檔案並提示重新分析 | |
