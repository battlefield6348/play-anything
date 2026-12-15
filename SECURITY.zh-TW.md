[English](SECURITY.md) | 繁體中文

# 安全政策

> 如有歧義，以英文版為準。

## 支援版本

Play Anything 尚無已發布版本。開始發布後，只有最新的 minor 版本會收到安全修補。

| 版本 | 支援 |
|---|---|
| 尚未發布（`main`） | 是 |

## 回報漏洞

**請勿以公開 Issue 回報安全問題。**

請透過 GitHub 的 private vulnerability reporting 私下回報：
<https://github.com/battlefield6348/play-anything/security/advisories/new>

請附上受影響的版本或 commit、重現步驟與觀察到的影響。請勿附上第三方 Repository 的私有原始碼。

## 回應時間目標

- 7 天內確認收到回報。
- 90 天內修補或公開揭露，並與回報者協調。

## 範圍

Play Anything 會分析**不可信的 Repository**，且絕不執行其中的程式碼。破壞這個邊界的問題都在範圍內，例如：分析時執行了程式碼、讀取被分析 Repository 以外的檔案、路徑穿越、檢視器或匯出網站的 script injection、將 secret 洩漏給 AI 服務。威脅模型見 [`docs/architecture/security-design.md`](docs/architecture/security-design.md)。
