# 產品評審團審查意見：`liars-dice`

> 修繕進度：已於 v003 完成 Top 3 與關鍵 Bug 修繕
> 審閱日期：2026-12-26｜審閱模式：多觀點產品評審團（唯讀審閱，未修改任何程式碼）
> 綜合評分：**79 / 100**（🟡 75-89 堪用待打磨）｜美學 81 · 介面合理性 74 · 極簡 76 · 傳播 78 · 護城河 88
> 一句總評：密碼學鎖杯與貝氏 AI 已達頂配，但外殼照搬象棋八鍵側欄、手機終局找不到「新局」，且線上 P2P 漏接換局封包會在第二局卡死。

---

## 1. 一句總評與五維短評

- **總評：79 / 100（🟡 75-89 堪用待打磨）**
- **一句毒舌總評**：密碼學鎖杯與貝氏 Nash AI 已經做到頂配，但外殼直接套了象棋八鍵側欄、手機終局還把「新局」藏在畫面最底端，更致命的是線上 P2P 實戰其實卡死在第二局與 Exact 結算。

| 評審維度 | 分數 | 一句短評 |
|---|---:|---|
| 🎨 美學與視覺氣質 | 81 | 暖米白配深松綠有無印日用品質感，但 Unicode 骰面與 JS 注入的系統 Emoji 拖累精緻度。 |
| 🖐️ 介面合理性與手感 | 74 | 單機點數自動補齊很貼心，但手機終局找不到「新局」、`qtyMinus` 會按成無效叫點、P2P 換局有斷鏈 Bug。 |
| ✂️ 80/20 極簡克制 | 76 | 首屏 1 秒開玩無遮罩很棒，但照搬象棋 8 鍵側欄與滿桌 `SHA-256` 雜湊字串，對 2 分鐘一局的吹牛骰太重。 |
| 🚀 病毒傳播與分享 | 78 | 「開局約定條款＋願賭服輸證明圖」非常聰明，可惜結算露出的 `#quickShareBtn` 只分享冷冰冰的首頁網址。 |
| 🛡️ 差異化與護城河 | 88 | 純 JS FIPS 180-4 Commit-Reveal＋0.04ms 貝氏 AI＋8 題機率題庫＋零洩漏觀戰，同類網頁幾乎沒有對手。 |

---

## 2. 七問直擊

### 1. 賣點是什麼？（誰在什麼情境下最受益？）
- **核心賣點**：**「防作弊可驗證＋帶貝氏軍師與約定證明的雙人吹牛骰」**。
- **最受益情境**：
  1. **朋友遠距賭飲料／勝負欲強的雙人局**：透過 `SHA-256` 鎖杯與 `#agreementBanner`（開局寫下「輸的人請喝珍奶」），終局可輸出 `#downloadProofBtn` 結算證明圖，解決「線上玩吹牛骰怕對方偷改骰子、事後賴帳」的痛點。
  2. **想練機率推算的進階玩家**：Lv.1–Lv.6 貝氏 AI（實測 P95 僅 `0.04 ms`）加上「`◎ 評估`」與 8 題「名局研究」，當成機率直覺訓練器非常好用。
- **賣點隱憂**：這些強項在**首屏卻被工程味淹沒**。一般想隨手玩兩把吹牛骰的人，第一眼看到的是兩排 `SHA-256: 9f8a...` 雜湊與象棋風格的 8 顆工具鍵，還沒感受到「防作弊＋賭約證明」的爽感就先覺得操作複雜。

### 2. 操作方式與介面配置合理、最佳化了嗎？
動線大方向（上：對手骰盅 → 中：當前叫點 → 下：自己骰盅與叫點盤）在手機上是順的，但實測程式碼露出 **5 個明確卡點**：
1. **手機版 `game_over` 終局「無路可走」**：當整局分出勝負（`s.phase === 'game_over'`），`#actionPad` 內的 `#bidBtn` 與 `#dudoBtn` 雙雙變灰停用、`#nextRoundBtn` 保持隱藏，而唯一的 `#newGameBtn` 卻位在 `.sidebar` 最下方——在手機（`≤820px`）單欄排版下，玩家必須**往下捲過整個 `#evalPanel`、`#moveLog` 和 6 顆功能鍵**才按得到「新局」。
2. **回合結束時 `#bidBtn`／`#dudoBtn` 賴著不走**：在 `s.phase === 'round_over'`，`#nextRoundBtn` 出現了，但前面兩顆已經停用的 `#bidBtn`、`#dudoBtn` 依然佔據 `.primary-actions` 網格，視覺焦點被灰掉的廢鍵稀釋。
3. **`#qtyMinus` 可按進非法區間卻靜默停用**：`app.js` 點 `.face-btn` 時會聰明地幫你把 `pickQty` 自動跳到 `minBidForFace`，但按 `#qtyMinus` 只寫 `Math.max(1, pickQty - 1)`。對手喊 `4×⚄` 時你按 `−` 降到 `3` 或 `2`，系統不擋也不跳提示，只讓 `#bidBtn` 默默變灰停用，新手會以為當機。
4. **`Local 2P` 的 `#swapBtn` 是無效假動作**：`app.js` 裡 `mode === 'local'` 按 `#swapBtn` 只會打開 `#passCover` 顯示 `1 - s.turn`，點「揭開我的骰子」關掉遮罩後，**`s.turn` 完全沒換人**，畫面還是原本那位玩家。
5. **桌面鍵盤流幾乎為零**：`keydown` 只綁了 `?` 與 `Esc`。桌面端每回合想改個「3 個 4」得滑鼠連點 `+` 再點 `⚃` 再點 `Place Bid`，完全不能用數字鍵 `1–6` 選點、`↑/↓` 調數量、`Enter` 叫點、`D` 抓吹牛。
6. **紀錄清單 `#moveLog` 點擊的隱性坑**：在 `vs AI` 點擊過去某一手回看後，若該步輪到 AI 回合，因點擊事件沒呼叫 `maybeTriggerAI()`，畫面會停住不動，必須手動按 `Forward` 或 `AI Move` 才動得了。

### 3. KISS 了嗎？最簡了嗎？
- **5 秒直覺度**：還算過關（首屏無登入牆／教學遮罩，1 秒可出招），但**80/20 克制不足**。
- **過度沿用象棋憲法導致的膨脹**：
  - 根因是把 `TWO-PLAYER-GAME-SPEC.md` 的 8 鍵側欄（`Undo`、`Forward`、`Swap`、`Evaluate`、`AI Move`、`Save/Load`、`New Game`、`Mode`）原封不動搬進吹牛骰。吹牛骰一局節奏極快、資訊又是隱藏的，「前進 `#forwardBtn`」與貼上一整串 `LD1:...` 編碼的「存檔／讀檔 `#ioBtn`」屬於極低頻動作，卻長期佔據主畫面版面，還把高頻的 `#newGameBtn` 擠到最底端。
- **主畫面與選項裡的「工程師腔」**：
  - 單機打電腦（`vs AI`）與題庫（`Study`）根本沒有遠端對手，卻在 `#oppCommitText`、`#myCommitText` 印出兩條 `SHA-256: xxxxxxxx…`，加上 `#ruleSummary` 旁邊的 `#commitBadge`，一開局主畫面就三個密碼學字眼。
  - `#modeDialog` 裡的 `#rulePureSelect` 直接寫 `Classic Half/Double`／`Same-Qty Pure`，沒附一句白話解釋（例如「叫 1 可減半且之後 1 不再萬能」），一般玩家點開完全看不懂差異。
  - `Study` 猜謎模式的回饋 Toast 直接寫死英文 `'✓ Correct!'` / `'✗ Try again'`，沒有走多語系。

### 4. 有達到預期的目標嗎？
**單機 AI、機率驗算與規格書文件達標度極高，但「線上 P2P 實戰」存在未曝光的整合斷鏈：**
- **已扎實達成**：`engine.js` 經過 4,331 局差分與 12/12 Mutation 殺傷測試；`ai.js` L1–L6 單調分級且零洩漏；`classics.js` 8 題經典推理與 `#tab-endgame` 自訂殘局皆可實玩；`offline.html` 與 R053 隱私隔離都到位。
- **實際程式與宣稱的落差（關鍵未爆彈）**：
  1. **P2P 第二局會直接卡死**：Host 按 `#nextRoundBtn` 會送出 `next_round` 與第 2 局 `commit` 封包；`p2p.js` 確實有解析 `event: 'next_round'`，但 **`app.js` 的 `handleP2PPacket` 漏寫了 `next_round` 的處理分支**！導致 Guest 收到 `next_round` 後直接忽略、本地仍停在 Round 1，緊接著收到 Host 的 Round 2 `commit` 就會被 `p2p.js` 以 `wrong-round` 拒收，整條序號流就此卡死。
  2. **P2P 喊 `Exact` 會被當成 `Dudo` 結算**：挑戰方在 `performAction` 送出 `exact` 與 `reveal` 後沒有記錄 `p2p.pendingShowdown = 'exact'`，等對手回傳 `reveal` 時，挑戰方會 fallback 成 `p2p.pendingShowdown || 'dudo'`，雙端直接不同步。
  - `README.md` 與 `HANDOFF.md` 誠實寫了「雙手機跨網 PeerJS 尚未實機驗證」，正因 Unit Test 只單獨測了 `p2p.js`，才沒抓到 `app.js` 這兩處整合斷層。

### 5. 有更好的做法嗎？（跳脫現狀的結構升級）
1. **用「內聯 SVG 實體骰面」取代 Unicode `⚀–⚅`**：`DICE_GLYPHS` 在 Windows／Android／iOS 上字體大小、基線與邊距完全不統一，常出現骰框很大、點數卻縮在中間一點點或帶系統字體毛邊的問題。改用極簡單色 SVG 圓點（1 點紅、2–6 點深墨），整張牌桌質感會直接從「字元拼貼」跳級到「無印木質桌遊」。
2. **把「約定＋證明圖」直接綁上結算高光時刻**：現在 `#quickShareBtn` 在勝負揭曉時跳出來，卻只分享首頁連結。改為終局時在 `#resolutionBox` 下方給出「分享戰果／匯出證明圖」，甚至讓沒寫約定條款的玩家也能一鍵帶出「本局零竄改 SHA-256 勝利憑證」，傳播力完全不是同一個量級。

---

## 3. 六大評審犀利點評

- **🎨 美學與視覺總監**：暖米白配深松綠確實克制耐看，但你拿系統字體的 `⚀–⚅` 當骰子，還在 `app.js` 裡塞 `📜`、`🏆`、`👁`、`⚡` 四顆彩色 Emoji，質感直接破功；先把骰面換成統一的 SVG 點陣再談精品。
- **🖐️ 互動與介面合理性審查員**：整場打完 `game_over` 在手機上居然找不到「新局」按鈕，要往下滑過整串 log 和六顆輔助鍵才按得到，這是手機遊戲動線大忌；再加上 P2P 第二局的 `next_round` 根本沒接上，真拿兩支手機測必撞牆。
- **✂️ 80/20 減法極簡師**：打一場 90 秒的吹牛骰，主畫面旁邊卻常駐著「前進、互換、讀寫代碼、AI 代走」8 顆象棋風按鍵，單機還要看兩行 `SHA-256` 雜湊碼？對 80% 只想快速喊點抓人的玩家來說太吵了，非戰時輔助請收斂。
- **🚀 病毒傳播與分享顧問**：你們明明做出了超殺的「開局賭約條款＋Canvas 願賭服輸證明圖」，結果回合結束跳出來的 `#quickShareBtn` 居然叫「Share App」、點下去只複製首頁網址？這就像把香檳冰好卻只遞給客人白開水。
- **😈 魔鬼代言人**：你們號稱有「防作弊線上 P2P」，但 `app.js` 漏接 `next_round`、喊 `Exact` 還會錯當 `Dudo` 結算，且 `Round Over` 開蓋看到對手底牌後線上／同機竟然還能按 `Undo`；護城河寫在文件裡很美，上線沒補這幾洞會直接翻車。
- **🎯 領域／目標族群專家**：老手會愛死 Lv.6 貝氏推算和「叫 1 破齋」題庫，這部分深度無可挑剔；但進 `#modeDialog` 看到 `Classic Half/Double` 沒任何白話小字說明，新手點兩下看不懂就關掉了，桌面也缺 `1–6` 鍵盤快喊。

**⚖️ 評審團觀點衝突處**：
- **「✂️ 極簡師」vs「🎯 領域專家／棋類憲法」**：極簡師要求砍掉側欄的 `Forward`、`Swap`、`Save/Load` 以換取手機單屏聚焦；但領域專家指出該案受制於 `TWO-PLAYER-GAME-SPEC.md` 棋類憲法（必須保留打譜與復盤能力）。**折衷解法**：保留功能不砍，但在主畫面把 `#newGameBtn`／`#modeBtn` 升到操作動線頂層（並於終局直接替換 `#actionPad`），其餘復盤／代碼匯入維持存在但降低視覺權重或於手機折疊收斂，同時在單機模式下隱藏 `SHA-256` 雜湊列。

---

## 4. 🏆 Top 3 最該改的高槓桿升級建議（投入小 × 爽度高）

1. **【P0 修復】補齊 P2P 換局／`Exact` 同步 ＋ 終局操作盤直接給「再來一局」與合法數量夾緊**
   - **位置與問題**：
     - `app.js` `handleP2PPacket()` 補上 `else if (res.event === 'next_round')`（同步進入下一局、生成己方骰子與 `resetRound` commit 並送出）；`performAction()` 送出 `exact` 時同步設 `p2p.pendingShowdown = 'exact'`；P2P `round_over`／`game_over` 揭牌後禁用 `#undoBtn` 避免掀底牌後反悔。
     - `renderAll()` 中，當 `s.phase === 'round_over'` 隱藏已廢掉的 `#bidBtn`/`#dudoBtn`/`#exactBtn` 只留大顆 `#nextRoundBtn`；當 `s.phase === 'game_over'` 直接在 `#actionPad` 的 `.primary-actions` 顯示「↺ 再來一局（`#rematchBtn`）」，手機不必往下捲半天找 `#newGameBtn`。
     - `#qtyMinus` 改依 `LiarsEngine.minBidForFace(s, pickFace)` 做下界夾緊（或按鈕在達合法底線時 `disabled`），不再讓人把 `#bidBtn` 按死。
   - **改了會多爽**：線上 P2P 終於能順暢打完多局不斷線，手機從開局、加碼到終局開新局全都在拇指熱區內一氣呵成。

2. **【視覺跳級】改用極簡 SVG 骰面、拔除 JS 系統 Emoji、單機隱藏 `SHA-256` 雜湊列**
   - **位置與問題**：
     - 將 `app.js` 的 `DICE_GLYPHS` 與 `#myDice`／`#oppDice`／`.face-btn` 改用純淨內聯 SVG 圓點骰面（1 點維持 `--danger` 朱紅、2–6 點深墨色，隱藏骰保持現有深松綠背面）。
     - 移除 `app.js` 中動態拼接的 `📜`（`#agreementBanner`）、`🏆`（`#statusBanner`／`#resolutionBox`）、`👁`（`#p2pSpecBadge`）、`⚡`（`#moveLog` 破齋標記），改用純文字徽章（如 `PLEDGE`、`WIN`、`1s Broken`）或極細單色線條 SVG。
     - `#oppCommitText` 與 `#myCommitText` 僅在 `mode === 'online' || mode === 'spectate'` 時顯示，單機 `vs AI`／`Local 2P` 隱藏，讓兩個骰盅乾淨有呼吸感。
   - **改了會多爽**：整桌視覺立刻擺脫瀏覽器字體差異與便宜 Emoji 感，真正對齊 `xiangqi` 等級的無印手感。

3. **【傳播與手感】讓 `#quickShareBtn` 真正分享戰果／證明圖 ＋ 補上桌面快捷鍵與規則白話小字**
   - **位置與問題**：
     - `round_over`／`game_over` 出現的 `#quickShareBtn`，文案不要寫冰冷的「Share App（分享此應用）」，改為「分享本局戰果／下載證明圖」（點擊帶出含比分、約定條款與結算摘要的分享文字，或直接開啟聚焦證明圖與對戰連結的分享卡片）。
     - `app.js` 的 `keydown` 補上桌面快速操作：`1–6` 選點數、`↑/↓` 或 `+/-` 調數量、`Enter` 叫點、`D` 抓吹牛；`mode === 'local'` 的 `#swapBtn` 若實質無作用則在該模式停用（`disabled`），避免誤導。
     - `#modeDialog` 的 `#rulePureSelect` 下方加一行 12px 灰字即時解釋當前選擇（例如「叫 1 可減半，之後 1 點不再萬能」），並把 `Study` 猜謎 Toast `'✓ Correct!'` 納入多語系。
   - **改了會多爽**：贏下一場寫著「輸的人請喝珍奶」的局後一鍵就能發群組炫耀，桌面端也能像快節奏牌桌遊戲一樣鍵盤連發。

---

## 5. 💎 最值得保留、千萬別改壞的原亮點

1. **極致扎實且經 6 道閘門實證的純 JS 核心（`crypto.js` + `engine.js` + `ai.js` + `p2p.js`）**：NIST 驗證通過的 SHA-256 Commit-Reveal、0.04 ms 精確二項分布貝氏 AI、L1–L6 單調分級（68.7%–85.2%），以及零洩漏觀戰快照——這是整個 App 最硬核的底氣，重構 UI 時千萬別動到純函式引擎與協定驗算邊界。
2. **「開局約定條款＋願賭服輸 Canvas 結算證明圖」產品點子**：把密碼學雜湊轉化成朋友間「寫賭約、存憑證」的社交趣味，極具記憶點，比單純做吹牛骰規則高明太多。
3. **點選點數按鈕自動補齊合法數量（`minBidForFace`）與防窺遮罩（`#passCover`）**：選擇點數時自動跳到該點數的最小合法叫數，大幅減少了半途破齋換算「減半／翻倍」的心算摩擦；`Local 2P` 換手自動遮罩也非常務實。
4. **R053 預設分享去敏設計**：刻意把預設分享網址維持乾淨（不附帶含有雙方暗骰手牌的 `#eg=`），僅在「擺殘局 → 複製殘局連結」獨立輸出，細節安全意識極高。

---

## 6. 📋 給開發窗口的討論起手式（精準改版指令）

> **致 `liars-dice` 開發窗口（目標：`v003` 打磨）：**
> 核心引擎與 AI 表現已經在精品線以上，這輪請**不改動 `engine.js`／`ai.js` 核心演算法**，集中火力做「P2P 實戰補洞＋桌面／手機質感收斂」：
> 1. **修好 P2P 整合斷層（P0）**：在 `app.js` 的 `handleP2PPacket` 補齊 `next_round` 接收處理（同步 `resetRound` 與送出新局 commit），修正 `performAction` 呼叫 `exact` 時未設定 `p2p.pendingShowdown = 'exact'` 的問題，並於 `round_over`/`game_over` 揭牌後禁用 P2P 悔棋。
> 2. **收順 `#actionPad` 終局與數量操作（P0）**：`round_over` 隱藏已停用的叫點／抓鍵只留 `#nextRoundBtn`；`game_over` 直接在 `.primary-actions` 顯示「再來一局」免去手機捲動到底部找 `#newGameBtn`；`#qtyMinus` 改為不可低於 `minBidForFace`（或即時夾緊提示）；停用 `Local 2P` 無實質作用的 `#swapBtn`；`#moveLog` 點選回看 AI 回合時補上適當處理。
> 3. **去噪與 SVG 骰面升級（P1）**：將 `.die` 與 `.face-btn` 從 Unicode `⚀–⚅` 改為極簡內聯 SVG 圓點；移除 `app.js` 內的 `📜🏆👁⚡` 系統 Emoji；單機 `vs AI`／`Study` 隱藏 `#oppCommitText`／`#myCommitText` 的 `SHA-256` 雜湊字串；為 `#rulePureSelect` 加一行白話說明並補齊 `Study` 猜謎 Toast 多語系。
> 4. **放大結算傳播鉤子與桌面鍵盤流（P1）**：將結算出現的 `#quickShareBtn` 升級為分享「本局戰果＋約定摘要」（並引導證明圖下載），最後補上桌面 `1–6`／`↑↓`／`Enter`／`D` 快捷鍵並跑完 `tools/smoke.mjs` 與雙手機 P2P 實機驗證。
