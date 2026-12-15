# 市場、競品與實證研究

> 查證日期：2026-12-15。Stars / 最後更新 / 授權取自 GitHub API 當日快照；商業產品狀態取自官方部落格或媒體報導。
> 標示「未查證」者為未能於當日再確認的資訊，引用前須再確認。
> 注意：部分 AI Agent 工具的 Stars 數（數萬）明顯高於其可見成熟度，只能當作熱度訊號，不能代表實際採用。

## 1. 競品與相關工具

### 1.1 AI 自動文件 / 問答（最直接的競爭者）

| 工具 | 實際功能 | 開源 / 授權 | 狀態 | 與本專案關係 | 來源 |
|---|---|---|---|---|---|
| DeepWiki（Cognition） | 公開 repo 自動生成 wiki + 問答；提供 MCP server | 閉源，公開 repo 免費 | 活躍 | 直接競爭（理解 repo） | https://cognition.ai/blog/deepwiki |
| Google Code Wiki | Gemini 為公開 repo 生成 wiki、圖表、問答，隨變更更新；2025-11 公開預覽 | 閉源 | 預覽 | 直接競爭；本身附「Gemini 可能出錯」警語 | https://developers.googleblog.com/en/introducing-code-wiki-accelerating-your-code-understanding/ |
| deepwiki-open | 自架版 DeepWiki：wiki、Mermaid、RAG 問答 | MIT，~18.6k★ | 活躍 | 競爭；沒有結構化 graph | https://github.com/AsyncFuncAI/deepwiki-open |
| OpenDeepWiki | 類 DeepWiki 知識庫（C#/TS） | MIT，~3.7k★ | 活躍 | 競爭 | https://github.com/AIDotNet/OpenDeepWiki |
| GitDiagram | GitHub URL 換字即得互動架構圖，節點連到檔案 | MIT，~20.1k★ | 活躍 | 競爭（架構概覽）；圖由 LLM 依檔案樹與 README 產生（未查證細節） | https://github.com/ahmedkhaleel2004/gitdiagram |
| CodeBoarding | 可逐層展開的互動架構圖 + 元件摘要 | MIT，~2.7k★ | 活躍 | 最接近的開源競品之一 | https://github.com/CodeBoarding/CodeBoarding |
| PocketFlow Tutorial-Codebase-Knowledge | 將 repo 轉為初學者教學章節（Markdown） | MIT，~12.8k★ | 趨緩 | 「導覽」概念的參考 | https://github.com/The-Pocket/PocketFlow-Tutorial-Codebase-Knowledge |
| GitHub Copilot Spaces | 為 Copilot chat 整理 repo 上下文；2025-09 GA | 閉源 | 活躍 | 間接競爭 | https://docs.github.com/en/copilot/concepts/spaces |
| Greptile | repo code graph + LLM，現以 AI PR review 為主 | 閉源 | 活躍 | 間接 | https://www.greptile.com/blog/greptile-v4 |
| Swimm | 2026 轉向 legacy / 大型主機「application understanding」 | 閉源 | 活躍 | 不同市場 | https://swimm.io/about |

### 1.2 Code Graph / Agent 用知識圖譜（可重用的積木，也是潛在競爭）

| 工具 | 功能 | 授權 | 備註 | 來源 |
|---|---|---|---|---|
| codegraph（colbymchenry） | tree-sitter + SQLite 本機 code graph，經 MCP 給 Agent | MIT | 30+ 語言；語法層級分析 | https://github.com/colbymchenry/codegraph |
| codebase-memory-mcp | 本機持久化 code / doc / infra graph + MCP | MIT | | https://github.com/DeusData/codebase-memory-mcp |
| GitNexus | 符號與執行流程知識圖譜，瀏覽器 UI + MCP | **PolyForm Noncommercial**（非 OSI 開源） | **不可整合**：授權風險 | https://github.com/abhigyanpatwari/GitNexus |
| FalkorDB Auryn | 跨 repo code graph，回答引用 file:line | MIT | 唯一明確標註 file:line 的；但對象是 Agent | https://github.com/FalkorDB/Auryn |
| Potpie | 本機「context graph」連結程式碼、決策、擁有者 | Apache-2.0 | | https://github.com/potpie-ai/potpie |
| Aider repo-map | tree-sitter tags + PageRank 排序的精簡 repo 地圖 | Apache-2.0 | 「重要性排序」技術可參考 | https://aider.chat/docs/repomap.html |
| Sourcegraph SCIP / Zoekt | 精確 definition/reference 索引格式；trigram 搜尋 | Apache-2.0 | SCIP repo 已搬至 `scip-code` org；Cody 免費版 2025-07 終止 | https://github.com/scip-code/scip |

### 1.3 視覺化工具

| 工具 | 功能 | 授權 / 狀態 | 啟示 | 來源 |
|---|---|---|---|---|
| CodeSee | codebase map 與 tour | 2024-05 被 GitKraken 收購，獨立產品結束 | **獨立的 code map 產品難以商業化** | https://gitkraken.com/press/gitkraken-acquires-codesee-launches-devex-platform |
| Sourcetrail | 桌面版 graph + 原始碼同步瀏覽 | GPL-3.0，2021 封存；petermost fork 仍維護 | 「graph 與原始碼雙向同步」是被驗證過的互動模式 | https://github.com/CoatiSoftware/Sourcetrail |
| CodeViz（YC S24） | VS Code 擴充：由 LSP 產生 call graph 與 C4 視圖 | 閉源 | IDE 內形態 | https://www.ycombinator.com/companies/codeviz |
| CodeCharta | 2.5D 程式碼指標城市 | BSD-3，活躍 | 城市隱喻適合指標，不適合流程 | https://github.com/MaibornWolff/codecharta |
| GoCity | Go 程式碼 3D 城市 | MIT | 同上 | https://github.com/rodrigo-brito/gocity |
| ExplorViz | 以 OpenTelemetry runtime trace 生成 3D 城市，支援 VR | 研究專案 | runtime trace 疊加的前例 | https://explorviz.uni-kiel.de/1-about/ |
| Emerge / dependency-cruiser / Madge | 相依圖與指標 | MIT | 相依圖已是成熟商品化能力 | https://github.com/sverweij/dependency-cruiser |
| Microsoft CodeTour | VS Code 內逐步導覽 file:line | MIT，~4.6k★ | **Quest 步驟格式的現成標準**，可相容匯出 | https://github.com/microsoft/codetour |
| Structure101 | 架構結構分析 | 2024-10 併入 Sonar | 同 CodeSee 的啟示 | https://community.sonarsource.com/t/structure101-joins-sonar/128103 |
| JetBrains CodeCanvas | （非視覺化工具，雲端開發環境）2026-03-31 停止 | — | 名稱易混淆，排除 | |

### 1.4 遊戲化

| 工具 | 功能 | 狀態 | 來源 |
|---|---|---|---|
| Coderegon Trail（2026） | Claude Code plugin：把 repo 變成 Oregon Trail 風格的問答遊戲 | ~1★；HN 留言質疑相對 DeepWiki 的新意 | https://github.com/dtran320/coderegon-trail |
| Oncode | 由 codebase 生成「任務板」 | 很小的 HN 討論；授權未查證 | https://oncode.tech |
| Mindwalk | 在 3D codebase 地圖上重播 coding agent session | MIT，~1.4k★ | https://github.com/cosmtrek/mindwalk |
| Git City / GitHub Skyline | 以 GitHub **個人資料**生成城市 / 3D 模型 | 與程式碼結構無關 | https://github.com/srizzon/git-city |

在 GitHub 上搜尋 "repository rpg"、"codebase game" 只找到空的學生專案：**「以 repo 為可探索世界」目前沒有具規模的專案**。

## 2. 實證研究：視覺化與遊戲化是否真的有效

| 研究 | 發現 | 對本專案的意義 |
|---|---|---|
| Wettel, Lanza & Robbes, ICSE 2011, DOI 10.1145/1985793.1985868 | CodeCity 對比 Eclipse+Excel：正確率約 +24%、時間約 -12% | 空間隱喻有幫助，但任務是**指標/結構型**（找 outlier、god class），不是新人最常問的流程問題 |
| Romano et al., IST 2019 | 城市隱喻（螢幕或 VR）正確率優於 Eclipse | 部分重現，同樣是指標型任務 |
| Moreno-Lumbreras et al., IST 2022 | VR 比螢幕快，正確率相近 | 沉浸感主要影響時間，不影響正確率 |
| Khaloo et al., "Code Park", VISSOFT 2017, arXiv 1708.02174 | 3D 房間式程式碼世界：受測者覺得較易記憶、較有趣；對經驗少者幫助較大 | 最接近的前例，但證據以主觀偏好為主、樣本小 |
| Merino et al., JSS 2018, DOI 10.1016/j.jss.2018.06.027 | 181 篇軟體視覺化論文中 62% 沒有或只有薄弱評估 | **「視覺化有幫助」不能視為已確立的結論** |
| Sailer & Homner, Ed. Psych. Review 2020, DOI 10.1007/s10648-019-09498-w | 遊戲化對學習認知成效 g≈0.49（小到中），高嚴謹子集仍成立；動機效果在高嚴謹子集不成立 | 有效但效果有限，且依元素而定 |
| Sundararajan & Adesope, Ed. Psych. Review 2020, DOI 10.1007/s10648-020-09522-4 | 58 項研究：有趣但無關的細節（seductive details）**降低學習成效** | **最大的設計風險**：不承載程式碼資訊的美術、角色、劇情會在提升樂趣的同時降低理解 |
| Sillito et al., TSE 2008；LaToza & Myers, ICSE 2010 | 開發者的問題由「找焦點」→「擴展」→「理解子圖」；最難、最耗時的是**可達性（reachability）**問題 | 產品應優先回答流程與可達性問題，而不是靜態結構 |
| Xia et al., TSE 2018, DOI 10.1109/TSE.2017.2734091 | 開發者約 58% 時間花在理解程式碼 | 問題真實存在且重要 |
| Steinmacher et al., IST 2015；Dagenais et al., ICSE 2010 | 新人障礙包含找起點、理解架構；過時文件傷害新人 | 由程式碼自動生成、可重新生成的資訊有價值 |
| Salis et al., PyCG, ICSE 2021 | Python 靜態 call graph：precision ~99.2%，recall ~69.9% | 即使最好的靜態工具也會漏掉約 30% 的邊，**UI 必須呈現不完整性** |
| Venkatesh et al., FORGE 2024；EMSE 2025, DOI 10.1007/s10664-025-10704-3 | 24–26 個 LLM 建 call graph 明顯劣於 PyCG / Jelly | **結構邊必須來自靜態分析，不能來自 LLM** |
| Becker et al.（METR）, arXiv 2507.09089, 2025 | 有經驗的開發者用 AI 工具慢了 19%，卻自認快了約 20% | **主觀感受不等於實際成效**，評估必須用客觀指標 |
| Siegmund & Schumann, EMSE 2015；Wyrich et al., ACM CSUR 2024 | 理解實驗的混淆因素與設計缺陷清單 | 本專案評估設計的檢查表 |

## 3. 結論（回答第五節的六個問題）

**1. 是否已有成熟產品解決相同問題？**
就「讀」與「問」而言，**是**。DeepWiki、Google Code Wiki、Copilot Spaces 與 deepwiki-open 都免費提供公開 repo 的 wiki 與問答；GitDiagram、CodeBoarding 提供架構概覽圖；SCIP / LSP / code graph MCP 工具解決了精確導覽。如果 Play Anything 只是「另一個 AI 架構圖」，沒有存在價值。

**2. 真正的差異化是什麼？**
現有工具的共同弱點是**可信度與流程**：

- LLM wiki 以 LLM 為主，陳述沒有逐條連結到可驗證的行號，並附「可能出錯」警語。
- 架構圖只呈現靜態結構，不能「跟著一個 request 走」。
- Code graph 工具有資料，但對象是 Agent，沒有給人用的介面。

可以防守的定位是：**「以確定性分析為骨幹、每個陳述都可追溯到原始碼、能沿著 request 流程逐步走的互動式導覽」**，並誠實標示分析不到的地方。遊戲元素只在能縮短理解時間時才保留。

**3. 遊戲化真的能改善理解效率嗎？**
**未經證實。** 證據顯示空間隱喻對結構與指標型任務有幫助、遊戲化有小幅學習效果，但沒有任何研究顯示遊戲世界優於設計良好的 2D 互動圖或 AI 問答；而且裝飾性元素有明確的負面證據。因此遊戲化程度必須是**實驗變數**，而不是前提（見 ADR-0003、`engineering/evaluation-strategy.md`）。

**4. 哪些功能只是視覺噱頭？**

- 角色在地圖上行走、移動動畫：增加操作時間，不增加資訊（除非 pilot 研究證明有助記憶）。
- 3D 城市 / 第一人稱：遮蔽、文字難讀、導覽成本高。
- 不承載程式碼資訊的美術、劇情、角色、經驗值、成就（seductive details）。
- 以建築物高度代表行數：容易做、少回答新人實際的問題。

值得保留的「遊戲」元素：**任務（Quest）作為學習目標的結構、進度追蹤（已檢視哪些步驟）、空間記憶（穩定的地圖佈局）、快速傳送**。

**5. 哪些能力應直接使用既有開源工具？**
tree-sitter（語法）、TypeScript Compiler API（TS 語意）、Jelly（作為 JS/TS call graph 的比較基準或補充）、ELK / dagre（佈局）、Sigma.js 或 Cytoscape.js（渲染）、CodeTour 格式（Quest 匯出）、OpenTelemetry 格式（未來 runtime trace）。詳見 `technology-evaluation.md`。

**6. 是否具有獨立存在的價值？**
**有條件成立。** 「可驗證、可走流程的 repo 導覽」這個空缺確實存在，而且沒有具規模的開源專案佔據。但價值取決於兩件尚未驗證的事：(a) 靜態分析能否在真實專案上產出足夠準確的 request flow；(b) 互動導覽能否在客觀指標上優於「讀程式碼 + AI 問答」。這兩點是 roadmap 前兩個 Go/No-Go 關卡。CodeSee 與 Structure101 被收購顯示這類工具難以獨立商業化，但這對開源專案是限制而不是否定。
