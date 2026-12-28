# 一個指令產生遊戲（T-P9-03 spike）

拋棄式原型。決策見 `docs/adr/0011-ai-writes-quiz-data.md`，安全規則見 `docs/architecture/security-design.md` §6。

```sh
pnpm --filter @play-anything/analyzer-core... build   # 只需一次
cd <你的專案>
node <play-anything>/spikes/p9/one-command/main.ts
```

同意一次後，AI 會挑檔案、出題，通過檢查就開啟遊戲。結果存在 `<你的專案>/.play-anything/`（不會被 commit）；檔案沒有變動時，再次執行會直接開啟，不呼叫 AI。

| 選項                      | 作用                                           |
| ------------------------- | ---------------------------------------------- |
| `--ai claude\|api\|local` | 指定 AI；找到多個時第一次會詢問並記住          |
| `--model <名稱>`          | 指定模型；預設沿用工具的設定                   |
| `--max-tokens <數字>`     | 整次產生的 token 上限，預設 400000，重試也計入 |
| `--yes`                   | 不詢問就送出，供非互動環境使用                 |
| `--again`                 | 忽略上次的結果，重新出題                       |
| `--no-open`               | 不開啟瀏覽器                                   |

## 可用的 AI

| AI              | 設定                                                             |
| --------------- | ---------------------------------------------------------------- |
| Claude Code     | 已安裝並登入                                                     |
| OpenAI 相容 API | `OPENAI_API_KEY`、`OPENAI_MODEL`；其他服務再加 `OPENAI_BASE_URL` |
| 本機模型        | 執行 Ollama，或把 `OPENAI_BASE_URL` 指向本機的 OpenAI 相容伺服器 |

不支援（2026-12-28 查證）：

- **Codex CLI 0.179.0**：停用全部功能旗標後，模型仍列出 `exec`、`spawn_agent` 等工具，只是呼叫時失敗。不符合 T17 的「關閉全部工具」。
- **Gemini CLI 0.47.0**：以拒絕全部工具的 policy 啟動時，仍執行了使用者設定的 hook；此帳號也已無法使用，因此無法進一步驗證。

## 檔案

- `rules.ts`：一題就是一個小狀態機；Node 與頁面共用
- `quiz.ts`：AI 輸出的格式與查核（能不能過關、引用是否存在）
- `generate.ts`：挑檔案、送出、退回重做、token 上限
- `llm.ts`、`redact.ts`、`system.ts`：AI 接法、遮蔽 secret、少數不經 SafeFs 的操作
- `page.ts`、`game.ts`：固定的遊戲介面
- `playtest.ts`：`node one-command/playtest.ts <game.html> [截圖資料夾]`，只用滑鼠與只用鍵盤各解完一次

真的呼叫 Claude Code 的工具權限測試需要登入並花費少量費用：`LIVE_AI=1 pnpm test`。
