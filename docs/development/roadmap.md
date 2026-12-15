# 開發路線圖

> SSOT：Milestone、Phase 的目標、順序、依賴與 Go/No-Go 關卡。**不記錄狀態**（狀態見 `progress.md`）。
> 負責角色：PM 維護；順序變更屬 L3（`change-management.md`）。
> 更新時機：Phase 計畫變更時。

## 1. 排序原則

1. **先驗證最可能讓專案失敗的假設**：A-03（靜態分析能否產出可用 Flow）→ A-05（互動導覽是否真的有幫助）。
2. **正確性的量尺先於被量測的東西**：Ground Truth 語料（P1）先於 analyzer（P2、P3）。
3. **漂亮的畫面最後做**：Viewer 在 analyzer 證明可行後才投入；遊戲化程度由 pilot 決定。
4. 每個 Phase 都有可客觀驗收的產出，且結束時有明確的 Go/No-Go。

## 2. Milestones

| Milestone | 意義 | 達成條件 |
|---|---|---|
| **M0 Planning Approved** | 規劃被負責人接受 | D1–D6、D8 已決定（2026-12-15 完成） |
| **M1 Feasibility Proven** | 核心技術假設成立 | P2 = PASS（Gate G-A） |
| **M2 Value Validated** | 核心價值假設成立 | P6 = PASS（Gate G-B） |
| **M3 Public MVP v0.1.0** | 首次公開發布 | P8 = PASS + Release Criteria |

## 3. Phases

```mermaid
flowchart LR
  P0[P0 治理與骨架] --> P1[P1 Ground Truth<br/>與 Eval Harness]
  P1 --> P2{{P2 分析可行性 Spike<br/>Gate G-A}}
  P2 --> P3[P3 IR 與 Analyzer 核心]
  P3 --> P4[P4 Flow 與 Express]
  P3 --> P5a[P5 Viewer 原型]
  P4 --> P5a
  P5a --> P6{{P6 理解成效 Pilot<br/>Gate G-B}}
  P6 --> P7[P7 AI 敘述層<br/>可選]
  P6 --> P8[P8 強化與公開發布]
  P7 -.-> P8
```

| ID | 名稱 | 目標 | 為什麼需要 | 前置 | 主要交付 | Go/No-Go | 估計工作量* |
|---|---|---|---|---|---|---|---|
| P0 | 專案治理與開發骨架 | 建立讓後續工作可驗收的工程基礎 | 沒有 CI、lint、依賴規則就無法客觀驗收 | M0 | LICENSE、社群文件、pnpm monorepo、CI、lint 規則、依賴規則、空 package | CI 綠燈 + 安全 lint 規則能抓到違規範例 | 2–3 人日 |
| P1 | Ground Truth 語料與 Eval Harness | 建立正確性的量尺 | 沒有 GT，「分析正確」無法驗收 | P0 | 3 個 fixture + GT、3–5 個真實 repo（鎖 commit）的部分 GT、`pnpm eval` | GT 經人工核對；eval 對手寫的假輸出算出正確數字 | 5–8 人日 |
| P2 | 分析可行性 Spike（**G-A**） | 回答「TS Compiler API 能否在不執行程式碼的情況下產出夠準的 Flow」 | 這是第一個可能讓專案轉向的問題 | P1 | Spike 程式（可丟棄）、對照 Jelly 的 eval 報告、效能粗量測、TS 7 API 調查、**凍結技術門檻** | 見 `phases/P2-feasibility-spike.md` §Go/No-Go | 5–7 人日 |
| P3 | IR 與 Analyzer 核心 | 產品級 analyzer：IR v0、SafeFs、pipeline、TS 分析 | Spike 程式不具備安全與錯誤處理 | P2 PASS | `model`、`analyzer-core`、`lang-typescript`、`cli analyze`、安全測試 | eval ≥ 凍結門檻；安全測試全過 | 8–12 人日 |
| P4 | Express 偵測與 Flow Builder | 從 route 產出完整 Flow | MVP 主要情境 | P3 | Express 偵測器、Flow Builder、module 分組、layout | route recall、flow accuracy ≥ 門檻 | 6–9 人日 |
| P5 | Viewer 原型 | 可用於 pilot 的地圖 + Flow + Quest + Inspect | P6 需要可操作的產品 | P3（schema）、P4（資料） | `viewer`、`serve`、`export`、渲染 Spike 報告 | E2E + 效能門檻 + 人工驗收腳本 | 10–14 人日 |
| P6 | 理解成效 Pilot（**G-B**） | 驗證 H-core | 第二個可能讓專案轉向的問題 | P5、D7、D9 | 研究材料、pilot 結果報告、UX 修正清單 | 見 `engineering/evaluation-strategy.md` §4 | 5–8 人日 + 受測者時間 |
| P7 | AI 敘述層（可選） | 可選的 module / Flow 摘要，引用驗證 | 增加可讀性；非核心 | P6 PASS、D11 | `ai` package、AI eval | 引用有效率 = 100%；人工抽樣語意錯誤率 ≤ 10% | 5–7 人日 |
| P8 | 強化與公開發布 | v0.1.0 | | P6 PASS（P7 PASS 或 DEFERRED） | 跨平台 CI、效能、文件、Demo、npm 發布 | Release Criteria（`product/mvp-scope.md` §5） | 6–10 人日 |

\* **工作量假設**：「人日」= 一位熟悉 TypeScript 的開發者（或 AI Coding Agent + 人工審查）一個工作天的有效產出；不含等待負責人決策、招募受測者的時間。這是規劃階段的粗估（±50%），每個 Phase 開始時（G2）依當時資訊重估。總計約 52–78 人日。

## 4. 平行與循序

- 循序（硬依賴）：P0 → P1 → P2 → P3；P5、P4 → P6 → P8。
- 可平行：P4 與 P5 的前半（渲染 Spike、版面、搜尋）可在 P3 完成後平行進行；P5 用 fixture 的 graph.json 開發，不需等待 P4 完成。
- 可提前準備：P6 的研究材料（任務、標準答案、受測者招募）可在 P4/P5 期間進行。
- 各 Phase 內的 Task 平行性標示在 `backlog.md`。

## 5. Gate 失敗時

| Gate | 失敗時 |
|---|---|
| G-A（P2） | 依 `phases/P2-feasibility-spike.md` 的失敗分支：調整範圍（例如只承諾架構層級）或改變技術（tree-sitter + 啟發式 / Jelly），經 L3 變更由負責人決定 |
| G-B（P6） | 依 `planning/risk-register.md` §1 的替代產品形態，由負責人決定 |
| 其他 | 修正後重新驗收；同一 Phase 連續兩次 FAIL → 觸發 L3 檢討 |

## 6. MVP 後（不排程，只列方向）

**P9 遊戲世界層（v0.2 目標，核心差異化，D3）**：在 2D 基礎上建構可遊玩的世界（PixiJS / Phaser 選型、角色移動、Flow 旅程、世界化的 Quest），並以 RQ3 比較研究驗證設計。P9 的詳細規格在 P8 結束時撰寫（屆時才有 P6 的 UX 證據）。

其他方向（不排程）：第二語言（D13）、Incident 模式（反向可達性）、OpenTelemetry trace 匯入、PR 影響分析、MCP server、IDE webview、團隊共享 Quest。
