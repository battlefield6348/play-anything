# T-P5-01 渲染選型 Spike 報告

- 日期：2026-12-21
- 結論：**維持 Cytoscape.js（canvas 渲染器）**，Sigma.js 為備援。在原生 Windows Chrome 上兩者都達到 Viewer 門檻，依 ADR-0003 原定規則選有 compound node 的 Cytoscape.js；而且沒有 GPU 加速時 Cytoscape.js 仍達到門檻，Sigma.js 則不行。風險是 Cytoscape.js 的可互動時間餘裕小（§4）。
- 原始輸出：`results-native.jsonl`（原生 Windows Chrome，判定依據）、`results-gpu.txt`（WSL2 經 Mesa D3D12）、`results-sw.txt`（軟體 WebGL）。重跑方式見 §5。

## 1. 量測對象與方法

| 項目 | 內容 |
|---|---|
| Graph | `gen.ts` 以固定亂數種子產生，形狀仿 IR v0：500 個 file、4,500 個 symbol（共 5,000 節點）；12,931 條 edge（call 為主，大多指向鄰近檔案，另有 file 之間的 import）。座標事先算好（佈局由 elkjs 負責，D10），量測只涵蓋渲染。 |
| 渲染器 | `cytoscape-canvas`：Cytoscape.js 3.35.1，file 為 compound parent，畫出區域框。`cytoscape-webgl`：同上，開啟實驗性 WebGL 模式。`sigma`：Sigma.js 4.1.2 + graphology 0.26.0；沒有 compound，所以 file 是較大的節點，另在 graph 下方用一層 2D canvas、每次 render 後畫出 500 個區域框（採用 Sigma.js 時必須有的做法，一併計入成本）。三者都畫有方向箭頭的 edge 與標籤（Cytoscape 字小於 8px 不畫；Sigma 用預設門檻）。 |
| 初次可互動時間 | 從 navigation start 到「graph 已解析、渲染器已建立、畫面已畫出兩個 frame，且主執行緒空閒（`setTimeout 0` 已執行）」。graph 以 JSON 字串內嵌在 `graph.js`，頁面自行 `JSON.parse`，等同讀取 graph.json。 |
| fps | 3 秒內每個 frame 移動相機一次：繞圈平移 ±200 px，同時在 1×–8× 之間縮放 3 個週期；fps = frame 數 ÷ 經過時間。另記 p95 frame 間隔。 |
| 執行 | 視窗 1280×800；每個渲染器 5 次、每次全新 profile 或 context，取中位數。原生：`native.ps1` 以 CDP 驅動已安裝的 Windows Chrome 159（headless，每次一個新的瀏覽器程序）。WSL：Playwright 1.66.1 + Chromium 161 headless，每個渲染器各自啟動一個瀏覽器；另多跑一次並存 Playwright trace（`dist/trace-*.zip`，不計入結果、不入版控）。 |

## 2. 結果（5 次中位數）

門檻（`acceptance-criteria.md` §3，產品門檻，待確認）：初次可互動 ≤ 3,000 ms；平移／縮放 ≥ 30 fps（中階筆電）。

### 2.1 原生 Windows Chrome（Intel UHD Graphics 770，ANGLE D3D11）：判定依據

| 渲染器 | 可互動 ms | 5 次 | fps | 5 次 | p95 frame ms | 門檻 |
|---|---|---|---|---|---|---|
| **cytoscape-canvas** | **2,738** | 2,576–2,958 | **45.7** | 37.3–46.7 | 50 | ✓ 兩項皆達（可互動餘裕小） |
| cytoscape-webgl | 3,938 | 2,999–4,016 | 17.7 | 17.6–23.2 | 67 | ✗ 兩項皆未達 |
| sigma（含區域框） | 2,037 | 1,915–2,173 | 60 | 60（全部） | 17 | ✓ 兩項皆達（fps 受 60 Hz vsync 上限） |

### 2.2 沒有 GPU 加速（WSL headless 預設：SwiftShader 軟體 WebGL，canvas 由 CPU 繪製）

| 渲染器 | 可互動 ms | 5 次 | fps | 5 次 | p95 frame ms | 門檻 |
|---|---|---|---|---|---|---|
| **cytoscape-canvas** | **2,572** | 2,315–2,994 | **42.8** | 40.8–46.7 | 50 | ✓ 兩項皆達 |
| cytoscape-webgl | 5,053 | 3,653–7,570 | 1.9 | 0.7–2.7 | 1,100 | ✗ |
| sigma（含區域框） | 1,153 | 871–1,460 | 3.2 | 2.0–3.5 | 567 | ✗ fps 未達 |

### 2.3 WSL2 經 Mesa D3D12 使用同一顆 GPU（不作判定依據）

| 渲染器 | 可互動 ms | fps | 5 次 fps |
|---|---|---|---|
| cytoscape-canvas | 4,053 | 11.0 | 6.1–12.2 |
| cytoscape-webgl | 2,667 | 21.5 | 17.0–23.1 |
| sigma（含區域框） | 558 | 60 | 60（全部） |

這條路徑是 Chromium → ANGLE → OpenGL → Mesa D3D12 → Windows D3D12，比原生多兩層轉換。Cytoscape canvas 每個 frame 有大量 2D draw call，受轉換層影響最大：同一顆 GPU 上原生 45.7 fps，這裡只有 11.0 fps。這個結果改為每個渲染器各自啟動瀏覽器後仍然重現，所以不是執行順序造成的。第一版報告曾依這組數據改選 Sigma.js，經審查指出後補量原生環境，才更正結論。

## 3. 選定理由

1. 在最接近「中階筆電」的量測（§2.1，原生 Chrome、內顯）中，Cytoscape.js canvas 與 Sigma.js 都達到兩項門檻。依 ADR-0003 的規則（暫定 Cytoscape.js，量測後確認，備援 Sigma.js），維持 Cytoscape.js；它的 compound node 可以直接表示 file／module 區域，不必自己畫一層區域框。
2. 沒有 GPU 加速時（遠端桌面、部分 VM、驅動被 Chromium 列入黑名單），Cytoscape.js canvas 仍有 42.8 fps；Sigma.js 只有 3.2 fps（§2.2）。Cytoscape.js 在兩種環境的 fps 都達標，比較穩定；可互動時間在兩種環境都接近門檻（見 §4）。
3. Cytoscape.js 的實驗性 WebGL 模式在三種環境都未達 30 fps，不使用。

## 4. 風險與限制

- **可互動時間餘裕小**：原生 5 次中最慢 2,958 ms，門檻 3,000 ms；軟體繪製下 5 次最慢 2,994 ms，審查時單次重跑曾到 3,481 ms。原生量測每次冷啟動 Chrome（新 profile），瀏覽器初始化可能與頁面載入重疊而墊高數字（同一顆 GPU 上 Sigma.js 原生 2,037 ms、WSL 558 ms），未驗證；兩個渲染器受影響方向相同，不改變選擇。T-P5-10 以最終 Viewer 重量。若超過，先用語意縮放（T-P5-03）減少初次繪製的元素（例如初次只畫 module 層級），仍不足再評估 Sigma.js（初次可互動約 2.0 秒）。
- **只量了一台機器**：Intel UHD 770 內顯（桌機 CPU）。較弱的筆電 CPU 對 canvas 繪製與可互動時間影響較大。
- **合成 graph**：真實 Express 專案 5k 節點的 edge 數可能不同；本 spike 沒有量測 edge 數的敏感度。
- **門檻仍為「待確認」**：本次以現有數值判定；負責人若修改 D7 門檻，需要重新檢視。

## 5. 重跑

```sh
cd spikes/p5
pnpm exec playwright install chromium   # 第一次：Playwright 需要的 Chromium 版本
pnpm bench                               # 產生 graph、打包、軟體 WebGL 量測
GPU=d3d12 node measure.ts                # WSL2 經 Mesa D3D12（需要 /dev/dxg 與 /usr/lib/wsl/lib）
sh native.sh                             # 原生 Windows Chrome（WSL2；需要已安裝 Chrome）
```

`RUNS=n` 可改次數。`native.sh` 把頁面複製到 Windows 的 `%TEMP%\pa-spike-p5`，在 PowerShell 以 CDP 驅動 Chrome（每次用一個臨時 profile，用完刪除），結束後刪除整個資料夾；每次輸出一行 JSON。

spike 程式不讀寫任何被分析的 repo，也不使用 `node:fs` 與 `fetch`：graph 由 stdout 輸出，WSL 端的頁面與腳本由 Playwright 的 `route.fulfill({ path })` 提供，原生端以 `file://` 開啟。
