# T-P2-07 效能粗量測

量測日期：2026-12-18。命令：`CLONES=<dir> pnpm spike:p2:bench <name>`（與 `extract.sh` 相同的 pipeline 與 `--permission` 沙箱，`/usr/bin/time -v`，5 次取中位數）。原始輸出：`reports/validation/T-P2-07-2026-12-18.txt`。

## 環境

Intel Core i7-14700（28 執行緒）、23 GiB RAM、Linux 6.6.87.2-microsoft-standard-WSL2、Node v24.13.0、git 2.43.0、TypeScript 6.0.3。clone 在 WSL 的 Linux 檔案系統上；連續執行，檔案快取為熱。

## 結果

量測範圍是一次完整擷取：`git grep` 讀出釘選 commit 的原始碼 → 建 in-memory program → symbol、import、call、route、middleware 偵測 → 輸出 JSON。不含 eval 計分、layout 與 viewer。

| Repo | codeEstimate（行） | 中位數 wall time | 中位數 peak RSS |
|---|---|---|---|
| clickstack-api（CR-005 基準） | 44,795 | 3.13 s | 468 MiB |
| verdaccio | — | 2.67 s | 505 MiB |
| actual-sync-server | — | 1.34 s | 251 MiB |

## 與門檻比較

| 門檻 | 值（依 CR-005 換算） | 量測 | 結論 |
|---|---|---|---|
| C6 Go | ≤ 134 s | 3.13 s | 通過，約為門檻的 2% |
| C6 Conditional | ≤ 269 s | 3.13 s | 通過 |
| Peak RSS（acceptance-criteria §3，不換算） | ≤ 2 GB | 468 MiB | 通過 |

## 注意

- 這是 spike 的擷取時間，不是產品 `pa analyze` 的時間。產品還會加上 Flow Builder、layout、輸出與 viewer 資料；它們目前不存在，無法量測。
- 時間主要花在 TypeScript 建 program 與型別檢查（lib `.d.ts` 也在其中）。route 偵測的 dry run 成本為 O(creator 數 × 程式規模)（見 `progress.md` §5）；在本語料上已包含在上表內。
- 只量了熱快取；冷快取（首次讀取）未量測。
- 未取得 100k 行等級的 repo（CR-005）。以線性外推，100k 行約 7 s；TypeScript 型別檢查對規模不一定線性，P8 須以真正的 100k 等級 repo 重測。
