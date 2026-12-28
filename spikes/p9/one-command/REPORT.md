# T-P9-03 產生結果（2026-12-28）

AI：Claude Code 2.1.358，模型 `claude-opus-5-6`（工具預設）。遊戲含第三方原始碼片段，不納入版本控制。

| 輪 | 公開 repo | 語言 | 題數 | 送出檔案 | 請求 | Tokens | 費用 | 時間 | 捨棄 |
|---|---|---|---|---|---|---|---|---|---|
| A | `ChuyGonzalezDev/BK_HospitalApi` @ 7112e6b | TypeScript | 5 | 18 | 3 | 49,127 | US$0.52 | 97 秒 | 0 |
| B | `workcontrolgit/WarehouseAPI` @ 4cd492f | C# | 5 | 24 | 3 | 61,902 | US$0.62 | 102 秒 | 0 |
| C | 同 B，只改提示詞的標點要求 | C# | 5 | 24 | 3 | 60,535 | US$0.57 | 87 秒 | 0 |

三輪都通過 `playtest.ts`：每題只用滑鼠、只用鍵盤各解完一次，沒有 console error，也沒有對外請求。

## 解讀正確率：14 / 15（93%）

**核對者是開發此功能的 Agent，不是人工**；驗收標準 4 要求的人工核對待負責人抽查。判定方式：每個動作的結果、拒絕條件、解說與引用，都要與原始碼一致，有一處不符就算錯。

| 題 | 內容 | 判定 | 依據 |
|---|---|---|---|
| A1 | 只改地址也被拒絕：名稱重複檢查沒有排除自己 | 正確 | `routes/Hospital.ts` PUT、`helpers/Validators.ts:24` |
| A2 | 停用帳號登入失敗，訊息像密碼錯誤 | 正確 | `controllers/AuthController.ts:22`、`UsersController.ts:67` |
| A3 | 醫師的姓氏不能重複，失敗時只說找管理員 | 正確 | `models/Doctor.ts:16-17`、`DoctorsController.ts:52` |
| A4 | 名單預設只列 5 位，總數不受影響 | 正確 | `controllers/DoctorsController.ts:8-15` |
| A5 | 停用醫院不會移動醫師；改醫師要送全部必填欄位 | 正確 | `HospitalsController.ts:87`、`routes/Doctor.ts` PUT |
| B1 | 公司名稱不可重複、最多 50 字 | 正確 | `CreateCustomerCommandValidator.cs:16-25` |
| B2 | 修改職位不會存編號 | 正確 | `UpdatePositionCommand.cs:37-39` |
| B3 | 沒送薪資就存成 0 | 正確 | `UpdatePositionCommand.cs:16,38` |
| B4 | 兩個查詢條件是「或」 | 正確 | `CustomerRepositoryAsync.cs:133-137` |
| B5 | 每頁最多 200 筆 | 正確 | `PagingParameter.cs:5,17` |
| C1 | 公司名稱重複、聯絡人空白 | 正確 | 同 B1 |
| C2 | 修改職位不會存編號 | **錯一處** | 刪除已刪除的職位時，程式回覆 `Position Not Found.`（`DeleteProductByIdCommand.cs:27`），遊戲卻顯示成功。不影響正常解法 |
| C3 | 兩個查詢條件是「或」 | 正確 | 同 B4 |
| C4 | 每頁最多 200 筆 | 正確 | `PagingParameter.cs`、`PositionRepositoryAsync.cs:90-92` |
| C5 | 網址與內容的編號不同就退回 | 正確 | `CustomersController.cs:99-101` |

限制：兩個 repo 都很小（可列出的檔案 18 與 90 個）；大型 repo 的正確率未知。B 與 C 是同一個 repo，題目有重疊，不是獨立樣本。

## 驗收標準的現況

| # | 狀態 |
|---|---|
| 1 | 一個指令、同意一次、第二次不呼叫 AI：通過。自動開啟瀏覽器待負責人在自己的電腦確認 |
| 2 | T12–T17 測試通過，含真的 Claude Code 讀不到測試檔、也不能執行指令 |
| 3 | 通過 |
| 4 | Agent 核對 93%；人工核對待負責人 |
| 5 | **未完成**：只有一家 AI。這台機器沒有 API 金鑰與本機模型；Codex 與 Gemini CLI 不符合 T17（見 README） |
| 6 | 待負責人試玩 |
