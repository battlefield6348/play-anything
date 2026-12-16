# MVP 範圍

> 狀態：Proposed，待專案負責人確認。
> SSOT：MVP 的必要 / 非必要 / 不做清單、支援範圍、Demo repo、Release Criteria。
> 各 Phase 的驗收標準見 `development/phases/`；本文件只定義 MVP 整體。

## 1. MVP 要驗證的核心假設

> **H-core**：對於陌生的 TypeScript/Express 後端專案，使用 Play Anything 的開發者回答「request 流程」類問題時，正確率不低於、且所需時間少於「讀程式碼 + 一般 AI 助手」的對照組。

前提假設（在 H-core 之前必須先成立）：

- **H-analysis**：只用靜態分析（不執行程式碼），就能在真實 TS/Express 專案上產出精確度足夠（`acceptance-criteria.md` §3）的 route → 資料存取層 Flow。

## 2. 支援範圍

| 項目 | MVP | 理由 |
|---|---|---|
| 語言 | TypeScript（含 `.js` 經 `allowJs`） | 語意分析可行性最高、市佔大、與實作語言一致 |
| 框架 | Express（含 `express.Router`） | Node 後端最常見的 route 模式之一；語法模式有限，可完整列舉 |
| 專案形態 | 單一 repo；支援 pnpm/npm/yarn workspaces | |
| 第二語言 / 框架 | 不在 MVP；首選候選 Python + FastAPI（PyCG / tree-sitter），或 NestJS（DI 測試案例） | 待負責人決定（D4） |

## 3. 功能清單

### 必要（Must）

| # | 功能 | 驗證的假設 |
|---|---|---|
| M1 | `play-anything analyze <path>` 產生符合 schema 的 graph.json | H-analysis |
| M2 | 偵測模組、檔案、symbol、import、直接呼叫、Express route 與 middleware | H-analysis |
| M3 | 每個 node / edge 帶 evidence（file + line range）與 confidence | 可信度 |
| M4 | 由入口點計算 Flow，未解析的呼叫以 unknown 呈現 | H-analysis、H-core |
| M5 | Viewer：架構地圖（module 分區、語意縮放） | H-core |
| M6 | Viewer：Flow 圖 + 步驟列表 | H-core |
| M7 | Viewer：Inspect 面板（原始碼、evidence、呼叫者/被呼叫者） | 可信度 |
| M8 | 每個入口自動產生的 Quest（模板、進度追蹤） | H-core |
| M9 | 全域搜尋 + 快速傳送 | 遊戲不阻礙導覽 |
| M10 | `serve`（本機）與 `export`（靜態，預設不含原始碼） | 產品形態 |
| M11 | 安全規則：不執行程式碼、路徑限制、資源限制 | 安全 |
| M12 | 分析報告：diagnostics、未解析比例、耗時 | 可信度 |

### 非必要（Should，時間允許）

- S1 匯出 Quest 為 CodeTour `.tour` 檔。
- S2 可選的 AI 摘要（module / Flow 敘述，引用驗證）— P7，可依 P6 結果移出 MVP。
- S3 簡單的風險線索：循環依賴、高 fan-in 的 symbol。
- S4 已探索區域標記。

### 明確不做（Won't，MVP）

角色移動 / 遊戲引擎、3D、Incident 模式、runtime trace、跨 repo / 微服務、精確資料流（值追蹤）、Hosted 服務、GitHub App、IDE extension、自然語言問答、多人協作、成就 / 經驗值、Python 等第二語言、NestJS 等 DI 框架。

## 4. Demo 與評估用 Repository

| 用途 | 選擇方式 | 候選（P1 確認並鎖定 commit） |
|---|---|---|
| 合成 fixture（Ground Truth 完全已知） | 自行撰寫，3 個規模遞增 | `fixtures/express-basic`（~10 檔）、`fixtures/express-layered`（router/service/repository 分層、middleware 鏈、interface）、`fixtures/express-hard`（callback、動態 require、DI 樣式、re-export、路徑別名） |
| 真實開源專案（部分人工標註） | 條件：MIT/Apache 等寬鬆授權、Express + TS、2k–100k LOC、近 2 年有維護、有清楚的分層 | P1 任務 T-P1-05 篩選 3–5 個並記錄理由。**本文件不預先指定**，以免選到不符合條件的專案 |
| 效能基準 | 100k LOC 等級的 TS 專案；P2 以較小的基準 repo 換算（CR-005） | 同上，T-P1-05 |
| Demo（README 展示） | 從真實專案中選一個效果最好、授權允許展示的 | P8 |

## 5. Release Criteria（v0.1.0 公開 MVP）

全部必須滿足：

1. P1–P6 與 P8 驗收報告結論為 `PASS` 或 `CONDITIONAL PASS`；P7 為 PASS 或經變更管理 `DEFERRED`。
2. 分析正確性達到 P2 凍結的門檻（在 GT 語料上，CI 自動驗證）。
3. P6 pilot 的 Go 條件成立（`engineering/evaluation-strategy.md` §4）。
4. 安全測試套件全數通過；沒有未解決的 high / critical 依賴漏洞。
5. Linux / macOS / Windows 的 CI E2E 通過。
6. README（中英）有安裝、使用、限制說明；`docs/` 中的「已知限制」與實際行為一致。
7. LICENSE、CONTRIBUTING、SECURITY、CODE_OF_CONDUCT 已建立。
8. npm 發布附 provenance。

## 6. Definition of Done（MVP 層級）

一個不熟悉該專案的開發者，在乾淨的機器上：`npx play-anything <公開 TS/Express repo>` → 5 分鐘內看到地圖 → 選一條 route → 走完 Quest → 每一步都能開啟正確的原始碼行號。上述流程由 P8 的 E2E 測試與人工驗收腳本驗證。
