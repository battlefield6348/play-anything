# 世界（地圖）生成設計

> 狀態：Proposed（ADR-0003）。「遊戲化程度」由 P6 pilot 決定，本文件描述 MVP 的 2D 互動地圖。
> SSOT：World Model、映射規則、佈局、分層探索、Quest 生成、與分析結果的同步。

## 1. 設計原則

1. **每個視覺元素都必須承載程式碼資訊**（避免 seductive details）。
2. **佈局穩定**：相同的 IR 產生相同的地圖，小幅程式碼變更只造成局部變化。空間記憶是地圖相對於列表的主要價值。
3. **任何遊戲操作都有直接替代方式**（搜尋、點擊跳轉）。
4. **不完整性可見**：unknown / inferred 有明確的視覺語言。

## 2. 映射規則

| 程式碼概念 | 地圖呈現 | 承載的資訊 |
|---|---|---|
| Module | 區域（compound node，有邊框與名稱） | 架構分組 |
| File | 區域內的節點群組（縮放後顯示） | |
| Symbol | 節點；大小 = fan-in（被呼叫次數）的對數 | 重要性 |
| Entrypoint | 區域邊緣的「入口」標記，依 HTTP method 標示 | 系統從哪裡被觸發 |
| External | 地圖外圍的節點（依類型分組：資料庫、HTTP、套件） | 系統邊界 |
| `imports`（module 間） | 區域間的連線；粗細 = 依賴數 | 耦合 |
| `calls` | 縮放到 symbol 層級時顯示 | |
| confirmed / inferred / unknown | 實線 / 虛線 + 標籤 / 「?」節點 | 可信度（不只依靠顏色） |
| 已完成的 Quest 步驟 | 節點上的勾選標記 | 學習進度 |

## 3. 佈局

| 視圖 | 演算法 | 計算位置 |
|---|---|---|
| 架構地圖：module 區域 | ELK layered（依 module 間依賴方向，入口在左、external 在右），compound 模式 | analyze 階段 |
| 區域內 | ELK layered 或 stress，依區域大小選擇 | analyze 階段 |
| Flow | ELK layered，由左到右，middleware 在前；分支並列 | analyze 階段（每個 flow 一份） |

- **確定性**：固定節點排序（依 ID 排序）與演算法參數，CI 測試「相同輸入 → 相同座標」。
- **穩定性**（MVP 後）：以前一版座標為初始值，減少變更時的跳動。

## 4. 大型系統的分層探索（語意縮放）

| 縮放層級 | 顯示 | 同時顯示的節點上限（目標） |
|---|---|---|
| L0 Repository | module 區域 + 入口 + external | ~50 |
| L1 Module | 該 module 的檔案 + 跨 module 連線 | ~300 |
| L2 File / Symbol | symbol + calls | ~300 |
| Flow | 一條 flow 的步驟 | ≤ 200（Flow Builder 上限） |

超過上限時聚合（「+42 個檔案」）而不是全部畫出。

## 5. Quest 生成（MVP：模板，無 AI）

每個 `entrypoint` 產生一個 Quest：

```text
標題：Follow {METHOD} {path}
目標：理解 {METHOD} {path} 從進入到 {終點類型：資料庫/外部 API/回應} 的路徑
步驟：Flow 的每一步（middleware、handler、service…）
  - 顯示：symbol 名稱、所在檔案、簽章型別、evidence（call site）
  - 互動：開啟原始碼 → 標記已檢視 → 下一步
  - inferred / unknown 步驟：顯示「此處分析不確定」與原因
完成條件：所有步驟已檢視
```

排序：依 Flow 長度與觸及的 module 數，建議「從最能代表架構的 route 開始」（觸及 module 數最多者優先）。

匯出：CodeTour `.tour` 格式（步驟 = file + line + 說明），讓使用者在 VS Code 中重播。

## 6. 角色移動、快速傳送

- MVP **沒有角色移動**；「快速傳送」= 搜尋結果點擊後畫布平移縮放到該節點（動畫 ≤ 300 ms，可在設定中關閉）。
- 遊戲世界層是確定的下一階段（P9，D3）：以 PixiJS（或 Phaser，P9 開始時選定）實作，讀同一份 IR 與佈局座標，只替換渲染層（`system-design.md` §12）。P6 的 UX 發現作為世界設計的輸入。

## 7. 與分析結果的同步

- Viewer 只讀 graph.json；graph.json 記錄 commit。
- serve 模式啟動時比對目前 HEAD；不同時顯示提示「重新分析」。
- 不做即時監看（MVP）。
