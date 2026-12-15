# Risk Register

> SSOT：專案風險。負責角色：PM；每個 Phase 結束時檢視。
> 機率 / 影響：H / M / L。優先級 = 機率 × 影響（P1 最高）。

| ID | 風險 | 機率 | 影響 | 優先 | 預防 | 驗證方式 | 緩解 / 替代方案 | 重新評估觸發條件 |
|---|---|---|---|---|---|---|---|---|
| R-01 | 技術不可行：靜態分析無法產出可用的 Flow | M | H | P1 | P2 Spike 先做；以 GT 量測 | P2 eval 報告 | 縮小到「架構地圖 + 呼叫者/被呼叫者瀏覽」；或接受 inferred 比例較高但清楚標示 | P2 未達凍結門檻 |
| R-02 | 分析準確率不足，使用者被錯誤資訊誤導 | M | H | P1 | Confidence 分級、unknown 可見、GT 回歸 | CI eval | 隱藏 inferred 邊（預設），只顯示 confirmed | confirmed precision < 門檻 |
| R-03 | 跨語言支援成本過高 | H | M | P2 | MVP 只做 TS；IR 為 JSON 契約，analyzer 可獨立 | 第二語言 spike 的工作量 | 第二語言只做 tree-sitter 等級（結構 + inferred 呼叫）；依靠社群貢獻 | 第二語言預估 > 1 個 Phase |
| R-04 | AI 成本過高 | L | M | P3 | AI 可選、預設關閉、快取、預算上限 | P7 token 量測 | 只支援本機模型或完全移除 | — |
| R-05 | AI 產生錯誤資訊 | M | M | P2 | 不建立結構邊、引用驗證、標示 | AI eval | 移除 AI 摘要 | 人工抽樣語意錯誤率 > 10% |
| R-06 | 大型專案效能不足 | M | M | P2 | include/exclude、語意縮放、資源上限 | P8 benchmark | 分 workspace 分析；worker_threads；快取 | 100k LOC > 門檻 |
| R-07 | **互動導覽 / 遊戲化不能改善理解（核心價值不成立）** | M | H | P1 | P6 pilot 在大量投入前執行；遊戲世界在 2D 基礎驗證後才建構，並在 P9 以 RQ3 比較研究驗證（A-06） | P6、P9 | **替代產品形態**（見下方 §1） | P6 No-Go |
| R-08 | 使用者缺乏長期使用動機（只用一次） | H | M | P2 | 定位為「onboarding / 審查陌生程式碼」的情境工具；CodeTour 匯出與靜態分享讓結果可重用 | 公開後回訪資料（只能靠 issue / 社群回饋，無遙測） | 轉向團隊用途：在 repo 中提交 quest / 導覽 | MVP 後 3 個月 |
| R-09 | 安全問題：分析過程執行惡意程式碼或外洩檔案 | L | H | P2 | 不執行程式碼、SafeFs、安全測試套件 | CI 安全測試 | 發布修補版與 Security Advisory | 任何安全回報 |
| R-10 | 隱私：分享 / AI 外洩私有程式碼 | M | H | P1 | 預設不嵌入原始碼、AI 預設關閉、明確提示 | E2E | — | 任何外洩回報 |
| R-11 | 產品形態改為 Hosted 時的新威脅（SSRF、沙箱、多租戶） | L（MVP） | H | P3 | MVP 不做 Hosted | — | 另立威脅模型 ADR | 決定做 Hosted |
| R-12 | 第三方工具停止維護（TS API 改變、tree-sitter grammar、Cytoscape） | M | M | P2 | 介面隔離；A-11 調查 | 每季檢查依賴狀態 | 有備援方案（Sigma.js、dagre） | 依賴封存或重大 API 變更 |
| R-13 | 開源授權衝突 | L | H | P2 | 授權白名單 + CI 檢查 | CI | 替換依賴 | CI 授權檢查失敗 |
| R-14 | 開發範圍失控（追求遊戲畫面、多語言、AI 功能） | H | H | P1 | `mvp-scope.md` 的 Won't 清單；L3 變更需負責人核准 | 每個 Phase 檢查範圍 | 依變更管理砍範圍 | 任一 Phase 工作量超出預估 50% |
| R-15 | 長期維護成本過高（單一維護者） | H | M | P2 | 依賴少、文件化、AI Agent 可接手的流程 | — | 縮小支援範圍；徵求共同維護者 | 未處理 issue > 50 或 3 個月無發布 |
| R-16 | Pilot 無法招募受測者 | M | M | P2 | 提早規劃（D9） | P5 結束前確認名單 | 改為較小規模（≥ 6 人）+ 加強 think-aloud；或線上非同步任務 | P5 結束時名單 < 6 人 |
| R-17 | 自我驗收偏差（AI Agent 宣稱完成但實際未達標） | M | H | P1 | CI 為仲裁、GT 由人建立、reviewer/validator 分離、人工關卡 | 驗收報告附命令與輸出 | 專案負責人抽查 | 發現任何一次不實的完成宣稱 |

## 1. 如果完整願景無法實現：較小但仍有價值的產品形態

依 P2 / P6 的失敗模式，依序考慮：

| 失敗情況 | 替代形態 | 價值 |
|---|---|---|
| P6 失敗，但 P2 成功（分析準確，互動不夠好） | **Evidence-grounded Flow 文件產生器**：輸出 Markdown / CodeTour，每條 route 一份「request 走過哪些程式碼」的導覽，附 file:line | 直接放進 repo 的 onboarding 文件，可在 CI 中自動更新；也是 LLM wiki 缺乏的可驗證內容 |
| P6 失敗，P2 成功 | **MCP server**：把有 evidence 的 Flow / 可達性查詢提供給使用者既有的 AI 助手 | 讓 AI 問答變得可驗證；整合使用者已在用的工具 |
| P2 部分失敗（只有架構層級可靠） | **架構地圖 + 呼叫瀏覽器**（類 Sourcetrail 的網頁版） | 仍具導覽價值，但與現有工具差異小 |
| 兩者皆失敗 | 停止或封存，將 GT 語料與評估方法公開作為研究貢獻 | 降低沉沒成本 |
