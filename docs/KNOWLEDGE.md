# `liars-dice` 專案知識庫

> 最後壓縮日期：2026-12-25
> 本檔為 `liars-dice` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後 ≤ 150 行）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

- （目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 打造輕量、免安裝、離線可用且密碼學可驗證防作弊的吹牛骰 Web App（對齊 `xiangqi` 暖米白＋深松綠質感與 `TWO-PLAYER-GAME-SPEC.md` 棋類標準），結合純 JS 貝氏納許均衡 AI（L1–L6）、機率推理題庫與自訂殘局練習。

### 🏛️ 不可動憲法原則
1. **零洩漏隱藏資訊**：AI 決策、「◎ 評估」、電腦輔助與 P2P 觀戰封包嚴格禁止存取或傳送對手未開蓋骰點與 nonce。
2. **SHA-256 Commit-Reveal 防作弊**：線上 P2P 必先交換 FIPS 180-4 SHA-256 鎖杯雜湊，開蓋才揭曉並雙端驗算，竄改或骰數不符立即判負。
3. **悔棋鐵律**：跟電腦無條件可悔棋；跟玩家（同機／線上 P2P）經雙方同意即可悔棋。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- `2026-12-25`（R2 升級授權）：「依 Web App 開發與 UI 專業自行判斷、全面升級最新規範（含 `2026-12-25 09:52` `webapp-kit` 新規 `d6540e5`）、再打磨既有 UI/互動、自動封存舊版（archive）、自動 `git commit` 與 `git push`」。

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

> 用白話記錄「AI 知道、但真人未必清楚」的平台限制、隱藏假設、技術取捨代價與未來升級選項。

- `2026-12-25`｜PeerJS 1.5.4 動態懶載入｜首屏、單人對電腦、同機雙人與 `offline.html` 皆 **100% 零外部執行期 CDN**；僅使用者主動點擊「線上 P2P 開房／加入／觀戰」時才動態向 `unpkg.com` 載入 PeerJS 並透過預設公共信令伺服器建立 WebRTC（無伺服器、免維護費用，但依賴 `unpkg.com` 與預設信令伺服器可用性，且雙手機跨網仍待實機驗收）｜未來若要連 P2P 都徹底自託管，可把 PeerJS 複製進 `vendor/` 並自架信令。
- `2026-12-25`｜`offline.html` 與 `history.mjs` 的嚴格隔離規則｜`verify.mjs` 會攔截 `offline.html` 內任何 `location.reload`、`fetch(`、`serviceWorker`、`href=`、`src=`；`history.mjs` 只接受直接 `localStorage.getItem/setItem/removeItem(...)` 呼叫且禁止 `.clear()`｜若要加全域錯誤逃生出口「重新載入」，必須用 `window.history.go(0)` 而不可寫 `location.reload()`；`localStorage` 安全包裝也須保留原生直接呼叫形式。
- `2026-12-25`｜`localStorage` `schemaVersion` 與舊版相容｜鍵名維持 `liars-dice:v1` 不破壞既有紀錄，寫入帶 `schemaVersion: 1`，讀取時做 JSON／型別消毒與損毀降級（無 `schemaVersion` 的 v001 舊資料可無痛升級）。
- `2026-12-25`｜非中英長文說明退回英文｜18 語系的核心按鍵、標題、R053 分享、錯誤逃生出口與更新提示均已補齊，但長篇規則說明與題庫敘述非 `en`/`zh-TW`/`zh-CN` 目前退回英文｜後續可按需求分批補譯。
- `2026-12-25`｜R053 分享防洩漏取捨｜原本 `buildShareUrl()` 在非 P2P 狀態會附帶 `#eg=`（包含雙方暗骰手牌！），易在使用者單純想分享 App 時外洩私密牌面；現改預設分享乾淨正式網址（僅線上 P2P 房附 `?room=XXXX`），殘局連結保留於「擺殘局 → 複製殘局連結」獨立按鈕。
- `2026-12-25`｜GoatCounter 統計邊界｜僅在正式站 `https://peterkuo.github.io/liars-dice/` 連線瀏覽時送出固定路徑 `/liars-dice/`，不送任何參數、房號、手牌或輸入；離線單檔與本機預覽零統計。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- `2026-12-25`｜單一輕量版 MIT 授權｜純 JS 精確二項分布＋貝氏後驗＋納許均衡已達人類天花板（P95 約 0.04 ms），無需拆 `*-master` 版。
- `2026-12-25`｜L1–L6 真實策略維度校準｜L6 完整貝氏＋最優 Dudo 門檻；L5 無貝氏＋保守門檻 `0.64`；L4 偏執高點數＋門檻 `0.80`；L3 零低級失誤＋雜訊選招；L1–L2 可控新手失誤，且 `dudoThreshold` 懲罰須依 `(eqWinRound - eqLoseRound)` 等比例縮放，確保 2,600 局單調分級（68.7%–85.2%）。
- `2026-12-25`｜R053 入口配置｜頂列 `#shareBtn` 開啟 `#shareDialog`（保留 QR `<svg>`、`#nativeShareBtn` 原生分享、複製戰況、願賭服輸證明圖）；回合／整局結算高動機處顯示 `#quickShareBtn` 一鍵呼叫 `navigator.share`／降級複製乾淨網址＋1.8s Toast。
- `2026-12-25`｜WCAG AA 對比微調｜`--muted` 由 `#666156` 深化至 `#575247`（對桌墊底色 `5.83:1`），`--gold`（原 `--accent`）由 `#9a6b2f` 深化至 `#82571f`（白字 `6.30:1`），主強調 `--accent` 統一對齊深松綠 `#38574a`（白字 `7.98:1`）。

### 踩坑與解法（防重踩）
- `2026-12-25`｜差分測試防漏殺｜獨立 Reference Model 必須獨立維護 `refPureActive`，不可從受測引擎讀取 `s.pureActive`，否則破齋突變體（M02）會漏殺。
- `2026-12-25`｜語系偵測順序｜`locales.js` 的 `matchLanguage` 須先判 script（`hant`/`hans`）再判 region（`cn`/`tw`），且 `detectLanguage` 僅核對首選語系不退回次選語系，以通過 `verify.mjs`。
- `2026-12-25`｜`fallbackCopy` 與 Canvas 溢出｜行動裝置隱藏 textarea 複製須加 `readOnly` 與 `position:fixed;left:-9999px;opacity:0` 防跳動與彈鍵盤；Canvas 證明圖 `fillText` 須加 `maxWidth` 防長條款溢框。

## 📥 第四層：近期討論收件區（待壓縮）

- `2026-12-25`：啟動 R2 規範升級（`d6540e5`）至 `v002`：四層知識庫、防禦性 `localStorage` `schemaVersion`、全域錯誤逃生出口（`window.history.go(0)`）、共用 CSS Design Tokens、全元件 ≥ 44px 觸控、`:focus-visible`、`prefers-reduced-motion`、Open Graph、R053 乾淨分享與 1.8s Toast、快捷鍵（`?` / `Esc` / `Ctrl+S`）、封存 `v001` 歷史快照、新增 `tools/smoke.mjs` 與 `.github/workflows/verify.yml`。待續：雙手機跨網 PeerJS 實機驗證與 `webApps` 公開目錄首次收錄（由協調者統一批次同步）。
