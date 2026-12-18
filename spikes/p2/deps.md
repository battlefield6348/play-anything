# T-P2-05 有／無依賴的差異

量測日期：2026-12-18。命令：`DEPS=<已安裝依賴的 clone 目錄> sh spikes/p2/deps.sh`。輸出：`spikes/p2/out/deps/`（gitignored）。

## 安裝方式（只用於量測，不是產品行為）

依負責人決定（2026-12-18）：在 clone 的另一份副本上安裝，原 clone 不動；安裝在 Docker（`node:24-slim`）內以非 root 執行，安裝階段連網，分析階段不在容器內。

| Repo | 套件管理器 | 命令與防護 |
|---|---|---|
| clickstack-api | yarn 4.13.0 | `corepack yarn install --mode=skip-build`；`YARN_ENABLE_SCRIPTS=false` |
| actual-sync-server | yarn 4.19.0 | 同上 |
| verdaccio | pnpm 12.3.4 | `corepack pnpm install --ignore-scripts --ignore-pnpmfile --frozen-lockfile` |

backlog 原寫 `npm ci --ignore-scripts`；三個 repo 都不是 npm（lockfile 為 yarn.lock／pnpm-lock.yaml），改用各自的套件管理器，同樣不執行任何 script。

**yarn 的額外防護：** 兩個 yarn repo 的 `.yarnrc.yml` 都設 `yarnPath`（執行 repo 內附的 yarn 執行檔），actual 另載入 repo 內的 plugin（`.yarn/plugins/strip-publish-config.cjs`）。照預設安裝會執行被分析 repo 的程式碼，因此：
- `YARN_IGNORE_PATH=1`：不用 repo 內附的 yarn，由 corepack 下載官方同版本；
- `YARN_RC_FILENAME=.pa-yarnrc.yml`：只讀我們寫的設定（`nodeLinker: node-modules`、`enableScripts: false`），repo 的 `.yarnrc.yml` 與其中的 plugin 不被載入；
- 安裝前確認：`yarn config get yarnPath` 為 null、`yarn plugin runtime` 只有 yarn 內建 plugin、`enableScripts` 為 false。

**擷取器的改動：** 設 `PA_DEPS=<dir>` 時，`node_modules` 下的檔案從該目錄讀取（含 symlink 的 realpath，以支援 pnpm），並納入 `@types/node`；沙箱另開放讀取該目錄。未設時行為不變（`extract.sh` 的分數不變）。

## 結果

依賴確實載入：program 中來自 `node_modules` 的宣告檔 clickstack-api 1188、verdaccio 755、actual-sync-server 726 個。

| Repo | Call recall（無 / 有） | 抽樣 recall（無 / 有） | Route recall（無 / 有） | Flow exact（無 / 有） |
|---|---|---|---|---|
| clickstack-api | 1.000 (77/77) / 1.000 (77/77) | 1.000 (15/15) / 1.000 (15/15) | 1.000 / 1.000 | 1.000 / 1.000 |
| verdaccio | 1.000 (291/291) / 1.000 (291/291) | 1.000 (32/32) / 1.000 (32/32) | 1.000 / 1.000 | 0.667 / 0.667 |
| actual-sync-server | 1.000 (129/129) / 1.000 (129/129) | 1.000 (28/28) / 1.000 (28/28) | 1.000 / 1.000 | 1.000 / 1.000 |

**recall 差距為 0。** GT 只計 repo 內的呼叫，擷取器解析這些呼叫靠的是 repo 自己的原始碼，不需要第三方型別。call edge 總數幾乎不變（clickstack 1754 → 1754、verdaccio 1467 → 1468、actual 780 → 780）。這個結論同樣是樣本內（見 `progress.md` §5）。

依賴真正影響的是**型別為 any 的呼叫點**（產品會顯示為 unknown，或無法分辨是否為外部呼叫）：

| Repo | 無依賴 | 有依賴 | 只在無依賴時為 any |
|---|---|---|---|
| clickstack-api | 6,341 | 979 | 5,362 |
| verdaccio | 2,564 | 332 | 2,232 |
| actual-sync-server | 1,296 | 137 | 1,159 |

有依賴時為 any 的呼叫點，無依賴時也全是 any（沒有反向的情況）。

## 遺漏原因分類

兩種情況在 GT 上的 call FN 都是 0，無法照字面「分類至少 10 個 FN」。改為分類**有依賴仍為 any** 的呼叫點：這些是產品在最佳條件（已安裝依賴）下仍會顯示為 unknown 的地方，也是保留測試集上最可能出現遺漏的位置。每筆都看過原始碼。

| # | 呼叫點 | 原因 |
|---|---|---|
| 1 | clickstack `utils/zod.ts:199` `QueryExpressionDashboardFilterSchema.omit` | A：workspace 套件 `@hyperdx/common-utils` 以 `dist/` 路徑 import，未 build 不存在 |
| 2 | clickstack `utils/zod.ts:454` `LineInterpolationSchema.optional` | A |
| 3 | clickstack `controllers/sources.ts:98` `parseResult.error.errors.map` | A（`SourceSchemaNoId` 來自 common-utils `dist/`，`safeParse` 結果因此為 any） |
| 4 | clickstack `external-api/v2/utils/dashboards.ts:1503` `isTraceSource` | A |
| 5 | clickstack `external-api/v2/utils/dashboards.ts:268` `series.map` | A（值由 common-utils 型別推導） |
| 6 | verdaccio `middleware/.../web/security.ts:33` `res.getHeader` | B：參數沒有型別註記（`setSecurityWebHeaders(_req, res, next)`） |
| 7 | verdaccio `loaders/src/utils.ts:43` `message[0].includes` | C：明確寫成 any（`catch (err: any)` 衍生的值） |
| 8 | verdaccio `logger/src/logger.ts:164` `destination.once` | 未查明：參數型別為 `NodeJS.WritableStream \| undefined`，`@types/node` 已載入，仍為 any |
| 9 | actual `services/user-service.ts:29` `getAccountDb().first` | D：JavaScript 模組沒有型別（`account-db.js` 的 `let _accountDb;`） |
| 10 | actual `accounts/password.js:134` `accountDb.first` | D |
| 11 | actual `account-db.js:141` `accountDb.mutate` | D |
| 12 | actual `sync-simple.ts:79` `merkle.insert` | A：workspace 套件 `@actual-app/crdt` 的 `types` 指向 `dist/`，未 build |

主要原因：
- **A. workspace 套件的型別指向 build 產物**（6/12）：不 build 就沒有；build 會執行 repo 的程式碼，不允許。TS spike 對「套件名稱 → `src/`」的推斷只涵蓋 scope 內、以套件根路徑 import 的情況，`@hyperdx/common-utils/dist/...` 這種直接寫 `dist/` 的子路徑不在其中。這是 P3 可改進的點（`dist/` → `src/` 的對應），但屬推斷，須標為 inferred。
- **B／C. 原始碼本身沒有型別或寫成 any**（2/12）：安裝依賴也無法改善，只能顯示為 unknown。
- **D. JavaScript 檔案**（3/12）：沒有 JSDoc 的 JS 推斷力有限。

只在無依賴時為 any 的呼叫點（抽樣：`app.use`、Mongoose `findOne().populate`、zod `z.string`、`process.on`、`path.join`、`res.status`）都是第三方函式庫或 Node 內建的呼叫，不是 repo 內的呼叫，所以不影響 call recall，但影響產品能否把它們標為「外部」而不是 unknown。

## 對 P2 的意義

- 產品「不安裝依賴」的決策（安全設計）在 call recall 上沒有可量測的代價（本語料、樣本內）。
- 代價在 unknown 的數量：無依賴時 any 呼叫點約為有依賴的 6.5–9.5 倍。產品必須把「呼叫第三方函式庫」與「無法判斷」分開呈現，否則 unknown 會淹沒畫面；T-P3 的 call 分類應以 import 來源（外部套件）判斷，而不只看型別。
- 本量測沒有區分 any 呼叫點中，哪些其實是 repo 內呼叫（真正的遺漏）。保留測試集（`progress.md` §5 的建議）是確認這一點的方式。
