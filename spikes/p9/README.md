# P9 可玩原型（T-P9-01，CR-023）

拋棄式 spike，用來回答一個問題：**把專案變成可以走進去的世界，好玩嗎？有助於理解嗎？** 不是產品程式碼。

## 玩法

你是一個抵達系統的「請求」。資料夾是街區、檔案是房間、函式是角色。讀目前角色的程式碼，判斷標示的那一行呼叫誰，走到對方的房間交付請求。

- 三顆心：交錯對象扣一顆，扣完任務失敗。星數 = 剩下的心，用過提示再少一顆（最少一顆）。
- 任務由 `graph.json` 的 `calls` 產生：從沒有被呼叫的函式出發，依呼叫位置深度優先，每個函式只停一次。
- 按鍵：`WASD`／方向鍵移動、`Shift` 跑步、`E` 查看、`F` 交付、`H` 提示、`Q` 任務。

## 產生與試玩

```sh
pnpm install && pnpm build
# graph.json 由 `play-anything analyze` 產生（合併前在 PR #31 之後的分支）
cd spikes/p9 && mkdir -p dist
node build.ts <repo> < <repo>/.play-anything/graph.json > dist/game.html   # 用瀏覽器開啟
node playtest.ts dist/game.html [截圖資料夾]                                # 自動試玩（只用鍵盤）
```

產生的 HTML **內含該 repo 的原始碼**；私有專案的檔案不要外傳。頁面以 CSP 禁止所有對外請求，repo 經 SafeFs 讀取，不執行其中的程式碼。

## 已知限制

- route 名稱（例如 `POST /users`）是用正規表示式從原始碼讀出的猜測，不含 mount 前綴（實際可能是 `/api/users`）；正式做法等 P4 的 route 偵測。
- 不含外部呼叫（資料庫、套件）、middleware 和無法解析的呼叫；目前不會提示玩家有缺漏。
- 測試檔不會出現在世界中。每個任務最多 8 站，最多列出 20 個任務。
- 沒有音效、存檔只記錄星數、沒有觸控操作。
