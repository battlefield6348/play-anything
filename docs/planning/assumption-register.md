# Assumption Register

> SSOT：產品與技術假設、依據、風險、驗證方式與狀態。
> 負責角色：PM；每個 Phase 驗收報告完成後更新相關假設的狀態。
> 狀態：`UNVERIFIED`（未驗證）、`TESTING`（驗證中）、`SUPPORTED`（有證據支持）、`REFUTED`（被推翻）、`ACCEPTED`（不驗證，接受風險）。

| ID | 假設 | 依據 | 若錯誤的風險 | 驗證方式 | 驗證 Phase | 狀態 |
|---|---|---|---|---|---|---|
| A-01 | 開發者理解陌生 repo 的成本高，值得專門的工具 | Xia 2018：約 58% 時間用於理解；Steinmacher 2015 新人障礙 | 低（證據充分） | 文獻 | — | SUPPORTED |
| A-02 | 新人最需要的是流程 / 可達性問題的答案，而不是靜態結構 | Sillito 2008、LaToza 2010 | 若錯，Flow 為核心的定位失準 | P6 任務設計中分項計分，看哪類題差距最大 | P6 | SUPPORTED（文獻）/ TESTING（本產品） |
| A-03 | 靜態分析（不執行程式碼）能在真實 TS/Express repo 上產出足夠精確的 route→資料層 Flow | TS Compiler API 能力；Express 語法模式有限 | **高**：核心價值無法成立 | P2 Spike 對 GT 量測 | P2 | SUPPORTED（樣本內：P2 報告 C1–C4 點估計皆 Go，小樣本，待保留測試集確認） |
| A-04 | 不安裝依賴時，專案內部的呼叫解析仍足夠完整 | TS 對專案內原始碼不需外部型別即可解析大部分呼叫 | 中：recall 下降 | P2 比較「有/無 node_modules」（在隔離環境，僅用於量測） | P2 | SUPPORTED（樣本內：有／無依賴的 call recall 差距為 0；無依賴時 any 且未解析的呼叫點約為 6.5–9.5 倍，見 `spikes/p2/deps.md`） |
| A-05 | 互動式 Flow 導覽比「讀程式碼 + AI 助手」更快且不更不準 | 無直接證據；視覺化研究的間接證據 | **高**：產品沒有存在價值 | P6 pilot | P6 | UNVERIFIED |
| A-06 | 遊戲世界（角色移動、世界化呈現）能在 2D 互動圖之上增加理解效益或持續使用動機 | 無直接證據；Code Park 有主觀偏好證據；seductive details 有反證 | **高**：這是負責人選定的核心差異化（D3）；若不成立，差異化退回「可驗證的流程導覽」 | P9 內的比較研究（RQ3：同一份 IR 的 2D 圖 vs 遊戲世界） | P9 | UNVERIFIED（核心假設） |
| A-07 | 目標使用者願意安裝 Node 並執行 CLI | TS 開發者幾乎都有 Node | 低 | P6 / 公開後回饋 | P8 | ACCEPTED |
| A-08 | AI 不是核心價值的必要條件 | 結構來自靜態分析；Quest 可用模板 | 中：若使用者只想要 AI 敘述，價值較低 | P6 不提供 AI 的條件 B 仍需達到 Go | P6 | UNVERIFIED |
| A-09 | Cytoscape.js 在 5k 節點下達到效能門檻 | 函式庫成熟；語意縮放限制同時顯示節點數 | 低：有 Sigma.js 備援 | P5 前置 Spike | P5 | SUPPORTED（T-P5-01：原生 Windows Chrome、Intel 內顯，5k 節點 2.7 秒可互動、45.7 fps；可互動時間餘裕小，T-P5-10 以最終 Viewer 重量；`spikes/p5/report.md`） |
| A-10 | 佈局可確定性地重現 | ELK 為確定性演算法（固定輸入排序時） | 低 | 測試：同輸入兩次座標相同 | P3/P5 | UNVERIFIED |
| A-11 | TS Compiler API（5.x）在可預見的未來仍可用 | Microsoft 的 TS 原生移植（TS 7）改變 API 型態，5.x/6.x API 的長期支援方式**未查證** | 中：可能需要遷移 | P2 任務 T-P2-06 調查 | P2 | SUPPORTED（部分成立：6.x 無官方終止日；7.x 新 API 非 drop-in 且預設 spawn 子程序，見 `spikes/p2/ts-api-future.md`） |
| A-12 | 能招募 8–12 位受測者 | 需專案負責人的人脈或社群 | 中：P6 無法執行 | D9 | P5 前 | UNVERIFIED |
| A-13 | 開源社群會貢獻新的語言分析器 | 擴充介面 + GT 流程 | 中：長期維護全落在維護者身上 | 公開後觀察 | MVP 後 | UNVERIFIED |
| A-14 | 100k LOC 在 5 分鐘內可完成分析 | TS 編譯大型專案的經驗值；未量測 | 中：首次體驗變差 | P2 粗量測、P8 正式量測 | P2/P8 | TESTING（P2 粗量測：約 45k 行 2.21 秒，非參考機器；P8 以 100k 等級 repo 正式量測，見 `spikes/p2/perf.md`） |

> A-11 新證據（2026-12-15，T-P0-03 執行時觀察）：npm `typescript` 的 `latest` 已是 7.0.2，其套件只提供 `tsc` bin、沒有 `main`（無 JS Compiler API 進入點）；`typescript@6.0.3` 仍可用。骨架暫用 `typescript@~6.0.3`。對分析器的影響由 T-P2-06 調查。
