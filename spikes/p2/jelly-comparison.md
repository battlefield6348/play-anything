# T-P2-04 對照基準：Jelly

量測日期：2026-12-18。Jelly 0.13.0（`@cs-au-dk/jelly`，BSD-3-Clause）。命令：`JELLY=<安裝目錄> CLONES=<dir> sh spikes/p2/jelly/run.sh`（需先跑 `pnpm spike:p2:extract`）。報告：`spikes/p2/out/jelly/<name>.md`（gitignored，可重跑）。

## 執行方式與安全

依負責人決定（2026-12-18）：Jelly 在 Docker（`node:24-slim`）內以 `npm install --ignore-scripts` 安裝；分析時容器 `--network none`、原始碼唯讀掛載、非 root。只用純靜態分析：不用 `-d/--dynamic` 與 `--approx`，兩者都會執行被分析的程式碼。

## 設定（讓 Jelly 以最佳條件、相同語意參與比較）

- `--typescript`（型別推論；express-layered 的 call recall 由 0.533 升到 0.967）、`--ignore-unresolved`。
- 只計直接呼叫，與 GT-CONVENTIONS 一致：`--no-callgraph-external --no-callgraph-implicit --no-callgraph-native --no-callgraph-require`。
- Entry 為 TS spike 分析的同一批檔案（verdaccio 的 scope `packages` 直接傳入時 Jelly 回報「No files to analyze」）。
- 命名：`spikes/p2/jelly/convert.ts` 以檔案與起訖行把 Jelly 的函式對到 TS spike 的 symbol id，所以兩者以相同名稱計分，比較的只有 call edge。呼叫來源取包含呼叫點的最內層具名函式（以 Jelly 的行列範圍判斷），否則為 `<module>`；`new X()` 在 `X.constructor` 存在時指向它。單一目標為 `confirmed`，多目標為 `inferred`。
- Jelly 沒有 route 與 import 輸出，route recall 與 flow 為 0，不列入比較。

## 結果（樣本內；同一份 GT `gt-v1`）

| GT | Confirmed precision（TS / Jelly） | Call recall（TS / Jelly） | 隨機抽樣 recall（TS / Jelly） |
|---|---|---|---|
| express-basic | 1.000 (9/9) / 1.000 (9/9) | 1.000 (9/9) / 1.000 (9/9) | — |
| express-layered | 1.000 (26/26) / 1.000 (25/25) | 1.000 (30/30) / 0.967 (29/30) | — |
| express-hard | 1.000 (25/25) / 0.963 (26/27) | 1.000 (26/26) / 1.000 (26/26) | — |
| clickstack-api | 1.000 (77/77) / 0.962 (75/78) | 1.000 (77/77) / 0.974 (75/77) | 1.000 (15/15) / 0.867 (13/15) |
| verdaccio | 1.000 (282/282) / 0.927 (166/179) | 1.000 (291/291) / 0.570 (166/291) | 1.000 (32/32) / 0.438 (14/32) |
| actual-sync-server | 1.000 (123/123) / 0.974 (114/117) | 1.000 (129/129) / 0.884 (114/129) | 1.000 (28/28) / 0.393 (11/28) |
| 三個真實 repo 合併 | 1.000 (482/482) / 0.949 (355/374) | 1.000 (497/497) / 0.712 (355/497) | 1.000 (75/75) / 0.507 (38/75) |

分析時間（Jelly 自報，不含容器啟動）：clickstack-api 3.2 s、verdaccio 2.1 s、actual-sync-server 1.0 s；TS spike 見 `perf.md`。

## 解讀

- **比較不對等，偏向 TS spike。** TS spike 是在同一份 GT 上邊看邊修（樣本內，見 `progress.md` §5）；Jelly 沒有。對照只說明「未針對語料調整的通用工具」在相同語意下的水準，不代表 TS spike 在新 repo 上的表現。
- **Jelly 的主要遺漏（抽查 actual-sync-server，未完整分類）：** `.js` 以無副檔名路徑 import `.ts` 時解析失敗（`bootstrapOpenId`）、`this.#private()` 呼叫、沒有宣告 constructor 的 class 的 `new`。
- **對 P2 的意義：** Jelly 不提供 route，無法單獨支撐 C3／C4；`phases/P2-feasibility-spike.md` 的備案「(b) 以 Jelly 補充」只能補 call edge。以本次數字，Jelly 的抽樣 recall（0.507）低於 C2 門檻 0.80，作為補充的價值有限。
- 轉換本身可能造成的誤差：命名依賴 TS spike 的 symbol 表；Jelly 函式範圍與 TS 節點起訖行不一致時，該目標會被丟掉（計為遺漏）。抽查的遺漏都不是這個原因，但未逐筆確認。
