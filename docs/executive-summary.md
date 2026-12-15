# Executive Summary：前期研究與規劃

> 日期：2026-12-15｜狀態：D1–D6、D8 已決定；P0–P2 已授權
> 已確定：遊戲世界為核心（D3）、MVP 先交付 2D 互動圖（D2）、本機 CLI + 檢視器（D1）、TypeScript + Express（D4）、Apache-2.0（D5）、以 TypeScript 實作（D6）、授權 P0–P2（D8）。其餘決策為 Proposed；外部資訊的查證日期為 2026-12-15。

## Readiness Assessment：**Conditionally Ready（僅限 P0–P2）**

- **可以開始的**：P0（治理骨架）→ P1（Ground Truth）→ P2（可行性 Spike）。D1–D6 已確定，D8 已授權 P0–P2（2026-12-15）。
- **還不能開始的**：正式產品功能開發（P3 以後）。有兩個核心假設尚未驗證，任一個不成立都會改變產品方向：A-03（靜態分析能否產出可用的 Flow）、A-05（互動導覽是否優於「讀程式碼 + AI」）。
- 判定依據：產品定位、技術方向、架構、驗收機制都已定義，而且可以驗證；但還沒有任何證據顯示核心技術可行或核心價值成立。這兩點正是 P2 與 P6 的 Go/No-Go 關卡要回答的。

## 十二個問題

**1. 核心產品價值是否成立？**
有條件成立。理解陌生程式碼確實昂貴：開發者約 58% 的時間花在理解程式碼（Xia 2018）。現有工具（DeepWiki、Google Code Wiki、GitDiagram 等）已經解決「讀」與「問」，但沒有解決「可驗證」與「沿著流程走」。遊戲化本身**沒有證據支持**：沒有研究顯示遊戲世界優於好的 2D 互動圖，而且裝飾性元素有負面證據（seductive details）。

**2. 最值得採用的產品形態？**
本機 CLI + 本機 Web Viewer + 靜態匯出（ADR-0002）。私有程式碼不離開本機、不需託管不可信程式碼、零營運成本、可離線。

**3. 與競品的主要差異？**
(a) 結構完全來自確定性分析，**每個陳述都連到 file:line**，並分五級信心；(b) 以 **request Flow 為核心**，回答新人最難的可達性問題；(c) **誠實呈現分析不到的地方**（「?」節點）；(d) 不需要 AI 或 API key。LLM wiki 類工具以 LLM 為主，並附上「可能出錯」的警語。

**4. 最困難的技術問題**
1. 不執行程式碼也不安裝依賴時，method / interface / DI 呼叫的解析率（A-03、A-04）。
2. 為真實 repo 建立可信的 Ground Truth，且不受工具輸出影響（錨定效應）。
3. 跨檔 Express router 掛載與 middleware 順序的正確重建。
4. 大型 repo 的效能與 Viewer 的語意縮放。
5. 以客觀指標證明理解效益（小樣本研究的設計）。

**5. 建議的技術堆疊**
TypeScript / Node.js 全端；TypeScript Compiler API（語意）+ tree-sitter（語法）；JSON + JSON Schema 作為 IR（不用資料庫）；React + Vite + Cytoscape.js（備援 Sigma.js）；elkjs（備援 dagre）；pnpm、Vitest、Playwright、GitHub Actions、release-please；npm / npx 發布。**不需要**：backend framework、遊戲引擎、圖資料庫、訊息佇列、遙測。詳見 `research/technology-evaluation.md` §10。

**6. 建議的軟體架構**
Modular Monolith + Pipeline + 編譯期 plugin 註冊（ADR-0001）。7 個 package，依賴方向由 CI 強制。分析端與呈現端唯一的契約是 `graph.json`（含佈局座標）。

**7. 第一版 MVP 功能**
TS + Express 專案的分析（模組、symbol、import、呼叫、route、middleware），每項附 evidence 與 confidence；由 route 計算的 Flow；地圖、Flow 圖、Inspect 原始碼面板、模板生成的 Quest、搜尋與快速傳送；`serve` 與 `export`（預設不含原始碼）。見 `product/mvp-scope.md`。

**8. 延後或放棄**
延後到 P9（核心，v0.2 目標）：遊戲世界層（角色移動、Flow 旅程、世界化 Quest）。延後：AI 摘要（可選，P7）、Incident 模式、runtime trace、第二語言、PR 影響分析、IDE 擴充、Hosted 服務、自然語言問答。**放棄**：3D、不承載程式碼資訊的裝飾性元素、由 AI 生成 call graph。

**9. 仍需實驗驗證的決策**
TS Compiler API 的正確性與效能（P2）、TS 7 原生版對 Compiler API 的影響（T-P2-06）、所有暫定的技術門檻（P2 凍結）、渲染函式庫（T-P5-01）、互動導覽的效益（P6）、AI 摘要的語意正確率（P7）。

**10. 需要專案負責人決定的事**（`planning/open-questions.md`）
已決定：D1 本機 CLI + 檢視器、D2 MVP 先 2D 互動圖、D3 遊戲世界為核心、D4 TypeScript + Express。
✅ 已決定：D5 Apache-2.0、D6 TypeScript、D8 授權 P0–P2（2026-12-15）。
🟡 D7 產品門檻、D9 pilot 受測者來源、D10 elkjs（EPL-2.0）。

**11. 從哪個階段開始？**
P0 → P1 → P2。最先處理的是 Ground Truth 與可行性 Spike，不是畫面。P2 是第一個 Go/No-Go 關卡，估計開工後約 12–18 人日到達。

**12. 是否已具備正式開發條件？**
**尚未。** P0–P2 已授權（D8，2026-12-15）；正式產品開發（P3 以後）應等到 P2 通過後再授權。

## 對原始構想的主要修正

| 原始構想 | 建議 | 依據 |
|---|---|---|
| 把 repo 變成遊戲世界 | **保留為核心（D3）**；但先交付 2D 互動圖作為世界的資料與佈局基礎，遊戲世界在 P9 建構，玩法以沿 request Flow 旅行為主 | 實證研究（`research/market-research.md` §2）：先驗證分析基礎，再投入遊戲開發 |
| 貼上 GitHub URL 就能玩 | 本機優先；URL 由本機 git clone | 安全與隱私（`architecture/security-design.md`） |
| AI 生成世界與任務 | 確定性分析 + 模板；AI 只負責可選的敘述 | LLM 建 call graph 劣於靜態工具 |
| 一開始支援多語言 | 只做 TS + Express，以 GT 量測後再擴充 | 跨語言成本（R-03） |

## 如果願景無法完整實現

較小但仍有價值的形態（`planning/risk-register.md` §1）：(1) 附 file:line 的 Flow 文件 / CodeTour 產生器，可在 CI 中自動更新；(2) 把可驗證的 Flow 查詢提供給既有 AI 助手的 MCP server。

## 開發管理機制摘要

- 新 Session 從 `AGENTS.md` 開始：讀 `progress.md` → 核對 Git → 找 `READY` 的 Task → 依預先定義的驗收標準實作。
- 驗收以 CI、人工建立的 GT 與人工關卡為仲裁；`reviewer` / `validator` subagent 提供 context 層面的獨立性（已知限制：同一模型，見 `development/quality-gates.md` §4）。
- 放寬任何驗收門檻都屬於 L3 變更，必須經負責人核准。
