# Phase Acceptance Report：P0 專案治理與開發骨架

> 起草：PM（主 Session），依 Validator 的 Task 驗證報告彙整｜定稿：PM｜簽核：專案負責人

## 1. 基本資訊

| 項目 | 內容 |
|---|---|
| Phase / 版本 | P0（Milestone M1），未發布版本 |
| 報告日期 | 2026-12-15 |
| 驗收 commit | `main` @ `45d785b`（PR #1 squash merge） |
| 環境 | GitHub Actions ubuntu-latest，Node 22 與 24；本機 Linux WSL2、Node 24.13.0、pnpm 12.29.0。main CI：https://github.com/battlefield6348/play-anything/actions/runs/49510510681 |

## 2. 原始階段目標

> 建立讓之後每個 Task 都能被客觀驗收的工程基礎（`phases/P0-governance.md`）

## 3. 實際完成範圍

- 授權與社群文件：Apache-2.0 `LICENSE`、`NOTICE`；`CODE_OF_CONDUCT`、`SECURITY`、`CONTRIBUTING` 中英雙語。
- pnpm monorepo：7 個空 package（model、analyzer-core、lang-typescript、layout、viewer、ai、cli），strict TypeScript，每個 package 一個 smoke test。
- Lint：ESLint（typescript-eslint recommended-type-checked）+ Prettier；安全規則：SafeFs 以外禁用 fs、`git.ts` 以外禁用 child_process、禁止繞過 import 的載入方式、viewer 禁止 HTML 字串渲染、`ai` / `viewer` 以外禁用網路 API（D14）。
- 依賴規則：dependency-cruiser 9 條規則，涵蓋 system-design §5 規則 1–6，含以套件名稱 import、npm 網路／檔案系統套件、無法解析的 import。
- CI：GitHub Actions（action 以 SHA 鎖定）執行格式、lint、型別檢查、build、測試、規則測試、依賴規則、正式依賴授權白名單、`pnpm audit --prod`。
- Templates：PR 範本、4 種 Issue 範本、CODEOWNERS、release-please 設定（不發布）。
- 負責人決策 D1–D6、D8、D14、D15 已記錄於 `planning/open-questions.md`。

## 4. 未完成範圍及原因

| 項目 | 原因 | 處理 |
|---|---|---|
| 無 | — | — |

## 5. 相關 Git Commit / PR

- PR #1（已合併，squash commit `45d785b`）：https://github.com/battlefield6348/play-anything/pull/1 。各 Task 的原始 commit 保留在遠端分支 `docs/planning`，backlog 的 Evidence 欄引用的 SHA 皆在該分支上。
- PR #2（GPL 測試，已關閉、分支已刪除）：https://github.com/battlefield6348/play-anything/pull/2

## 6–9. 驗收標準、結果、命令與證據

| # | 驗收標準（原文） | 必要？ | 門檻 | 實際結果 | 判定 | 執行命令 | 證據 |
|---|---|---|---|---|---|---|---|
| 1 | CI 在 main 上全綠 | 是 | 所有 job success | 3 個 job 全部 success | PASS | push 到 main 觸發 CI | https://github.com/battlefield6348/play-anything/actions/runs/49510510681 |
| 2 | 3 個安全 lint 違規 fixture 各被抓到 | 是 | 每個 ≥ 1 error | fs 6、child_process 3、viewer 6 個錯誤（另有網路 fixture 8 個） | PASS | `pnpm lint && pnpm test:lint-rules` | `reports/validation/T-P0-04-2026-12-15.txt`、`T-P0-09-2026-12-15.txt` |
| 3 | 每條依賴規則的違規範例被抓到 | 是 | §5 規則 1–6 各 ≥ 1 | 12 個預期違規全部報告，允許的範例無誤報 | PASS | `pnpm check:deps && pnpm test:dep-rules` | `reports/validation/T-P0-05-2026-12-15.txt` |
| 4 | GPL 依賴測試分支使授權 job fail | 是 | 授權 job failure，其他 job 不受影響 | 只有 Licenses and audit 失敗，原因 `@wordpress/warning@4.3.0: GPL-2.0-or-later` | PASS | PR #2 觸發 CI | https://github.com/battlefield6348/play-anything/actions/runs/49509145891、`reports/validation/T-P0-06-2026-12-15.txt` |
| DoD | 所有 P0 優先級 Task `COMPLETED` | 是 | 9 / 9 | 9 / 9 | PASS | — | `backlog.md` §P0 Evidence 欄；`reports/validation/T-P0-01…09` |

## 10. Code Review 結果

| Task | Reviewer 輪數 | 結論 | 未解決問題 |
|---|---|---|---|
| T-P0-01 | 2 | APPROVE | 無 |
| T-P0-02 | 1 | APPROVE | 無（minor 已處理；LICENSE 驗證方式以 CR-001 澄清） |
| T-P0-03 | 2 | APPROVE | 無 |
| T-P0-04 | 3 | APPROVE | 刻意的繞過寫法（如 `process['getBuiltinModule']`）由 Reviewer 把關 |
| T-P0-05 | 2 | APPROVE | 無 |
| T-P0-06 | 1 | APPROVE | 無（授權檢查 fail-open 問題已修） |
| T-P0-07 | 1 | APPROVE | 無 |
| T-P0-08 | 1 | APPROVE | 無 |
| T-P0-09 | 2 | APPROVE | 同 T-P0-04 |

Reviewer 與 Validator 皆為同模型的 subagent，限制見 `quality-gates.md` §4。

## 11. 已知限制

- Lint 與依賴規則是護欄而非沙箱：刻意的繞過寫法無法全部靜態偵測，仍需 Code Review。
- npm 網路／檔案系統套件為 denylist，無法完整。
- 授權檢查不解析 SPDX 運算式（如 `(MIT OR Apache-2.0)`），一律判為不通過（fail closed）。
- GPL 失敗的 CI 執行使用的是修正前的授權檢查腳本；修正後的腳本以單元測試與本機測試驗證。
- CODEOWNERS 需在 GitHub 開啟 branch protection 才生效。

## 12. 尚未解決的問題

- `CODE_OF_CONDUCT` 回報聯絡方式為待辦佔位符（正式公開前由負責人決定）。
- Issue 範本使用的 label `analysis`、`analyzer` 尚未在 GitHub 建立。
- D12：npm scope `@play-anything` 是否建立 org，P8 前決定。

## 13. 新增技術債

| 項目 | 原因 | 償還計畫 |
|---|---|---|
| npm 套件 denylist（依賴規則） | packages 尚無 runtime 依賴 | 加入第一個 runtime 依賴時改為逐 package allowlist |
| 授權檢查不解析 SPDX 運算式 | 目前無正式依賴 | 第一個雙授權依賴出現時加入解析 |
| `exports.source` 指向未發布的 `src/` | 依賴規則需要解析到原始碼 | P8 發布前重新檢查 |
| TypeScript 鎖在 6.0.x | TS 7 無 JS Compiler API（A-11） | T-P2-06 調查後決定 |

## 14. 對後續階段的影響

- P1 起所有 Task 都在 PR 上執行完整 CI；新增 runtime 依賴時會觸發授權白名單。
- T-P2-06（TS 7 / Compiler API 未來性）的優先度提高：npm `typescript@latest` 已是 7.0.2 且無 JS API。
- 實作 serve 與 export 時必須送出 CSP `connect-src 'self'`（D14）。

## 15. 最終驗收結論

**結論：PASS**

判定依據：P0 的 4 項量化驗收標準與 DoD 全部達成，皆有 CI 連結或 Validator 報告佐證；§11–§13 的項目都不屬於 P0 的必要條件。

簽核：Validator（各 Task 報告）✅　PM ✅　專案負責人 ✅（2026-12-15）
