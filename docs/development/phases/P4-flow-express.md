# P4 Express 偵測與 Flow Builder

> 規格狀態：DRAFT｜Milestone：M2｜Task：`backlog.md` §P4

| 欄位 | 內容 |
|---|---|
| 目標 | 從每個 Express route 產出完整、標示不確定性的 Flow，並計算可重現的佈局 |
| 為什麼需要 | MVP 主要情境（追蹤 request）的資料來源 |
| 前置依賴 / 進入條件 | P3 PASS；D10 已決定 |
| 開發範圍 | Express 偵測器、Flow Builder、簽章型別、module 分組、佈局、分析報告 |
| 明確不包含 | 其他框架（NestJS、Fastify）；資料庫 / queue 偵測；Viewer |
| 工作順序 | (T-P4-01 ∥ T-P4-04) → T-P4-02 → (T-P4-03 ∥ T-P4-05 ∥ T-P4-06) |
| 預期交付 | graph.json 含 entrypoint、flow、佈局座標 |
| 技術風險 | 跨檔 router 掛載追蹤失敗；佈局在大型 repo 上太慢（以 dagre 備援） |
| 測試策略 | eval（route recall、flow accuracy、unknown 覆蓋）、golden、佈局確定性與重疊檢查、bench |
| 量化驗收標準 | 1) route recall、middleware 順序、flow accuracy ≥ 凍結門檻；2) GT `expect: unknown` 100% 出現在 unresolved；3) 佈局確定、無重疊、100k LOC ≤ 30 秒；4) 報告數字與 graph 一致 |
| Definition of Done | 所有 P0 優先級 Task `COMPLETED`；報告 PASS |
| Go / No-Go | Go：1–4 全過。No-Go：任一不過 |
| 失敗處理 | 佈局太慢 → 改 dagre 或只預算 L0/L1；flow accuracy 不足 → 分析 FN 類別，必要時 L2 調整範圍 |
| 進入下一階段條件 | P4 報告 PASS（P6 依賴）；P5 可在 P3 PASS 後平行開始 |
