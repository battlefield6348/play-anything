# 系統設計

> 狀態：Proposed（ADR-0001、0002、0004）。
> SSOT：系統邊界、容器 / 元件、模組依賴規則、Pipeline、API 契約、錯誤處理、設定、併發、擴充機制、目錄結構。

## 1. 架構風格

**Modular Monolith + Pipeline + 編譯期 Plugin 註冊**（ADR-0001）。

| 風格 | 採用？ | 理由 |
|---|---|---|
| Modular Monolith | ✔ | 單機 CLI；模組邊界以 package 與依賴規則強制 |
| Pipeline | ✔ | 分析本質上是「檔案 → 語法 → 語意 → 連結 → Flow → 佈局 → 輸出」的單向轉換 |
| Plugin（語言 / 框架偵測器） | ✔（介面）／延後（外部載入） | 擴充新語言是長期主要貢獻來源；但 MVP 只有內建 plugin，避免過早設計外部載入與其安全問題 |
| Hexagonal（Ports & Adapters） | 部分 | 只用在真正有多個實作的邊界：LLM provider、檔案系統（SafeFs，方便測試）、Viewer 資料來源（serve / export） |
| Clean Architecture 全套分層 | ✘ | 沒有複雜的業務規則層，強加分層只會增加樣板 |
| Event-driven | ✘ | 沒有非同步協作的參與者 |
| Microservices | ✘ | 沒有獨立擴展或部署的需求 |

## 2. System Context

```mermaid
flowchart LR
  Dev([開發者]) -->|CLI 命令| PA[Play Anything<br/>本機執行]
  PA -->|唯讀| Repo[(被分析的 Repository<br/>不可信)]
  PA -->|graph.json / 靜態網站| Browser[瀏覽器 Viewer]
  Dev --> Browser
  PA -.->|可選、opt-in| LLM[AI Provider<br/>雲端或本機]
  PA -.->|可選：淺層 clone| Git[Git 遠端]
  Browser -.->|使用者決定| Share([他人])
```

## 3. Containers

```mermaid
flowchart TB
  subgraph CLI[play-anything CLI · Node.js]
    A[analyze] --> P[Analysis Pipeline]
    S[serve<br/>node:http 127.0.0.1] 
    E[export]
  end
  P -->|寫入| G[(.play-anything/graph.json)]
  G --> S
  G --> E
  S -->|靜態檔 + /api/source| V[Viewer · React SPA]
  E -->|單一資料夾 · 內嵌 graph · 預設不含原始碼| V2[Viewer 靜態副本]
```

## 4. 元件與 Package

| Package | 職責 | 可依賴 |
|---|---|---|
| `@play-anything/model` | IR 型別、JSON Schema、驗證、ID 工具、GraphView（唯讀查詢：鄰居、反向邊） | 無（零 runtime 依賴） |
| `@play-anything/analyzer-core` | Pipeline 編排、`SafeFs`、檔案探索與排除、資源限制、diagnostics、plugin 介面與註冊、graph 合併、Flow Builder、module 分組 | model |
| `@play-anything/lang-typescript` | TS/JS 語意分析器（TS Compiler API）、Express 偵測器 | analyzer-core、model |
| `@play-anything/layout` | 地圖與 Flow 佈局計算（elkjs / dagre），結果寫回 IR | model |
| `@play-anything/viewer` | React SPA：地圖、Flow、Quest、Inspect、搜尋 | model（只用型別與 GraphView） |
| `@play-anything/ai`（P7） | `LlmClient` 介面、adapter、引用驗證、secret 遮蔽 | model |
| `play-anything`（cli） | Composition root：參數解析、組裝 pipeline、serve、export | 以上全部 |
| `eval`（不發布） | Ground Truth 比對、precision/recall 報告、benchmark | model、analyzer-core、lang-* |

## 5. 依賴規則（以 dependency-cruiser 強制，CI 檢查 `pnpm check:deps`）

1. `model` 不依賴任何內部 package。
2. `viewer` 只能依賴 `model`；不得依賴 analyzer、layout、ai、cli。
3. `lang-*` 之間不得互相依賴。
4. 任何 package 不得依賴 `cli`。
5. 只有 `analyzer-core` 的 `SafeFs` 可以 import `node:fs`（安全規則 3）；`cli` 的 serve 只能經 SafeFs 讀原始碼。
6. 只有 `ai` 可以對外發出網路請求（cli 的 git clone 以子程序呼叫除外）。例外（D14）：`viewer` 可 fetch 同源資源（本機 serve API、匯出站內檔案），由 CSP `connect-src 'self'` 限制；`cli` 的 serve 模組可用 `node:http` 提供本機伺服器。

```mermaid
flowchart BT
  model
  core[analyzer-core] --> model
  ts[lang-typescript] --> core
  ts --> model
  layout --> model
  viewer --> model
  ai --> model
  cli --> core & ts & layout & ai & model
  cli -.->|打包靜態資源| viewer
```

## 6. Analysis Pipeline

```mermaid
flowchart LR
  D[1 Discover<br/>SafeFs 掃描、排除規則、限制] --> L[2 Detect<br/>語言與框架]
  L --> LA[3 Language Analyzers<br/>symbols / imports / calls]
  LA --> FD[4 Framework Detectors<br/>routes / middleware]
  FD --> M[5 Merge & Link<br/>ID 去重、external 節點]
  M --> F[6 Flow Builder<br/>入口 → 路徑、unknown 標記]
  F --> MG[7 Module Grouping]
  MG --> LY[8 Layout]
  LY --> VA[9 Validate<br/>JSON Schema + 不變式]
  VA --> W[10 Write<br/>原子寫入]
```

- 每個階段是 `(input, ctx) → output` 的函式，diagnostics 累積在 `ctx`。
- 每個階段可以單獨測試，也可以用 golden file 測試它的輸出。
- **不變式檢查**（階段 9）：每個 edge 的兩端存在、每個 node/edge 至少一筆 evidence、evidence 的 file 存在於 file 節點、LLM evidence 不出現在結構 edge 上。違反即 fatal（這是 bug，不是輸入問題）。
- 寫入使用暫存檔 + rename，避免中斷時留下損壞的 graph.json。

詳見 `repository-analysis.md`。

## 7. 核心介面（草案，P3 凍結）

```ts
interface AnalysisContext {
  root: string;                 // realpath 後的 repo root
  fs: SafeFs;                   // 唯一的檔案存取途徑
  files: readonly FileRef[];    // Discover 階段結果
  limits: Limits;               // 單檔大小、總時間、每檔逾時…
  signal: AbortSignal;          // 取消
  diag: DiagnosticSink;
}

interface LanguageAnalyzer {
  id: string; version: string;
  appliesTo(files: readonly FileRef[]): boolean;
  analyze(ctx: AnalysisContext): Promise<PartialGraph>;
}

interface FrameworkDetector {
  id: string; version: string; languages: readonly string[];
  detect(ctx: AnalysisContext): Promise<boolean>;     // 例如 package.json 含 express
  analyze(ctx: AnalysisContext, graph: GraphView): Promise<PartialGraph>;
}
```

新增語言 = 實作 `LanguageAnalyzer` + 提供 GT fixture + 通過 eval 門檻（`development-standards.md` §7）。

## 8. API 契約（serve 模式）

| 端點 | 說明 |
|---|---|
| `GET /` 等靜態檔 | Viewer |
| `GET /graph.json?token=<啟動 token>` | IR（Viewer 把啟動 URL 的查詢字串帶給它） |
| `GET /api/source?file=<repo 相對路徑>&token=<啟動 token>` | 回傳檔案文字。經 SafeFs；檔案必須是 IR 中的 file 節點（白名單） |

安全：只綁 `127.0.0.1`；`/graph.json` 與 `/api/source` 驗證 token（Viewer 的靜態檔不需要）；`Host` 必須是 `127.0.0.1:<port>` 或 `localhost:<port>`，有 `Origin` 時也必須是這兩者；每個回應都有 CSP（`default-src 'none'`、`connect-src 'self'`）與 `Referrer-Policy: no-referrer`（token 在 URL 中）；只接受 GET／HEAD。Export 模式沒有 API；原始碼連結改指向 remote 的 commit permalink（若可判定），或在 `--embed-source` 時讀內嵌資料。

## 9. 錯誤處理

| 類型 | 處理 | 例子 |
|---|---|---|
| 輸入問題（單一檔案） | 跳過該檔、寫 diagnostic，繼續 | 語法錯誤、超過大小上限、編碼錯誤 |
| 部分無法解析 | 寫成 `unknown` edge / `flow.unresolved` + diagnostic | 動態呼叫 |
| 資源限制觸發 | 停止該範圍的工作、寫 diagnostic、輸出部分結果並標記 `analysis.partial=true` | 總時間上限 |
| 使用者錯誤 | 清楚的錯誤訊息 + 建議，exit 1 | 路徑不存在、不是 TS 專案 |
| 內部不變式違反 | fatal，exit 1，提示回報 issue（附 diagnostics，不附原始碼） | bug |
| 取消（Ctrl-C） | 不寫入 graph.json，exit 130 | |

Diagnostic 格式：`{ code: "PA1203", severity, message, location?, analyzer }`。代碼表維護在 `analyzer-core` 中並自動產生文件。

## 10. 設定

優先序：CLI flags > 使用者層級設定（`~/.config/play-anything/config.json`）> repo 內的 `play-anything.json` > 預設值。

- 設定檔**只接受 JSON**，絕不載入 JS 設定（安全規則 2）。
- **repo 內的設定檔（不可信）只能設定 include / exclude 與顯示選項，不能放寬資源限制，也不能啟用 AI**。放寬限制與啟用 AI 只能透過 CLI flags 或使用者層級設定。

## 11. 併發、取消、資源管理

- MVP 單執行緒 + 非同步 I/O。若 P8 benchmark 顯示 parse 是瓶頸，再以 `worker_threads` 平行處理 tree-sitter 階段（TS Program 本身需在單一 thread）。
- 取消：`AbortSignal` 貫穿所有階段；每處理 N 個檔案檢查一次。
- 記憶體：CLI 以 `--max-old-space-size` 設定上限（預設 4 GB，可用 flag 調整）；超大 repo 由 include/exclude 縮小範圍。
- 時間：總時間上限（預設 15 分鐘）、每檔 parse 逾時。

## 12. 呈現層替換

Viewer 與 analyzer 之間唯一的契約是 `graph.json`（含佈局座標）。任何呈現方式（未來的 PixiJS「世界」皮膚、VS Code webview、第三方工具）只要讀同一份 IR 即可，不需要改分析端。佈局放在 IR 中，讓不同呈現層共用相同的空間配置。

## 13. Repository 目錄結構（提案，P0 建立）

```text
play-anything/
├── AGENTS.md / CLAUDE.md
├── README.md / README.zh-TW.md / LICENSE / CONTRIBUTING.md / SECURITY.md / CODE_OF_CONDUCT.md
├── docs/                         # 規劃與設計文件（本資料夾）
├── packages/
│   ├── model/                    # IR 型別 + schema
│   ├── analyzer-core/
│   ├── lang-typescript/
│   ├── layout/
│   ├── viewer/
│   ├── ai/                       # P7
│   └── cli/                      # 發布為 npm 套件 play-anything
├── schemas/graph.schema.json     # 由 model 產生，CI 檢查一致
├── fixtures/                     # 合成測試 repo + ground-truth.json
├── eval/                         # GT 比對、benchmark、真實 repo 清單（鎖定 commit）
├── reports/                      # CI 產出的評估報告（不提交大型檔案）
└── .github/                      # workflows、issue / PR template
```

## 14. 資料模型版本管理

見 `codebase-model.md` §5。`schemaVersion` 的 major 變更必須同時：更新 schema、更新所有 golden file、在 CHANGELOG 中說明、Viewer 顯示重新分析提示。
