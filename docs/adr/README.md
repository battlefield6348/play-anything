# Architecture Decision Records

> 重要的技術與產品決策以 ADR 記錄。未經驗證或負責人確認的決策為 **Proposed**。
> 狀態：`Proposed` → `Accepted`（負責人確認；若狀態行註明「待 P2 驗證」等字樣，表示方向已確定但驗證條件尚未滿足，驗證失敗時依 change-management 重新決策，不自動退回 Proposed）→ `Superseded by ADR-xxxx` / `Rejected`。
> 已 Accepted 的 ADR 不改寫內容；改變決策時新增 ADR 並標示取代關係。

## 索引

| ADR | 標題 | 狀態 | 驗證於 |
|---|---|---|---|
| [0001](0001-modular-monolith-pipeline.md) | Modular Monolith + Pipeline 架構 | Proposed | P3 |
| [0002](0002-local-first-product-form.md) | 本機優先產品形態：CLI + 本機 Viewer + 靜態匯出 | Accepted（D1） | P5/P6 |
| [0003](0003-2d-interactive-graph-first.md) | MVP 先交付 2D 互動圖，遊戲世界為下一階段（P9） | Accepted（D2/D3；渲染庫 Proposed） | P5/P6 |
| [0004](0004-typescript-implementation.md) | 以 TypeScript / Node.js 實作 | Accepted（D6）；效能待 P2 | P2 |
| [0005](0005-json-ir-with-evidence.md) | 統一 IR：JSON + JSON Schema，帶 Evidence 與 Confidence | Proposed | P3 |
| [0006](0006-static-analysis-ts-express-first.md) | 純靜態分析，第一個目標為 TypeScript + Express | Accepted 方向（D4），待 P2 驗證 | P2 |
| [0007](0007-untrusted-repo-security-boundary.md) | Repository 為不可信輸入，預設不執行任何程式碼 | Proposed | P3 |
| [0008](0008-ai-optional-narration-only.md) | AI 為可選敘述層，不產生結構事實 | Proposed | P7 |
| [0009](0009-gt-first-stage-gated-process.md) | GT 優先、Stage Gate、開發與驗收分離的流程 | Proposed | P0/P1 |
| [0010](0010-apache-2-license.md) | Apache-2.0 授權 | Accepted（D5） | P0 |
| [0011](0011-ai-writes-quiz-data.md) | 一個指令產生遊戲，AI 只寫題目資料，不寫程式 | Accepted（CR-026） | T-P9-03 |

## 範本

```markdown
# ADR-xxxx：標題

- 狀態：Proposed
- 日期：YYYY-MM-DD
- 決策者：
- 相關：（其他 ADR、文件）

## Context
## Decision Drivers
## Considered Options
## Decision
## Rationale
## Consequences
## Validation Criteria
```
