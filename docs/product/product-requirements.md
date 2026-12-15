# 產品需求與使用者體驗

> 狀態：核心定位已由負責人決定（D1–D4，2026-12-15）；其餘內容為 Proposed。
> SSOT：產品定位、目標使用者、產品形態、UX 流程、遊玩模式、視角選擇。MVP 範圍見 `mvp-scope.md`。

## 1. 定位修正

README 的願景（「把 repo 變成遊戲世界」）保留為長期方向，但研究結果（`research/market-research.md` §3）要求調整重心：

| README 的隱含假設 | 研究發現 | 修正後的定位 |
|---|---|---|
| 遊戲世界本身能提升理解 | 沒有證據顯示遊戲世界優於好的 2D 互動圖；裝飾性元素有負面證據 | **負責人決定（D3）：遊戲世界是核心**。研究結論轉為設計約束：先以 2D 互動圖建立並驗證分析基礎（D2），遊戲世界在其上建構，且每個遊戲元素都必須承載程式碼資訊 |
| 模組 = 地點、檔案 = 建築 | 城市隱喻只對結構/指標型任務有效；新人最難的是流程與可達性問題 | 世界的主要玩法是**沿著 request Flow 旅行**，地點與建築是 Flow 的舞台，而不是只呈現檔案結構 |
| 貼上 GitHub URL 即可開始 | 託管服務會帶來執行不可信程式碼、私有程式碼託管、成本的問題 | **本機優先**；URL 輸入只是呼叫本機 git clone |
| AI 生成世界與任務 | LLM 建 call graph 不可靠；AI 會增加成本與隱私問題 | **確定性分析 + 模板生成**；AI 是可選的敘述層 |

**一句話定位（已決定）**：Play Anything 把陌生的程式碼專案轉換成**可以遊玩的世界**：玩家沿著真實的 request 流程旅行，世界中的每個地點、道路與事件都對應到可追溯的原始碼證據，分析不到的地方也會明確標示。

**交付順序**：v0.1.0 先交付 2D 互動圖（世界的資料與佈局基礎，同時可獨立使用並驗證分析正確性）；遊戲世界層（P9）在其上建構，讀取同一份 IR 與佈局座標。

**不可違反的約束**：遊戲是介面，理解真實軟體才是目的。遊戲畫面可以虛構，技術資訊不行；不承載程式碼資訊的裝飾一律不做（seductive details 的研究證據）。

## 2. 目標使用者與情境

### 第一批使用者（MVP）

**剛接觸一個陌生 TypeScript / Node.js 後端專案、需要在幾小時內開始修改它的開發者。** 具體包括：開源專案的新貢獻者、新加入團隊的工程師、需要審查陌生服務的資深工程師。

選擇理由：(1) 有明確、可量測的任務（「找到並理解處理 X 的程式碼」）；(2) TS/Express 的分析可行性最高；(3) 開源貢獻者可以在公開 repo 上試用，降低隱私顧慮。

延後的使用者：學生（需要教學內容設計）、架構師（需要多 repo）、技術主管（需要團隊功能）。

### 主要使用情境（MVP 唯一必須做好的情境）

> 「我要修改 `POST /orders` 的行為。這個 request 從進來到寫入資料庫經過哪些程式碼？我該從哪個檔案開始讀？」

延伸情境（MVP 內支援，但不優化）：「這個專案大致分成哪幾塊？」「這個函式被誰呼叫？」

## 3. 產品形態比較（D1）

| 形態 | 安裝門檻 | 私有程式碼 | 安全 | 分享 | 開發成本 | 結論 |
|---|---|---|---|---|---|---|
| **CLI + 本機 Web Viewer** | 需 Node；`npx` 一行 | 不離開本機 | 不需處理遠端不可信程式碼託管 | 透過靜態匯出 | 低 | **MVP 推薦** |
| **Static HTML Export** | 無（看的人） | 預設不嵌入原始碼 | 嚴格 CSP | 最容易 | 低（Viewer 本來就是靜態） | **MVP 推薦（與上者同一套）** |
| Hosted Web Service | 最低 | 需上傳 / 授權存取 | clone 與分析不可信 repo 需沙箱、SSRF、多租戶 | 容易 | 高 + 持續營運成本 | 延後；需新的威脅模型 |
| Browser-only（WASM 在瀏覽器分析） | 最低 | 不離開本機 | 好 | 中 | 高（TS compiler 在瀏覽器分析大專案的記憶體問題） | 延後；技術上可行但不必要 |
| IDE Extension | 中 | 好 | 好 | 差 | 中；綁定編輯器 | MVP 後：Viewer 可以嵌入 VS Code webview |
| Desktop App（Electron/Tauri） | 中 | 好 | 好 | 中 | 中高 | 不需要：瀏覽器已足夠 |
| GitHub App | 低 | 需授權 | 伺服器端安全 | 好 | 高 | 延後；適合 PR 影響分析 |

**推薦**：`play-anything` CLI 產生 `graph.json`，再以 `serve`（本機檢視、可讀原始碼）或 `export`（單一靜態資料夾，可分享）呈現。同一個 Viewer 程式碼同時支援兩種模式。

## 4. 首次使用流程

```text
$ npx play-anything ./my-repo        # 或 GitHub URL：以本機 git 淺層 clone，停用 hooks
  ✔ Detected: TypeScript, Express (12 routes)
  ✔ Parsed 412 files in 18.2s · 3 diagnostics (see report)
  ✔ Graph written to my-repo/.play-anything/graph.json
  → Open http://127.0.0.1:5178/?token=…
```

| 問題 | MVP 回答 |
|---|---|
| 匯入公開 / 私有 repo | 本機路徑為主；URL 由使用者自己的 git 處理憑證，本工具不碰 token |
| 需要安裝環境嗎 | 需 Node（LTS）；**不需安裝被分析專案的依賴** |
| 需要 AI API Key 嗎 | 不需要。AI 摘要是可選功能 |
| 能離線使用嗎 | 能（本機路徑 + 不啟用 AI） |
| 分析需要多久 | 目標：100k LOC ≤ 5 分鐘（`acceptance-criteria.md` §3）；進度條顯示檔案數 |
| 儲存與重新載入 | `.play-anything/graph.json`；再次執行時若 commit 相同則直接載入 |
| 專案更新 | 重新執行 `analyze`；IR 記錄 commit，Viewer 顯示「分析結果比目前 HEAD 舊」 |
| 分享 | `play-anything export --out site/`；預設不含原始碼，連結指向 GitHub 對應 commit 的行號（若有 remote） |
| 搜尋與跳轉 | 全域搜尋（symbol、檔案、route）+ 快捷鍵；任何節點一鍵開原始碼 |
| 避免遊戲增加理解成本 | 所有導覽都能用搜尋與點擊直接完成；任何「遊戲」操作都有直接跳轉的替代方式 |

## 5. 遊玩模式評估

| 模式 | 必要性 | MVP | 內容 |
|---|---|---|---|
| **Explore（地圖）** | 高：建立整體心智模型、作為 Flow 的空間背景 | ✔ | module 分區地圖 → 展開到檔案 / symbol；節點大小依 fan-in；顯示入口點 |
| **Flow（資料流）** | **最高**：回答新人最難的可達性問題 | ✔ | 選一個入口 → 以 layered 圖呈現 middleware → handler → service → 資料存取 → external；顯示每步的函式簽章型別（輸入/輸出 shape）；未解析處以「?」呈現 |
| **Quest（任務）** | 中：把 Flow 包裝成有順序、有進度的學習路徑 | ✔（模板生成） | 每個入口自動產生「追蹤 METHOD /path」任務；逐步前進，每步顯示原始碼與「為什麼在這裡」（evidence）；記錄已完成步驟；可匯出為 CodeTour 格式 |
| **Inspect（原始碼）** | 高：可驗證性的基礎 | ✔ | 側欄顯示原始碼範圍、evidence、confidence、呼叫者/被呼叫者 |
| Incident（異常） | 低（MVP）：需錯誤路徑分析或 runtime trace，靜態推導易誤導 | ✘ | MVP 後：先做「這個 external 失敗時，哪些入口受影響」（反向可達性），只用確定性 graph |

## 6. 視角評估（D2）

| 視角 | 資訊密度 | 學習成本 | 證據 | 結論 |
|---|---|---|---|---|
| **Interactive Graph（2D）** | 高 | 低 | Sourcetrail 等工具已驗證 | **MVP 主視圖** |
| 2D Top-down 世界（角色行走） | 中 | 中：移動需要時間 | 無直接證據；seductive details 風險 | P6 pilot 後決定 |
| 2D Isometric / 2.5D | 中 | 中 | CodeCharta 用於指標 | 不做 |
| 3D 第一 / 第三人稱 | 低（遮蔽、文字難讀） | 高 | 城市研究只支持指標型任務 | 不做 |
| **混合式**（地圖 + Flow 圖 + 原始碼面板 + Quest 側欄） | 高 | 低 | | **MVP 版面** |

**MVP UX 方案**：三欄式版面。左：Quest / 搜尋；中：地圖或 Flow 圖（同一個畫布，語意縮放）；右：Inspect 面板（原始碼 + evidence）。「遊戲感」只來自：穩定的空間佈局、Quest 進度、快速傳送、已探索區域的視覺標記。**這些元素都承載資訊**，不是裝飾。

## 7. 非功能需求

| 項目 | 需求 |
|---|---|
| 隱私 | 預設無網路請求（AI 關閉、無遙測） |
| 安全 | 不執行被分析的程式碼（`architecture/security-design.md`） |
| 可重現 | 相同 commit + 相同工具版本 → 相同 graph.json（除時間戳記外 byte-identical） |
| 無障礙 | 所有操作可用鍵盤完成；graph 節點有文字替代清單（Flow 同時提供可讀的步驟列表）；色彩不是唯一的資訊來源（confidence 同時用線型與標籤） |
| 國際化 | MVP 只有英文 UI；字串集中管理，方便之後加入繁中 |
| 平台 | Linux / macOS / Windows；Chromium、Firefox、Safari 最新兩版 |
