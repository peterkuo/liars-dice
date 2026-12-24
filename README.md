# Liar's Dice (`liars-dice`) — 防作弊吹牛骰

[Open Liar's Dice](https://peterkuo.github.io/liars-dice/) · [App Directory](https://peterkuo.github.io/webApps/)

A pure-static, offline-ready two-player **Liar's Dice** web app for iPhone, iPad, Android phones and tablets, and desktop browsers. It combines a pure-JS FIPS 180-4 SHA-256 Commit-Reveal anti-cheat protocol, an exact binomial + Bayesian Nash equilibrium AI (Lv.1–Lv.6), 8 classic probability study puzzles, custom endgame dice setup, and optional serverless WebRTC P2P rooms with zero-leakage spectating.

## Features

- **SHA-256 Commit-Reveal anti-cheat (`crypto.js`, `p2p.js`)**: Online P2P rounds exchange salted SHA-256 hashes before bidding starts and reveal dice + 128-bit nonces only at showdown, verifying both cups and rejecting tampered or replayed packets. Spectator snapshots strictly omit unrevealed hands and nonces.
- **Exact Bayesian AI (`ai.js`)**: Pure-JS binomial distribution, Bayesian posterior inference, and equilibrium bidding calibrated across 2,600 matches (`tools/calibrate-levels.mjs`) with monotonic Lv.1–Lv.6 separation (68.7%–85.2%) and ~0.04 ms P95 move time.
- **Rules & variants (`engine.js`)**: Defaults to 5 dice per player with wild 1s and classic half/double ace-breaking. `☰ Mode` adds pure mode, same-quantity pure ace-breaking, starting dice 3–6, Exact (Spot-On), and optional locked match pledges with a downloadable Canvas proof image.
- **Study, endgame & match replay (`classics.js`)**: 8 probability & bluffing puzzles, custom endgame dice editor, `LD1:...` save/load (`#ioDialog`), clickable bid/round log, mutual-consent Undo for Local 2P / Online P2P (unconditional vs AI), zero-leakage evaluation (`◎`), QR share dialog, and 2P computer assist.

## Updates, offline use & home screen

- Browser tabs automatically check for updates on open or reload. Installed Home Screen apps keep a separate copy and update only when you tap **? → Check for updates and install**.
- Use **Ctrl+S**, **⌘S**, or **? → Download offline HTML** to save a standalone `liars-dice.html` snapshot that works offline and never updates itself.
- **iPhone / iPad**: Open in Safari → Share → Add to Home Screen.
- **Android**: Open in Chrome → ⋮ → Install or Add to Home screen.
- Open online once to cache the app for offline play against AI, local 2P, study puzzles, and endgame setup. Online P2P requires an active network connection.

## Languages

Automatic mode follows the browser's primary language (falling back to English) across 18 language options (`?lang=en`, `zh-TW`, `zh-CN`, `ja`, `ko`, `es`, `pt`, `fr`, `de`, `it`, `ru`, `tr`, `ar`, `hi`, `bn`, `id`, `vi`, `th`). Core controls, titles, and update notices are localized in all 18 languages; extended rule/help prose outside English, Traditional Chinese, and Simplified Chinese currently falls back to English.

## Privacy & limitations

- **Analytics**: On the official GitHub Pages URL (`https://peterkuo.github.io/liars-dice/`), [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page views under the fixed path `/liars-dice/` with a fixed title and random cache buster. URL parameters, room codes, dice hands, bids, and inputs are never sent. Local previews, offline launches, and downloaded HTML files skip counting.
- **Local storage**: Preferences and solo/local match snapshots stay in `localStorage` (`liars-dice:v1`).
- **Online P2P**: PeerJS 1.5.4 is lazy-loaded from `unpkg.com` only when you open an Online P2P room; signaling uses PeerJS's default public server to negotiate WebRTC connections. PeerJS cross-network two-phone sessions have not yet been verified on physical devices.

## Development & verification

Requires Node.js 22.15+ or 24+ and Git. Run from the project root:

```powershell
node tools/icons.mjs
node tools/offline.mjs
node --test tools/verify.mjs
node tools/audit-gates.mjs
node tools/calibrate-levels.mjs
node tools/preview.mjs 4211
```

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Rights](docs/RIGHTS.md) · [Handoff](docs/HANDOFF.md) · [Audit Report](AUDIT_REPORT.md)
