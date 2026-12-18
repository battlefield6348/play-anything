# Phase Acceptance Report：P1 Ground Truth 語料與 Eval Harness

> 起草：PM（主 Session），依 Validator 2026-12-18 的驗證結果彙整｜定稿：PM｜簽核：專案負責人

## 1. 基本資訊

| 項目 | 內容 |
|---|---|
| Phase / 版本 | P1（Milestone M1），未發布版本 |
| 報告日期 | 2026-12-18 |
| 驗收 commit | `main` @ `3ca8d0e`（PR #12 squash merge）；草稿驗證於 `619e3ca`，其後只有文件與核對紀錄變更 |
| 環境 | 本機 Linux WSL2、Node 24.13.0、pnpm 12.29.0。main CI：https://github.com/battlefield6348/play-anything/actions/runs/50231980273 |

## 2. 原始階段目標

> 建立「分析是否正確」的客觀量尺（`phases/P1-ground-truth.md`）

## 3. 實際完成範圍

- GT 格式：`eval/gt.schema.json`、`pnpm gt:validate`、`eval/GT-CONVENTIONS.md`（T-P1-01；CR-007、CR-008、CR-009）。
- 合成 fixture：`express-basic`、`express-layered`、`express-hard` 與其 GT，涵蓋 `repository-analysis.md` §4 全部 7 種模式（T-P1-02..04）。
- 真實 repo：ClickStack api、verdaccio、Actual sync-server，鎖定 commit，記錄選擇證據；效能門檻依 CR-005 換算（T-P1-05）。
- 真實 repo 部分 GT：20 條 route 的完整 flow、每個 repo 以固定 seed 隨機抽樣 100 個 call site（T-P1-06）。
- Eval harness：`pnpm eval`，對 3 組假預測的數字與手算值一致（T-P1-07）。
- 惡意 fixture：`fixtures/malicious/` 涵蓋 security-design §6 全部 8 列（T-P1-08）。
- GT 核對：第二位核對者逐條核對全部 1722 筆，修正 11 筆；負責人抽查 229 / 1112 筆計分標註（20.6%，CR-010），0 筆不一致（T-P1-09，`eval/gt-review.md`）。

## 4. 未完成範圍及原因

| 項目 | 原因 | 處理 |
|---|---|---|
| — | 無 | |

## 5. 相關 Git Commit / PR

PR #4（T-P1-01）、#5–#9（T-P1-02..04、T-P1-07、T-P1-08）、#10（T-P1-05，`77719aa`）、#11（T-P1-06，`2fc029c`）、#12（T-P1-09，`3ca8d0e`）。backlog Evidence 欄的 SHA 是 squash 前 feature branch 上的 commit；main 上對應的是各 PR 的 squash commit。

## 6–9. 驗收標準、結果、命令與證據

命令輸出：`reports/validation/P1-acceptance-2026-12-18-final.txt`（main @ `3ca8d0e`）；草稿驗證與真實 repo 重算見 `reports/validation/P1-acceptance-2026-12-18.txt`；T-P1-09 見 `reports/validation/T-P1-09-2026-12-18.txt`。

| # | 驗收標準（原文） | 必要？ | 門檻 | 實際結果 | 判定 | 執行命令 | 證據 |
|---|---|---|---|---|---|---|---|
| 1 | 所有 GT 通過 schema | 是 | 6/6 | 6/6 | PASS | `pnpm gt:validate` | `6/6 ground-truth files valid.` |
| 2 | 合成 fixture 覆蓋 `repository-analysis.md` §4 所有模式 | 是 | 7/7 | 7/7，各模式皆有 fixture 原始碼行 | PASS | `pnpm gt:coverage` | 3 個 fixture 皆 ✓ |
| 3 | harness 對 3 組假預測算出的數字與手算值完全一致 | 是 | 完全一致 | perfect、flawed、empty 皆一致 | PASS | `pnpm --filter @play-anything/eval test` | `Tests 47 passed (47)` |
| 4 | 負責人抽查 ≥ 20% GT，不一致率 ≤ 2% | 是 | ≥ 20%；≤ 2% | 229 / 1112 筆計分標註（20.6%，CR-010），0 筆不一致（0%） | PASS | `eval/gt-review.md` §2 | 負責人 2026-12-18 簽核（Session 回覆轉錄） |
| 5 | 真實 repo ≥ 3 個且記錄選擇證據 | 是 | ≥ 3 | 3 個；LOC、最後 commit 日期、授權在固定 commit 重算後與 `eval/repos.json` 一致 | PASS | `locMethod` 命令；`pnpm gt:sample <repo> --check` | 抽樣 3/3 一致 |

Definition of Done：P1 全部 Task（T-P1-01..09）`COMPLETED`。lint、format、typecheck 皆通過。

## 10. Code Review 結果

| PR | Reviewer | 結論 | 未解決問題 |
|---|---|---|---|
| #4–#11 | reviewer subagent（各 Task 一至三輪） | APPROVE | 無 |
| #12 | reviewer subagent | APPROVE（GT 修正與核對紀錄）；Validator PASS | 無 |

## 11. 已知限制

- 真實 repo 隨機抽樣中目標在 repo 內的只有 70 點；T-P2-08 判定 C1 / C2 時須三個 repo 合併計算並附信賴區間（`progress.md` §5）。
- `pnpm gt:validate` 不比對 GT 行號與原始碼；本 Phase 由第二位核對者與負責人抽查補足。
- 負責人抽查結果與簽核由 Agent 依負責人於工作 Session 的回覆轉錄（`eval/gt-review.md` §2.3）。
- 標準 5 的 LOC、授權重算在草稿驗證時進行，重算腳本未保存；最終驗證未重新 clone。
- `eval/gt-review.md` §1.2 列出 17 個標註慣例未明文規定之處，現行 GT 的處理一致，不影響驗收。

## 12. 尚未解決的問題

- §1.2 的慣例是否補進 `GT-CONVENTIONS.md`（負責人決定）。

## 13. 新增技術債

| 項目 | 原因 | 償還計畫 |
|---|---|---|
| — | | |

## 14. 對後續階段的影響

- P2 進入條件：本報告 PASS 且經負責人簽核後，在 `main` 打上 `gt-v1`；P2 期間修改 GT 需走 L2 變更。

## 15. 最終驗收結論

**結論：PASS**

判定依據：標準 1–5 全部 PASS，Definition of Done 達成（`reports/validation/P1-acceptance-2026-12-18-final.txt`）。

簽核：Validator PASS（2026-12-18）　PM 主 Session（2026-12-18）　專案負責人 Ryan Chin（2026-12-18，於工作 Session 回覆簽核，由 Agent 轉錄）
