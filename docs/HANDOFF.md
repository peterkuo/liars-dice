# 專案交接（`liars-dice`）

## 目標與使用情境
- 建立獨立靜態 Web App「防作弊吹牛骰（`liars-dice`）」，v001，MIT 授權，對齊 `TWO-PLAYER-GAME-SPEC.md` 棋類憲法與 `xiangqi` 暖米白＋深松綠介面。

## 使用者已確認的偏好、專案例外及原因
- **規則預設**：開局 5 顆骰、1 點萬能、經典減半／翻倍破齋（`☰ 模式` 提供純點、台式同量破齋、開局骰數 3–6 與 Exact 剛好命中開關），並支援開局約定條款與願賭服輸結算證明圖。
- **AI 引擎**：單一輕量版（MIT），純 JS 精確二項分布貝氏推斷＋納許均衡。
- **悔棋權限鐵律（已寫入棋類憲法）**：單人對電腦無條件可悔棋；同機雙人／線上 P2P 經雙方同意即可悔棋。
- **隱藏資訊適配**：名局打譜適配為經典機率推理題庫（8 題）；擺殘局適配為自訂殘局骰面練習；「◎ 評估」與電腦輔助嚴格僅依己方骰面與公開叫點計算，零洩漏。
- **正式發布核對（2026-12-25）**：
  - 補齊 `sitemap.xml`（19 網址）、`robots.txt`、`index.html` 的 `canonical` 與 19 組 `hreflang`。
  - 補齊 R042：頁首 `#version` 旁純文字不可點擊 `by TaiOne`、問號說明底部 18 語系 `directoryLink` 連至 `https://peterkuo.github.io/webApps/`（位於 `web:install` 區塊內，維持 `offline.html` 零外部連結）。
  - 補齊 `tools/directory-summaries.json`（18 語系簡介）、更新 `README.md`（正式站／目錄網址、平台、離線、隱私、PeerJS 動態載入說明）與 `docs/RIGHTS.md`。
  - 移除公開文件內私人區網 IP。
  - **是否標記 Beta**：v001 已具備 18 語系核心字串、6 道品質驗收與 2,600 局 L1–L6 校準通過，故維持正式 `v001`（不加 Beta 標籤）；僅於 `README.md` 與本檔誠實註記非中英長文說明目前退回英文及雙手機跨網 PeerJS 待實機測試。

## 檔案分工、資料保存、版本與快取機制
- `crypto.js`：純 JS FIPS 180-4 SHA-256 ＋ 128-bit nonce Commit-Reveal 鎖杯／驗算。
- `engine.js`：純函式規則核心（萬能 1 點／破齋／純點／Exact、`LD1:...` 序列化）。
- `ai.js`：精確二項分布＋貝氏後驗＋L1–L6 分級＋`opponentLevel` 勝率調整。
- `classics.js`：8 題經典機率推理與心理博弈題庫。
- `p2p.js`：純協定狀態機（防重放、亂序、竄改偵測、零洩漏觀戰快照）＋ PeerJS 1.5.4 動態載入（僅點擊線上 P2P 時載入，不打包進 `offline.html`）。
- `app.js` / `index.html` / `style.css` / `locales.js` / `qr.js`：主介面、18 語系、QR `<svg>`、Canvas 結算證明圖。
- `sitemap.xml` / `robots.txt` / `tools/directory-names.json` / `tools/directory-summaries.json`：SEO 與公開目錄中繼資料。
- 本機設定與戰況存於 `localStorage`（鍵值 `liars-dice:v1`）；PWA 離線快取見 `sw.js`。

## 本機預覽、測試、建置及發布指令
- 預覽：`node tools/preview.mjs 4211`（區網手機測試改用 `--lan <LAN_IP> 4211`）
- 測試：`node --test tools/verify.mjs`、`node tools/audit-gates.mjs`、`node tools/calibrate-levels.mjs`
- 單檔離線版：`node tools/offline.mjs`（已產製並通過 `verify.mjs`）

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- **Local 測試清單（`webapp-kit/catalog.local` 與 `webApps.html`）**：**已登記並刷新**（`liars-dice: 防作弊吹牛骰`，無殘留 4211 預覽服務）。
- **GitHub 公開目錄（`webApps`）**：**待補首次新增列**。目前 `webApps` 寫入鎖由多案排隊且本機 DNS 解析 `peterkuo.github.io` 逾時，無法完成 `webApps` 推送後的線上讀回與 R044 `sitemap-sync.mjs` 驗證；另 `pr-showcase-build` 亦排隊中，建議待連線恢復及 `webApps` 佇列清空後，依 `tools/directory-names.json` 與 `tools/directory-summaries.json`（並於 `directory-view.js` 的 `twoPlayer`、`app.js` 的 `searchTerms`、`locales.js` 的 `appN`/`summaryN`、`README.md` 與 `tools/verify.mjs` 數量）補登並發布。

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/liars-dice`（public，`main` 根目錄 `/`）
- 正式網址：`https://peterkuo.github.io/liars-dice/`
- 首次發布提交：`669d57152eaf9941c7fd8d51c3f46cf77189eab1`（GitHub Pages 部署 ID `8832865221`，建置 `built`、狀態 `success`，`https_enforced: true`）

## 如何查核線上版本與本機待發布內容
- `git rev-parse HEAD` 與 `git ls-remote origin refs/heads/main` 比對雜湊；查核 `gh api repos/peterkuo/liars-dice/pages`、`gh api repos/peterkuo/liars-dice/pages/builds?per_page=1` 及正式網址 `https://peterkuo.github.io/liars-dice/version.js`。

## 統計、搜尋驗證及索引狀態
- GoatCounter：`site.js` 固定路徑 `/liars-dice/`（`https://taione.goatcounter.com/count`），僅正式站連線開啟時送出一次（待本機網路可直連 `peterkuo.github.io` 後實測載入／送出與後台入帳）。
- `sitemap.xml`（19 網址）、`robots.txt`、`canonical` 與 19 組 `hreflang` 已隨 `v001` 部署；主站 `sitemap-index.xml` 將於 `webApps` 首次新增收錄後經 R044 自動更新。
- Google Search Console：尚未提交驗證（另案確認）。

## 已測項目與結果、實機待測項目
- 詳見 [AUDIT_REPORT.md](file:///C:/projects/webApp/liars-dice/AUDIT_REPORT.md)：6 道品質驗收、2,600 局 L1–L6 校準與 `1280×800`＋`390×844` 雙視窗實機瀏覽器 E2E 全部 PASS。
- 2026-12-25 補齊後複驗：`node tools/offline.mjs`、`node --test tools/verify.mjs`（18/18 PASS）、XML/18 語系簡介/無重複 `id`/JS 語法／機密與區網 IP 掃描全過。
- 待外部連線複驗：本機目前 DNS 將 `peterkuo.github.io` 解析至 `202.39.62.156` / `2001:b000:1a0:3505:202:39:62:15d` 導致 HTTPS 連線逾時（`webApps` 亦同），故正式站 HTTP 內容讀回尚未於本機完成；GitHub API 已確認 `build=built`、`deployment=success`。
- 實機待測：雙手機掃碼 PeerJS 跨網實機 P2P 連線與觀戰。

## 已知限制與下一步
- 非 `en`/`zh-TW`/`zh-CN` 的長篇說明與歷史版本文字目前退回英文（後續可補強翻譯）。
- 下一步：待本機網路可連通 `peterkuo.github.io` 且 `webApps` 鎖清空後，補做正式站實機／HTTP 讀回驗證，並完成 `webApps` 首次新增收錄。
