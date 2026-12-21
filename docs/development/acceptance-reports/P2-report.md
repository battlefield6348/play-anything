# Phase Acceptance Report：P2 分析可行性 Spike（Gate G-A）

> 起草：PM（主 Session），依 Validator 2026-12-21 的重跑結果彙整｜定稿：PM｜簽核：專案負責人（M1、門檻凍結）

## 1. 基本資訊

| 項目 | 內容 |
|---|---|
| Phase / 版本 | P2（Milestone M1），未發布版本 |
| 報告日期 | 2026-12-21 |
| 驗收 commit | 數字驗證於 `3bc75d6`（PR #20 的內容）；PR #20 合併為 `main` @ `a7ea4fd`，其後本 PR 只有文件變更 |
| 環境 | 本機 Linux WSL2、Intel i7-14700、Node 24.13.0、pnpm 12.29.0、TypeScript 6.0.3（非參考機器） |
| 語料 | GT `gt-v1`（`git diff gt-v1 -- eval/ fixtures/` 無差異）；3 個合成 fixture + 3 個真實 repo（`eval/repos.json` 鎖定 commit） |

## 2. 原始階段目標

> 以量測回答：TS Compiler API 能否在**不執行程式碼、不安裝依賴**的情況下，產出足夠精確的 route → 資料存取層 Flow？（`phases/P2-feasibility-spike.md`）

## 3. 實際完成範圍

- T-P2-01 TS 符號 / import / call 擷取（`spikes/p2/ts-extract`），以 Node 權限模型執行（CR-011）。
- T-P2-02 Express route / middleware 偵測（`spikes/p2/express`）。
- T-P2-03 簡易 Flow：沿用 `pnpm eval` 的 flow 建構（CR-012）。
- T-P2-04 Jelly 對照（`spikes/p2/jelly-comparison.md`）。
- T-P2-05 有／無依賴的差異（`spikes/p2/deps.md`；CR-013、CR-014）。
- T-P2-06 TS 7 / Compiler API 未來性調查（`spikes/p2/ts-api-future.md`；Validator 於 2026-12-21 補驗）。
- T-P2-07 效能粗量測（`spikes/p2/perf.md`）。

## 4. 未完成範圍及原因

| 項目 | 原因 | 處理 |
|---|---|---|
| C2「遺漏以 unknown 呈現」 | spike 擷取器不輸出 `unknown` | 只影響「有條件 Go」的判定；C2 點估計為 Go。產品版於 T-P3-06 / T-P4-02 實作 |
| 保留測試集（holdout） | 未建立；所有分數都是樣本內 | 建議在 P3 開始前建立（L2，負責人決定，見 §12） |

## 5. 相關 Git Commit / PR

PR #14（T-P2-01）、#15（T-P2-02）、#16（T-P2-03）、#17（T-P2-06）、#18（T-P2-07）、#19（T-P2-04）、#20（T-P2-05）、T-P2-08 的 PR 於開立後填入。

## 6–9. 驗收標準、結果、命令與證據

C1–C5 的命令：`CLONES=<dir> pnpm spike:p2:extract && pnpm spike:p2:eval`，由 Validator 於 2026-12-21 重跑，輸出見 `reports/validation/P2-acceptance-2026-12-21.txt`。C6 **沒有重跑**，依據 2026-12-18 的 T-P2-07 量測（`reports/validation/T-P2-07-2026-12-18.txt`）。之後 `extract.ts` 的改動只在設定 `PA_DEPS`／`PA_LIST` 時生效，這是讀程式碼得到的判斷，不是重新量測。

95% 信賴區間下界以 Wilson 計算。真實 repo 的隨機抽樣以**抽樣點**為單位（70 點：ClickStack 15、verdaccio 32、Actual 23），與 eval 報告中的 edge 數（75）不同。

| # | 條件（原文） | 必要？ | Go 門檻 | 實際結果（三個真實 repo 合併） | 95% 下界 | 判定 | 執行命令 | 證據 |
|---|---|---|---|---|---|---|---|---|
| C1 | confirmed call edge precision（真實 repo） | 是 | ≥ 0.95 | 全部標註 1.000（482/482）；隨機抽樣 1.000（68/68） | 0.992（全部，多為 flow 標註行，彼此相關，且為調校用的行）／**0.947**（隨機抽樣） | Go | extract + eval | eval 報告 |
| C2 | 專案內直接呼叫 recall（真實 repo，隨機 call site） | 是 | ≥ 0.80 | 1.000（70/70 點；edge 75/75）；各 repo 15/15、32/32、23/23 點 | 0.948（各 repo 0.796 / 0.893 / 0.857） | Go | extract + eval | eval 報告 |
| C3 | Express route recall | 是 | ≥ 0.95 | 1.000（真實 repo 20/20；含 fixture 35/35） | **0.839**（真實 repo，低於 No-Go 線 0.85）／0.901（全部） | Go | extract + eval | eval 報告 |
| C4 | Flow path 完全相符率（真實 repo 標註的 flow） | 是 | ≥ 0.70 | 0.900（18/20）；verdaccio 4/6 | **0.699**（落在有條件 Go 區間） | Go | extract + eval | eval 報告 |
| C5 | 執行過程未建立任何子程序 | 是 | 必須 | 每次執行先跑對照：子程序與 repo 外讀檔皆被權限模型拒絕 | — | Go | extract | `sandbox control: subprocess and outside read refused` |
| C6 | ~100k LOC 分析時間（CR-005 換算：134 / 269 秒） | 是 | ≤ 134 秒 | clickstack-api 中位數 2.21 秒；peak RSS 468 MiB（門檻 2 GB） | — | Go | `pnpm spike:p2:bench`（2026-12-18，未重跑） | `spikes/p2/perf.md` |

其他量測（不屬 Go/No-Go）：Source reference accuracy 全部 1.000；Jelly 對照合併 confirmed precision 0.960、call recall 0.726、抽樣 recall 0.747（T-P2-04）；有／無依賴的 recall 差距為 0，但無依賴時 any 且未解析的呼叫點約為有依賴時的 6.5–9.5 倍（T-P2-05）。

## 10. Code Review 結果

| PR | Reviewer | 結論 | 未解決問題 |
|---|---|---|---|
| #14–#19 | reviewer subagent | 皆 APPROVE（見 `progress.md` 交接紀錄） | 無 |
| #20（T-P2-05） | reviewer subagent | 第二輪 APPROVE | CR-014 負責人已核准（2026-12-21） |
| T-P2-08 | reviewer subagent | 見 PR | |

## 11. 已知限制

1. **全部是樣本內分數。** 擷取器以同一份語料調校，GT 慣例也隨這些 repo 演進（CR-009）；沒有保留測試集。
2. **樣本小，點估計全部是 Go，但信賴區間不保證 Go：**
   - C3 真實 repo n=20，下界 0.839，**低於 No-Go 線 0.85**；
   - C4 n=20，下界 0.699，落在有條件 Go 區間；
   - C1 只看隨機抽樣時 n=68，下界 0.947，略低於 0.95；
   - C2 合併下界 0.948，但單一 repo 的下界為 0.796–0.893。
3. 只計標註行上的 edge（clickstack 約 3%）。
4. 效能量測不在參考機器上，規模約 45k 行（依 CR-005 換算）；記憶體與行數的關係不明，P8 須以 100k 等級 repo 重測。
5. Express 已知限制：class 欄位上的 app 不追蹤；無法追蹤的 router 靜默略過（T-P4-01 處理）。

## 12. 尚未解決的問題（須負責人決定）

1. **門檻凍結值**（見 §14）。
2. **保留測試集**：建議 P3 開始前以新 seed 抽樣，先標註再執行，作為 T-P3-06 / T-P4-01 / T-P4-02 驗收的依據（L2）。§11.2 的下界顯示，目前的樣本量不足以單獨證明門檻成立。
3. **CR-014**：T-P2-05 spike 直接讀取 `node_modules`（不經 SafeFs）的追認（L3）。
4. **產品門檻確認**：analyze ≤ 300 秒、peak RSS ≤ 2 GB（`acceptance-criteria.md` §3「產品門檻，待確認」）。P2 粗量測的餘裕約 60 倍，建議確認原值，並由 P8 以 100k 等級 repo 正式驗證。

已依本報告更新假設（`assumption-register.md`）：A-03 SUPPORTED（樣本內）、A-04 SUPPORTED（樣本內）、A-11 SUPPORTED（部分成立）、A-14 TESTING（待 P8）。

## 13. 新增技術債

| 項目 | 原因 | 償還計畫 |
|---|---|---|
| spike 已知遺漏（`const g = load; g()`、回傳非 middleware 的工廠、`ts.extensionFromPath`） | spike 範圍 | T-P3-06 |
| workspace 套件型別指向 `dist/` | 不 build 就沒有型別 | T-P3：`dist/` → `src/` 推斷，標為 inferred |
| 第三方呼叫與「無法判斷」未分開 | 無依賴時 any 呼叫點大量增加 | T-P3-06：依 import 來源判斷外部呼叫 |

## 14. 對後續階段的影響

### 14.1 門檻凍結提案

| 指標 | 暫定值 | 提案 | 依據 |
|---|---|---|---|
| confirmed call edge precision | ≥ 0.95 | **凍結 ≥ 0.95** | 全部標註 1.000（下界 0.992）、隨機抽樣 1.000（n=68，下界 0.947）；樣本內，不提高 |
| 專案內直接呼叫 recall | ≥ 0.80 | **凍結 ≥ 0.80** | 1.000（70 點，下界 0.948；單一 repo 0.796–0.893）；不提高 |
| Express route recall | ≥ 0.95 | **凍結 ≥ 0.95** | 1.000（真實 repo n=20，下界 0.839）；須以保留測試集確認 |
| Flow path 完全相符率 | ≥ 0.70 | **凍結 ≥ 0.70**；P4 以 Flow Builder 實際輸出重驗（CR-012） | 0.900（n=20，下界 0.699） |
| Source reference accuracy | = 1.00 | **凍結 = 1.00** | 全部語料 1.000 |
| `inferred` edge precision | 報告即可 | 維持 | — |
| AI claim grounding rate | = 1.00 | 維持暫定，P7 量測 | P2 未涉及 |

不提高門檻的理由：分數是樣本內，點估計接近 1.000 不代表新語料也會如此。以初始值凍結，再到保留測試集上驗證，比依樣本內結果拉高門檻可靠。

### 14.2 進入 P3 的後續步驟（`phases/P2-feasibility-spike.md`「進入下一階段條件」）

1. 負責人簽核本報告、確認 §14.1 的凍結值與 §12 各項 → 凍結值寫入 `acceptance-criteria.md`，狀態改為「正式」。
2. 負責人確認 M1（Feasibility Proven）。
3. 依 AGENTS.md §0，P3 以後須由負責人另行授權。

## 15. 最終驗收結論

**結論：PASS（樣本內）**：C1–C6 的點估計皆為 Go。

判定依據：依 `phases/P2-feasibility-spike.md` 的整體判定規則，全部 Go 即 PASS。但這些分數全是樣本內，而且樣本小：C3 真實 repo 的 95% 下界 0.839 低於 No-Go 線，C4 的下界 0.699 落在有條件 Go 區間，C1 隨機抽樣的下界 0.947 略低於 Go。判定規則沒有要求信賴區間，所以這些不改變結論，但結論的可信度有限。建議負責人簽核時一併決定 §12 第 2 項（保留測試集）。

簽核：Validator PASS（2026-12-21，`reports/validation/P2-acceptance-2026-12-21.txt`）　PM 主 Session（2026-12-21）　專案負責人 2026-12-21 簽核（Session 回覆轉錄）：同意 CR-014、§14.1 凍結值、建立保留測試集（CR-015 → T-P3-11）、確認產品門檻 300 秒／2 GB、授權 P3–P5
