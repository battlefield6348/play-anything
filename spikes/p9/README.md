# P9 可玩原型（T-P9-01，CR-023）

拋棄式 spike，用來回答一個問題：**把專案變成可以走進去的世界，好玩嗎？有助於理解嗎？** 不是產品程式碼。

## 玩法

你是一個抵達系統的「請求」。資料夾是街區、檔案是房間、函式是角色。讀目前角色的程式碼，判斷標示的那一行呼叫誰，走到對方的房間交付請求。

- 三顆心：交錯對象扣一顆，扣完任務失敗。星數 = 剩下的心，用過 `H` 再少一顆（最少一顆）。
- 藍色箭頭永遠指向下一站的房間；2 站以內的短任務會連目標角色都標出來。
- 任務由 `graph.json` 的 `calls` 產生：從沒有被呼叫的函式出發，依呼叫位置深度優先，每個函式只停一次。
- 按鍵：`WASD`／方向鍵移動、`Shift` 跑步、`E` 查看、`F` 交付、`H` 顯示答案、`Q` 任務。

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

- route 名稱（例如 `POST /users`）是用正規表示式從原始碼讀出的猜測，不含 mount 前綴（實際可能是 `/api/users`）；正式做法等 P4 的 route 偵測。middleware 有兩層以上括號時（`auth(can('read'))`）會漏抓，顯示為 `anonymous @行號`；單行極長的檔案（壓縮過的程式碼）會讓產生變慢。
- 不含外部呼叫（資料庫、套件）、middleware 和無法解析的呼叫；目前不會提示玩家有缺漏。
- 測試檔不會出現在世界中。每個任務最多 8 站，最多列出 20 個任務。
- 一行呼叫多個函式時，任務只認其中一位；交給同一行的其他人不扣心，但會請你再找。
- 分析器目前會把同一檔案中同名的巢狀函式併成一個 ID，那一站標示的行可能不在面板顯示的程式碼內。
- 沒有音效、存檔只記錄星數、沒有觸控操作。

## `themed/`：依 repo 的領域生成遊戲（T-P9-02）

上面的原型不論什麼 repo 都是同一個遊戲。`themed/` 換一種做法：讓使用者自己的 coding agent 依 [`GUIDE.md`](themed/GUIDE.md) 讀懂 repo，把它的規則做成一題一題的問題；使用者也可以直接指定想要的遊戲（CR-025）。`themed/build.ts` 負責查核：每條規則引用的程式碼必須真的存在，遊戲必須「懂規則會贏、不懂會輸、不動不會贏」。

```sh
node themed/build.ts <repo> <graph.json 或 -> <含 design.json、game.js、game.css 的資料夾> [截圖資料夾]
```

已知限制：引用存在不代表解讀正確；CSP 擋不住頁面跳轉，生成的遊戲還沒有放進 sandbox。`game.html` 含部分原始碼，私有 repo 的不要外流。

## `architecture/`：在程式架構裡攔截與搶修（T-P9-04，CR-029）

五個房間就是專案的分層（大門 = 路由、警衛室 = 登入憑證、檢查站 = 驗證、辦公室 = controller、倉庫 = model 與資料庫）。申請一間一間往裡走，**你站在哪一間，那一間的規則才生效**。規則第一次出現不扣分；第二晚的客訴要把一項檢查裝到對的房間；第三晚不再列出規則。

```sh
git clone https://github.com/ChuyGonzalezDev/BK_HospitalApi <clone> && git -C <clone> checkout 7112e6b
node architecture/build.ts <clone> > dist/architecture.html   # 會核對每條規則引用的行
node architecture/playtest.ts dist/architecture.html [截圖資料夾]
```

規則與說明是手工寫的，只適用這一個專案；頁面含該專案的原始碼片段，不要公開。只支援桌面寬度。
