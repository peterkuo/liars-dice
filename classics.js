'use strict';

// Classic Liar's Dice probability & bluffing study puzzles (Study Mode).
const LiarsClassics = (() => {
  const PUZZLES = [
    {
      id: 'c01',
      category: 'endgame',
      title: { 'zh-TW': '1v1 終局生死抓', en: '1v1 Sudden-Death Call' },
      desc: {
        'zh-TW': '雙方各剩 1 顆骰子（1 點萬能），你握有 ⚂，對手先手喊「2 個 ⚄」。場上共 2 顆骰，對方只有 1 顆，這句話必假嗎？',
        en: 'Both players have 1 die left (Wild 1s). You hold 3; opponent bids 2×5. With only 2 dice total, is calling Dudo a guaranteed win?'
      },
      rules: { initialDice: 5, wildOnes: true, pureOnOne: 'dudo', allowExact: false },
      hand0: [3],
      hand1: [5],
      starter: 1,
      moves: [
        { type: 'bid', qty: 2, face: 5 },
        { type: 'dudo', note: { 'zh-TW': '你手上既無 5 也無萬能 1，對方最多貢獻 1 顆，2 個 5 機率為 0%，開蓋 100% 必勝！', en: 'You hold neither 5 nor wild 1, so 2×5 is mathematically impossible (0%). Calling Dudo is a 100% forced win!' } }
      ]
    },
    {
      id: 'c02',
      category: 'wild',
      title: { 'zh-TW': '叫 1 破齋神轉換', en: 'Breaking Wilds with Aces' },
      desc: {
        'zh-TW': '你手握雙 1（⚀⚀⚃⚄⚅），對手在 10 骰局喊出「4 個 ⚅」。直接加碼 5 個 ⚅ 風險高，善用「叫 1 破齋」只需喊 2 個 ⚀！',
        en: 'You hold two 1s (1,1,4,5,6) and opponent bids 4×6 in a 10-dice round. Switching to 2×1 breaks wilds and is already guaranteed by your own hand!'
      },
      rules: { initialDice: 5, wildOnes: true, pureOnOne: 'dudo', allowExact: false },
      hand0: [1, 1, 4, 5, 6],
      hand1: [2, 3, 6, 6, 4],
      starter: 1,
      moves: [
        { type: 'bid', qty: 4, face: 6 },
        { type: 'bid', qty: 2, face: 1, note: { 'zh-TW': '你手上已有 2 顆 1，喊「2 個 1」在 Dudo 規則合法（⌈4/2⌉=2）且 100% 成立，逼對手至少喊 3 個 1 或 5 個普通點！', en: '2×1 is legal (ceil(4/2)=2) and 100% guaranteed by your hand, forcing opponent to bid 3×1 or 5×2..6!' } },
        { type: 'bid', qty: 5, face: 6 },
        { type: 'dudo', note: { 'zh-TW': '破齋後 1 點不再萬能！你手裡只有 1 顆 6，對手需要 4 顆 6（機率 < 0.4%），果斷開蓋！', en: 'Wilds are broken! You hold only one 6, so opponent needs four 6s (<0.4% chance). Challenge immediately!' } }
      ]
    },
    {
      id: 'c03',
      category: 'bayes',
      title: { 'zh-TW': '貝氏反推：別被虛張聲勢嚇跑', en: 'Bayesian Call: Punishing Overbids' },
      desc: {
        'zh-TW': '雙方各剩 3 顆骰（1 點萬能），你手牌 [⚁⚃⚄]，對手先喊 2×⚂，你喊 3×⚃，對手再硬推 4×⚂。該加碼還是開蓋？',
        en: '3v3 dice (Wild 1s). Your hand [2,4,5]. Opponent opens 2×3, you bid 3×4, opponent pushes to 4×3. Raise or Challenge?'
      },
      rules: { initialDice: 5, wildOnes: true, pureOnOne: 'dudo', allowExact: false },
      hand0: [2, 4, 5],
      hand1: [1, 3, 6],
      starter: 1,
      moves: [
        { type: 'bid', qty: 2, face: 3 },
        { type: 'bid', qty: 3, face: 4 },
        { type: 'bid', qty: 4, face: 3 },
        { type: 'dudo', note: { 'zh-TW': '你手上沒有任何 3 或 1，對方只有 3 顆骰，場上最多只有 3 個 3！4×⚂ 必假，直接抓！', en: 'You hold zero 3s or 1s and opponent only has 3 dice — at most 3 threes can exist! 4×3 is impossible.' } }
      ]
    },
    {
      id: 'c04',
      category: 'bluff',
      title: { 'zh-TW': '開局安全半吹牛', en: 'Opening Semi-Bluff' },
      desc: {
        'zh-TW': '滿骰 5v5 開局（1 點萬能），你手牌 [⚁⚂⚃⚄⚅] 毫無對子也無 1 點。先手喊什麼能最安全試探又不暴露弱牌？',
        en: '5v5 opening (Wild 1s) with a rainbow hand [2,3,4,5,6] and no 1s. What is the safest opening bid to disguise a weak hand?'
      },
      rules: { initialDice: 5, wildOnes: true, pureOnOne: 'dudo', allowExact: false },
      hand0: [2, 3, 4, 5, 6],
      hand1: [1, 2, 4, 4, 5],
      starter: 0,
      moves: [
        { type: 'bid', qty: 2, face: 2, note: { 'zh-TW': '場上對手 5 顆骰平均有 1.67 顆匹配，加上自己 1 顆，喊「2 個 2」成立率達 86.8%，既穩健又保留最大加碼空間。', en: 'With 1 in hand + 5 opponent dice, 2×2 succeeds 86.8% of the time while preserving maximum headroom.' } },
        { type: 'bid', qty: 3, face: 4 },
        { type: 'bid', qty: 4, face: 4 }
      ]
    },
    {
      id: 'c05',
      category: 'exact',
      title: { 'zh-TW': 'Exact 劈中回血時機', en: 'Spot-On Exact Recovery' },
      desc: {
        'zh-TW': '開啟「剛好命中（Exact）」規則。你只剩 2 顆骰 [⚀⚄]，對手有 3 顆骰並喊「3 個 ⚄」。場上恰好 3 個 ⚄ 的機率值得賭一把回血嗎？',
        en: 'Exact rule ON. Down 2 dice [1,5] vs 3 dice; opponent bids 3×5. You already have 2 matching — is calling Exact optimal?'
      },
      rules: { initialDice: 5, wildOnes: true, pureOnOne: 'dudo', allowExact: true, exactReward: 'gain' },
      hand0: [1, 5],
      hand1: [2, 5, 6],
      starter: 1,
      moves: [
        { type: 'bid', qty: 3, face: 5 },
        { type: 'exact', note: { 'zh-TW': '你手握 2 顆（1+5），只需對手 3 顆中恰有 1 顆匹配（機率高達 44.4%！），命中即可補回 1 顆骰變 3v3 翻盤！', en: 'You hold 2 matches (1 & 5); probability opponent holds exactly 1 match in 3 dice is 44.4% — hitting Exact restores you to 3v3!' } }
      ]
    },
    {
      id: 'c06',
      category: 'pure',
      title: { 'zh-TW': '純點模式：低期望值精算', en: 'Pure Mode: Tight Probability' },
      desc: {
        'zh-TW': '純點模式（1 點不萬能，每面機率僅 1/6）。4v4 共 8 骰，你手牌 [⚀⚁⚃⚅]，對手直接喊「3 個 ⚂」。',
        en: 'Pure mode (no wilds, p=1/6). 4v4 dice, your hand [1,2,4,6], opponent opens aggressively with 3×3.'
      },
      rules: { initialDice: 5, wildOnes: false, pureOnOne: 'off', allowExact: false },
      hand0: [1, 2, 4, 6],
      hand1: [3, 3, 5, 6],
      starter: 1,
      moves: [
        { type: 'bid', qty: 3, face: 3 },
        { type: 'dudo', note: { 'zh-TW': '純點下你手牌 0 顆 3，對手 4 顆骰要有 ≥3 顆 3 的機率僅 1.6%！即使對手真的有兩顆 3，開蓋也是壓倒性正 EV。', en: 'With zero 3s in hand, opponent needs ≥3 threes in 4 dice (only 1.6% chance!). Calling Dudo is overwhelmingly +EV.' } }
      ]
    },
    {
      id: 'c07',
      category: 'endgame',
      title: { 'zh-TW': '2v2 殘局防誤抓', en: '2v2 Trap: Don’t Challenge Certainty' },
      desc: {
        'zh-TW': '2v2 殘局（1 點萬能），你手牌 [⚀⚃]，對手喊「2 個 ⚃」。切記：自己手上已經有 2 個 ⚃（1+4），千萬不能抓！',
        en: '2v2 endgame (Wild 1s). Your hand [1,4], opponent bids 2×4. Remember: your own hand already satisfies 2×4 — never challenge!'
      },
      rules: { initialDice: 5, wildOnes: true, pureOnOne: 'dudo', allowExact: false },
      hand0: [1, 4],
      hand1: [3, 6],
      starter: 1,
      moves: [
        { type: 'bid', qty: 2, face: 4 },
        { type: 'bid', qty: 2, face: 5, note: { 'zh-TW': '對手喊 2×⚃ 你自己就有 2 顆，抓必輸！轉喊 2×⚄（你有萬能 1，只需對方 2 顆有 1 顆 1 或 5，機率 55.6%）才是正解。', en: 'Challenging loses 100%! Raising to 2×5 (backed by your wild 1) succeeds 55.6% if challenged.' } }
      ]
    },
    {
      id: 'c08',
      category: 'wild',
      title: { 'zh-TW': '反制破齋：加碼 2q+1 回普通點', en: 'Countering Pure-on-1 with 2q+1' },
      desc: {
        'zh-TW': '5v5 滿骰（1 點萬能＋叫 1 破齋），你握有四顆 ⚅ [⚁⚅⚅⚅⚅]，對手喊出「2 個 ⚀」破齋。你該如何反擊？',
        en: '5v5 (Wild + Pure-on-1). You hold four 6s [2,6,6,6,6] and opponent bids 2×1. How do you counterattack?'
      },
      rules: { initialDice: 5, wildOnes: true, pureOnOne: 'dudo', allowExact: false },
      hand0: [2, 6, 6, 6, 6],
      hand1: [1, 1, 3, 4, 6],
      starter: 1,
      moves: [
        { type: 'bid', qty: 2, face: 1 },
        { type: 'bid', qty: 5, face: 6, note: { 'zh-TW': '從 2 個 1 轉回普通點至少需 2×2+1 = 5 個！你手握 4 顆 6，對手 5 顆骰只需有 1 顆 6（機率 59.8%），喊 5 個 6 直接將對手逼上絕路！', en: 'Switching back from 2×1 requires 2×2+1 = 5! With four 6s in hand, opponent only needs one 6 (59.8%) — 5×6 crushes the trap!' } }
      ]
    }
  ];

  function list(query, category) {
    const q = String(query || '').trim().toLowerCase();
    return PUZZLES.filter(p => {
      if (category && category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      const hay = [p.id, p.category, p.title['zh-TW'], p.title.en, p.desc['zh-TW'], p.desc.en].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }

  function getById(id) {
    return PUZZLES.find(p => p.id === id) || null;
  }

  return { PUZZLES, list, getById };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = LiarsClassics;
