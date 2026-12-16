# Play Anything 文件索引

> 先讀 [`executive-summary.md`](executive-summary.md)。AI Agent 從根目錄的 [`AGENTS.md`](../AGENTS.md) 開始。

## 閱讀順序

1. `executive-summary.md`：結論與待決事項
2. `planning/open-questions.md`：需要專案負責人決定的事
3. `product/`：做什麼、給誰、MVP 範圍
4. `architecture/`：怎麼做
5. `development/`：怎麼推進、怎麼驗收

## 文件職責與唯一資訊來源（SSOT）

| 資訊 | SSOT | 負責角色 | 更新時機 |
|---|---|---|---|
| 結論摘要 | `executive-summary.md` | Architect | 重大決策或 Gate 後 |
| 競品與實證研究 | `research/market-research.md` | Architect | 重新評估市場時 |
| 能力邊界（能分析什麼） | `research/technical-feasibility.md` | Architect | P2 後、新增語言時 |
| 技術選型比較 | `research/technology-evaluation.md` | Architect | 選型變更時（同時新增 ADR） |
| 產品定位、使用者、UX、模式 | `product/product-requirements.md` | Architect + 負責人 | 產品方向變更（L3） |
| MVP 範圍、Release Criteria | `product/mvp-scope.md` | PM + 負責人 | 範圍變更（L2/L3） |
| 架構、模組、依賴規則、API | `architecture/system-design.md` | Architect | 架構變更 |
| 分析規則 | `architecture/repository-analysis.md` | Architect | 分析器行為變更 |
| IR schema 語意 | `architecture/codebase-model.md` | Architect | schema 變更 |
| AI 邊界 | `architecture/ai-integration.md` | Architect | P7 |
| 地圖 / Quest 生成 | `architecture/game-world-generation.md` | Architect | P4/P5、P6 後 |
| 威脅模型與安全規則 | `architecture/security-design.md` | Architect | 新攻擊面、P8 審查 |
| 工程規範、授權、Git | `engineering/development-standards.md` | Architect | 規範變更 |
| 測試與 GT | `engineering/testing-strategy.md` | Architect | 測試策略變更 |
| GT 標註慣例 | `../eval/GT-CONVENTIONS.md` | Architect | 新增標註規則 |
| 產品成效評估 | `engineering/evaluation-strategy.md` | PM | P6 前 |
| 假設 | `planning/assumption-register.md` | PM | 每個 Gate |
| 風險 | `planning/risk-register.md` | PM | 每個 Gate |
| 待決事項與決定 | `planning/open-questions.md` | PM | 負責人回覆時 |
| Milestone / Phase 計畫 | `development/roadmap.md` | PM | 計畫變更（L3） |
| Task 定義、狀態、證據 | `development/backlog.md` | PM / Developer / Validator | 每次 Task 狀態改變 |
| 目前狀態、下一步、交接 | `development/progress.md` | PM | 每個 Session 結束 |
| Stage Gate、角色、狀態定義 | `development/quality-gates.md` | Architect | 流程變更 |
| 驗收標準規則與門檻 | `development/acceptance-criteria.md` | Architect + 負責人 | 門檻變更（放寬 = L3） |
| 變更流程與紀錄 | `development/change-management.md` | PM | 每次變更 |
| Phase 詳細規格 | `development/phases/` | PM | G2 凍結前 |
| Phase 驗收結果 | `development/acceptance-reports/` | Validator + PM | Phase 結束（只新增不覆寫） |
| 決策紀錄 | `adr/` | Architect | 重大決策 |

## 規則

- 同一項資訊只在 SSOT 維護；其他文件用連結引用。
- 狀態類資訊（Task / Phase / 決策）只在 `backlog.md`、`progress.md`、`open-questions.md` 中出現。
- 所有內部文件使用繁體中文並保留英文術語；對外 README 維持中英雙版。
