# 專案交接（`liars-dice`）

## 目標與使用情境
- 獨立靜態 Web App「防作弊吹牛骰（`liars-dice`）」，現行版本 **`v003`**，MIT 授權，對齊 `TWO-PLAYER-GAME-SPEC.md` 棋類憲法、`xiangqi` 暖米白＋深松綠介面，以及 `webapp-kit` 最新規範 `d6540e5`。

## 使用者已確認的偏好、專案例外及原因
- **規則預設**：開局 5 顆骰、1 點萬能、經典減半／翻倍破齋（`☰ 模式` 提供純點、台式同量破齋、開局骰數 3–6 與 Exact 剛好命中開關），並支援開局約定條款與願賭服輸結算證明圖。
- **AI 引擎**：單一輕量版（MIT），純 JS 精確二項分布貝氏推斷＋納許均衡。
- **悔棋權限鐵律（已寫入棋類憲法）**：單人對電腦無條件可悔棋；同機雙人／線上 P2P 經雙方同意即可悔棋。
- **隱藏資訊適配**：名局打譜適配為經典機率推理題庫（8 題）；擺殘局適配為自訂殘局骰面練習；「◎ 評估」與電腦輔助嚴格僅依己方骰面與公開叫點計算，零洩漏。
- **R053 分享配置（v002）**：頂列 `#shareBtn` 開啟 `#shareDialog`（保留 QR `<svg>` 180×180、`#nativeShareBtn`、複製戰況、願賭服輸結算證明圖）；回合／整局結算高動機處顯示 `#quickShareBtn` 直接呼叫 `navigator.share`／降級複製乾淨網址＋1.8s 不擠動版面 Toast。預設分享網址移除 `#eg=` 暗骰手牌，避免誤洩私密牌面（殘局連結保留於「擺殘局 → 複製殘局連結」）。

## 檔案分工、資料保存、版本與快取機制
- `crypto.js`：純 JS FIPS 180-4 SHA-256 ＋ 128-bit nonce Commit-Reveal 鎖杯／驗算。
- `engine.js`：純函式規則核心（萬能 1 點／破齋／純點／Exact、`LD1:...` 序列化）。
- `ai.js`：精確二項分布＋貝氏後驗＋L1–L6 分級＋`opponentLevel` 勝率調整。
- `classics.js`：8 題經典機率推理與心理博弈題庫。
- `p2p.js`：純協定狀態機（防重放、亂序、竄改偵測、零洩漏觀戰快照）＋ PeerJS 1.5.4 動態懶載入（僅點擊線上 P2P 時載入，不打包進 `offline.html`）。
- `app.js` / `index.html` / `style.css` / `locales.js` / `qr.js`：主介面、18 語系（含 R053 分享與錯誤逃生出口）、QR `<svg>`、Canvas 結算證明圖、Open Graph、`schemaVersion: 1` 防禦性 `localStorage`、全域錯誤逃生出口（`window.history.go(0)` 相容離線檢查）。
- `history/v001.html`、`history/index.json`：已封存 `v001`（commit `669d57152eaf9941c7fd8d51c3f46cf77189eab1`）離線隔離快照。
- `tools/smoke.mjs`、`.github/workflows/verify.yml`：自動化 CI 驗證（靜態／離線、6 道品質閘門、L1–L6 校準、Playwright 雙視窗煙霧測試與 Pages 發布後檢查）。
- 本機設定與戰況存於 `localStorage`（鍵值 `liars-dice:v1`，帶 `schemaVersion: 1` 與損毀 JSON 降級）；PWA 離線快取見 `sw.js`。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產製 `offline.html`（已重建至 `v003`），零外部連結／統計／更新器；授權見 `LICENSE` 與 `docs/RIGHTS.md`。

## Wave 2 棋類修繕對齊紀錄（2026-12-27 · `v004`）
- **對齊範圍**：`R105`/`R143`、`R100`、`R110`/`R169`、`R111`/`R168`、`R095`、`R099`、`R163` 護眼背景配色（純機率隱藏資訊類依規範豁免勝率條／賽後 3 失誤覆盤／拖曳移子）。
- **核心異動**：
  1. `style.css`：補齊全域 `[hidden] { display: none !important; }`、R163 色票與深色模式高對比覆寫（含 `--accent-ink`、骰面微降亮度 `0.92`、暗底提示／標籤／錯誤框同步轉深）；手機 `390×844` `.topbar` 收斂單行（實測 `49px ≤ 56px`）。
  2. `index.html`：`<select id="language">` 移入 `#helpDialog` 頂端；`#helpDialog` 移為第一個 `<dialog>`（解決 R111/R168）；`#directoryLink` 移出 `<!-- web:install -->` 進 `<footer>`（`offline.html` 保留回主頁連結）；新增 6 組校準色票＋自訂 `<input type="color" id="bgColorPicker">`。
  3. `app.js` / `locales.js`：實作 R163 `BG_PRESETS`＋WCAG 亮度推導＋持久化至 `liars-dice:v1`（18 語系補齊 9 個 key）；`t(key)` 安全 fallback（不暴露原始 key）；`#p2pResignBtn` 補 3 秒二次確認（R099）。
  4. `engine.js`：`JSON.parse` 包入 `try/catch`；`tools/verify.mjs` 與 `tools/history.mjs` 比照金絲雀 `xiangqi` 精確白名單放行 `href="https://peterkuo.github.io/webApps/"`。
- **驗收結果（`v004`）**：`offline.html` 重建 PASS、`verify.mjs` 18/18 PASS、`audit-gates.mjs` ALL PASS（4,331 局差分／12/12 突變／P2P 防作弊）、`stability-lint.mjs` 0 error / 0 warn、`stability-smoke.mjs` 8/8 gates PASS、無頭 Edge CDP（`390×844` / `de` / `ar` / `1280×800` / `file://` `offline.html`）0 錯誤、0px 溢位、`.topbar` `49px`、R163 深色與自訂 `#112233` 實測生效。

## 本次修繕摘要（2026-12-26 · `v003` 依 `docs/REVIEW.md` 完成 Top 3 與關鍵 Bug 修繕）
- ✅ **P0 P2P 整合斷層修復**：`app.js` `handleP2PPacket` 補齊 `next_round` 接收處理（同步 `startNextRound`、重骰並送出新局 `commit`）；`performAction` 送出 `dudo`/`exact` 時記錄 `p2p.pendingShowdown` 確保雙端一致結算；`round_over`/`game_over` 揭牌後禁用 P2P 悔棋（含拒絕過期 `undo_req`）。
- ✅ **P0 操作盤與終局動線**：`round_over` 隱藏叫點盤與停用按鈕只留大顆 `#nextRoundBtn`；`game_over` 直接於 `.primary-actions` 顯示 `#rematchBtn`（「再來一局」）免手機捲動找 `#newGameBtn`；`#qtyMinus`/`#qtyPlus` 依 `minBidForFace`/`totalDice` 夾緊與停用；`Local 2P` 停用無實質作用的 `#swapBtn`；`#moveLog` 點選回看 AI 回合補觸發 `maybeTriggerAI()`；對局進行中按 `#newGameBtn` 採 3 秒雙擊防誤觸（R099）。
- ✅ **P1 視覺跳級與去噪**：全面以極簡內聯 SVG 圓點骰面取代 Unicode `⚀–⚅`（含雙方骰盅、叫點盤、中央叫點、結算列與殘局編輯器）；移除 `app.js` 動態拼接之 `📜🏆👁⚡` 系統 Emoji 改為純文字徽章；單機模式隱藏 `#commitBadge`、`#oppCommitText`、`#myCommitText`。
- ✅ **P1 傳播鉤子、桌面快捷鍵與規則說明**：結算 `#quickShareBtn` 升級為「分享戰果／證明圖」（帶比分、約定條款與驗證摘要，降級開證明圖對話框）；補齊桌面鍵盤快捷鍵（`1–6` 選點、`↑/↓`/`+/-` 調量、`Enter` 叫點／換局／再來一局、`D` 抓吹牛、`E` 剛好命中）；`#rulePureSelect` 下方即時顯示白話規則說明；`Study` 猜謎 Toast 納入 18 語系。

## 本次更新的通用偏好與範本同步狀態（2026-12-25 · `webapp-kit d6540e5`）
- ✅ 四層 `docs/KNOWLEDGE.md`（≤ 150 行，保留憲法與技術真相）
- ✅ 防禦性 `localStorage`（`try/catch` + `schemaVersion: 1` + 損毀降級，保留原生呼叫相容 `history.mjs`）
- ✅ 全域錯誤逃生出口 `#fatalNotice`（重設設定／`window.history.go(0)` 重新載入）
- ✅ 共用 CSS Design Tokens（`--bg`/`--surface`/`--ink`/`--accent`/`--line`/`--radius`/`--tap-min: 44px`）、`:focus-visible`、`prefers-reduced-motion`、WCAG AA 對比深化（`--muted: #575247`、`--gold: #82571f`）
- ✅ 全主要互動元件觸控區 ≥ 44×44px（桌機與手機實測 `smallCount: 0`）
- ✅ 統一微互動契約（Toast 1.8s 不擠動版面、`Esc` 關彈窗、`?` 開說明、`Ctrl/⌘+S` 存離線單檔、首屏 1 秒可用）
- ✅ Open Graph（`og:type`、`og:title`、`og:description`、`og:url`、`og:image`）
- ✅ R053 乾淨分享按鈕與 18 語系翻譯
- ✅ 補齊 `tools/smoke.mjs` 與 `.github/workflows/verify.yml`
- ✅ 封存上一版 `v001` 至 `history/v001.html` 與 `history/index.json`

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- **Local 測試清單**：先前 `v001` 已登記（本次未動 `webApps`）。
- **GitHub 公開目錄（`webApps`）**：本輪依協調指示未修改，由協調者統一批次同步版號與首次收錄。

## 本機預覽、測試、建置及發布指令
- 預覽：`node tools/preview.mjs 4211`（區網手機測試改用 `--lan <LAN_IP> 4211`）
- 測試：`node --test tools/verify.mjs`、`node tools/audit-gates.mjs`、`node tools/calibrate-levels.mjs`
- 單檔離線版：`node tools/offline.mjs`
- 封存舊版：`node tools/history.mjs <full-published-commit-sha>`

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/liars-dice`（public，`main` 根目錄 `/`）
- 正式網址：`https://peterkuo.github.io/liars-dice/`

## 如何查核線上版本與本機待發布內容
- `git rev-parse HEAD` 與 `git ls-remote origin refs/heads/main` 比對雜湊；查核 `https://peterkuo.github.io/liars-dice/version.js` 或 `node tools/smoke.mjs --url "https://peterkuo.github.io/liars-dice/"`。

## 已測項目與結果、實機待測項目
- `node --test tools/verify.mjs`：**18/18 PASS**（`v003` + `offline.html`）
- `node tools/audit-gates.mjs`：**ALL PASS**（4,331 局 / 568,830 次差分檢查、零洩漏、NIST SHA-256、12/12 Mutation Killed、P2P 故障注入）
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs liars-dice`：**PASS**（0 error）
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs liars-dice`：**PASS 5/5 gates**
- 實機待測：雙手機掃碼 PeerJS 跨網實機 P2P 連線與觀戰。

## 已知限制與下一步
- 非 `en`/`zh-TW`/`zh-CN` 長篇規則與題庫敘述目前退回英文（後續可補強翻譯）。
- 下一步：由協調者統一同步 `webApps` 公開清單（收錄並更新至 `v002`）；視網路狀況複驗正式站 `version.js` 與 GoatCounter。

## v005 回歸檢查

切桌時撤銷單人 AI，防止舊局干預新局。R252 檢查局面與控制權，保留正常單人回合。
