# T-P2-06 TS 7 / Compiler API 未來性調查

查證日期：2026-12-18。來源皆為官方（Microsoft TypeScript 部落格、microsoft/TypeScript issue、npm registry 的 `typescript` 套件本身）。npm 套件內容以 `npm pack` 下載後只讀檔案，未安裝、未執行。

## 事實

| # | 事實 | 來源 |
|---|---|---|
| F1 | TS 7.0（2026-07-08）不附程式化 API：「While TypeScript 7.0 is here, it does not ship with an API.」並預告 7.1 會有「new (and different) API」 | [Announcing TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) |
| F2 | 6.0 API 以 `@typescript/typescript6` 並行提供（re-exports the TypeScript 6.0 API，另有 `tsc6`），給仍需程式化存取的工具使用；文中未給 6.x 的維護期限或支援政策 | 同上 |
| F3 | 6.0 是最後一個以 JavaScript 程式碼為基礎的版本；npm 上 `typescript@6.0.3`、`@typescript/typescript6@6.0.2`（最後發布 2026-07-06）仍可取得，未標 deprecated | [TypeScript 部落格索引](https://devblogs.microsoft.com/typescript/)；`npm view` |
| F4 | 7.1 Beta 2026-10-20、RC 2026-12-04；npm `typescript@7.1.2` 於 2026-12-17 發布並成為 `latest`（查證時部落格尚無 7.1 正式版公告） | 日期取自 [7.1 RC](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/) 公告、部落格索引與 `npm view typescript time`；[7.1 Iteration Plan #63703](https://github.com/microsoft/TypeScript/issues/63703) 只列計畫日期（Beta 10-06、RC 12-01、Stable「2026-12-??」） |
| F5 | 7.1 API 進入點：`typescript/sync`、`typescript/async`、`typescript/fs`、`typescript/ast`（含 factory、is）、`typescript/wasm`（Experimental） | 7.1 RC 公告；`typescript@7.1.2` 的 `package.json` exports |
| F6 | 與 6.0 不相容：「A number of utility APIs and random program/checker methods are missing.」官方另有內部 script 對照 6.0 `typescript.d.ts` 以逐一分流缺漏的函式；文件是另一項承諾：「Docs are coming and will be available by the 7.1 stable release」，重點在與 TS 6 API 的差異 | [API status as of 7.1 beta #64709](https://github.com/microsoft/TypeScript/issues/64709) |
| F7 | 相容性承諾：「After 7.1 stable, we intend to keep all API changes backward compatible during the 7.x series」；client/server 通訊協定是實作細節，可能在 minor 版變動；watch、incremental、build orchestrator API 不在 7.1 穩定範圍 | #64709 |
| F8 | 7.1.2 的 sync / async client 都以 `child_process.spawn` 啟動 Go 原生執行檔：sync client 經 pipe 使用 MessagePack 的 tuple 協定（`dist/api/syncChannel.js`），async client 經 STDIO 或 Unix socket 使用 JSON-RPC（`dist/api/async/client.js`）。另有實驗性 WebAssembly 版：`typescript/wasm` 只是載入器（`dist/wasm`，以 `WebAssembly.instantiate` 在同一程序內執行，無 spawn），wasm 本體在另一個套件 `@typescript/typescript-wasip1` | `typescript@7.1.2` 套件原始檔；7.1 RC 公告 |
| F9 | 本 spike 用到的 checker 方法（`getSymbolAtLocation`、`getAliasedSymbol`、`getTypeAtLocation`、`getShorthandAssignmentValueSymbol`、`getTypeFromTypeNode`）都在 7.1.2 的協定定義（`dist/api/proto.generated.d.ts`）中；另有批次版 `getTypeAtLocations`。`ts.resolveModuleName` 也在協定中。spike 以 `ts.createProgram`／`ts.createSourceFile` 建 in-memory program，對應新 API 的 `typescript/sync` client 加上 `typescript/fs` 的檔案系統 callback（F10），兩者的逐一對應未驗證 | 同上；`grep checker\. spikes/p2` |
| F10 | 檔案系統可由 client 端 callback 提供；`serverFS.error` sentinel 可讓伺服器存取作業系統檔案系統時直接 panic | `dist/api/fsCallbacks.d.ts` |

## 回答

**(1) 目前的 API 可用到何時？**
官方沒有公布 6.x 的終止日期（F2、F3）。6.0 API 以並行套件持續提供，查證時仍可安裝、未 deprecated。實務上的期限不是套件下架，而是語法：6.0 的 parser 不會再更新，被分析的 repo 一旦使用 7.x 才有的語法或設定，6.0 的解析就會開始出錯或失準。目前沒有證據顯示這會在 v0.1.0（P8）之前發生，但無法給出保證日期。

**(2) 遷移路徑**
遷移目標是 7.1 的 `typescript/sync` API（F5）。本 spike 依賴的 checker 方法在新協定中都有對應（F9），虛擬檔案系統也可用 callback 提供（F10），所以「由 stdin 建 in-memory program」的做法在概念上可以移植。但它不是 drop-in（F6），而且有兩個代價：

- **子程序**：sync／async client 會 spawn Go 執行檔（F8）。這違反 P2 門檻 C5（不建立子程序）、lint 安全規則（child_process 只在 `cli/src/git.ts`）與 CR-011 的 `--permission` 沙箱。改走此路須 L3 變更（安全邊界），或改用尚屬實驗性的 WebAssembly 版。
- **效能**：每次 checker 呼叫都是一次 RPC。本 spike 每個 call site 會呼叫好幾次 `getSymbolAtLocation`，遷移時必須改用批次呼叫，否則 C6 的時間門檻有風險（未量測）。

7.x 的 API 承諾在 7.1 正式版後向後相容（F7），所以等官方承諾的「與 TS 6 API 差異」文件（F6）出來再遷移，成本較低。

**(3) 對 A-11 的結論**
A-11「TS Compiler API（5.x）在可預見的未來仍可用」：**部分成立**。

- 成立的部分：6.0 API 在可預見的範圍內仍可取得與使用，P3–P8 繼續鎖 `typescript@~6.0.3`，不需要因 T-P2-06 改變計畫。
- 不成立的部分：6.0 已凍結，不會再跟上新語法，長期必須遷移到 7.x API；而 7.x API 預設以子程序運作，與現行安全邊界衝突。
- 建議：analyzer 繼續只透過 `packages/lang-typescript` 存取 TS API（介面隔離，R-12 緩解方式不變）；遷移列為 v0.1.0 之後的獨立工作，屆時以 L3 變更決定採用子程序（調整安全設計）或 WebAssembly 版。每季檢查 `@typescript/typescript6` 的狀態與 WebAssembly 版是否脫離實驗性。

## 未查證

- 6.x 的正式支援政策或終止日期：官方來源未提及。
- 7.1 正式版公告：查證時部落格最新為 RC；正式版只有 npm 發布紀錄（F4）。
- F6 承諾的「與 TS 6 API 差異」文件是否已發布：7.1.2 已上 npm，此承諾已到期，但未查證文件是否存在。
- 新 API 的實際效能與 WebAssembly 版在 Node 權限模型下能否執行：未量測、未執行。
