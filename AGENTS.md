# 防作弊吹牛骰（`liars-dice`）專案規範

- 遵循 `C:\projects\webApp\webapp-kit\AGENTS.md` 與 `C:\projects\webApp\webapp-kit\docs\TWO-PLAYER-GAME-SPEC.md`（🏛️ 棋類實作憲法 10 項清單 ＋ 悔棋權限鐵律）。
- 授權：**MIT**（單一輕量版，純 JS 精確二項分布＋貝氏推斷＋納許均衡即可達人類天花板，無需獨立 `*-master` 版）。
- 專案例外與機制適配（已獲使用者確認）：
  1. **名局打譜**適配為「經典機率推理題庫（`classics.js`）」。
  2. **擺殘局**適配為「自訂殘局骰面練習（1–6 顆骰數與各顆點數）」。
  3. **悔棋鐵律**：單人對電腦無條件可悔棋；同機雙人／線上 P2P 採「雙方同意」彈窗確認後悔棋。
  4. **預設規則**：5 顆骰、1 點萬能、經典減半／翻倍破齋；純點模式、台式同量破齋與剛好命中（Exact）收進 `☰ 模式`；支援開局鎖定約定條款與願賭服輸 Canvas 結算證明圖。

## 常用指令

```powershell
# 產生圖示與單檔離線版
node tools/icons.mjs
node tools/offline.mjs

# 執行 6 道品質驗收與 L1–L6 校準
node --test tools/verify.mjs
node tools/audit-gates.mjs
node tools/calibrate-levels.mjs

# 啟動本機或區網預覽（避開 4190 埠）
node tools/preview.mjs 4211
# 區網手機測試：node tools/preview.mjs --lan <LAN_IP> 4211
```
