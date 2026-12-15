# ADR-0008：AI 為可選敘述層，不產生結構事實

- 狀態：Proposed
- 日期：2026-12-15
- 相關：`architecture/ai-integration.md`

## Context
README 設想 AI 生成世界與任務。研究顯示 LLM 建 call graph 明顯劣於靜態工具；AI 帶來成本、隱私、可重現性與 hallucination 問題。

## Decision Drivers
可信度、隱私、成本、離線、可重現。

## Considered Options
純靜態；純 LLM；Hybrid（靜態結構 + LLM 敘述）；RAG 問答；Agent-based 分析。

## Decision
Hybrid：結構只來自確定性分析；LLM 只產生附著於既有 node / flow 的描述，每句必須引用可解析的 evidence ID；預設關閉；兩個 adapter（Anthropic、OpenAI 相容含本機模型）。問答延後（可考慮以 MCP 讓使用者既有的 AI 工具查詢 IR）。

## Rationale
核心功能不依賴 AI，降低成本與風險；以機制（引用驗證）保證不出現無來源的陳述。

## Consequences
+ 可信、可離線、無強制成本。− 沒有 AI 時文字說明較少；引用有效不代表語意正確（以人工抽樣 eval 控制）。

## Validation Criteria
P6 條件 B（無 AI）達到 Go；P7 AI eval 門檻。
