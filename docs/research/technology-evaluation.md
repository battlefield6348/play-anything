# 技術選型評估

> 查證日期：2026-12-15（版本、授權、維護狀態取自 GitHub API / 套件 registry）。
> 所有推薦皆為 **Proposed**；對應 ADR 見 `docs/adr/`。標「待驗證」者在 P2 / P5 Spike 中確認。

## 0. 共用評估標準

功能適配、分析正確性、效能、跨平台、開發效率、維護成本、社群成熟度、授權、安全性、安裝門檻、擴充性、vendor lock-in、成本。每項決策只列出有區別力的標準。

## 1. 主要程式語言（ADR-0004）

| 候選 | 優點 | 缺點 |
|---|---|---|
| **TypeScript（Node.js）** | MVP 目標語言（TS/JS）的語意分析**本來就需要** TypeScript Compiler API（JS 套件）；前後端同一語言，貢獻者只需會一種；`web-tree-sitter`（WASM）不需原生編譯，同一份 parser 可用於 CLI 與瀏覽器；`npx` 一行即可執行；可以用本工具分析自己（dogfooding） | WASM parser 比原生慢（倍數待量測）；使用者需有 Node；大型 repo 記憶體壓力 |
| Go | 單一執行檔、效能好 | 官方 go-tree-sitter **需要 cgo**，跨平台編譯困難，且版本落後 core；分析 TS 仍需呼叫 Node；前端仍需 TS → 兩種語言 |
| Rust | 效能最好、tree-sitter 原生 | 貢獻門檻最高；分析 TS 仍需 Node；前端仍需 TS → 兩種語言 |
| Python | 分析生態系好（PyCG）、貢獻者多 | 分析 TS 仍需 Node；發布需 Python/uv；前端仍需 TS → 兩種語言 |

**推薦：TypeScript。** 理由：第一個支援的語言決定了語意分析器必須是 TS Compiler API，選其他主語言等於一開始就是雙語言專案。
**不選其他的原因**：Go/Rust 的效能優勢在 MVP 規模（≤ 100k LOC）不是瓶頸，而雙語言的維護成本立即發生。
**已知限制**：效能上限；Python 等其他語言的分析器可能需要以子程序整合（例如 PyCG）。
**替換成本**：IR 是 JSON Schema 契約，其他語言的 analyzer 可以獨立實作並輸出相同格式，不需重寫核心。
**待驗證**：(1) `web-tree-sitter` vs 原生 binding 的速度；(2) **TypeScript 7（Go 原生移植版）的程式化 API 現況**：若 TS 5.x 的 Compiler API 未來不再演進，需評估影響（P2 任務 T-P2-06）。

## 2. Repository Analyzer / AST / 語意分析（ADR-0006）

| 層 | 推薦 | 理由 | 不選 |
|---|---|---|---|
| 語法（所有語言） | tree-sitter（MIT，v0.27.x，活躍）+ `web-tree-sitter` | 事實標準，100+ 語法，容錯解析 | — |
| TS/JS 語意 | TypeScript Compiler API（`ts.createProgram` + TypeChecker），**不安裝依賴、不載入 plugin** | 官方實作，正確性最高；不執行程式碼 | scip-typescript：建議先 `npm install`（會執行 install script，違反安全邊界） |
| JS/TS call graph 比較基準 | Jelly（BSD-3） | 研究級工具，有發表的 recall 數據；作為 P2 的對照組 | — |
| 框架樣式（Express route） | 自寫偵測器，基於 TS AST | 規則少（`app/router.METHOD(path, ...handlers)`、`app.use`），寫成可測的 plugin 比引入 ast-grep 簡單 | ast-grep：未來非 TS 語言的樣式擷取再評估 |
| 精確跨語言索引 | 延後；未來支援**匯入**使用者提供的 SCIP 檔 | 多數 SCIP indexer 會執行 build | LSIF（已被取代）、LSP（安全邊界難控制） |
| 深度資料流 | 延後；候選 Joern（Apache-2.0） | MVP 不承諾值追蹤 | CodeQL（授權禁止整合）、semgrep-rules（禁止再散布） |
| Code graph 工具（codegraph 等） | 不作為依賴 | 語法層級分析、無 evidence/confidence 模型、正確性未經量測；可作為 P2 的額外對照 | GitNexus（非商業授權） |

## 3. Rendering / 視覺化（ADR-0003）

| 候選 | 類型 | 授權 | 適配 |
|---|---|---|---|
| **Cytoscape.js** v3.35 | graph 函式庫（Canvas） | MIT | **compound node**（module 包含 file）原生支援；有 elk / dagre / fcose 佈局擴充；2015 年至今持續維護 |
| Sigma.js v4 + graphology | WebGL graph 渲染 | MIT | 大圖效能最好；無原生 compound node，分區需自繪 |
| React Flow（xyflow） | DOM 節點編輯器 | MIT | 節點可放任意 React 元件；大圖效能較弱（待量測） |
| PixiJS v8 | 2D WebGL 渲染器 | MIT | 若 pilot 證明需要「世界」風格，作為自繪地圖層 |
| Phaser v4 | 2D 遊戲框架 | MIT | 只有在「角色移動」被驗證有價值時才考慮 |
| Three.js / Babylon.js | 3D | MIT / Apache-2.0 | 證據不支持 3D 用於流程理解；不採用 |
| Godot / Bevy | 遊戲引擎 | MIT / Apache-2.0 | web export 大、引擎與 graph 無關、增加第二種語言；不採用 |
| D3 | 低階視覺化 | ISC | 自由度高但需大量自寫；作為特定元件（如 treemap 計算）可用 |

**推薦：Cytoscape.js 作為 MVP 的 graph 渲染層**，P5 前置 Spike 以 5k 節點量測；若未達 `acceptance-criteria.md` 的 fps / 載入門檻，改用 Sigma.js。
**遊戲引擎：目前不需要。** 決策延後到 P6 pilot 結果。

### Graph Layout

| 候選 | 授權 | 推薦用途 |
|---|---|---|
| **elkjs** 0.12 | EPL-2.0 OR GPL-3.0-or-later | Flow 的 layered layout（支援 port、compound）。以未修改的 npm 依賴使用 EPL-2.0，與 Apache-2.0 專案相容（EPL 為檔案層級 weak copyleft；非法律意見，P0 由負責人確認） |
| **@dagrejs/dagre** | MIT | 備援；已恢復維護 |
| WebCola | MIT | 2018 後無發布，不採用 |

佈局在 **analyze 階段（Node）計算並存入 IR**，確保相同輸入得到相同地圖（空間記憶的前提），Viewer 不需執行重型佈局。

## 4. Frontend Framework

| 候選 | 結論 |
|---|---|
| **React + Vite** | 推薦：貢獻者最多；Viewer 的 UI（搜尋、側欄、原始碼面板）是標準 UI 元件需求 |
| Svelte / Solid | 體積小，但貢獻者池較小 |
| 無框架 | UI 面板多，維護成本高 |

## 5. 資料模型與儲存（ADR-0005）

| 候選 | 結論 |
|---|---|
| **JSON 檔 + JSON Schema** | 推薦（MVP）。查詢模式是整張圖載入記憶體；可嵌入靜態 HTML；跨語言契約 |
| SQLite（含官方 sqlite-wasm） | 延後。觸發條件：graph.json > 100 MB 或需要跨版本查詢 |
| DuckDB | 不需要（OLAP 用途不符） |
| Kuzu | **已於 2025-10 封存**（LadybugDB 為社群 fork，太新） |
| Neo4j Community | GPL-3.0、需 JVM server，不符本機工具定位 |

## 6. Backend / API / 背景處理 / Cache

| 領域 | 推薦 | 理由 |
|---|---|---|
| Backend Framework | **不需要**。`pa serve` 用 Node 內建 `node:http`，只提供靜態檔 + 唯讀原始碼端點 | 端點少於 3 個，框架沒有價值 |
| API Protocol | 靜態 JSON（graph.json）+ `GET /api/source?file=&token=` | 不需要 GraphQL / gRPC |
| Background Processing | 不需要佇列；必要時用 `worker_threads` 平行解析 | 單機 CLI |
| Cache | P8 視 benchmark 決定：以檔案內容 hash 為 key 的分析快取 | 未量測前不做 |
| Observability | 本機：結構化 log（`--verbose`）+ IR 中的 timing 與 diagnostics；**不收集遙測** | 隱私；開源工具的遙測會降低信任 |

## 7. AI Provider Integration（ADR-0008）

推薦最小抽象：一個 `LlmClient.complete(request) → JSON` 介面 + 兩個 adapter：Anthropic Messages API、OpenAI 相容 Chat Completions（涵蓋 OpenAI、Ollama、vLLM、LM Studio 等本機模型）。不引入 LangChain 類框架（依賴重、抽象多，用途只有結構化輸出）。延後到 P7。

## 8. Packaging / Distribution

| 候選 | 結論 |
|---|---|
| **npm 套件，`npx play-anything`** | 推薦（MVP）。目標使用者（分析 TS 專案的人）幾乎都有 Node |
| Node SEA / `bun build --compile` 單一執行檔 | MVP 後視需求；待驗證 WASM 資源打包 |
| Docker image | 可選；適合 CI 內使用 |
| Homebrew / Scoop | MVP 後 |

套件名稱 `play-anything` 在 npm 上是否可用：**未查證**（P0 任務）。

## 9. 工程工具

| 領域 | 推薦 | 備註 |
|---|---|---|
| Monorepo | pnpm workspaces | 不需 Nx / Turborepo（套件少於 6 個） |
| Unit / Integration | Vitest | 與 Vite 共用設定 |
| E2E | Playwright | 也用於 Viewer 效能量測 |
| Lint | ESLint + typescript-eslint | 需要自訂規則（禁止直接用 `fs`、禁止 `innerHTML`），Biome 尚不易寫自訂規則 |
| Format | Prettier | |
| 依賴方向檢查 | dependency-cruiser（MIT） | 把架構規則寫成可執行檢查 |
| CI/CD | GitHub Actions | |
| Release | release-please（依 Conventional Commits 產生 changelog 與版本） | |
| 依賴更新 / 安全掃描 | Renovate 或 Dependabot、`pnpm audit`、OSV-Scanner、CodeQL（**分析本專案自己**，本專案開源，授權允許） | |
| Node 版本 | 支援當時的 Active LTS 與 Maintenance LTS | 確切版本於 P0 確認 |

## 10. 決策總表

| 領域 | 推薦 | 狀態 |
|---|---|---|
| 主要語言 | TypeScript / Node.js | Proposed，P2 驗證 |
| Backend Framework | 不需要 | Proposed |
| Frontend | React + Vite | Proposed |
| 語法分析 | tree-sitter（web-tree-sitter） | Proposed |
| 語意分析 | TypeScript Compiler API | Proposed，P2 驗證 |
| 渲染 | Cytoscape.js（備援 Sigma.js） | Proposed，P5 Spike 驗證 |
| 遊戲引擎 | 不需要；P6 後再決定 | 延後 |
| 佈局 | elkjs + dagre 備援 | Proposed，授權待負責人確認 |
| 資料模型 / 儲存 | JSON + JSON Schema | Proposed |
| AI | 可選；兩個 adapter | 延後至 P7 |
| API | 靜態 JSON + 唯讀端點 | Proposed |
| 背景處理 / Cache | 不需要 / 視 benchmark | 延後 |
| 發布 | npm / npx | Proposed |
| 測試 | Vitest + Playwright + golden file + GT eval | Proposed |
| CI/CD | GitHub Actions + release-please | Proposed |
| Observability | 本機 log + IR diagnostics，無遙測 | Proposed |
