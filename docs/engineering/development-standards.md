# 開發與開源工程規範

> 狀態：Proposed。P0 建立對應的設定檔與社群文件。
> SSOT：授權、Git 流程、commit 規範、PR / review、程式碼規範、依賴、安全掃描、發布、社群文件、擴充貢獻流程。

## 1. 開源授權（D5，需專案負責人決定）

| 候選 | 優點 | 缺點 |
|---|---|---|
| **Apache-2.0** | 明確的專利授權條款；企業法務熟悉；與 MIT/BSD/EPL-2.0 依賴相容 | 需要 NOTICE 檔管理 |
| MIT | 最簡單、最普遍 | 沒有專利條款 |
| AGPL / GPL | 防止閉源衍生 | 顯著降低企業採用與整合意願 |

**推薦 Apache-2.0**：開發者工具常被企業內部採用，專利條款能降低疑慮。

## 2. 第三方授權相容性

- **允許**：MIT、ISC、BSD-2/3、Apache-2.0、0BSD、Unlicense、CC0、Python-2.0、BlueOak。
- **有條件**：EPL-2.0（elkjs，只以未修改的依賴使用）、LGPL（只以子程序呼叫，例如未來的 Opengrep）、MPL-2.0。
- **禁止**：GPL / AGPL（作為依賴）、PolyForm Noncommercial、SSPL、BUSL、CodeQL Terms、Semgrep Rules License。
- CI 以授權檢查工具（例如 `license-checker-rseidelsohn` 或同類工具，P0 選定）對 production 依賴執行白名單檢查。

## 3. Git 流程

- **Trunk-based**：`main` 永遠可發布；短期 feature branch（`feat/<task-id>-<slug>`、`fix/…`、`docs/…`）。
- `main` 受保護：需要 PR、CI 綠燈、至少 1 個 review（人或 reviewer 檢查）、禁止 force push。
- **AI Agent 不得直接 push 到 `main`。**
- AI Agent 可自行 squash merge 符合以下全部條件的 PR：CI 全綠、Task 已經 Reviewer APPROVE 與 Validator PASS、不涉及安全邊界、核心驗收門檻、授權條款或 `schemas/`。其餘 PR 須負責人同意後合併（CR-006）。
- 合併方式：squash merge，PR 標題即 commit 訊息。

## 4. Commit 規範

Conventional Commits（release-please 依此產生 changelog）：

```text
<type>(<scope>): <摘要>

<說明（為什麼）>

Refs: T-P2-03
```

- type：`feat`、`fix`、`docs`、`test`、`refactor`、`perf`、`build`、`ci`、`chore`。
- scope：package 名稱（`model`、`core`、`lang-ts`、`layout`、`viewer`、`ai`、`cli`、`eval`）。
- 摘要語言：**英文**（changelog 對外公開，面向全球貢獻者）。PR 說明與 Issue 討論可用中文。
- 每個 commit 附 Task ID（`Refs:`），讓進度可以追溯到 commit。

## 5. Pull Request 與 Code Review

- PR template 必填：對應 Task ID、驗收標準勾選與證據（命令輸出 / 報告連結）、安全影響、是否修改 schema。
- Review 依 `development/quality-gates.md` §3 checklist。
- 修改 `schemas/`、`security-design.md` §4 相關程式碼、驗收門檻的 PR 需要專案負責人 review（CODEOWNERS）。

## 6. 程式碼規範

- TypeScript `strict: true`、`noUncheckedIndexedAccess: true`；ESM。
- ESLint（typescript-eslint recommended-type-checked）+ 自訂規則：
  - `no-restricted-imports`：除 `analyzer-core/src/safe-fs` 外禁止 `node:fs`、`fs`。
  - 禁止 `child_process`（除 `cli/src/git.ts`，以及 CR-028 的 `spikes/p9/one-command/llm.ts`、`system.ts`）。
  - Viewer 禁止 `dangerouslySetInnerHTML`、`innerHTML`。
- Prettier 格式化；`pnpm lint`、`pnpm typecheck`、`pnpm format:check` 在 CI 執行。
- 依賴方向：`pnpm check:deps`（dependency-cruiser，規則見 `architecture/system-design.md` §5）。
- 公開 API 有 TSDoc；不寫解釋「做什麼」的註解，只寫「為什麼」。

## 7. 擴充貢獻流程（新增語言 / 框架偵測器）

1. 開 issue 說明語言 / 框架與目標使用情境。
2. 提供 fixture repo + `ground-truth.json`（格式見 `testing-strategy.md` §3），由維護者審核 GT。
3. 實作 `LanguageAnalyzer` / `FrameworkDetector`。
4. 在 eval 中達到該語言的門檻（confirmed precision 門檻同 TS；recall 門檻可依語言特性另訂，需 L2 變更紀錄）。
5. 補上「已知限制」文件。

## 8. 依賴管理與安全掃描

- pnpm + lockfile；`pnpm install --frozen-lockfile` 於 CI。
- Renovate（或 Dependabot）每週分組更新；安全更新立即處理。
- CI：`pnpm audit --prod`（high 以上 fail）、OSV-Scanner、CodeQL（掃描本專案自己）、授權白名單、secret scanning（GitHub 內建）。
- 新增 production 依賴需在 PR 說明必要性（Reviewer checklist 第 8 項）。

## 9. 發布管理

- SemVer。`0.x` 期間 minor 可能有破壞性變更，於 changelog 標示。
- release-please 產生版本 PR 與 CHANGELOG.md；合併後 GitHub Actions 發布 npm（`--provenance`）。
- IR `schemaVersion` 與套件版本獨立管理。
- 發布前檢查：`mvp-scope.md` §5 Release Criteria（v0.1.0）；之後的版本以 CI 全綠 + 回歸指標不退步為準。

## 10. 社群文件（P0 建立）

| 檔案 | 內容 |
|---|---|
| `LICENSE` / `NOTICE` | 依 D5 決定 |
| `CONTRIBUTING.md` | 開發環境、Task 流程、commit 規範、如何新增 analyzer；指向 `AGENTS.md`（AI 貢獻者） |
| `SECURITY.md` | 私下回報管道（GitHub Security Advisories）、支援版本、回應時間目標 |
| `CODE_OF_CONDUCT.md` | Contributor Covenant 2.1 |
| `.github/ISSUE_TEMPLATE/` | bug（附 diagnostics、不附私有原始碼）、feature、analyzer 請求、分析錯誤回報（錯誤的 edge） |
| `.github/pull_request_template.md` | 見 §5 |

### 10.1 文件語言規則（負責人決定，2026-12-15）

| 類型 | 文件 | 語言 |
|---|---|---|
| 對外入口 | `README.md` / `README.zh-TW.md` | 雙語 |
| 貢獻者文件 | `CONTRIBUTING`、`SECURITY`、`CODE_OF_CONDUCT` | 英文為主檔（`.md`），另附 `.zh-TW.md`；兩版互相連結，以英文版為準 |
| 內部規劃 | `docs/`、`AGENTS.md`、`CLAUDE.md` | 繁體中文，保留英文技術術語；不翻譯 |
| Commit 摘要、changelog | — | 英文 |

`LICENSE` / `NOTICE` 只有英文官方文字。雙語文件修改時，同一個 PR 須同步兩個版本。

## 11. 開發者文件與 ADR

- 架構決策以 ADR 記錄於 `docs/adr/`，格式見 `docs/adr/README.md`。
- 使用者文件（安裝、使用、限制）在 P8 放在 README 與 `docs/user/`。

## 12. 降低使用門檻

- `npx play-anything .` 一行完成，不需設定檔、不需 API key。
- 錯誤訊息附可執行的下一步建議。
- README 開頭放實際截圖 / GIF（P8，必須是真實生成的結果）與已知限制。
