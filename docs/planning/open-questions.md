# 待決事項（需專案負責人決定）

> SSOT：需要專案負責人決定的事項與決定結果。決定後更新狀態，並將對應 ADR 由 Proposed 改為 Accepted。
> 優先序：🔴 阻塞 P0 開始；🟡 阻塞後續 Phase；🟢 可延後；✅ 已決定。

| ID | 優先 | 問題 | 選項 | 推薦 | 理由 | 影響 | 狀態 |
|---|---|---|---|---|---|---|---|
| D1 | ✅ | 產品形態 | (a) 本機 CLI + 本機 Viewer + 靜態匯出；(b) Hosted Web Service；(c) IDE Extension | **(a)** | 不需託管不可信程式碼與私有程式碼；零營運成本；可離線；之後可加 (b)(c) | 安全邊界、架構 | **已決定 (a)**（負責人，2026-12-15） |
| D2 | ✅ | MVP 的呈現方式與 README 願景的關係 | (a) 2D 互動地圖 + Flow + Quest，遊戲元素只保留承載資訊的部分，角色移動由 P6 後決定；(b) 一開始就做 2D 遊戲世界（角色行走） | **(a)** | 沒有證據支持遊戲世界優於 2D 互動圖，且裝飾性元素有負面證據；(b) 的成本高且無法驗證核心價值 | 產品方向 | **已決定 (a)**：MVP 先做 2D 互動圖（負責人，2026-12-15）；遊戲世界為確定的下一階段，見 D3 |
| D3 | ✅ | 核心定位 | (a) 可驗證的流程導覽為核心；(b) 遊戲世界本身為核心；(c) AI 解說為主 | (a) | 見 `product/product-requirements.md` §1 | 產品方向、路線圖 | **已決定 (b)**（負責人，2026-12-15）：遊戲世界是核心與差異化；2D 互動圖是 MVP 的基礎層（D2）；「證據優先」仍是不可違反的約束 |
| D4 | ✅ | 第一個支援的語言與框架 | (a) TypeScript + Express；(b) Python + FastAPI；(c) Go + net/http | **(a)** | 語意分析可行性最高（官方 compiler API，不需執行）；與實作語言一致；使用者多 | 分析器、GT 語料 | **已決定 (a)**（負責人，2026-12-15） |
| D5 | ✅ | 開源授權 | Apache-2.0 / MIT | **Apache-2.0** | 專利條款；企業採用 | LICENSE、依賴白名單 | 已決定 Apache-2.0（負責人，2026-12-15） |
| D6 | ✅ | 主要實作語言 | TypeScript / Go / Rust / Python | **TypeScript** | 見 `research/technology-evaluation.md` §1 | 全部 | 已決定 TypeScript（負責人，2026-12-15） |
| D7 | 🟡 | 產品門檻：分析時間 ≤ 5 分鐘 / 100k LOC、記憶體 ≤ 2 GB、Viewer 載入 ≤ 3 秒、P6 Go 條件 | 接受 / 修改 | 接受 | 見 `development/acceptance-criteria.md` §3、`engineering/evaluation-strategy.md` §4 | 驗收標準 | 部分決定：分析時間 ≤ 300 秒／100k LOC、RSS ≤ 2 GB 已確認（負責人 2026-12-21）；Viewer 與 P6 條件待決（P5 結束前） |
| D8 | ✅ | **開發授權範圍** | (a) 授權 P0–P2（治理、GT 語料、可行性 Spike），P2 Go/No-Go 後再授權下一段；(b) 授權到 MVP；(c) 暫不授權 | **(a)** | P2 是第一個可能改變方向的關卡 | 是否可開始寫程式 | 已決定 (a)（負責人，2026-12-15） |
| D9 | 🟡 | P6 Pilot 受測者來源（8–12 位未接觸過目標 repo 的 TS 開發者） | 同事 / 社群招募 / 線上平台 | 視負責人資源 | 沒有受測者就無法驗證核心價值 | P6 可行性 | 待決（P4 結束前） |
| D10 | ✅ | 是否接受 elkjs（EPL-2.0，未修改依賴使用） | 接受 / 只用 dagre（MIT） | 接受 | ELK 的 layered + compound 佈局品質明顯較好；EPL-2.0 為檔案層級 weak copyleft | 佈局品質 | **接受 elkjs**（負責人 2026-12-21） |
| D11 | 🟢 | AI 摘要是否納入 v0.1.0 | 納入（P7）/ 延後至 v0.2 | 依 P6 結果決定 | 若 P6 顯示無 AI 也達標，延後可縮短上市時間 | 範圍 | 待決（P6 後） |
| D15 | ✅ | 使用者取得方式 | (a) npm 發布，`npx play-anything` 執行；(b) `git clone` 後從原始碼執行 | **(a)** | 本機執行、免 clone 與 build | P8 發布、README 安裝說明 | 已決定 (a)（負責人，2026-12-15）；不提供 clone 執行的官方支援 |
| D14 | ✅ | Viewer 能否發出網路請求 | (a) 只能 fetch 本機 serve API 與匯出站內檔案，以 CSP `connect-src 'self'` 限制，並修訂 system-design §5 規則 6 與 security-design §4 規則 6 的文字；(b) 維持「只有 ai 可連網」，viewer 資料改由 serve 注入頁面 | **(a)** | 目前文件寫只有 ai 可連網，但 serve API（system-design §7）需要 viewer 取資料；兩者矛盾。T-P0-04 Reviewer 發現 | lint / 依賴規則、CSP、viewer 架構 | 已決定 (a)（負責人，2026-12-15） |
| D12 | 🟢 | npm 套件名稱（`play-anything` 是否可用） | — | P0 查詢 | | 發布 | 查詢結果（2026-12-15）：`play-anything`、`playanything`、`@play-anything/cli` 在 npm registry 皆為 404（未被佔用）。npm 名稱無法預留；scope `@play-anything` 需建立 npm org 才能確保。是否建立由負責人於 P8 前決定 |
| D13 | 🟢 | 第二支援語言 | Python+FastAPI / NestJS / Go | MVP 後依社群需求 | | 路線圖 | 待決（MVP 後） |

## 已知但不需負責人決定（由 Agent 依文件自行處理）

工作拆解、實作細節、測試工具版本、內部模組命名。這些依 `development/change-management.md` 的 L1/L2 處理。
