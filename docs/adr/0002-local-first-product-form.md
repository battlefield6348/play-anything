# ADR-0002：本機優先產品形態

- 狀態：Accepted（負責人 2026-12-15，D1）
- 日期：2026-12-15
- 相關：`product/product-requirements.md` §3、`architecture/security-design.md`

## Context
README 設想「貼上 GitHub URL 進入世界」。託管服務需要 clone 並分析不可信程式碼、處理私有 repo 憑證、承擔營運成本。

## Decision Drivers
安全邊界、私有程式碼隱私、零營運成本、離線可用、開源採用門檻。

## Considered Options
CLI + 本機 Viewer + 靜態匯出；Hosted Web Service；Browser-only WASM；IDE Extension；Desktop App；GitHub App。

## Decision
`play-anything` CLI 產生 graph.json；`serve` 在 127.0.0.1 提供 Viewer；`export` 產生可分享的靜態網站（預設不含原始碼）。URL 輸入由使用者本機的 git 淺層 clone。

## Rationale
大部分伺服器端威脅（SSRF、多租戶、憑證託管）不存在；私有程式碼不離開本機；同一個靜態 Viewer 同時支援本機與分享。

## Consequences
+ 安全、隱私、零成本。− 需要 Node；沒有「零安裝試用」；分享需使用者自行託管靜態檔（GitHub Pages 等）。Hosted 服務需新的威脅模型（R-11）。

## Validation Criteria
P5 人工驗收 S1、S6；P6 中受測者完成安裝與啟動的時間（記錄，不設門檻）。
