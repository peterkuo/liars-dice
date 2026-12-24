# Liar's Dice (`liars-dice`) v001 品質驗收報告

- 驗證日期：2026-12-25
- 範圍：6 道強制品質驗收 ＋ `tools/calibrate-levels.mjs` L1–L6 分級校準 ＋ 雙視窗實機瀏覽器 E2E

| 驗收關卡 | 結果 | 實測證據與數據 |
|---|---|---|
| Gate 1：獨立 Reference Model 差分測試 | **PASS** | `tools/audit-gates.mjs` 跑滿 **4,331 局、568,830 次叫點合法性檢查**，涵蓋 5 組規則（萬能 1 點＋經典減半／翻倍破齋、台式同量破齋、純點、Exact 回血／扣對手），與獨立參考模型 100% 一致 |
| Gate 2：不變量、對稱性與零洩漏驗證 | **PASS** | 200 局 `LD1:...` 編解碼還原、P0/P1 對稱性（誤差 `< 1e-9`）、終局鎖定，以及竄改對手暗骰後 AI 評估與選招 **100% 位元一致（零洩漏）** |
| Gate 3：機率邊界、SHA-256 NIST 向量與戰術回歸 | **PASS** | 4 組 FIPS 180-4 SHA-256 測試向量與 `node:crypto` 100% 相符、精確二項分布驗證、L3–L6 必勝 Dudo 0% 漏抓、必真叫點 0% 誤抓、`opponentLevel` 勝率單調性、8 題名局題庫全過 |
| Gate 4：隔離環境定向 Mutation Testing | **PASS** | 12 個 P0/P1 突變體（`M01–M12`，涵蓋萬能 1 點、破齋、減半／翻倍、Dudo/Exact 結算、歸零終局、SHA-256 驗算、觀戰防窺、防重放與 AI 機率計算）於 `vm` 隔離環境 **12/12 (100%) KILLED** |
| Gate 5：P2P 故障注入與防作弊對抗測試 | **PASS** | 重複封包、亂序序號、舊局重放、鎖杯前搶叫、非法叫點、錯誤發送者、開蓋竄改單顆骰點（`hash-mismatch` 判作弊）、骰數不符皆攔截；觀戰同步封包 `revealedHands === null` 且不含 nonce（零洩漏）；雙方同意悔棋封包正常 |
| Gate 6：`webapp-kit` `verify.mjs` ＋ 實機雙視窗 E2E | **PASS** | `node --test tools/verify.mjs` **18/18 PASS**（18 語系、`offline.html`、Service Worker、`QrEncode` 直接呼叫）。實機瀏覽器於 `1280×800` 與 `390×844` 測得 **0 Console Error、0 失敗請求、0px 水平溢出、QR `<svg>` 實機渲染 `180×180 px`**，搖骰／叫點／開蓋／悔棋前進／評估／名局題庫／`#ioDialog` 貼上匯入全過 |
| L1–L6 分級校準（`tools/calibrate-levels.mjs`） | **PASS** | 每組配對 520 局（共 2,600 局）：`L2 vs L1 = 85.2%`、`L3 vs L2 = 83.5%`、`L4 vs L3 = 68.7%`、`L5 vs L4 = 78.1%`、`L6 vs L5 = 78.3%`（全數落於 65%–92%）；L3–L6 非法叫點 = 0；L6 重複 5 次 100% 確定性；P95 延遲 `0.03–0.04 ms` |
