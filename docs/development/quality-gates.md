# 品質關卡（Quality Gates）

> SSOT：所有 Phase 共用的 Stage Gate 流程、Review Checklist、角色分工。
> 負責角色：Architect 維護；任何修改須走 `change-management.md`。
> 更新時機：Gate 流程或角色機制改變時。

## 1. 狀態定義

### Task / Phase 狀態

| 狀態 | 意義 | 進入條件 |
|---|---|---|
| `NOT_STARTED` | 尚未開始，依賴未滿足 | 預設 |
| `READY` | 所有 Dependencies 已 `COMPLETED`，驗收標準已定義，所屬 Phase 已授權 | PM 確認 |
| `IN_PROGRESS` | Developer 實作中 | Developer 領取 |
| `IN_REVIEW` | 等待或進行獨立 Review | 實作完成且本地驗證命令通過 |
| `IN_VALIDATION` | Validator 依驗收標準重跑 | Reviewer `APPROVE` |
| `BLOCKED` | 缺環境、依賴、資訊或決策 | 記錄阻塞原因與負責人 |
| `FAILED` | 驗收未通過，等待修正 | Validator `FAIL` |
| `COMPLETED` | 驗收通過，Evidence 已填 | Validator `PASS` |
| `DEFERRED` | 經變更管理決定延後 | 有變更紀錄編號 |

`FAILED` 的 Task 修正後回到 `IN_PROGRESS`，重走 Review 與 Validation。不得從 `FAILED` 直接跳到 `COMPLETED`。

### Phase 驗收結論

| 結論 | 定義 |
|---|---|
| `PASS` | 所有必要驗收條件通過 |
| `CONDITIONAL PASS` | 所有必要條件通過；存在已記錄、不阻塞後續的限制（只能是**非必要**條件或已知限制） |
| `FAIL` | 至少一項必要條件未通過 |
| `BLOCKED` | 缺乏環境、依賴或資訊，無法完成驗收 |

`FAIL` / `BLOCKED` 時，依賴該 Phase 的工作一律不得開始。

## 2. Stage Gate 流程

每個 Phase 依序通過下列關卡。「適用」欄說明哪些 Phase 可略過，避免為無關工作強加檢查。

| # | 關卡 | 執行者 | 適用 | 通過證據 |
|---|---|---|---|---|
| G1 | 前置條件確認 | PM | 全部 | `progress.md` 中前一 Phase 報告連結 + 授權紀錄 |
| G2 | 目標與範圍凍結 | Architect + PM | 全部 | Phase 規格 `phases/Pn-*.md` 狀態 `FROZEN` |
| G3 | 實作完成 | Developer | 含程式碼的 Phase | 所有 Task ≥ `IN_REVIEW` |
| G4 | 自動化測試 | CI | 含程式碼的 Phase | CI 綠燈連結（`pnpm test`、lint、typecheck） |
| G5 | 人工驗收 | 專案負責人或指定人 | 只限有 UX / 使用者研究的 Phase（P5、P6、P8） | 依 Phase 規格中的人工驗收腳本簽核 |
| G6 | 獨立 Code Review | `reviewer` subagent + 必要時人工 | 含程式碼的 Phase | 每個 PR 有 `APPROVE` 紀錄 |
| G7 | 架構一致性 | Architect | 含程式碼的 Phase | `pnpm check:deps`（依賴規則檢查）通過；新決策已寫 ADR |
| G8 | 安全與效能 | Validator | P3 起 | 安全測試套件 + benchmark 報告，與門檻比較 |
| G9 | 回歸 | CI | P3 起 | Golden file + 正確性指標不低於上一版基準（見 `testing-strategy.md` §5） |
| G10 | 文件更新 | Developer | 全部 | 受影響文件已更新（Reviewer 檢查） |
| G11 | 階段驗收報告 | Validator 起草，PM 定稿 | 全部 | `acceptance-reports/Pn-report.md` |
| G12 | Go / No-Go | PM；涉及產品方向時由專案負責人 | 全部 | 報告最終結論 + `progress.md` 更新 |

## 3. Review Checklist（G6）

Reviewer 必須逐項回答，只回報能以程式碼或命令輸出佐證的問題：

1. 變更是否完全落在 Task Scope 內？超出範圍的變更列為 major。
2. 每條 Acceptance Criteria 是否有對應測試，且測試真的會在功能錯誤時失敗？
3. 是否刪除、跳過（`skip`/`only`）或弱化既有測試與門檻？任何一項都是 blocker。
4. 模組依賴方向是否符合 `system-design.md` §5？
5. 安全規則（`security-design.md` §4）：是否有執行被分析 Repo 的程式碼、未限制的路徑存取、跟隨 symlink、未限制的資源用量、將原始碼送往外部服務而未經 opt-in？
6. IR 輸出是否每個事實都帶有 Evidence 與 Provenance（`codebase-model.md` §4）？
7. 錯誤處理：失敗時是否產生部分結果 + 明確 diagnostics，而非靜默丟棄？
8. 新增依賴：授權是否在白名單（`development-standards.md` §2）、是否必要？

## 4. 角色分工與 Claude Code 實作方式

| 角色 | 職責 | 在 Claude Code 中的實現 |
|---|---|---|
| Architect | 維護 ADR、模組邊界、評估重大變更 | 主 Session；重大決策交專案負責人確認 |
| Project Manager | 維護 `progress.md` / `backlog.md`、判定 Go/No-Go | 主 Session |
| Developer | 依 Task 規格實作與測試 | 主 Session，或為平行 Task 開 subagent + `isolation: worktree` |
| Reviewer | 獨立審查 | `.claude/agents/reviewer.md`：獨立 context、只拿到 diff，不拿到實作者的推理；Bash 僅限唯讀用途（由 prompt 約束） |
| Validator | 依預定標準重跑驗證 | `.claude/agents/validator.md`：只執行 Verification Method 中的命令，只能寫入 `reports/validation/` |

### 已知限制（必須誠實面對）

1. **同模型偏差**：subagent 與主 Session 通常是同一個模型，盲點可能相關。subagent 的獨立只在 context 層面，不是獨立的判斷者。
2. **工具權限由 prompt 約束**：`tools` 欄位可以限制工具種類，但 Bash 內能做什麼主要靠 prompt 約束，不是硬性沙箱。
3. **Agent Teams** 等多 Agent 協作功能的可用性與穩定度依 Claude Code 版本而異；本專案**不依賴**它們。使用前查官方文件。

### 降低自我驗收偏差的機制（依強度排序）

1. **CI 是最終仲裁者**：驗收以 GitHub Actions 的自動化結果為準，任何 Agent 都無法自行宣稱通過。
2. **驗收標準先於實作**：寫在 backlog，Developer 不得修改；修改要走變更管理。
3. **Ground Truth 由人確認**：分析正確性的標準答案（P1 產出）由人工標註並經專案負責人抽查，不由產生分析結果的同一套程式碼生成。
4. **Reviewer 只看 diff**：主 Session 呼叫 reviewer 時只傳 Task ID 與 base branch，不附實作說明。
5. **人工關卡**：G5 與 G12 中涉及產品方向的決策一律由專案負責人簽核。
6. 可選：重要 PR 使用不同模型（例如 `/code-review` 或其他廠商的工具）做交叉審查。

## 5. Phase 驗收報告範本

見 `acceptance-reports/TEMPLATE.md`。
