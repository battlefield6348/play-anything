# AI 整合設計

> 狀態：Proposed（ADR-0008）。實作於 P7，可依 P6 結果延後。
> SSOT：AI 的職責邊界、資料流、引用驗證、provider 抽象、成本與隱私控制。

## 1. 原則

1. **AI 是可選的敘述層，不是分析引擎。** 沒有 AI 時所有核心功能照常運作。
2. **AI 不建立結構事實。** 只能產生附著於既有 node / flow 的 `generated` 描述。
3. **每句話都要有引用**，引用必須能解析到 IR 中既存的 node / edge / evidence ID；驗證失敗的句子丟棄。
4. **預設關閉、明確 opt-in**、送出前顯示範圍與 token 估計。

## 2. 使用範圍

| 功能 | 輸入 | 輸出 | 驗證 |
|---|---|---|---|
| Module 摘要 | module 內的 symbol 名稱、簽章、README 片段、少量原始碼摘錄 | ≤ 3 句描述 + 引用 | 引用 ID 存在；句數上限 |
| Flow 敘述 | Flow 步驟（名稱、簽章、evidence 位置）與對應原始碼片段 | 每一步 ≤ 1 句 + 引用該步 | 每句必須引用其對應步驟 |
| Quest 標題潤飾（可選） | 模板標題 + Flow | 一行標題 | 長度限制 |

不在範圍：問答、風險判斷、漏洞宣稱、架構分類的最終判定、任何結構 edge。

## 3. 資料流

```mermaid
flowchart LR
  IR[graph.json] --> SEL[選取 context<br/>依 module / flow 切塊]
  SEL --> RED[Secret 遮蔽<br/>排除設定檔 / .env]
  RED --> PROMPT[Prompt 組裝<br/>repo 內容放在資料區塊，標示為不可信]
  PROMPT --> LLM[LlmClient]
  LLM --> PARSE[結構化輸出解析<br/>JSON Schema]
  PARSE --> CITE[引用驗證]
  CITE --> CACHE[(快取<br/>key = 輸入 hash + 模型 + prompt 版本)]
  CACHE --> OUT[寫入 node.summary<br/>evidence type=llm]
```

## 4. 各項問題的處理

| 問題 | 處理 |
|---|---|
| Context window / 大型 repo | 不把整個 repo 送進去；以 module 或 flow 為單位，各自獨立請求，每個請求有 token 上限 |
| Token 成本 | 執行前估計並顯示；`--ai-budget` 上限；快取避免重複呼叫 |
| Prompt injection | repo 內容只放在明確標記的資料區塊；模型沒有工具權限；輸出經 schema 與引用驗證；AI 輸出只是描述文字，影響範圍有限（不能新增 edge） |
| Hallucination | 引用驗證（機制保證無效引用被丟棄）+ UI 標示「AI 生成」+ 抽樣人工 eval（語意正確性） |
| Structured output | 使用 provider 的 JSON schema / tool 輸出模式；解析失敗重試 1 次，再失敗則略過並記錄 |
| Provider 抽象 | `LlmClient` 單一介面；adapter：Anthropic Messages API、OpenAI 相容 Chat Completions（含 Ollama 等本機模型）。新增 provider = 新 adapter + 通過 eval |
| 快取 / 增量 | 以（輸入內容 hash、模型 ID、prompt 版本）為 key；檔案未變則不重新生成 |
| 可重現性 | 記錄模型 ID、prompt 版本、temperature=0；快取命中時完全可重現；未命中時不保證（在 UI 標示生成時間與模型） |
| 模型版本變更 | 模型 ID 寫入 evidence；更換模型時快取失效；eval 集在 CI（手動觸發，避免成本）重跑比較 |
| 隱私 | 預設關閉；啟用時列出將送出的檔案數；支援本機模型；遮蔽 secret；`.env*` 等檔案永不送出 |

## 5. 模型選擇

不綁定特定模型。文件建議「使用者可用的最新一代模型」並提供本機模型路徑。預設模型 ID 在 P7 依當時的 eval 結果決定，不在規劃階段寫死。
