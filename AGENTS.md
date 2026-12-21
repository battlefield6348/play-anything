# AGENTS.md — AI Coding Agent 工作指引

本文件是所有 AI Coding Agent（Claude Code、Codex、Cursor 等）進入本專案時的**唯一共用入口**。`CLAUDE.md` 只匯入本文件，不另外維護內容。

## 0. 目前授權範圍（最重要）

- 規劃已由負責人確認；**目前授權 P0–P5**（P0–P2：2026-12-15；P3–P5：2026-12-21，P2 Gate G-A 通過後）。P6 以後須再次授權。
- **未經專案負責人明確授權，不得開始任何 Phase 的實作**。授權紀錄見 `docs/development/progress.md` 的「授權狀態」。
- 只能執行 `progress.md` 中狀態為 `READY` 且所屬 Phase 已授權的 Task。
- 不得直接 commit / push 至 `main`；一律使用 feature branch + PR（見 `docs/engineering/development-standards.md`）。PR 在 CI 綠燈且 Reviewer / Validator 通過後可由 Agent 自行 squash merge；涉及安全邊界、核心驗收門檻、授權條款或 `schemas/` 的 PR 須負責人同意後才合併（CR-006）。
- 不得執行任何被分析 Repository 中的程式碼、安裝腳本或測試（見 `docs/architecture/security-design.md`）。

## 1. Session 啟動流程（依序執行，勿跳過）

1. 讀 `docs/development/progress.md`：目前 Phase、授權狀態、阻塞事項、**下一個 Task**、最近交接紀錄。
2. 執行 `git status` 與 `git log --oneline -10`，確認與 `progress.md` 的交接紀錄一致；不一致時以 Git 與測試報告為準，並在交接紀錄中標示差異。
3. 確認上一個 Phase 的驗收報告（`docs/development/acceptance-reports/`）結論為 `PASS` 或 `CONDITIONAL PASS`。否則不得執行依賴它的工作。
4. 在 `docs/development/backlog.md` 找到該 Task，確認：
   - 狀態為 `READY`（所有 Dependencies 皆 `COMPLETED`）。
   - 已有 Acceptance Criteria 與 Verification Method。沒有就**不得開始**，先回報。
5. 只讀與該 Task 相關的文件（見 §3 的索引），**不要重做市場研究或架構規劃**。
6. 將 Task 狀態改為 `IN_PROGRESS`，開始實作。

## 2. 完成一個 Task 的流程

1. 實作 + 撰寫測試（測試先於或與實作同時完成）。
2. 執行 Task 的 Verification Method 中列出的命令，保留輸出。
3. 狀態改為 `IN_REVIEW`，交給 **Reviewer** 角色（獨立 subagent，見 `docs/development/quality-gates.md` §4）。
4. Review 通過後改為 `IN_VALIDATION`，交給 **Validator** 角色依驗收標準重跑驗證。
5. Validator 回報 PASS 後才能標記 `COMPLETED`，並在 backlog 的 Evidence 欄填入 commit SHA、測試報告路徑或 CI 連結。
6. 更新 `progress.md` 的交接紀錄（≤ 5 行）與「下一個 Task」。

**禁止**：跳過失敗測試、刪除或弱化測試、降低驗收門檻、把未驗證的功能標為完成。驗收標準若不合理，走 `docs/development/change-management.md`。

## 3. 文件索引（按需載入）

| 需要知道 | 讀這份 |
|---|---|
| 專案現況與下一步 | `docs/development/progress.md` |
| 所有 Task 與驗收標準 | `docs/development/backlog.md` |
| 階段規劃與依賴 | `docs/development/roadmap.md`、`docs/development/phases/` |
| 共用品質關卡與驗收規範 | `docs/development/quality-gates.md`、`docs/development/acceptance-criteria.md` |
| 已做的技術決策 | `docs/adr/` |
| 系統架構與模組邊界 | `docs/architecture/system-design.md` |
| 資料模型（IR） | `docs/architecture/codebase-model.md` |
| 安全邊界 | `docs/architecture/security-design.md` |
| 程式碼與 Git 規範 | `docs/engineering/development-standards.md` |
| 測試策略 | `docs/engineering/testing-strategy.md` |
| 完整索引 | `docs/README.md` |

## 4. 需要停下來詢問專案負責人的情況

產品方向、重大架構變更、安全邊界、付費服務、核心驗收門檻、授權條款、不可逆操作（刪除資料、改寫 Git 歷史、公開發布）。其餘的工作拆解與實作順序調整可自行處理，並記錄在 `change-management.md` 的變更紀錄。

## 5. 語言

詳見 `docs/engineering/development-standards.md` §10.1。摘要：commit 摘要用英文；README 與貢獻者文件雙語；內部文件繁中。
