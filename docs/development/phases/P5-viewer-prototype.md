# P5 Viewer 原型

> 規格狀態：DRAFT｜Milestone：M2｜Task：`backlog.md` §P5

| 欄位 | 內容 |
|---|---|
| 目標 | 可用於 pilot 研究的 Viewer：地圖、Flow、Quest、Inspect、搜尋、serve、export |
| 為什麼需要 | P6 需要可實際操作的產品來驗證 H-core |
| 前置依賴 / 進入條件 | P3 PASS（schema）；地圖與 Flow 功能需 P4 PASS |
| 開發範圍 | 渲染選型 spike、`viewer`、`serve`、`export`、E2E、效能測試、人工驗收；CodeTour 匯出（Should） |
| 明確不包含 | AI 內容、角色移動、遊戲引擎、3D、Incident 模式、行動裝置版面 |
| 工作順序 | (T-P5-01 ∥ T-P5-02) → (T-P5-03 ∥ T-P5-05 ∥ T-P5-08 ∥ T-P5-09) → (T-P5-04 ∥ T-P5-07) → T-P5-06 → T-P5-10 → T-P5-11；T-P5-12 可選 |
| 預期交付 | `play-anything serve` 與 `export` 可用 |
| 技術風險 | 渲染效能（有 Sigma.js 備援）；UX 複雜度失控（以 Won't 清單控制） |
| 測試策略 | Playwright E2E、效能 trace、安全測試（serve / export / XSS）、人工驗收腳本 |
| 量化驗收標準 | 1) backlog §P5 所有 P0 Task 的驗收條件；2) 5k 節點載入 ≤ 3 秒、fps ≥ 30（或 D7 值）；3) 安全測試 serve / export / XSS 列全過；4) 人工驗收腳本全部步驟在時限內完成 |
| Definition of Done | 所有 P0 優先級 Task `COMPLETED`；負責人簽核人工驗收；報告 PASS |
| Go / No-Go | Go：1–4 全過。No-Go：任一不過 |
| 失敗處理 | 效能不達標 → 換渲染器或降低同時顯示節點數；人工驗收失敗 → 修正並重跑腳本 |
| 進入下一階段條件 | P5 報告 PASS；D7、D9 已決定 |

## 人工驗收腳本（負責人執行，使用 `express-layered` fixture 與 1 個真實 repo）

| 步驟 | 操作 | 預期結果 | 時限 |
|---|---|---|---|
| S1 | 在乾淨的環境執行 `npx <本地打包的套件> <repo>` | 終端顯示偵測結果與 URL；瀏覽器開啟後看到地圖 | 真實 repo ≤ 5 分鐘 |
| S2 | 不看說明，找出 `POST /api/orders` 的 Quest 並開始 | 找到並開始 | ≤ 60 秒 |
| S3 | 走完 Quest 所有步驟，每步開啟原始碼 | 每步顯示的檔案與行號正確（與 IR 對照） | ≤ 5 分鐘 |
| S4 | 搜尋任一 service 類別名稱並跳轉 | 畫布定位到該節點，Inspect 面板顯示原始碼 | ≤ 30 秒 |
| S5 | 找出一個標示為「推論」或「?」的步驟，說明它為何不確定 | 面板顯示原因 | ≤ 60 秒 |
| S6 | 執行 `export`，用瀏覽器直接開啟匯出的 `index.html` | 可瀏覽；原始碼面板顯示「未嵌入原始碼」與 permalink | ≤ 2 分鐘 |

紀錄欄：每步的實際時間、結果（PASS/FAIL）、備註；判定者：專案負責人。
