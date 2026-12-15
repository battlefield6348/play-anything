# ADR-0010：Apache-2.0 授權

- 狀態：Accepted（負責人 2026-12-15，D5）
- 日期：2026-12-15
- 相關：`engineering/development-standards.md` §1–2

## Context
面向全球開發者與企業內部使用的開發工具。

## Decision Drivers
採用門檻、專利保護、依賴相容性。

## Considered Options
Apache-2.0；MIT；GPL / AGPL。

## Decision
Apache-2.0；production 依賴以授權白名單在 CI 檢查（允許 MIT / BSD / ISC / Apache-2.0 等；EPL-2.0 與 LGPL 有條件；禁止 GPL / AGPL / 非 OSI 授權）。

## Rationale
明確的專利授權降低企業疑慮；與預計使用的依賴（含 elkjs 的 EPL-2.0）相容。

## Consequences
+ 企業友善。− 需維護 NOTICE；無法阻止閉源衍生（可接受）。

## Validation Criteria
P0：LICENSE 建立、CI 授權檢查運作。
