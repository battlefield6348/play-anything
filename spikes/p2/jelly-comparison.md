# T-P2-04 對照基準：Jelly

量測日期：2026-12-18。Jelly 0.13.0（`@cs-au-dk/jelly`，BSD-3-Clause）。命令：`JELLY=<安裝目錄> CLONES=<dir> sh spikes/p2/jelly/run.sh`（需先跑 `pnpm spike:p2:extract`）。報告：`spikes/p2/out/jelly/<name>.md`（gitignored，可重跑）。

## 執行方式與安全

依負責人決定（2026-12-18）：Jelly 在 Docker 內以 `npm install --ignore-scripts` 安裝。分析時映像以 digest 釘選（`node:24-slim`），容器 `--network none`、`--cap-drop ALL`、`no-new-privileges`、pids 與記憶體上限、非 root，原始碼與工具唯讀掛載。只用純靜態分析：不用 `-d/--dynamic` 與 `--approx`，兩者都會執行被分析的程式碼。entry 檔名以 NUL 分隔、在 `--` 之後傳入，含空白的路徑直接拒絕，檔名無法變成 Jelly 的選項。

## 設定（讓 Jelly 以最佳條件、相同語意參與比較）

- `--typescript`（型別推論；express-layered 在第一版轉換下的 call recall 由 0.533 升到 0.967）、`--ignore-unresolved`。
- 只計直接呼叫，與 GT-CONVENTIONS 一致：`--no-callgraph-external --no-callgraph-implicit --no-callgraph-native --no-callgraph-require`。
- Entry 為 `extract.ts` 的分析集合（同一個 git grep 串流、同樣的 scope 與排除規則），包含只有模組頂層程式碼的檔案。
- 命名：`spikes/p2/jelly/convert.ts` 以檔案與起訖行把 Jelly 的函式對到 TS spike 的 symbol id，兩者以相同名稱計分，比較的只有 call edge。
  - 呼叫來源：包含呼叫點的最內層具名函式（以 Jelly 的行列範圍判斷），否則為 `<module>`。
  - Jelly 以 class 的範圍表示 constructor；目標與來源在 `X.constructor` 存在時都對到它。
  - 呼叫點欄位：改為被呼叫名稱的位置（eval 抽樣以此定位，`eval/src/sample.ts`），而非 Jelly 給的 call expression 起點。
  - 具名目標一個為 `confirmed`，多個為 `inferred`。
- Jelly 沒有 route 與 import 輸出，route recall 與 flow 為 0，不列入比較。

## 結果（樣本內；同一份 GT `gt-v1`）

| GT | Confirmed precision（TS / Jelly） | Call recall（TS / Jelly） | 隨機抽樣 recall（TS / Jelly） |
|---|---|---|---|
| express-basic | 1.000 (9/9) / 1.000 (9/9) | 1.000 (9/9) / 1.000 (9/9) | — |
| express-layered | 1.000 (26/26) / 1.000 (26/26) | 1.000 (30/30) / 1.000 (30/30) | — |
| express-hard | 1.000 (25/25) / 0.963 (26/27) | 1.000 (26/26) / 1.000 (26/26) | — |
| clickstack-api | 1.000 (77/77) / 0.987 (77/78) | 1.000 (77/77) / 1.000 (77/77) | 1.000 (15/15) / 1.000 (15/15) |
| verdaccio | 1.000 (282/282) / 0.928 (168/181) | 1.000 (291/291) / 0.577 (168/291) | 1.000 (32/32) / 0.625 (20/32) |
| actual-sync-server | 1.000 (123/123) / 0.991 (116/117) | 1.000 (129/129) / 0.899 (116/129) | 1.000 (28/28) / 0.750 (21/28) |
| 三個真實 repo 合併 | 1.000 (482/482) / 0.960 (361/376) | 1.000 (497/497) / 0.726 (361/497) | 1.000 (75/75) / 0.747 (56/75) |

分析時間（Jelly 自報，不含容器啟動）：clickstack-api 約 2.4–3.4 s、verdaccio 約 1.6–2.4 s、actual-sync-server 約 0.9–1.2 s（多次執行的範圍）；TS spike 見 `perf.md`。

## 解讀

- **比較不對等，偏向 TS spike。** TS spike 是在同一份 GT 上邊看邊修（樣本內，見 `progress.md` §5）；Jelly 沒有。對照只說明「未針對語料調整的通用工具」在相同語意下的水準，不代表 TS spike 在新 repo 上的表現。
- **verdaccio 的差距主要來自套件解析，不是 call 分析。** workspace 套件的 `main`／`types` 指向 `./build/`，不 build 就不存在，而 build 會執行 repo 的程式碼，不允許。Jelly 因此解析不到跨套件的 import（`--ignore-unresolved` 讓它靜默略過）；TS spike 則以「套件名稱 → `src/`」的推斷補上（`extract.ts` 的 workspace 對應）。在已安裝依賴的副本上加 `--include-packages` 重跑，結果不變（0.577），因為 `build/` 仍不存在。
- **其他遺漏（抽查 actual-sync-server）：** Jelly 在部分呼叫點沒有任何目標，例如 `.js` 以無副檔名路徑 import `.ts`（`account-db.js` 的 `bootstrapOpenId`）、多實作分派只解出其中一個（`sortTransactions`）。抽查到的 false positive 是 Jelly 自己的結果（例如經 `pending.reject` 到達 `safeReject`）。
- **對 P2 的意義：** Jelly 不提供 route，無法單獨支撐 C3／C4。備案「(b) 以 Jelly 補充」只能補 call edge；在 clickstack 與 actual 上 Jelly 已接近 TS spike，在 verdaccio 上受限於套件解析。若 TS spike 在保留測試集上 recall 不足，Jelly 可作為 call edge 的交叉檢查，但同樣需要 workspace 對應。
- **轉換的第一版有誤**（Reviewer 指出）：曾以 call expression 起點作為欄位、constructor 內的呼叫歸給 class、只列有 symbol 的檔案為 entry，使 Jelly 的合併抽樣 recall 被低估為 0.507。上表為修正後的數字。
