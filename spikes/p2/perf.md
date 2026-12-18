# T-P2-07 效能粗量測

量測日期：2026-12-18（同日先前一輪 5 次的中位數為 3.13 / 2.67 / 1.34 s，RSS 相同；差異來自本機負載）。命令：`CLONES=<dir> pnpm spike:p2:bench <name>`（與 `extract.sh` 相同的 pipeline 與 `--permission` 沙箱，`/usr/bin/time -v`，5 次取中位數）。原始輸出：`reports/validation/T-P2-07-2026-12-18.txt`。

## 環境

Intel Core i7-14700（28 執行緒）、23 GiB RAM、Linux 6.6.87.2-microsoft-standard-WSL2、Node v24.13.0、git 2.43.0、TypeScript 6.0.3。clone 在 WSL 的 Linux 檔案系統上；連續執行，檔案快取為熱。

**這不是參考機器。** `acceptance-criteria.md` 的參考機器是 GitHub Actions `ubuntu-latest`（4 vCPU / 16 GB），本機數字只作參考。i7-14700 的單執行緒速度高於該 runner，以下「通過」的依據是約 60 倍的餘裕，不是在參考機器上的實測；T-P2-08 凍結門檻時須如此標示。

## 結果

量測範圍是一次完整擷取：`git grep` 讀出釘選 commit 的原始碼 → 建 in-memory program → symbol、import、call、route、middleware 偵測 → 輸出 JSON。不含 eval 計分、layout 與 viewer。

| Repo | codeEstimate（行） | 中位數 wall time | 中位數 peak RSS |
|---|---|---|---|
| clickstack-api（CR-005 基準） | 44,795 | 2.21 s | 468 MiB |
| verdaccio | 18,895 | 2.11 s | 505 MiB |
| actual-sync-server | 10,658 | 0.91 s | 252 MiB |

## 與門檻比較

| 門檻 | 值（依 CR-005 換算） | 量測 | 結論 |
|---|---|---|---|
| C6 Go | ≤ 134 s | 2.21 s | 通過，約為門檻的 2% |
| C6 Conditional | ≤ 269 s | 2.21 s | 通過 |
| Peak RSS（acceptance-criteria §3，不換算） | ≤ 2 GB | 468 MiB | 通過 |

## 注意

- 這是 spike 的擷取時間，不是產品 `pa analyze` 的時間。產品還會加上 Flow Builder、layout、輸出與 viewer 資料；它們目前不存在，無法量測。
- 未分段量測各階段耗時（只有總 wall time 與 peak RSS）。route 偵測的 dry run 成本為 O(creator 數 × 程式規模)（見 `progress.md` §5），已包含在上表內。
- 只量了熱快取；冷快取（首次讀取）未量測。
- 未取得 100k 行等級的 repo（CR-005）。以線性外推，100k 行約 5 s；TypeScript 型別檢查對規模不一定線性，P8 須以真正的 100k 等級 repo 重測。peak RSS 同理：門檻 2 GB 不換算，但量測規模只有約 45k 行，且 verdaccio 行數約為 clickstack 的 42%，RSS 卻較高，記憶體與行數的關係不明，P8 須一併重測。
