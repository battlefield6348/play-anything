# T-P5-01 渲染選型 Spike 報告

- 日期：2026-12-21
- 結論：**選 Sigma.js**。只有它在有 GPU 的環境同時達到兩個 Viewer 門檻；Cytoscape.js 的兩種渲染器在同一環境都低於 30 fps。代價與風險見 §4。
- 原始輸出：`results-sw.txt`（軟體 WebGL）、`results-gpu.txt`（實體 GPU）。重跑方式見 §5。

## 1. 量測對象與方法

| 項目 | 內容 |
|---|---|
| Graph | `gen.ts` 以固定亂數種子產生，形狀仿 IR v0：500 個 file、4,500 個 symbol（共 5,000 節點）；12,931 條 edge（call 為主，大多指向鄰近檔案，另有 file 之間的 import）。座標事先算好（佈局由 elkjs 負責，D10），量測只涵蓋渲染。 |
| 渲染器 | `cytoscape-canvas`：Cytoscape.js 3.35.1，file 為 compound parent（ADR-0003 原本的理由）。`cytoscape-webgl`：同上，開啟實驗性 WebGL 模式。`sigma`：Sigma.js 4.1.2 + graphology 0.26.0，沒有 compound，file 為較大的節點。三者都畫有方向箭頭的 edge 與標籤（Cytoscape 字小於 8px 不畫；Sigma 用預設門檻）。 |
| 初次可互動時間 | 從 navigation start 到「graph 已解析、渲染器已建立、畫面已畫出兩個 frame，且主執行緒空閒（`setTimeout 0` 已執行）」。graph 以 JSON 字串內嵌在 `graph.js`，頁面自行 `JSON.parse`，等同讀取 graph.json。 |
| fps | 3 秒內每個 frame 移動相機一次：繞圈平移 ±200 px，同時在 1×–8× 之間縮放 3 個週期；fps = frame 數 ÷ 經過時間。另記 p95 frame 間隔。 |
| 執行 | Playwright 1.66.1 驅動 headless Chromium 161；視窗 1280×800；每個渲染器 5 次，每次使用新的 browser context，取中位數。每個渲染器的第一次另存 Playwright trace（`dist/trace-*.zip`，不入版控）。 |

## 2. 結果（5 次中位數）

門檻（`acceptance-criteria.md` §3，產品門檻，待確認）：初次可互動 ≤ 3,000 ms；平移／縮放 ≥ 30 fps（中階筆電）。

### 2.1 實體 GPU（`GPU=d3d12`：WSL2 經 Mesa D3D12 驅動使用 Intel UHD Graphics 770 內顯）

| 渲染器 | 可互動 ms | 5 次 | fps | 5 次 | p95 frame ms | 門檻 |
|---|---|---|---|---|---|---|
| cytoscape-canvas | 3,302 | 1,940–6,585 | 15.6 | 11.7–29.2 | 283 | ✗ 兩項皆未達 |
| cytoscape-webgl | 1,965 | 1,863–4,658 | 25.2 | 20.6–26.9 | 67 | ✗ fps 未達 |
| **sigma** | **358** | 304–377 | **60** | 60（全部） | 17 | ✓ 兩項皆達（fps 受 60 Hz vsync 上限） |

### 2.2 軟體 WebGL（預設 headless：SwiftShader；canvas 2D 由 CPU 繪製）

| 渲染器 | 可互動 ms | 5 次 | fps | 5 次 | p95 frame ms | 門檻 |
|---|---|---|---|---|---|---|
| cytoscape-canvas | 1,987 | 1,931–2,041 | 48.1 | 46.4–50.1 | 33 | ✓ 兩項皆達 |
| cytoscape-webgl | 3,347 | 3,241–3,926 | 2.6 | 2.2–2.8 | 750 | ✗ |
| sigma | 886 | 843–1,020 | 3.5 | 2.9–3.8 | 450 | ✗ fps 未達 |

## 3. 選定理由

1. 門檻的對象是「中階筆電」，中階筆電有 GPU（至少內顯）。在有 GPU 的量測中只有 Sigma.js 兩項都達到，且餘裕大：可互動時間約為門檻的 1/8，fps 達到 vsync 上限。
2. Cytoscape.js 在有 GPU 時，canvas 模式只有 15.6 fps，可互動時間的變異也大（最差 6.6 秒）；WebGL 模式 25.2 fps，仍未達門檻，且官方標示為實驗性。
3. Cytoscape canvas 只在 CPU 繪製時達標（48 fps）。但瀏覽器在有 GPU 時會自動改用 GPU 加速 canvas，使用者無法控制，所以這個結果不能代表一般使用情境。

## 4. 代價、風險與限制

- **沒有 compound node**：ADR-0003 原本選 Cytoscape.js 的理由是 compound node（file／module 區域包住 symbol）。改用 Sigma.js 後，區域框要另外畫：用一層 2D canvas 依 elkjs 輸出的區域座標繪製，並跟著 Sigma 相機同步（Sigma 提供座標轉換 API）。這項工作併入 T-P5-03（地圖視圖），預估 +0.5 人日。
- **沒有 GPU 加速的環境**：遠端桌面、部分 VM、驅動被 Chromium 列入黑名單時會退回軟體 WebGL，Sigma 只有約 3.5 fps。T-P5-03 須偵測軟體 WebGL（`UNMASKED_RENDERER_WEBGL` 含 SwiftShader／llvmpipe），並降低畫面細節（例如縮小時隱藏 edge），且顯示提示。
- **量測環境不是原生 Windows 瀏覽器**：GPU 路徑是 Chromium → ANGLE → OpenGL → Mesa D3D12 → Windows D3D12，比原生 Chrome（ANGLE → D3D11）多兩層轉換。Cytoscape canvas 在原生環境可能比這裡快。這裡無法量原生 Windows Chrome：WSL 使用 NAT 網路，連不到 Windows 端的除錯埠。T-P5-10 會以最終 Viewer 重新量測門檻；若屆時不達標，重新評估。
- **合成 graph**：真實 Express 專案 5k 節點的 edge 數可能少於 12,931 條；edge 越少越有利於兩者，不影響排序。
- **門檻仍為「待確認」**：本次以現有數值選定；負責人若修改 D7 門檻，需要重新檢視。

## 5. 重跑

```sh
cd spikes/p5
pnpm exec playwright install chromium   # 第一次：Playwright 需要的 Chromium 版本
pnpm bench                               # 產生 graph、打包、軟體 WebGL 量測
GPU=d3d12 node measure.ts                # WSL2 實體 GPU 量測（需要 /dev/dxg 與 /usr/lib/wsl/lib）
```

`RUNS=n` 可改次數。spike 程式不讀寫任何被分析的 repo，也不使用 `node:fs` 與 `fetch`：graph 由 stdout 輸出，頁面與腳本由 Playwright 的 `route.fulfill({ path })` 提供。
