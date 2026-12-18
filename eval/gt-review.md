# GT 人工核對紀錄（T-P1-09）

> 對象：`fixtures/*/ground-truth.json`（3 個）與 `eval/gt/*.json`（3 個）。核對規則以 `eval/GT-CONVENTIONS.md` 為準。
> 真實 repo 一律在固定 commit（`eval/repos.json`）的 clone 上以純文字讀取，未執行其中任何程式。

## 1. 第二位核對者（reviewer subagent，2026-12-18）

5 個獨立的 reviewer subagent 逐條比對原始碼（不抽樣）：3 個 fixture 一組、clickstack-api、actual-sync-server 各一組，verdaccio 分為 symbols / calls / entrypoints / flows 與 `sample` 兩組。verdaccio 的 DELETE dist-tag 與 PUT reset_password 兩條 flow 的深層部分已逐行讀過。

| GT | 條目數 | 不一致 |
|---|---|---|
| express-basic | 84 | 0 |
| express-layered | 146 | 0 |
| express-hard | 133 | 0 |
| clickstack-api | 275 | 0 |
| verdaccio | 704 | 11 |
| actual-sync-server | 380 | 0 |
| **合計** | **1722** | **11（0.64%）** |

條目數為 symbols、imports、calls、entrypoints、flows、patterns、sample 的總和（修正前）。另以 `pnpm gt:sample <repo> --check` 確認三個 repo 的 `sample` 與固定 seed 的抽樣一致（clickstack-api 11172 中 100、verdaccio 5569 中 100、actual-sync-server 2984 中 100）。

### 1.1 不一致與修正

11 筆皆為同一類：entrypoint 的 middleware 是 repo 內工廠的回傳值，但工廠呼叫本身未標在 `calls`（違反 Entrypoints「包裝函式或工廠在 repo 內時，外層呼叫另外在 `calls` 標一筆」）。已補上 11 筆 call 與其目標的 10 個 symbol。這些行原本都未標註，因此修正前不影響 `pnpm eval` 計分；每行只有這一個 repo 內呼叫，不需依「同行全標」補標其他呼叫。

| # | from → to | 位置 |
|---|---|---|
| 1 | `server.ts#defineAPI` → `dotfiles.ts#dotfiles` | `packages/server/express/src/server.ts:83` |
| 2 | `defineAPI` → `error.ts#errorReportingMiddleware` | `server.ts:85` |
| 3 | `defineAPI` → `log.ts#log` | `server.ts:89` |
| 4 | `defineAPI` → `user-agent.ts#userAgent` | `server.ts:95` |
| 5 | `defineAPI` → `auth.ts#Auth.apiJWTmiddleware` | `server.ts:144` |
| 6 | `api/src/index.ts#default` → `require-otp.ts#requireOtp` | `packages/api/src/index.ts:89` |
| 7 | `index.ts#default` → `token-auth.ts#enforceGeneratedTokenMetadata` | `index.ts:91` |
| 8 | `index.ts#default` → `antiLoop.ts#antiLoop` | `index.ts:92` |
| 9 | `dist-tags.ts#default` → `allow.ts#allow` | `packages/api/src/dist-tags.ts:19` |
| 10 | `dist-tags.ts#default` → `allow.ts#allow.<anonymous>@18` | `dist-tags.ts:65` |
| 11 | `web/src/middleware.ts#default` → `unknown`（`auth` 為未標型別的參數） | `packages/web/src/middleware.ts:60` |

### 1.2 慣例未明確規定之處（不計為不一致）

核對者依現行 GT 的處理判斷皆合理，但 `GT-CONVENTIONS.md` 未明文規定。是否補進慣例，留待負責人決定（若補，依 `change-management.md` 處理）：

1. 不含函式的 class 欄位（`HttpError.status` 等）不是 symbol。
2. `app.use('/x', require(<非字面值>))` 只標 `dynamic`；單純的 `app.use('/api', router)` 只標 `router-mount`，不標 `global-middleware`。
3. 有 overload 的函式，`range` 只涵蓋實作（clickstack `getTeam`）。
4. 函式回傳的物件字面值內的方法不是 symbol，其中的呼叫歸給外層函式（clickstack `createAesGcmProvider`）。
5. 未標型別的 `let` 持有外部套件物件時，其方法呼叫視為外部，不標 `unknown`（clickstack `backendProbeCache`）。
6. 由未標型別的 JS 函式取得的值視為 `any`（actual `getAccountDb()`）；目前只寫在該 GT 的 `notes`。
7. 由集合取出的值同時符合「容器內函式屬性 → `unknown`」與「`new Promise` 的 `reject` → 外部」時，以前者為準（actual sample 25）。
8. 存在 repo 變數中的 npm 工廠 middleware（`expressWinston.logger(...)`、`rateLimit(...)`）視為第三方。
9. 中間隔著非 symbol callback 的具名函式命名（actual `<anonymous>@488.safeReject`）。
10. `package.json` `imports` 指向 `.js` 而實際檔案為 `.ts` 時，解析到 `.ts`。
11. 宣告回傳型別為 `Function`（非 `any`）的工廠，其回傳值的呼叫仍為 `confirmed`（verdaccio `allow`）。
12. 非 middleware 的工廠（`handleActionWithPublishFallback`）回傳的匿名函式不是 symbol。
13. `options.x ?? repoFn` 視為參數，標 `unknown`（verdaccio `getUsername`）。
14. 只傳給 `req.socket.on` 的具名內部函式（verdaccio `log.log.logAbortedRequest` 等）未列為 symbol；不在任何 flow 或標註行上，不影響計分。
15. 以交集型別 alias 宣告的 `implements` 視為明確實作（verdaccio `LocalFS`）。
16. plugin 介面以 method signature 宣告時，從陣列取出後的呼叫為 `inferred`，非 `unknown`。
17. 條件式註冊的 route 與 middleware 以條件成立來追蹤。

## 2. 負責人抽查（≥ 20%）

抽查單位為會被計分的標註（負責人 2026-12-18 決定，CR-010）：`calls`、`imports`、`entrypoints`、`sample`（symbols 與 flows 由這些推導，第二位核對者已全數核對）。每個 GT 的每一類各取 `ceil(20%)` 筆，依 `sha256("gt-review-v1:<GT 路徑>:<類別>:<JSON 條目>")` 排序取最小者，與條目在陣列中的位置無關。清單以 §1.1 修正後的 GT 產生。

合計 **229 / 1112 筆（20.6%）**。核對時打勾；不一致者在 §2.2 記錄。真實 repo 的連結指向固定 commit。

### 2.1 抽查結果

| 抽查筆數 | 不一致 | 不一致率 | 門檻 | 結論 |
|---|---|---|---|---|
| 229 | 0 | 0% | ≤ 2% | PASS |

### 2.2 不一致與修正

| 條目 | GT | 正確應為 | 修正 commit |
|---|---|---|---|
| — | 無 | | |

### 2.3 簽核

負責人：Ryan Chin　日期：2026-12-18

（抽查結果與簽核依負責人 2026-12-18 於工作 Session 的回覆填入：229 筆皆已核對，0 筆不一致。）

## 3. 抽查清單
### express-basic


calls（2 / 9）

- [x] calls[3] `fixtures/express-basic/src/handlers/books.ts:13` `src/handlers/books.ts#createBook` → `src/data/store.ts#insertBook` (confirmed)
- [x] calls[5] `fixtures/express-basic/src/handlers/books.ts:19` `src/handlers/books.ts#removeBook` → `src/data/store.ts#deleteBook` (confirmed)

imports（3 / 14）

- [x] imports[0] `src/server.ts` → `src/app.ts`
- [x] imports[4] `src/app.ts` → `src/routes/authors.ts`
- [x] imports[10] `src/routes/authors.ts` → `src/middleware/auth.ts`

entrypoints（2 / 7）

- [x] entrypoints[3] POST /books → handler `src/handlers/books.ts#createBook`; middleware [`src/middleware/logger.ts#requestLogger`, `src/middleware/auth.ts#requireApiKey`, `src/middleware/validate.ts#validateBook`]
- [x] entrypoints[4] GET /books/:id → handler `src/handlers/books.ts#getBook`; middleware [`src/middleware/logger.ts#requestLogger`]

### express-layered


calls（6 / 30）

- [x] calls[8] `fixtures/express-layered/src/routes/loans.ts:8` `src/routes/loans.ts#<module>` → `src/middleware/require-role.ts#requireRole` (confirmed)
- [x] calls[10] `fixtures/express-layered/src/controllers/tool-controller.ts:8` `src/controllers/tool-controller.ts#ToolController.list` → `src/services/tool-service.ts#ToolService.listTools` (confirmed)
- [x] calls[11] `fixtures/express-layered/src/controllers/tool-controller.ts:12` `src/controllers/tool-controller.ts#ToolController.show` → `src/services/tool-service.ts#ToolService.getTool` (confirmed)
- [x] calls[17] `fixtures/express-layered/src/services/tool-service.ts:13` `src/services/tool-service.ts#ToolService.getTool` → `src/repositories/memory-tool-repository.ts#MemoryToolRepository.find` (inferred)
- [x] calls[24] `fixtures/express-layered/src/repositories/file-tool-repository.ts:13` `src/repositories/file-tool-repository.ts#FileToolRepository.find` → `src/repositories/file-tool-repository.ts#FileToolRepository.load` (confirmed)
- [x] calls[25] `fixtures/express-layered/src/repositories/file-tool-repository.ts:17` `src/repositories/file-tool-repository.ts#FileToolRepository.load` → `src/repositories/file-tool-repository.ts#parseTools` (confirmed)

imports（8 / 37）

- [x] imports[2] `src/app.ts` → `src/routes/index.ts`
- [x] imports[13] `src/middleware/authenticate.ts` → `src/domain/errors.ts`
- [x] imports[15] `src/middleware/require-role.ts` → `src/domain/errors.ts`
- [x] imports[28] `src/services/index.ts` → `src/services/loan-service.ts`
- [x] imports[29] `src/services/index.ts` → `src/services/tool-service.ts`
- [x] imports[31] `src/services/loan-service.ts` → `src/domain/types.ts`
- [x] imports[32] `src/services/loan-service.ts` → `src/repositories/loan-repository.ts`
- [x] imports[36] `src/services/tool-service.ts` → `src/repositories/tool-repository.ts`

entrypoints（1 / 4）

- [x] entrypoints[0] GET /api/tools → handler `src/routes/tools.ts#<anonymous>@6`; middleware [`src/middleware/request-id.ts#requestId`]

### express-hard


calls（8 / 37）

- [x] calls[5] `fixtures/express-hard/src/container.ts:21` `src/container.ts#<module>` → `src/container.ts#Container.register` (confirmed)
- [x] calls[8] `fixtures/express-hard/src/container.ts:22` `src/container.ts#<module>` → `src/services/runner.ts#JobRunner.constructor` (confirmed)
- [x] calls[10] `fixtures/express-hard/src/container.ts:15` `src/container.ts#Container.resolve` → (no target) (unknown)
- [x] calls[13] `fixtures/express-hard/src/controllers/jobs.ts:17` `src/controllers/jobs.ts#jobs.act` → (no target) (unknown)
- [x] calls[15] `fixtures/express-hard/src/controllers/jobs.ts:29` `src/controllers/jobs.ts#jobs.outline` → `src/domain/steps.ts#describeStep` (confirmed)
- [x] calls[18] `fixtures/express-hard/src/domain/steps.ts:5` `src/domain/steps.ts#describeStep` → `src/domain/groups.ts#describeGroup` (confirmed)
- [x] calls[25] `fixtures/express-hard/src/plugins/index.ts:3` `src/plugins/index.ts#loadPlugin` → (no target) (unknown)
- [x] calls[28] `fixtures/express-hard/src/routes/jobs.ts:14` `src/routes/jobs.ts#<anonymous>@12` → (no target) (unknown)

imports（6 / 29）

- [x] imports[4] `src/app.ts` → `src/plugins/index.ts`
- [x] imports[8] `src/container.ts` → `src/services/runner.ts`
- [x] imports[11] `src/domain/groups.ts` → `src/domain/steps.ts`
- [x] imports[21] `src/routes/jobs.ts` → `src/lib/request-counter.ts`
- [x] imports[23] `src/services/queue.ts` → `src/events.ts`
- [x] imports[26] `src/services/runner.ts` → `src/lib/retry.ts`

entrypoints（1 / 4）

- [x] entrypoints[0] GET ${config.base + '/status'} → handler `src/controllers/jobs.ts#jobs.status`; middleware []

### clickstack-api


calls（16 / 78）

- [x] calls[1] [packages/api/src/controllers/connection.ts:116](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/controllers/connection.ts#L116) `packages/api/src/controllers/connection.ts#resolveUpdatedPassword` → `packages/api/src/controllers/connection.ts#resolveUpdatedPassword.normalize` (confirmed)
- [x] calls[2] [packages/api/src/controllers/connection.ts:116](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/controllers/connection.ts#L116) `packages/api/src/controllers/connection.ts#resolveUpdatedPassword` → `packages/api/src/controllers/connection.ts#resolveUpdatedPassword.normalize` (confirmed)
- [x] calls[3] [packages/api/src/controllers/promql.ts:127](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/controllers/promql.ts#L127) `packages/api/src/controllers/promql.ts#buildPrometheusRequest` → `packages/api/src/controllers/promql.ts#joinPrometheusUpstreamUrl` (confirmed)
- [x] calls[7] [packages/api/src/controllers/promql.ts:545](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/controllers/promql.ts#L545) `packages/api/src/controllers/promql.ts#probePrometheusHttpApi` → `packages/api/src/controllers/promql.ts#InconclusiveProbeError` (confirmed)
- [x] calls[8] [packages/api/src/controllers/promql.ts:551](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/controllers/promql.ts#L551) `packages/api/src/controllers/promql.ts#probePrometheusHttpApi` → `packages/api/src/controllers/promql.ts#buildPrometheusRequest` (confirmed)
- [x] calls[17] [packages/api/src/controllers/savedSearch.ts:93](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/controllers/savedSearch.ts#L93) `packages/api/src/controllers/savedSearch.ts#deleteSavedSearch` → `packages/api/src/controllers/alerts.ts#deleteSavedSearchAlerts` (confirmed)
- [x] calls[21] [packages/api/src/mcp/app.ts:72](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/app.ts#L72) `packages/api/src/mcp/app.ts#<anonymous>@46` → `packages/api/src/utils/instrumentation.ts#setBusinessContext` (confirmed)
- [x] calls[30] [packages/api/src/middleware/auth.ts:164](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/middleware/auth.ts#L164) `packages/api/src/middleware/auth.ts#isUserAuthenticated` → `packages/api/src/utils/instrumentation.ts#setBusinessContext` (confirmed)
- [x] calls[31] [packages/api/src/middleware/auth.ts:168](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/middleware/auth.ts#L168) `packages/api/src/middleware/auth.ts#isUserAuthenticated` → `packages/api/src/utils/instrumentation.ts#getStaticFeatureFlags` (confirmed)
- [x] calls[32] [packages/api/src/middleware/auth.ts:170](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/middleware/auth.ts#L170) `packages/api/src/middleware/auth.ts#isUserAuthenticated` → `packages/api/src/middleware/auth.ts#nextWithQueryAttribution` (confirmed)
- [x] calls[40] [packages/api/src/routers/api/connections.ts:89](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/routers/api/connections.ts#L89) `packages/api/src/routers/api/connections.ts#<anonymous>@72` → `packages/api/src/utils/errors.ts#Api400Error.constructor` (confirmed)
- [x] calls[42] [packages/api/src/routers/api/connections.ts:136](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/routers/api/connections.ts#L136) `packages/api/src/routers/api/connections.ts#<anonymous>@134` → `packages/api/src/middleware/auth.ts#getNonNullUserWithTeam` (confirmed)
- [x] calls[53] [packages/api/src/routers/api/pinnedFilters.ts:38](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/routers/api/pinnedFilters.ts#L38) `packages/api/src/routers/api/pinnedFilters.ts#<anonymous>@27` → `packages/api/src/controllers/pinnedFilter.ts#getPinnedFilters` (confirmed)
- [x] calls[55] [packages/api/src/routers/api/savedSearch.ts:32](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/routers/api/savedSearch.ts#L32) `packages/api/src/routers/api/savedSearch.ts#<anonymous>@28` → `packages/api/src/controllers/savedSearch.ts#getSavedSearches` (confirmed)
- [x] calls[60] [packages/api/src/routers/api/sources.ts:91](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/routers/api/sources.ts#L91) `packages/api/src/routers/api/sources.ts#<anonymous>@77` → `packages/api/src/controllers/sources.ts#updateSource` (confirmed)
- [x] calls[62] [packages/api/src/routers/external-api/v2/utils/dashboards.ts:604](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/routers/external-api/v2/utils/dashboards.ts#L604) `packages/api/src/routers/external-api/v2/utils/dashboards.ts#convertToExternalTileChartConfig` → `packages/api/src/routers/external-api/v2/utils/dashboards.ts#convertToExternalTileChartConfig.stringValueOrDefault` (confirmed)

entrypoints（2 / 8）

- [x] entrypoints[2] GET /pinned-filters → handler `packages/api/src/routers/api/pinnedFilters.ts#<anonymous>@27`; middleware [`packages/api/src/api-app.ts#<anonymous>@72`, `packages/api/src/middleware/auth.ts#isUserAuthenticated`]
- [x] entrypoints[6] GET /saved-search → handler `packages/api/src/routers/api/savedSearch.ts#<anonymous>@28`; middleware [`packages/api/src/api-app.ts#<anonymous>@72`, `packages/api/src/middleware/auth.ts#isUserAuthenticated`]

sample（20 / 100）

- [x] sample[3] [packages/api/src/controllers/alerts.ts:558](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/controllers/alerts.ts#L558) col 6 `sort` → external
- [x] sample[9] [packages/api/src/mcp/app.ts:72](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/app.ts#L72) col 3 `setBusinessContext` → internal `packages/api/src/utils/instrumentation.ts#setBusinessContext`
- [x] sample[12] [packages/api/src/mcp/prompts/dashboards/helpers.ts:28](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/prompts/dashboards/helpers.ts#L28) col 13 `push` → external
- [x] sample[14] [packages/api/src/mcp/tools/alerts/schemas.ts:49](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/tools/alerts/schemas.ts#L49) col 4 `string` → external
- [x] sample[15] [packages/api/src/mcp/tools/dashboards/deleteDashboard.ts:47](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/tools/dashboards/deleteDashboard.ts#L47) col 24 `stringify` → external
- [x] sample[16] [packages/api/src/mcp/tools/dashboards/patchDashboard.ts:76](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/tools/dashboards/patchDashboard.ts#L76) col 16 `mcpUserError` → internal `packages/api/src/mcp/utils/errors.ts#mcpUserError`
- [x] sample[17] [packages/api/src/mcp/tools/dashboards/queryTiles.ts:93](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/tools/dashboards/queryTiles.ts#L93) col 12 `optional` → external
- [x] sample[18] [packages/api/src/mcp/tools/dashboards/schemas.ts:214](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/tools/dashboards/schemas.ts#L214) col 6 `boolean` → external
- [x] sample[28] [packages/api/src/mcp/tools/dashboards/validation.ts:248](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/tools/dashboards/validation.ts#L248) col 14 `push` → external
- [x] sample[35] [packages/api/src/mcp/tools/query/serviceHealth/report.ts:270](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/tools/query/serviceHealth/report.ts#L270) col 11 `hasBaseline` → internal `packages/api/src/mcp/tools/query/serviceHealth/report.ts#hasBaseline`
- [x] sample[37] [packages/api/src/mcp/tools/query/sqlBatch.ts:268](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/tools/query/sqlBatch.ts#L268) col 12 `mcpUserError` → internal `packages/api/src/mcp/utils/errors.ts#mcpUserError`
- [x] sample[39] [packages/api/src/mcp/tools/sources/describeTable.ts:67](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/tools/sources/describeTable.ts#L67) col 57 `test` → external
- [x] sample[44] [packages/api/src/mcp/utils/errors.ts:83](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/mcp/utils/errors.ts#L83) col 52 `String` → external
- [x] sample[56] [packages/api/src/routers/api/prometheus.ts:289](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/routers/api/prometheus.ts#L289) col 21 `json` → external
- [x] sample[74] [packages/api/src/tasks/checkAlerts/index.ts:1286](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/tasks/checkAlerts/index.ts#L1286) col 27 `Map` → external
- [x] sample[79] [packages/api/src/tasks/checkAlerts/providers/default.ts:144](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/tasks/checkAlerts/providers/default.ts#L144) col 20 `toObject` → external
- [x] sample[83] [packages/api/src/tasks/checkAlerts/template.ts:717](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/tasks/checkAlerts/template.ts#L717) col 22 `add` → external
- [x] sample[85] [packages/api/src/tasks/usageStats.ts:81](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/tasks/usageStats.ts#L81) col 8 `with` → external
- [x] sample[87] [packages/api/src/utils/filterSources.ts:29](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/utils/filterSources.ts#L29) col 7 `isAdhocFilter` → external
- [x] sample[93] [packages/api/src/utils/validators.ts:44](https://github.com/ClickHouse/ClickStack/blob/f85831ed98faca5107a74ea010de978f2848ad17/packages/api/src/utils/validators.ts#L44) col 22 `Address4` → external

### verdaccio


calls（77 / 382）

- [x] calls[3] [packages/api/src/dist-tags.ts:65](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/api/src/dist-tags.ts#L65) `packages/api/src/dist-tags.ts#default` → `packages/middleware/src/middlewares/allow.ts#allow.<anonymous>@18` (confirmed)
- [x] calls[8] [packages/api/src/index.ts:71](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/api/src/index.ts#L71) `packages/api/src/index.ts#default.<anonymous>@66` → (no target) (unknown)
- [x] calls[20] [packages/api/src/require-otp.ts:125](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/api/src/require-otp.ts#L125) `packages/api/src/require-otp.ts#requireOtp.<anonymous>@85` → `packages/api/src/require-otp.ts#challenge` (confirmed)
- [x] calls[27] [packages/api/src/v1/profile.ts:174](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/api/src/v1/profile.ts#L174) `packages/api/src/v1/profile.ts#default.<anonymous>@155` → `packages/core/core/src/error-utils.ts#getCode` (confirmed)
- [x] calls[33] [packages/auth/src/auth.ts:167](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L167) `packages/auth/src/auth.ts#Auth.changePassword` → (no target) (unknown)
- [x] calls[35] [packages/auth/src/auth.ts:173](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L173) `packages/auth/src/auth.ts#Auth.changePassword` → (no target) (unknown)
- [x] calls[36] [packages/auth/src/auth.ts:178](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L178) `packages/auth/src/auth.ts#Auth.changePassword` → (no target) (unknown)
- [x] calls[37] [packages/auth/src/auth.ts:182](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L182) `packages/auth/src/auth.ts#Auth.changePassword` → (no target) (unknown)
- [x] calls[39] [packages/auth/src/auth.ts:203](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L203) `packages/auth/src/auth.ts#Auth.authenticate.next` → `packages/auth/src/auth.ts#Auth.authenticate.next` (confirmed)
- [x] calls[42] [packages/auth/src/auth.ts:210](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L210) `packages/auth/src/auth.ts#Auth.authenticate.next` → (no target) (unknown)
- [x] calls[49] [packages/auth/src/auth.ts:540](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L540) `packages/auth/src/auth.ts#Auth.apiJWTmiddleware.<anonymous>@515` → `packages/auth/src/auth.ts#Auth.apiJWTmiddleware.<anonymous>@515.next` (confirmed)
- [x] calls[52] [packages/auth/src/auth.ts:548](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L548) `packages/auth/src/auth.ts#Auth.apiJWTmiddleware.<anonymous>@515` → `packages/auth/src/utils.ts#isAuthHeaderValid` (confirmed)
- [x] calls[57] [packages/auth/src/auth.ts:559](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L559) `packages/auth/src/auth.ts#Auth.apiJWTmiddleware.<anonymous>@515` → `packages/auth/src/auth.ts#Auth.handleJWTAPIMiddleware` (confirmed)
- [x] calls[62] [packages/auth/src/auth.ts:595](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L595) `packages/auth/src/auth.ts#Auth.handleAESMiddleware` → `packages/auth/src/utils.ts#getMiddlewareCredentials` (confirmed)
- [x] calls[63] [packages/auth/src/auth.ts:598](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L598) `packages/auth/src/auth.ts#Auth.handleAESMiddleware` → `packages/auth/src/auth.ts#Auth.getLegacyAuthCacheKey` (confirmed)
- [x] calls[70] [packages/auth/src/auth.ts:621](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L621) `packages/auth/src/auth.ts#Auth.handleAESMiddleware` → `packages/auth/src/auth.ts#Auth.enqueueLegacyAuthCacheWaiter` (confirmed)
- [x] calls[71] [packages/auth/src/auth.ts:629](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L629) `packages/auth/src/auth.ts#Auth.handleAESMiddleware.onAuthComplete` → `packages/auth/src/auth.ts#Auth.setLegacyAuthCacheEntry` (confirmed)
- [x] calls[76] [packages/auth/src/auth.ts:640](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L640) `packages/auth/src/auth.ts#Auth.handleAESMiddleware` → `packages/core/core/src/error-utils.ts#getInternalError` (confirmed)
- [x] calls[87] [packages/auth/src/auth.ts:732](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L732) `packages/auth/src/auth.ts#Auth.getLegacyAuthCacheKey` → `packages/auth/src/utils.ts#parseAuthTokenHeader` (confirmed)
- [x] calls[89] [packages/auth/src/auth.ts:766](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L766) `packages/auth/src/auth.ts#Auth.setLegacyAuthCacheEntry` → `packages/auth/src/auth.ts#Auth.getLegacyAuthCacheTtlMs` (confirmed)
- [x] calls[95] [packages/auth/src/auth.ts:810](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/auth.ts#L810) `packages/auth/src/auth.ts#Auth.webUIJWTmiddleware.<anonymous>@788` → `packages/auth/src/utils.ts#isAuthHeaderValid` (confirmed)
- [x] calls[113] [packages/auth/src/tfa-store.ts:265](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/tfa-store.ts#L265) `packages/auth/src/tfa-store.ts#TfaStore.verify` → `packages/auth/src/tfa-store.ts#TfaStore.get` (confirmed)
- [x] calls[114] [packages/auth/src/tfa-store.ts:271](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/tfa-store.ts#L271) `packages/auth/src/tfa-store.ts#TfaStore.verify` → (no target) (unknown)
- [x] calls[121] [packages/auth/src/tfa-store.ts:304](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/tfa-store.ts#L304) `packages/auth/src/tfa-store.ts#TfaStore.verify` → (no target) (unknown)
- [x] calls[125] [packages/auth/src/tfa-store.ts:324](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/tfa-store.ts#L324) `packages/auth/src/tfa-store.ts#TfaStore.registerFailure` → `packages/auth/src/tfa-store.ts#TfaStore.save` (confirmed)
- [x] calls[129] [packages/auth/src/tfa-store.ts:382](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/tfa-store.ts#L382) `packages/auth/src/tfa-store.ts#TfaStore.save` → `packages/core/core/src/error-utils.ts#getInternalError` (confirmed)
- [x] calls[130] [packages/auth/src/tfa-store.ts:385](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/tfa-store.ts#L385) `packages/auth/src/tfa-store.ts#TfaStore.save` → (no target) (unknown)
- [x] calls[142] [packages/auth/src/utils.ts:130](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/utils.ts#L130) `packages/auth/src/utils.ts#verifyJWTPayload` → `packages/core/core/src/error-utils.ts#getCode` (confirmed)
- [x] calls[149] [packages/core/core/src/error-utils.ts:99](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/core/core/src/error-utils.ts#L99) `packages/core/core/src/error-utils.ts#getUnauthorized` → `packages/core/core/src/error-utils.ts#getError` (confirmed)
- [x] calls[152] [packages/core/core/src/error-utils.ts:119](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/core/core/src/error-utils.ts#L119) `packages/core/core/src/error-utils.ts#getCode` → `packages/core/core/src/error-utils.ts#getError` (confirmed)
- [x] calls[154] [packages/core/core/src/ip-utils.ts:44](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/core/core/src/ip-utils.ts#L44) `packages/core/core/src/ip-utils.ts#isIPv4InCIDR` → `packages/core/core/src/ip-utils.ts#parseIPv4` (confirmed)
- [x] calls[167] [packages/core/file-locking/src/readFile.ts:14](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/core/file-locking/src/readFile.ts#L14) `packages/core/file-locking/src/readFile.ts#lock` → `packages/core/file-locking/src/lockfile.ts#lockFileNext` (confirmed)
- [x] calls[168] [packages/core/file-locking/src/readFile.ts:49](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/core/file-locking/src/readFile.ts#L49) `packages/core/file-locking/src/readFile.ts#readFileNext` → `packages/core/file-locking/src/readFile.ts#lock` (confirmed)
- [x] calls[171] [packages/core/tarball/src/extractTarballMetadata.ts:63](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/core/tarball/src/extractTarballMetadata.ts#L63) `packages/core/tarball/src/extractTarballMetadata.ts#extractTarballMetadata` → `packages/core/tarball/src/extractTarballMetadata.ts#TarballLimitError.constructor` (confirmed)
- [x] calls[173] [packages/loaders/src/plugin-async-loader.ts:140](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/loaders/src/plugin-async-loader.ts#L140) `packages/loaders/src/plugin-async-loader.ts#asyncLoadPlugin` → (no target) (unknown)
- [x] calls[175] [packages/middleware/src/middlewares/allow.ts:21](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/allow.ts#L21) `packages/middleware/src/middlewares/allow.ts#allow.<anonymous>@18.<anonymous>@19` → `packages/core/core/src/req-utils.ts#paramToString` (confirmed)
- [x] calls[182] [packages/middleware/src/middlewares/allow.ts:53](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/allow.ts#L53) `packages/middleware/src/middlewares/allow.ts#allow.<anonymous>@18.<anonymous>@19` → (no target) (unknown)
- [x] calls[192] [packages/middleware/src/middlewares/log.ts:66](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/log.ts#L66) `packages/middleware/src/middlewares/log.ts#log.log` → `packages/middleware/src/middlewares/log.ts#log.shouldSkipLog` (confirmed)
- [x] calls[195] [packages/middleware/src/middlewares/log.ts:177](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/log.ts#L177) `packages/middleware/src/middlewares/log.ts#log.log.logCompletedRequest` → `packages/middleware/src/middlewares/log.ts#log.shouldSkipLog` (confirmed)
- [x] calls[197] [packages/middleware/src/middlewares/log.ts:191](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/log.ts#L191) `packages/middleware/src/middlewares/log.ts#log.log.logCompletedRequest` → `packages/middleware/src/middlewares/log.ts#convertToDebugString` (confirmed)
- [x] calls[202] [packages/middleware/src/middlewares/token-auth.ts:92](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/token-auth.ts#L92) `packages/middleware/src/middlewares/token-auth.ts#enforceGeneratedTokenMetadata.<anonymous>@81` → `packages/core/core/src/error-utils.ts#getForbidden` (confirmed)
- [x] calls[205] [packages/middleware/src/middlewares/token-auth.ts:99](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/token-auth.ts#L99) `packages/middleware/src/middlewares/token-auth.ts#enforceGeneratedTokenMetadata.<anonymous>@81` → (no target) (unknown)
- [x] calls[213] [packages/middleware/src/middlewares/token-auth.ts:121](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/token-auth.ts#L121) `packages/middleware/src/middlewares/token-auth.ts#enforceGeneratedTokenMetadata.<anonymous>@81` → (no target) (unknown)
- [x] calls[215] [packages/middleware/src/middlewares/user-agent.ts:8](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/user-agent.ts#L8) `packages/middleware/src/middlewares/user-agent.ts#userAgent.<anonymous>@7` → `packages/config/src/agent.ts#getUserAgent` (confirmed)
- [x] calls[218] [packages/node-api/src/server.ts:111](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/node-api/src/server.ts#L111) `packages/node-api/src/server.ts#initServer` → `packages/node-api/src/experiments.ts#displayExperimentsInfoBox` (confirmed)
- [x] calls[227] [packages/plugins/auth-memory/src/Memory.ts:90](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/auth-memory/src/Memory.ts#L90) `packages/plugins/auth-memory/src/Memory.ts#Memory.changePassword` → `packages/core/core/src/error-utils.ts#getNotFound` (confirmed)
- [x] calls[232] [packages/plugins/htpasswd/src/crypt3.ts:30](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/htpasswd/src/crypt3.ts#L30) `packages/plugins/htpasswd/src/crypt3.ts#createSalt` → `packages/plugins/htpasswd/src/crypto-utils.ts#randomBytes` (confirmed)
- [x] calls[237] [packages/plugins/htpasswd/src/htpasswd.ts:170](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/htpasswd/src/htpasswd.ts#L170) `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd.rememberVerified` → `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd.pruneVerifyCache` (confirmed)
- [x] calls[246] [packages/plugins/htpasswd/src/htpasswd.ts:229](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/htpasswd/src/htpasswd.ts#L229) `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd.authenticate` → (no target) (unknown)
- [x] calls[248] [packages/plugins/htpasswd/src/htpasswd.ts:239](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/htpasswd/src/htpasswd.ts#L239) `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd.authenticate` → `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd.rememberVerified` (confirmed)
- [x] calls[250] [packages/plugins/htpasswd/src/htpasswd.ts:253](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/htpasswd/src/htpasswd.ts#L253) `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd.authenticate` → (no target) (unknown)
- [x] calls[258] [packages/plugins/htpasswd/src/htpasswd.ts:335](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/htpasswd/src/htpasswd.ts#L335) `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd._writeFile` → (no target) (unknown)
- [x] calls[261] [packages/plugins/htpasswd/src/htpasswd.ts:359](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/htpasswd/src/htpasswd.ts#L359) `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd.changePassword` → `packages/plugins/htpasswd/src/utils.ts#lockAndRead` (confirmed)
- [x] calls[265] [packages/plugins/htpasswd/src/htpasswd.ts:381](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/htpasswd/src/htpasswd.ts#L381) `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd.changePassword` → `packages/plugins/htpasswd/src/htpasswd.ts#HTPasswd.changePassword.cb` (confirmed)
- [x] calls[271] [packages/plugins/htpasswd/src/utils.ts:26](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/htpasswd/src/utils.ts#L26) `packages/plugins/htpasswd/src/utils.ts#lockAndRead` → `packages/core/file-locking/src/legacy/lockfile.ts#lockFile` (confirmed)
- [x] calls[283] [packages/plugins/local-storage/src/local-database.ts:197](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/local-storage/src/local-database.ts#L197) `packages/plugins/local-storage/src/local-database.ts#LocalDatabase.getPackageStorage` → (no target) (unknown)
- [x] calls[284] [packages/plugins/local-storage/src/local-database.ts:202](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/local-storage/src/local-database.ts#L202) `packages/plugins/local-storage/src/local-database.ts#LocalDatabase.getPackageStorage` → `packages/core/core/src/auth-utils.ts#getMatchedPackagesSpec` (confirmed)
- [x] calls[291] [packages/plugins/local-storage/src/local-database.ts:240](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/local-storage/src/local-database.ts#L240) `packages/plugins/local-storage/src/local-database.ts#LocalDatabase.getPackageStorage` → `packages/plugins/local-storage/src/local-fs.ts#LocalFS.constructor` (confirmed)
- [x] calls[293] [packages/plugins/local-storage/src/local-fs.ts:96](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/local-storage/src/local-fs.ts#L96) `packages/plugins/local-storage/src/local-fs.ts#LocalFS.updatePackage` → (no target) (unknown)
- [x] calls[299] [packages/plugins/local-storage/src/local-fs.ts:117](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/local-storage/src/local-fs.ts#L117) `packages/plugins/local-storage/src/local-fs.ts#LocalFS.updatePackage` → `packages/core/core/src/error-utils.ts#getInternalError` (confirmed)
- [x] calls[301] [packages/plugins/local-storage/src/local-fs.ts:125](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/local-storage/src/local-fs.ts#L125) `packages/plugins/local-storage/src/local-fs.ts#LocalFS.updatePackage` → `packages/core/core/src/error-utils.ts#getNotFound` (confirmed)
- [x] calls[302] [packages/plugins/local-storage/src/local-fs.ts:407](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/local-storage/src/local-fs.ts#L407) `packages/plugins/local-storage/src/local-fs.ts#LocalFS._lockAndReadJSON` → `packages/plugins/local-storage/src/local-fs.ts#LocalFS._getStorage` (confirmed)
- [x] calls[306] [packages/plugins/local-storage/src/local-fs.ts:424](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/local-storage/src/local-fs.ts#L424) `packages/plugins/local-storage/src/local-fs.ts#LocalFS._unlockJSON` → `packages/plugins/local-storage/src/local-fs.ts#LocalFS._getStorage` (confirmed)
- [x] calls[308] [packages/plugins/memory/src/local-memory.ts:134](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/memory/src/local-memory.ts#L134) `packages/plugins/memory/src/local-memory.ts#LocalMemory.getPackageStorage` → `packages/plugins/memory/src/memory-handler.ts#MemoryHandler.constructor` (confirmed)
- [x] calls[315] [packages/plugins/memory/src/memory-handler.ts:299](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/plugins/memory/src/memory-handler.ts#L299) `packages/plugins/memory/src/memory-handler.ts#MemoryHandler.updatePackage` → `packages/core/core/src/error-utils.ts#getInternalError` (confirmed)
- [x] calls[320] [packages/proxy/src/proxy.ts:572](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/proxy/src/proxy.ts#L572) `packages/proxy/src/proxy.ts#ProxyStorage.getAttestations` → `packages/proxy/src/proxy.ts#ProxyStorage.breakerHooks` (confirmed)
- [x] calls[322] [packages/server/express/src/server.ts:59](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/server/express/src/server.ts#L59) `packages/server/express/src/server.ts#defineAPI` → `packages/auth/src/auth.ts#Auth.init` (confirmed)
- [x] calls[327] [packages/server/express/src/server.ts:95](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/server/express/src/server.ts#L95) `packages/server/express/src/server.ts#defineAPI` → `packages/middleware/src/middlewares/user-agent.ts#userAgent` (confirmed)
- [x] calls[328] [packages/server/express/src/server.ts:144](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/server/express/src/server.ts#L144) `packages/server/express/src/server.ts#defineAPI` → `packages/auth/src/auth.ts#Auth.apiJWTmiddleware` (confirmed)
- [x] calls[338] [packages/store/src/storage.ts:396](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/store/src/storage.ts#L396) `packages/store/src/storage.ts#Storage.getTarballFromUpstream` → `packages/store/src/storage.ts#Storage.fetchTarballFromDistFile` (confirmed)
- [x] calls[349] [packages/store/src/storage.ts:2161](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/store/src/storage.ts#L2161) `packages/store/src/storage.ts#Storage.setDefaultRevision` → `packages/store/src/lib/storage-utils.ts#generateRevision` (confirmed)
- [x] calls[352] [packages/store/src/storage.ts:2174](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/store/src/storage.ts#L2174) `packages/store/src/storage.ts#Storage.writePackage` → (no target) (unknown)
- [x] calls[354] [packages/store/src/storage.ts:2187](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/store/src/storage.ts#L2187) `packages/store/src/storage.ts#Storage.updatePackage` → `packages/store/src/storage.ts#Storage.getPrivatePackageStorage` (confirmed)
- [x] calls[359] [packages/store/src/storage.ts:2201](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/store/src/storage.ts#L2201) `packages/store/src/storage.ts#Storage.updatePackage` → `packages/store/src/storage.ts#Storage.writePackage` (confirmed)
- [x] calls[364] [packages/store/src/storage.ts:2698](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/store/src/storage.ts#L2698) `packages/store/src/storage.ts#Storage.checkAllowedToChangePackage` → `packages/store/src/lib/storage-utils.ts#maintainerAllowsLocalUser` (confirmed)
- [x] calls[375] [packages/web/src/api/user.ts:167](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/web/src/api/user.ts#L167) `packages/web/src/api/user.ts#addUserAuthApi.<anonymous>@144` → `packages/auth/src/auth.ts#Auth.changePassword` (confirmed)
- [x] calls[377] [packages/web/src/api/user.ts:179](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/web/src/api/user.ts#L179) `packages/web/src/api/user.ts#addUserAuthApi.<anonymous>@144` → `packages/core/core/src/error-utils.ts#getInternalError` (confirmed)

entrypoints（2 / 6）

- [x] entrypoints[3] DELETE ${DIST_TAGS_API_ENDPOINTS.tagging_package} → handler `packages/api/src/dist-tags.ts#default.<anonymous>@67`; middleware [`packages/middleware/src/middlewares/dotfiles.ts#dotfiles.dotfilesMiddleware`, `packages/middleware/src/middlewares/log.ts#log.log`, `packages/middleware/src/middlewares/error.ts#errorReportingMiddleware.errorReportingMiddleware`, `packages/middleware/src/middlewares/user-agent.ts#userAgent.<anonymous>@7`, `packages/auth/src/auth.ts#Auth.apiJWTmiddleware.<anonymous>@515`, `packages/api/src/index.ts#default.<anonymous>@66`, `packages/middleware/src/middlewares/token-auth.ts#enforceGeneratedTokenMetadata.<anonymous>@81`, `packages/middleware/src/middlewares/antiLoop.ts#antiLoop.<anonymous>@12`, `packages/middleware/src/middlewares/make-url-relative.ts#makeURLrelative`, `packages/middleware/src/middlewares/encode-pkg.ts#encodeScopePackage`, `packages/middleware/src/middlewares/allow.ts#allow.<anonymous>@18.<anonymous>@19`, `packages/api/src/require-otp.ts#requireOtp.<anonymous>@85`]
- [x] entrypoints[4] POST ${WebUrlsNamespace.endpoints}${WebUrlsNamespace.sec}${WebUrls.user_login} → handler `packages/web/src/api/user.ts#addUserAuthApi.<anonymous>@31`; middleware [`packages/middleware/src/middlewares/dotfiles.ts#dotfiles.dotfilesMiddleware`, `packages/middleware/src/middlewares/log.ts#log.log`, `packages/middleware/src/middlewares/error.ts#errorReportingMiddleware.errorReportingMiddleware`, `packages/middleware/src/middlewares/user-agent.ts#userAgent.<anonymous>@7`, `packages/server/express/src/server.ts#defineAPI.<anonymous>@142`, `packages/api/src/index.ts#default.<anonymous>@60`, `packages/server/express/src/server.ts#defineAPI.<anonymous>@158`, `packages/auth/src/auth.ts#Auth.webUIJWTmiddleware.<anonymous>@788`, `packages/middleware/src/middlewares/web/security.ts#setSecurityWebHeaders`]

sample（20 / 100）

- [x] sample[0] [packages/admin-cli/src/commands/storage/base.ts:99](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/admin-cli/src/commands/storage/base.ts#L99) col 9 `reject` → external
- [x] sample[3] [packages/admin-cli/src/commands/storage/migrate.ts:163](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/admin-cli/src/commands/storage/migrate.ts#L163) col 27 `write` → external
- [x] sample[7] [packages/api/src/dist-tags.ts:57](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/api/src/dist-tags.ts#L57) col 5 `can` → internal `packages/middleware/src/middlewares/allow.ts#allow.<anonymous>@18`
- [x] sample[25] [packages/auth/src/utils.ts:260](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/auth/src/utils.ts#L260) col 14 `callback` → unknown
- [x] sample[36] [packages/core/core/src/file-utils.ts:68](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/core/core/src/file-utils.ts#L68) col 60 `startsWith` → external
- [x] sample[37] [packages/core/core/src/ip-utils.ts:84](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/core/core/src/ip-utils.ts#L84) col 16 `isInteger` → external
- [x] sample[46] [packages/loaders/src/plugin-async-loader.ts:140](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/loaders/src/plugin-async-loader.ts#L140) col 14 `error` → unknown
- [x] sample[47] [packages/loaders/src/utils.ts:43](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/loaders/src/utils.ts#L43) col 23 `includes` → external
- [x] sample[48] [packages/loaders/src/utils.ts:73](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/loaders/src/utils.ts#L73) col 24 `parse` → external
- [x] sample[50] [packages/logger/src/formatter.ts:42](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/logger/src/formatter.ts#L42) col 11 `isObject` → internal `packages/logger/src/utils.ts#isObject`
- [x] sample[51] [packages/middleware/src/middlewares/error.ts:24](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/error.ts#L24) col 16 `next` → external
- [x] sample[52] [packages/middleware/src/middlewares/error.ts:57](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/error.ts#L57) col 13 `debug` → external
- [x] sample[54] [packages/middleware/src/middlewares/make-url-relative.ts:8](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/middleware/src/middlewares/make-url-relative.ts#L8) col 15 `buildDebug` → external
- [x] sample[59] [packages/node-api/src/server.ts:113](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/node-api/src/server.ts#L113) col 21 `serverFactory` → unknown
- [x] sample[74] [packages/proxy/src/proxy.ts:572](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/proxy/src/proxy.ts#L572) col 19 `breakerHooks` → internal `packages/proxy/src/proxy.ts#ProxyStorage.breakerHooks`
- [x] sample[76] [packages/proxy/src/registry-keys.ts:63](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/proxy/src/registry-keys.ts#L63) col 24 `getServiceUnavailable` → internal `packages/core/core/src/error-utils.ts#getServiceUnavailable`
- [x] sample[88] [packages/store/src/storage.ts:822](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/store/src/storage.ts#L822) col 39 `getStoragePlugin` → internal `packages/store/src/local-storage.ts#LocalStorage.getStoragePlugin`
- [x] sample[92] [packages/web/src/api/provenance.ts:49](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/web/src/api/provenance.ts#L49) col 34 `getNotFound` → internal `packages/core/core/src/error-utils.ts#getNotFound`
- [x] sample[98] [packages/web/src/provenance-utils.ts:90](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/web/src/provenance-utils.ts#L90) col 18 `str` → internal `packages/web/src/provenance-utils.ts#str`
- [x] sample[99] [packages/web/src/provenance-utils.ts:93](https://github.com/verdaccio/verdaccio/blob/9ada3b9062bf02dca26e387d27d2ee57e3df8fa1/packages/web/src/provenance-utils.ts#L93) col 18 `str` → internal `packages/web/src/provenance-utils.ts#str`

### actual-sync-server


calls（33 / 161）

- [x] calls[9] [packages/sync-server/src/accounts/password.js:22](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/accounts/password.js#L22) `packages/sync-server/src/accounts/password.js#hashPassword` → `packages/sync-server/src/accounts/password.js#isValidPassword` (confirmed)
- [x] calls[13] [packages/sync-server/src/accounts/password.js:168](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/accounts/password.js#L168) `packages/sync-server/src/accounts/password.js#changePassword` → `packages/sync-server/src/accounts/password.js#isValidPassword` (confirmed)
- [x] calls[15] [packages/sync-server/src/accounts/password.js:180](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/accounts/password.js#L180) `packages/sync-server/src/accounts/password.js#changePassword` → `packages/sync-server/src/accounts/password.js#verifyPassword` (confirmed)
- [x] calls[21] [packages/sync-server/src/accounts/password.js:201](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/accounts/password.js#L201) `packages/sync-server/src/accounts/password.js#changePassword` → (no target) (unknown)
- [x] calls[25] [packages/sync-server/src/accounts/password.js:223](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/accounts/password.js#L223) `packages/sync-server/src/accounts/password.js#checkPassword` → `packages/sync-server/src/accounts/password.js#verifyPassword` (confirmed)
- [x] calls[31] [packages/sync-server/src/app-account.js:244](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-account.js#L244) `packages/sync-server/src/app-account.js#<anonymous>@215` → `packages/sync-server/src/account-db.js#getServerPrefs` (confirmed)
- [x] calls[32] [packages/sync-server/src/app-admin.ts:238](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-admin.ts#L238) `packages/sync-server/src/app-admin.ts#<anonymous>@236` → `packages/sync-server/src/util/validate-user.ts#validateSession` (confirmed)
- [x] calls[38] [packages/sync-server/src/app-api-keys.ts:36](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-api-keys.ts#L36) `packages/sync-server/src/app-api-keys.ts#<anonymous>@25` → `packages/sync-server/src/util/paths.ts#isValidFileId` (confirmed)
- [x] calls[41] [packages/sync-server/src/app-api-keys.ts:55](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-api-keys.ts#L55) `packages/sync-server/src/app-api-keys.ts#<anonymous>@25` → (no target) (unknown)
- [x] calls[44] [packages/sync-server/src/app-api-keys.ts:68](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-api-keys.ts#L68) `packages/sync-server/src/app-api-keys.ts#<anonymous>@25` → (no target) (unknown)
- [x] calls[47] [packages/sync-server/src/app-enablebanking/app-enablebanking.ts:564](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-enablebanking/app-enablebanking.ts#L564) `packages/sync-server/src/app-enablebanking/app-enablebanking.ts#<anonymous>@488` → `packages/sync-server/src/app-enablebanking/app-enablebanking.ts#<anonymous>@488.safeReject` (confirmed)
- [x] calls[54] [packages/sync-server/src/app-gocardless/services/gocardless-api.ts:177](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-gocardless/services/gocardless-api.ts#L177) `packages/sync-server/src/app-gocardless/services/gocardless-api.ts#GoCardlessApi.generateToken` → `packages/sync-server/src/app-gocardless/services/gocardless-api.ts#GoCardlessApi.#request` (confirmed)
- [x] calls[62] [packages/sync-server/src/app-gocardless/services/gocardless-service.ts:291](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-gocardless/services/gocardless-service.ts#L291) `packages/sync-server/src/app-gocardless/services/gocardless-service.ts#goCardlessService.getNormalizedTransactions` → `packages/sync-server/src/app-gocardless/banks/ing_pl_ingbplpw.ts#default.sortTransactions` (inferred)
- [x] calls[67] [packages/sync-server/src/app-openid.ts:80](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-openid.ts#L80) `packages/sync-server/src/app-openid.ts#<anonymous>@67` → `packages/sync-server/src/services/user-service.ts#getOpenIDConfig` (confirmed)
- [x] calls[72] [packages/sync-server/src/app-secrets.ts:54](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-secrets.ts#L54) `packages/sync-server/src/app-secrets.ts#<anonymous>@39` → `packages/sync-server/src/util/paths.ts#isValidFileId` (confirmed)
- [x] calls[77] [packages/sync-server/src/app-sync.ts:58](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-sync.ts#L58) `packages/sync-server/src/app-sync.ts#<anonymous>@48` → `packages/sync-server/src/util/middlewares.ts#validateSessionMiddleware` (confirmed)
- [x] calls[82] [packages/sync-server/src/app-sync.ts:389](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-sync.ts#L389) `packages/sync-server/src/app-sync.ts#<anonymous>@335` → `packages/sync-server/src/app-sync.ts#requireFileAccess` (confirmed)
- [x] calls[84] [packages/sync-server/src/app-sync.ts:608](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-sync.ts#L608) `packages/sync-server/src/app-sync.ts#<anonymous>@595` → `packages/sync-server/src/app-sync/services/files-service.ts#FilesService.constructor` (confirmed)
- [x] calls[88] [packages/sync-server/src/app-sync.ts:622](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-sync.ts#L622) `packages/sync-server/src/app-sync.ts#<anonymous>@595` → `packages/sync-server/src/app-sync/services/files-service.ts#FilesService.update` (confirmed)
- [x] calls[95] [packages/sync-server/src/app-sync/services/files-service.ts:152](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-sync/services/files-service.ts#L152) `packages/sync-server/src/app-sync/services/files-service.ts#FilesService.get` → `packages/sync-server/src/app-sync/errors.ts#FileNotFound.constructor` (confirmed)
- [x] calls[110] [packages/sync-server/src/db.ts:17](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/db.ts#L17) `packages/sync-server/src/db.ts#WrappedDatabase.first` → `packages/sync-server/src/db.ts#WrappedDatabase.all` (confirmed)
- [x] calls[111] [packages/sync-server/src/db.ts:44](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/db.ts#L44) `packages/sync-server/src/db.ts#openDatabase` → `packages/sync-server/src/db.ts#WrappedDatabase.constructor` (confirmed)
- [x] calls[116] [packages/sync-server/src/services/secrets-service.ts:71](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/secrets-service.ts#L71) `packages/sync-server/src/services/secrets-service.ts#SecretsDb.reset` → `packages/sync-server/src/services/secrets-service.ts#SecretsDb.open` (confirmed)
- [x] calls[119] [packages/sync-server/src/services/secrets-service.ts:109](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/secrets-service.ts#L109) `packages/sync-server/src/services/secrets-service.ts#secretsService.set` → `packages/sync-server/src/services/secrets-service.ts#SecretsDb.set` (confirmed)
- [x] calls[120] [packages/sync-server/src/services/secrets-service.ts:113](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/secrets-service.ts#L113) `packages/sync-server/src/services/secrets-service.ts#secretsService.reset` → `packages/sync-server/src/services/secrets-service.ts#SecretsDb.reset` (confirmed)
- [x] calls[127] [packages/sync-server/src/services/user-service.ts:89](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/user-service.ts#L89) `packages/sync-server/src/services/user-service.ts#deleteUser` → `packages/sync-server/src/account-db.js#getAccountDb` (confirmed)
- [x] calls[128] [packages/sync-server/src/services/user-service.ts:89](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/user-service.ts#L89) `packages/sync-server/src/services/user-service.ts#deleteUser` → (no target) (unknown)
- [x] calls[132] [packages/sync-server/src/services/user-service.ts:162](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/user-service.ts#L162) `packages/sync-server/src/services/user-service.ts#canAccessActiveFile` → (no target) (unknown)
- [x] calls[134] [packages/sync-server/src/services/user-service.ts:166](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/user-service.ts#L166) `packages/sync-server/src/services/user-service.ts#canAccessActiveFile` → `packages/sync-server/src/services/user-service.ts#countUserAccess` (confirmed)
- [x] calls[138] [packages/sync-server/src/services/user-service.ts:180](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/user-service.ts#L180) `packages/sync-server/src/services/user-service.ts#revokeApiKeysWithoutBudgetAccess` → `packages/sync-server/src/services/user-service.ts#canAccessActiveFile` (confirmed)
- [x] calls[141] [packages/sync-server/src/services/user-service.ts:189](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/user-service.ts#L189) `packages/sync-server/src/services/user-service.ts#countUserAccess` → (no target) (unknown)
- [x] calls[147] [packages/sync-server/src/services/user-service.ts:223](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/services/user-service.ts#L223) `packages/sync-server/src/services/user-service.ts#addUserAccess` → (no target) (unknown)
- [x] calls[153] [packages/sync-server/src/util/validate-budget-session.ts:20](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/util/validate-budget-session.ts#L20) `packages/sync-server/src/util/validate-budget-session.ts#validateBudgetSession` → (no target) (unknown)

entrypoints（2 / 6）

- [x] entrypoints[2] POST /admin/access → handler `packages/sync-server/src/app-admin.ts#<anonymous>@236`; middleware []
- [x] entrypoints[4] POST /api-keys → handler `packages/sync-server/src/app-api-keys.ts#<anonymous>@25`; middleware [`packages/sync-server/src/util/middlewares.ts#validateSessionMiddleware`, `packages/sync-server/src/app-api-keys.ts#<anonymous>@20`]

sample（20 / 100）

- [x] sample[6] [packages/sync-server/src/accounts/password.js:97](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/accounts/password.js#L97) col 27 `verifyPassword` → internal `packages/sync-server/src/accounts/password.js#verifyPassword`
- [x] sample[7] [packages/sync-server/src/app-account.js:105](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-account.js#L105) col 12 `isValidRedirectUrl` → internal `packages/sync-server/src/accounts/openid.ts#isValidRedirectUrl`
- [x] sample[12] [packages/sync-server/src/app-admin.ts:250](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-admin.ts#L250) col 9 `status` → external
- [x] sample[21] [packages/sync-server/src/app-cors-proxy.ts:57](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-cors-proxy.ts#L57) col 37 `json` → external
- [x] sample[28] [packages/sync-server/src/app-enablebanking/app-enablebanking.ts:564](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-enablebanking/app-enablebanking.ts#L564) col 28 `Error` → external
- [x] sample[29] [packages/sync-server/src/app-enablebanking/app-enablebanking.ts:638](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-enablebanking/app-enablebanking.ts#L638) col 47 `split` → external
- [x] sample[35] [packages/sync-server/src/app-gocardless/banks/bank_of_ireland_b365_bofiie2d.ts:27](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-gocardless/banks/bank_of_ireland_b365_bofiie2d.ts#L27) col 69 `trim` → external
- [x] sample[39] [packages/sync-server/src/app-gocardless/banks/cbc_cregbebb.ts:32](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-gocardless/banks/cbc_cregbebb.ts#L32) col 21 `normalizeTransaction` → internal `packages/sync-server/src/app-gocardless/banks/integration-bank.ts#default.normalizeTransaction`
- [x] sample[44] [packages/sync-server/src/app-gocardless/banks/nbg_ethngraaxxx.ts:29](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-gocardless/banks/nbg_ethngraaxxx.ts#L29) col 9 `substring` → external
- [x] sample[45] [packages/sync-server/src/app-gocardless/banks/spk_karlsruhe_karsde66.ts:55](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-gocardless/banks/spk_karlsruhe_karsde66.ts#L55) col 37 `find` → external
- [x] sample[50] [packages/sync-server/src/app-gocardless/services/gocardless-service.ts:99](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-gocardless/services/gocardless-service.ts#L99) col 17 `ResourceSuspended` → internal `packages/sync-server/src/app-gocardless/errors.ts#ResourceSuspended.constructor`
- [x] sample[56] [packages/sync-server/src/app-gocardless/utils.ts:23](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-gocardless/utils.ts#L23) col 30 `Date` → external
- [x] sample[60] [packages/sync-server/src/app-pluggyai/pluggyai-service.ts:98](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-pluggyai/pluggyai-service.ts#L98) col 15 `error` → external
- [x] sample[67] [packages/sync-server/src/app-sync.ts:269](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app-sync.ts#L269) col 5 `post` → external
- [x] sample[74] [packages/sync-server/src/app.ts:26](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app.ts#L26) col 24 `createDebug` → external
- [x] sample[76] [packages/sync-server/src/app.ts:181](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/app.ts#L181) col 33 `get` → external
- [x] sample[77] [packages/sync-server/src/config-file-env.ts:40](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/config-file-env.ts#L40) col 17 `readFileEnv` → internal `packages/sync-server/src/config-file-env.ts#readFileEnv`
- [x] sample[94] [packages/sync-server/src/util/ssrf.ts:99](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/util/ssrf.ts#L99) col 14 `isValid` → external
- [x] sample[97] [packages/sync-server/src/util/ssrf.ts:154](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/util/ssrf.ts#L154) col 15 `callback` → external
- [x] sample[98] [packages/sync-server/src/util/validate-budget-session.ts:62](https://github.com/actualbudget/actual/blob/20b629eb05a7dcecb9543621228fee1b93347bbf/packages/sync-server/src/util/validate-budget-session.ts#L62) col 30 `includes` → external
