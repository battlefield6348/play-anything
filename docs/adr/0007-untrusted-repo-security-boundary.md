# ADR-0007：Repository 為不可信輸入，預設不執行任何程式碼

- 狀態：Proposed
- 日期：2026-12-15
- 相關：`architecture/security-design.md`

## Context
使用者會分析來路不明的 repo；分析工具本身可能成為攻擊入口。

## Decision Drivers
使用者安全、隱私、信任。

## Considered Options
1. 純靜態、不執行、SafeFs 集中檔案存取、資源上限
2. 在容器沙箱中執行 build / 測試以取得更多資訊
3. 允許執行但提示使用者

## Decision
選項 1。不安裝依賴、不執行 script、不載入 repo 中的 JS 設定；所有檔案存取經 SafeFs；不跟隨 symlink；repo 內設定不能放寬限制；serve 綁 127.0.0.1 + token。

## Rationale
選項 2 的隔離成本與跨平台問題在 MVP 不合理；選項 3 把安全責任推給使用者。

## Consequences
+ 安全邊界簡單、可測試。− 喪失 runtime 資訊；未來的 runtime 分析需另立 ADR（先從匯入使用者自行產生的 OpenTelemetry trace 開始）。

## Validation Criteria
P3 / P5 安全測試套件全過；P8 獨立安全審查無 high / critical。
