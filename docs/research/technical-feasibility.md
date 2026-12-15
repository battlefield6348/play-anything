# 技術可行性研究

> 查證日期：2026-12-15。工具版本與授權詳見 `technology-evaluation.md`。
> 本文件回答「能分析出什麼、分析不出什麼」；設計見 `architecture/`。

## 1. 資訊可取得性分級

| 資訊 | 語法分析（tree-sitter） | 語意分析（compiler / type checker） | 跨檔 / 跨模組 | 需要 runtime | 無法可靠自動推導 |
|---|---|---|---|---|---|
| 語言、框架 | ✔ 由檔案副檔名 + manifest（package.json 等）判斷 | | | | |
| 目錄、檔案、宣告（function/class/method） | ✔ | | | | |
| Import 語句 | ✔ 字面值 | ✔ 解析到實際檔案（路徑別名、index、re-export） | ✔ | | |
| 直接函式呼叫的目標 | △ 只有名稱 | ✔ 唯一目標 | ✔ | | |
| Method 呼叫（`obj.m()`） | ✘ | ✔ 有型別時；`any` 時失敗 | ✔ | | |
| Interface / 多型 dispatch | ✘ | △ 只能列出所有實作（inferred） | ✔ | ✔ 實際走哪個 | |
| Dependency Injection（NestJS、inversify） | △ decorator 字面值 | △ 依框架規則推論（inferred） | ✔ | ✔ | 自訂容器、字串鍵 |
| HTTP route（Express `app.get('/x', h)`） | ✔ 字面值路徑 | ✔ handler 解析 | 需跨檔追 router 掛載 | | 動態組出的路徑 |
| Middleware 順序 | ✔ 同檔註冊順序 | | ✔ `app.use` 跨檔 | ✔ 條件式註冊 | |
| Callback / 高階函式 | ✘ | △ | | ✔ | |
| 反射、`eval`、動態 `require(x)` | ✘ | ✘ | | ✔ | ✔ |
| 資料流（值如何轉換） | ✘ | △ 函式內 / 型別簽章 | 需 inter-procedural 分析 | ✔ | 精確的跨函式資料流 |
| 資料庫查詢 | △ ORM 呼叫 / SQL 字串 | △ | | ✔ | 動態 SQL |
| 外部 API | △ HTTP client 呼叫 + URL 字面值 | △ | | ✔ | 由設定組出的 URL |
| Message Queue / Event | △ publish/subscribe 呼叫 + topic 字面值 | | 需配對生產者與消費者 | ✔ | 動態 topic |
| 微服務間呼叫 | | | 跨 repo，需服務名稱對照 | ✔ | 單一 repo 內無法確認 |
| 設定 / 基礎設施 | ✔ YAML/JSON/Dockerfile 解析 | | | | 執行環境實際值 |
| 測試對應 | ✔ 測試檔慣例 | ✔ 測試呼叫的 symbol | | ✔ 覆蓋率 | |
| 業務意圖、設計決策 | | | | | ✔ 只能由文件或 LLM **推論**，必須標為 generated |

✔ 可靠　△ 部分 / 啟發式　✘ 不可行

**核心結論**：

1. **模組、宣告、import、route、直接呼叫**可以可靠取得，這已足夠呈現架構地圖與「request → handler → service → repository」的主幹流程。
2. **多型、DI、callback** 只能給出候選（inferred），UI 必須呈現為候選而非事實。
3. **精確的跨函式資料流**在 MVP 不可行，也不應承諾。MVP 的「Data Flow」應定義為「呼叫路徑 + 簽章型別（輸入/輸出 shape）」，而不是值的追蹤。
4. **微服務、跨 repo、動態行為**需要 runtime trace（OpenTelemetry），延後到 MVP 之後。

## 2. 分析技術比較

| 方案 | 能力 | 需執行 / 建置目標專案？ | 跨語言 | 適合角色 |
|---|---|---|---|---|
| tree-sitter | 容錯語法樹、tags query | 否 | 100+ 語言 | **所有語言的語法底層**；新語言的最低支援等級 |
| TypeScript Compiler API | TS/JS 完整型別與符號解析 | 否（不安裝依賴時外部套件型別降級，專案內部仍可解析） | 只有 TS/JS | **MVP 語言的語意分析器** |
| SCIP 索引器 | 精確 definition/reference | scip-java、scip-clang、rust-analyzer **會執行 build**；scip-typescript 建議先 `npm install`（會跑 install script） | 多語言 | 未來作為**可選的匯入格式**（使用者在自己的 CI 產生後提供），不由本工具執行 |
| LSIF | 已被 SCIP 取代 | | | 不採用 |
| LSP（multilspy、SolidLSP） | definition/references | 依 server：jdtls 會跑 Gradle、rust-analyzer 會跑 build.rs | 多語言 | 不採用為 MVP 依賴：安全邊界難控制、需啟動多個 server |
| Jelly | JS/TS 靜態 call graph（研究級，BSD-3） | 否 | JS/TS | P2 Spike 的**比較基準**；可能作為補充 |
| PyCG | Python 靜態 call graph，宣稱不 import / 不執行 | 否 | Python | 第二語言候選 |
| Joern | Code Property Graph（AST+CFG+PDG），多語言 dataflow | 否（source frontends） | 多語言 | 未來進階資料流的候選；JVM 依賴重，不適合 MVP |
| CodeQL | 深度 dataflow | 編譯語言需 build | 多語言 | **不可整合**：授權只允許分析 OSI 開源專案，禁止與其他軟體整合再散布 |
| Semgrep CE / Opengrep | 樣式比對，CE 只有函式內 dataflow | 否 | 30+ | 未來風險線索偵測的候選（LGPL，以子程序呼叫）；**semgrep-rules 授權禁止再散布** |
| ast-grep | 結構化搜尋 / 樣式擷取 | 否 | tree-sitter 語言 | 框架樣式擷取的候選（例如 route decorator） |
| Runtime / OpenTelemetry | 實際執行路徑 | 是（使用者自行執行） | 全部 | MVP 後：**匯入使用者自行產生的 trace**，工具本身不執行 |
| LLM | 摘要、命名、意圖推論 | 否 | 全部 | 只產生 `generated` 描述；**不建立結構邊** |

## 3. 困難情境與策略

| 情境 | MVP 策略 | 後續 |
|---|---|---|
| Dependency Injection | NestJS 不在 MVP 框架內；遇到時以 inferred edge 呈現建構子注入的型別候選 | 框架偵測器 plugin |
| Interface dispatch | 列出所有實作為 inferred 候選，標示候選數；> 5 個時折疊 | runtime trace 確認 |
| Reflection / 動態 require | 記錄為 `unknown`，在 Flow 中呈現「?」節點 | runtime trace |
| 動態語言（JS 無型別） | `allowJs` + JSDoc 型別；失敗時降為 tree-sitter 名稱比對（inferred） | |
| Async workflow（Promise、event emitter） | `await f()` 視為一般呼叫；`emitter.on('x')` 與 `emit('x')` 以字面值配對（inferred） | queue / event 偵測器 |
| Microservices / 跨 repo | 不支援；HTTP client 呼叫只建立 `external` 節點 | 多 repo workspace + trace |
| Monorepo | 以 workspace（pnpm/npm/yarn workspaces、tsconfig references）切成 module | |
| 生成程式碼 / minified | 依 `.gitattributes linguist-generated`、檔頭標記、行長啟發式排除 | |

## 4. AI / LLM 的角色

| 工作 | 確定性分析 | LLM | 結論 |
|---|---|---|---|
| 結構（模組、呼叫、import、route） | ✔ | ✘（研究證實劣於靜態工具） | 只用確定性分析 |
| 模組職責摘要 | △ 名稱、README、註解 | ✔ | LLM 可選，標為 generated，必須引用 evidence |
| 架構辨識（分層、模式） | △ 目錄慣例 + 依賴方向 | ✔ | 先用規則；LLM 可選 |
| 業務流程解釋 | Flow 路徑本身 | ✔ 敘述文字 | LLM 敘述必須逐句引用 Flow 步驟 |
| Quest 生成 | ✔ 由入口點與 Flow 產生（「追蹤 POST /orders」） | △ 標題與說明 | **MVP 用模板生成，不需 LLM** |
| 風險分析 | ✔ 指標（循環依賴、fan-in/out、未處理的 Promise） | △ 線索 | 只呈現有指標依據的線索；不讓 LLM 宣稱漏洞 |
| 遊戲世界生成 | ✔ 佈局演算法 | ✘ | 確定性，才能可重現 |
| 自然語言問答 | | ✔ | MVP 之後；可透過 MCP 讓使用者既有的 AI 工具查詢 IR |

**AI 不是必要依賴**：MVP 所有核心功能（地圖、Flow、Quest、原始碼跳轉、搜尋）在沒有 AI 時都能運作。AI 只增加摘要文字。這同時解決成本、隱私、可重現性與離線使用的問題。設計見 `architecture/ai-integration.md`。

## 5. 遊戲世界與視覺化可行性

- **佈局**：架構地圖 = 依 module 分區的穩定佈局（階層式分組 + 區內 graph layout）；Flow = 由左到右的 layered layout（ELK layered 或 dagre）。兩者都是成熟演算法。
- **規模**：Sigma.js（WebGL）與 PixiJS 可處理上萬節點；DOM 型（React Flow）適合數百至低千節點（未查證具體上限，需 P5 量測）。大型系統以「語意縮放」分層：repo → module → file → symbol，畫面上同時顯示的節點數維持在數百以內。
- **遊戲引擎**（Phaser、Godot、Bevy）：沒有 graph 原語，Godot 的 web export 檔案大、只支援 Compatibility renderer。**在 pilot 研究證明「角色移動」有價值之前，不需要遊戲引擎。**

## 6. 正確性與可信度機制

見 `architecture/codebase-model.md` §4（Evidence / Confidence）與 `engineering/testing-strategy.md`（Ground Truth 與 precision/recall 量測）。要點：

1. 每個 node / edge 至少一筆 evidence（file + line range + analyzer）。
2. 五級信心：confirmed / inferred / observed / generated / unknown。
3. LLM 不能建立結構邊；LLM 的引用必須能解析到既存 evidence，否則丟棄。
4. 不完整性必須可見：未解析的呼叫以「?」呈現，Flow 截斷要標示。
5. 以人工標註的 Ground Truth 語料持續量測 precision / recall，並在回歸測試中防止退步。

## 7. 可行性判定

| 能力 | 判定 | 依據 | 驗證 Phase |
|---|---|---|---|
| TS/Express 專案的模組、入口、直接呼叫 | 可行（高信心） | TS Compiler API 不需執行即可解析；route 是有限語法模式 | P2 |
| 從 route 到資料存取層的主幹 Flow | 可行（中信心） | 取決於 method 呼叫的型別可解析比例 | P2 |
| 跨函式資料流（值追蹤） | MVP 不可行 | 需 inter-procedural 分析；研究級工具才有 | 延後 |
| 微服務 / 動態行為 | MVP 不可行 | 需 runtime | 延後 |
| AI 摘要且無虛構引用 | 可行 | 以機制保證（引用驗證），而非模型能力 | P7 |
| 互動導覽優於傳統方式 | **未知** | 沒有直接證據 | P6 |
