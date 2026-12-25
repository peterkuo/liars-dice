# `liars-dice` 專案知識庫

> 最後更新：2026-12-25

## 🏛️ 第一層：專案憲法原則（不可動底線）
1. **零洩漏隱藏資訊**：AI 決策、「◎ 評估」、電腦輔助與 P2P 觀戰封包嚴格禁止存取或傳送對手未開蓋骰點與 nonce。
2. **SHA-256 Commit-Reveal 防作弊**：線上 P2P 必先交換 FIPS 180-4 SHA-256 鎖杯雜湊，開蓋才揭曉並雙端驗算，竄改或骰數不符立即判負。
3. **悔棋鐵律**：跟電腦無條件可悔棋；跟玩家（同機／線上 P2P）經雙方同意即可悔棋。

## ⭐ 第二層：核心重點與現行決策
- **L1–L6 校準重點**：在隨機骰子遊戲中，要維持 L4–L6 100% 確定性同時拉開 65%–92% 勝率梯度，需以真實策略維度區分（L6 完整貝氏＋最優 Dudo 門檻；L5 無貝氏＋保守門檻 `0.64`；L4 偏執高點數＋門檻 `0.80`；L3 零低級失誤＋雜訊選招；L1–L2 可控新手失誤），且 `dudoThreshold` 懲罰須依 `(eqWinRound - eqLoseRound)` 等比例縮放。
- **差分測試防漏殺**：獨立 Reference Model 必須獨立維護 `refPureActive`，不可從受測引擎讀取 `s.pureActive`，否則破齋突變體（M02）會漏殺。
- **語系偵測順序**：`locales.js` 的 `matchLanguage` 須先判 script（`hant`/`hans`）再判 region（`cn`/`tw`），且 `detectLanguage` 僅核對首選語系不退回次選語系，以通過 `verify.mjs`。

## 📥 第三層：近期討論收件區
- 2026-12-25：v001 完成發布核對（補齊 `sitemap.xml`、`robots.txt`、`canonical`/`hreflang`、R042 `by TaiOne` 與 `#directoryLink`、`tools/directory-summaries.json`、README/RIGHTS 並移除區網 IP），已建倉 `peterkuo/liars-dice` 並部署 GitHub Pages，登記 Local 清單；`webApps` 公開目錄首次新增與本機 DNS 恢復後之線上讀回待續。
