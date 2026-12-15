# ADR-0003：MVP 先交付 2D 互動圖，遊戲世界為下一階段

- 狀態：Accepted（呈現順序，負責人 2026-12-15，D2/D3）；渲染函式庫仍為 Proposed，待 T-P5-01
- 日期：2026-12-15
- 相關：`research/market-research.md` §2–3、`architecture/game-world-generation.md`

## Context
README 願景是遊戲世界。研究顯示：空間隱喻對結構 / 指標型任務有效；沒有證據顯示遊戲世界優於好的 2D 互動圖；不承載資訊的裝飾會降低學習（seductive details）；3D 有遮蔽與文字可讀性問題。

## Decision Drivers
理解效率（客觀指標）、開發成本、可驗證性、效能。

## Considered Options
1. 2D 互動圖（Cytoscape.js / Sigma.js）+ Quest + Inspect
2. 2D 遊戲世界（Phaser / PixiJS，角色行走）
3. 3D 世界（Three.js / Babylon.js / Godot）

## Decision
選項 1。遊戲元素只保留承載資訊的部分：穩定佈局、Quest 進度、快速傳送、已探索標記。渲染函式庫暫定 Cytoscape.js（compound node），T-P5-01 量測後確認，備援 Sigma.js。佈局座標存在 IR，讓未來的「世界皮膚」可以重用。

## Rationale
負責人決定遊戲世界是專案核心（D3），但 MVP 先交付 2D 互動圖（D2）：先以最低成本驗證分析正確性與流程導覽的價值，遊戲世界（P9）建構在同一份 IR 與佈局座標上，避免在分析基礎未驗證前投入遊戲開發。遊戲元素的設計以 RQ3 比較研究驗證效益。

## Consequences
+ 開發成本低、資訊密度高。− v0.1.0 尚無遊戲世界，對外說明需標示「遊戲世界為下一階段」；IR 與佈局必須從 P3 起就考慮遊戲世界的需求（穩定座標、區域、路徑）。

## Validation Criteria
T-P5-01 效能門檻；P6 Go 條件。
