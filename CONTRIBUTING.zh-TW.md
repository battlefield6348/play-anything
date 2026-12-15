[English](CONTRIBUTING.md) | 繁體中文

# 參與貢獻 Play Anything

感謝你的興趣。Play Anything 目前處於**規劃階段**：尚無產品程式碼，只授權了 P0–P2 階段。目前狀態見 [`docs/development/progress.md`](docs/development/progress.md)。

> 如有歧義，以英文版為準。`docs/` 底下的內部文件大多以繁體中文撰寫，保留英文技術術語。

## 開始之前

- 閱讀 [`README.zh-TW.md`](README.zh-TW.md) 了解專案願景。
- 從 [`docs/development/backlog.md`](docs/development/backlog.md) 挑選 Task。只處理狀態為 `READY` 的 Task；每個 Task 都有驗收標準與驗證方式。
- 較大的變更請先開 Issue 討論。

## 工作流程

1. 從 `main` 建立 feature branch。不得直接 push 至 `main`。
2. 變更與測試一起完成。
3. 執行 Task 驗證方式中列出的命令，保留輸出。
4. 開 Pull Request（範本由 T-P0-07 建立後請使用），附上 Task ID 與證據。
5. Pull Request 以 squash merge 合併；PR 標題即 commit 訊息。

Git、commit、程式碼、依賴與授權規範見 [`docs/engineering/development-standards.md`](docs/engineering/development-standards.md)。重點：

- Commit 遵循 [Conventional Commits](https://www.conventionalcommits.org/)，摘要用英文，並附 `Refs: T-xx`。
- 不得為了讓變更通過而降低驗收門檻或弱化測試。
- 絕不執行被分析 Repository 中的程式碼。

## AI Coding Agent

AI Agent（Claude Code、Codex、Cursor 等）必須遵守 [`AGENTS.md`](AGENTS.md)。

## 安全

請私下回報漏洞，見 [`SECURITY.zh-TW.md`](SECURITY.zh-TW.md)。

## 行為準則

本專案遵守[行為準則](CODE_OF_CONDUCT.zh-TW.md)。

## 授權

提交貢獻即表示你同意你的貢獻以 [Apache License 2.0](LICENSE) 授權。
