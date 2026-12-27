'use strict';

// Core Liar's Dice rules engine (pure functions, serializable state, deterministic RNG support).
const LiarsEngine = (() => {
  const DEFAULT_RULES = Object.freeze({
    initialDice: 5,
    wildOnes: true,
    pureOnOne: 'dudo', // 'dudo' (half/double + break wilds) | 'same' (same-qty + break wilds) | 'off' (wilds stay active except on 1s)
    allowExact: false,
    exactReward: 'gain', // 'gain' (recover +1 die up to initialDice, else opponent -1) | 'deduct' (opponent -1)
    loserStarts: true
  });

  function normalizeRules(input) {
    const r = Object.assign({}, DEFAULT_RULES, input || {});
    r.initialDice = Math.max(1, Math.min(6, Math.round(Number(r.initialDice) || 5)));
    r.wildOnes = Boolean(r.wildOnes);
    if (!['dudo', 'same', 'off'].includes(r.pureOnOne)) r.pureOnOne = 'dudo';
    r.allowExact = Boolean(r.allowExact);
    if (!['gain', 'deduct'].includes(r.exactReward)) r.exactReward = 'gain';
    r.loserStarts = r.loserStarts !== false;
    return r;
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 0x12345678;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rollDice(count, rng) {
    const out = [];
    for (let i = 0; i < count; i++) {
      if (typeof rng === 'function') {
        out.push(1 + Math.floor(rng() * 6));
      } else if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
        const b = new Uint32Array(1);
        let v;
        do {
          globalThis.crypto.getRandomValues(b);
          v = b[0];
        } while (v >= 0xfffffffc); // rejection sampling for uniform 1..6
        out.push(1 + (v % 6));
      } else {
        out.push(1 + Math.floor(Math.random() * 6));
      }
    }
    out.sort((a, b) => a - b);
    return out;
  }

  function totalDice(state) {
    return state.diceCount[0] + state.diceCount[1];
  }

  function isWildActive(rules, pureActive, face) {
    if (!rules.wildOnes) return false;
    if (face === 1) return false;
    if (rules.pureOnOne !== 'off' && pureActive) return false;
    return true;
  }

  function countMatching(dice, face, rules, pureActive) {
    const wild = isWildActive(rules, pureActive, face);
    let n = 0;
    for (let i = 0; i < dice.length; i++) {
      if (dice[i] === face || (wild && dice[i] === 1)) n++;
    }
    return n;
  }

  function countAllMatching(hands, face, rules, pureActive) {
    return countMatching(hands[0], face, rules, pureActive) +
      countMatching(hands[1], face, rules, pureActive);
  }

  // Validates whether (qty, face) is a legal bid given currentBid, total dice, rules & pureActive.
  function isValidBid(state, qty, face) {
    if (state.phase !== 'bidding') return false;
    if (!Number.isInteger(qty) || !Number.isInteger(face)) return false;
    const total = totalDice(state);
    if (qty < 1 || qty > total || face < 1 || face > 6) return false;
    const cur = state.currentBid;
    if (!cur) return true;

    const r = state.rules;
    // Special Dudo half/double transition when wildOnes is enabled and pureOnOne === 'dudo'
    if (r.wildOnes && r.pureOnOne === 'dudo') {
      if (!state.pureActive && cur.face !== 1 && face === 1) {
        // Switching from 2..6 to 1s: requires ceil(cur.qty / 2)
        return qty >= Math.ceil(cur.qty / 2);
      }
      if (cur.face === 1 && face !== 1) {
        // Switching back from 1s to 2..6: requires 2 * cur.qty + 1
        return qty >= cur.qty * 2 + 1;
      }
      if (cur.face === 1 && face === 1) {
        return qty > cur.qty;
      }
    }

    // Standard ordering: higher quantity, or same quantity & higher face
    // Note: under wildOnes + pureOnOne === 'off', 1s are also allowed at ceil(cur.qty/2) or higher,
    // while switching back from 1s requires 2*cur.qty + 1 (classic Perudo).
    if (r.wildOnes && r.pureOnOne === 'off') {
      if (cur.face !== 1 && face === 1) return qty >= Math.ceil(cur.qty / 2);
      if (cur.face === 1 && face !== 1) return qty >= cur.qty * 2 + 1;
      if (cur.face === 1 && face === 1) return qty > cur.qty;
    }

    if (qty > cur.qty) return true;
    if (qty === cur.qty && face > cur.face) return true;
    return false;
  }

  function getLegalBids(state) {
    const out = [];
    if (state.phase !== 'bidding') return out;
    const total = totalDice(state);
    for (let qty = 1; qty <= total; qty++) {
      for (let face = 1; face <= 6; face++) {
        if (isValidBid(state, qty, face)) out.push({ qty, face });
      }
    }
    return out;
  }

  function minBidForFace(state, face) {
    const total = totalDice(state);
    for (let qty = 1; qty <= total; qty++) {
      if (isValidBid(state, qty, face)) return qty;
    }
    return null;
  }

  function cloneState(s) {
    return {
      rules: Object.assign({}, s.rules),
      matchId: s.matchId,
      roomCode: s.roomCode,
      agreement: s.agreement,
      round: s.round,
      diceCount: [s.diceCount[0], s.diceCount[1]],
      hands: [s.hands[0].slice(), s.hands[1].slice()],
      commits: [s.commits[0], s.commits[1]],
      nonces: [s.nonces[0], s.nonces[1]],
      turn: s.turn,
      starter: s.starter,
      currentBid: s.currentBid ? Object.assign({}, s.currentBid) : null,
      pureActive: s.pureActive,
      phase: s.phase, // 'bidding' | 'round_over' | 'game_over'
      winner: s.winner, // null | 0 | 1
      lastResolution: s.lastResolution ? Object.assign({}, s.lastResolution, {
        hands: s.lastResolution.hands ? [s.lastResolution.hands[0].slice(), s.lastResolution.hands[1].slice()] : undefined
      }) : null,
      log: s.log.map(entry => Object.assign({}, entry))
    };
  }

  function buildRoundCommits(roomCode, matchId, round, hands, nonces) {
    const cryptoMod = typeof LiarsCrypto !== 'undefined' ? LiarsCrypto :
      (typeof require === 'function' ? require('./crypto.js') : null);
    if (!cryptoMod) return { commits: ['', ''], nonces: ['', ''] };
    const c0 = cryptoMod.createCommit(roomCode, matchId, round, 'p0', hands[0], nonces && nonces[0]);
    const c1 = cryptoMod.createCommit(roomCode, matchId, round, 'p1', hands[1], nonces && nonces[1]);
    return { commits: [c0.commit, c1.commit], nonces: [c0.nonce, c1.nonce] };
  }

  function createMatch(options) {
    const opts = options || {};
    const rules = normalizeRules(opts.rules);
    const d0 = Number.isInteger(opts.diceCount0) ? opts.diceCount0 : rules.initialDice;
    const d1 = Number.isInteger(opts.diceCount1) ? opts.diceCount1 : rules.initialDice;
    const rng = opts.rng;
    const h0 = Array.isArray(opts.hand0) ? opts.hand0.slice().sort((a, b) => a - b) : rollDice(d0, rng);
    const h1 = Array.isArray(opts.hand1) ? opts.hand1.slice().sort((a, b) => a - b) : rollDice(d1, rng);
    const starter = opts.starter === 1 ? 1 : 0;
    const matchId = opts.matchId || ('m' + Math.floor((rng ? rng() : Math.random()) * 1e9).toString(36));
    const roomCode = opts.roomCode || 'LOCAL';
    const round = Number.isInteger(opts.round) ? opts.round : 1;
    const cc = buildRoundCommits(roomCode, matchId, round, [h0, h1], opts.nonces);

    return {
      rules,
      matchId,
      roomCode,
      agreement: String(opts.agreement || '').trim().slice(0, 140),
      round,
      diceCount: [h0.length, h1.length],
      hands: [h0, h1],
      commits: cc.commits,
      nonces: cc.nonces,
      turn: opts.turn === 1 ? 1 : (opts.turn === 0 ? 0 : starter),
      starter,
      currentBid: opts.currentBid ? Object.assign({}, opts.currentBid) : null,
      pureActive: Boolean(opts.pureActive),
      phase: (h0.length === 0 || h1.length === 0) ? 'game_over' : 'bidding',
      winner: h0.length === 0 ? 1 : (h1.length === 0 ? 0 : null),
      lastResolution: null,
      log: Array.isArray(opts.log) ? opts.log.map(e => Object.assign({}, e)) : []
    };
  }

  function applyBid(state, qty, face) {
    if (!isValidBid(state, qty, face)) {
      throw new Error('Illegal bid: ' + qty + 'x' + face);
    }
    const next = cloneState(state);
    const actor = next.turn;
    const brokeWild = next.rules.wildOnes && next.rules.pureOnOne !== 'off' && face === 1 && !next.pureActive;
    if (brokeWild) next.pureActive = true;
    next.currentBid = { qty, face, by: actor };
    next.turn = 1 - actor;
    next.log.push({
      ply: next.log.length + 1,
      round: next.round,
      by: actor,
      type: 'bid',
      qty,
      face,
      pureActive: next.pureActive,
      brokeWild
    });
    return next;
  }

  function applyChallenge(state) {
    if (state.phase !== 'bidding' || !state.currentBid) {
      throw new Error('Cannot challenge without an active bid');
    }
    const next = cloneState(state);
    const challenger = next.turn;
    const bidder = next.currentBid.by;
    const { qty, face } = next.currentBid;
    const actual = countAllMatching(next.hands, face, next.rules, next.pureActive);
    const bidSucceeded = actual >= qty;
    const loser = bidSucceeded ? challenger : bidder;
    const winnerOfRound = 1 - loser;

    next.diceCount[loser] = Math.max(0, next.diceCount[loser] - 1);
    const res = {
      type: 'dudo',
      round: next.round,
      challenger,
      bidder,
      bidQty: qty,
      bidFace: face,
      pureActive: next.pureActive,
      actual,
      bidSucceeded,
      loser,
      winnerOfRound,
      delta: [loser === 0 ? -1 : 0, loser === 1 ? -1 : 0],
      hands: [next.hands[0].slice(), next.hands[1].slice()],
      commits: [next.commits[0], next.commits[1]],
      nonces: [next.nonces[0], next.nonces[1]]
    };
    next.lastResolution = res;
    next.log.push({
      ply: next.log.length + 1,
      round: next.round,
      by: challenger,
      type: 'dudo',
      qty,
      face,
      actual,
      loser,
      winnerOfRound,
      pureActive: next.pureActive
    });

    if (next.diceCount[loser] <= 0) {
      next.phase = 'game_over';
      next.winner = winnerOfRound;
    } else {
      next.phase = 'round_over';
    }
    return next;
  }

  function applyExact(state) {
    if (!state.rules.allowExact) throw new Error('Exact rule is disabled');
    if (state.phase !== 'bidding' || !state.currentBid) {
      throw new Error('Cannot call exact without an active bid');
    }
    const next = cloneState(state);
    const caller = next.turn;
    const bidder = next.currentBid.by;
    const { qty, face } = next.currentBid;
    const actual = countAllMatching(next.hands, face, next.rules, next.pureActive);
    const exactHit = actual === qty;

    let loser, winnerOfRound;
    const delta = [0, 0];
    if (exactHit) {
      winnerOfRound = caller;
      loser = bidder;
      if (next.rules.exactReward === 'gain' && next.diceCount[caller] < next.rules.initialDice) {
        next.diceCount[caller] += 1;
        delta[caller] = 1;
      } else {
        next.diceCount[bidder] = Math.max(0, next.diceCount[bidder] - 1);
        delta[bidder] = -1;
      }
    } else {
      loser = caller;
      winnerOfRound = bidder;
      next.diceCount[caller] = Math.max(0, next.diceCount[caller] - 1);
      delta[caller] = -1;
    }

    const res = {
      type: 'exact',
      round: next.round,
      challenger: caller,
      bidder,
      bidQty: qty,
      bidFace: face,
      pureActive: next.pureActive,
      actual,
      exactHit,
      loser,
      winnerOfRound,
      delta,
      hands: [next.hands[0].slice(), next.hands[1].slice()],
      commits: [next.commits[0], next.commits[1]],
      nonces: [next.nonces[0], next.nonces[1]]
    };
    next.lastResolution = res;
    next.log.push({
      ply: next.log.length + 1,
      round: next.round,
      by: caller,
      type: 'exact',
      qty,
      face,
      actual,
      exactHit,
      loser,
      winnerOfRound,
      pureActive: next.pureActive
    });

    if (next.diceCount[0] <= 0) {
      next.phase = 'game_over';
      next.winner = 1;
    } else if (next.diceCount[1] <= 0) {
      next.phase = 'game_over';
      next.winner = 0;
    } else {
      next.phase = 'round_over';
    }
    return next;
  }

  function startNextRound(state, opts) {
    if (state.phase === 'game_over') return cloneState(state);
    const o = opts || {};
    const next = cloneState(state);
    next.round += 1;
    const prevLoser = next.lastResolution ? next.lastResolution.loser : (1 - next.starter);
    next.starter = next.rules.loserStarts ? prevLoser : (1 - next.starter);
    next.turn = next.starter;
    next.currentBid = null;
    next.pureActive = false;
    next.phase = 'bidding';
    next.lastResolution = null;

    const h0 = Array.isArray(o.hand0) ? o.hand0.slice().sort((a, b) => a - b) : rollDice(next.diceCount[0], o.rng);
    const h1 = Array.isArray(o.hand1) ? o.hand1.slice().sort((a, b) => a - b) : rollDice(next.diceCount[1], o.rng);
    if (h0.length !== next.diceCount[0] || h1.length !== next.diceCount[1]) {
      throw new Error('Provided hands do not match diceCount');
    }
    next.hands = [h0, h1];
    const cc = buildRoundCommits(next.roomCode, next.matchId, next.round, next.hands, o.nonces);
    next.commits = cc.commits;
    next.nonces = cc.nonces;
    return next;
  }

  // Compact portable state/record serialization for #ioDialog & share links.
  function encodeState(state, options) {
    const hideHands = options && options.hideHands;
    const payload = {
      v: 1,
      r: {
        i: state.rules.initialDice,
        w: state.rules.wildOnes ? 1 : 0,
        p: state.rules.pureOnOne,
        e: state.rules.allowExact ? 1 : 0,
        er: state.rules.exactReward,
        ls: state.rules.loserStarts ? 1 : 0
      },
      rd: state.round,
      dc: state.diceCount,
      h: hideHands ? [[], []] : state.hands,
      t: state.turn,
      st: state.starter,
      b: state.currentBid,
      pa: state.pureActive ? 1 : 0,
      ph: state.phase,
      wn: state.winner,
      ag: state.agreement || '',
      cm: state.commits,
      lg: state.log.slice(-60)
    };
    return 'LD1:' + JSON.stringify(payload);
  }

  function decodeState(text) {
    if (typeof text !== 'string') throw new Error('Empty input');
    const trimmed = text.trim();
    let jsonStr = trimmed;
    const idx = trimmed.indexOf('LD1:');
    if (idx >= 0) {
      jsonStr = trimmed.slice(idx + 4).trim();
      const nl = jsonStr.indexOf('\n');
      if (nl >= 0) {
        // Support multi-line transcript with LD1:... header line
        const firstLine = jsonStr.slice(0, nl).trim();
        if (firstLine.startsWith('{') && firstLine.endsWith('}')) jsonStr = firstLine;
      }
    }
    let p;
    try {
      p = JSON.parse(jsonStr);
    } catch {
      throw new Error('Invalid JSON');
    }
    if (!p || p.v !== 1 || !Array.isArray(p.dc) || p.dc.length !== 2) {
      throw new Error('Unsupported format');
    }
    const rules = normalizeRules({
      initialDice: p.r?.i,
      wildOnes: Boolean(p.r?.w),
      pureOnOne: p.r?.p,
      allowExact: Boolean(p.r?.e),
      exactReward: p.r?.er,
      loserStarts: p.r?.ls !== 0
    });
    const d0 = Math.max(0, Math.min(6, Number(p.dc[0]) || 0));
    const d1 = Math.max(0, Math.min(6, Number(p.dc[1]) || 0));
    const validHand = (arr, len) => Array.isArray(arr) && arr.length === len && arr.every(x => Number.isInteger(x) && x >= 1 && x <= 6);
    const h0 = validHand(p.h?.[0], d0) ? p.h[0].slice().sort((a, b) => a - b) : rollDice(d0);
    const h1 = validHand(p.h?.[1], d1) ? p.h[1].slice().sort((a, b) => a - b) : rollDice(d1);

    const s = createMatch({
      rules,
      round: Number.isInteger(p.rd) && p.rd >= 1 ? p.rd : 1,
      hand0: h0,
      hand1: h1,
      starter: p.st === 1 ? 1 : 0,
      turn: p.t === 1 ? 1 : 0,
      currentBid: p.b && Number.isInteger(p.b.qty) && Number.isInteger(p.b.face) ? {
        qty: p.b.qty, face: p.b.face, by: p.b.by === 1 ? 1 : 0
      } : null,
      pureActive: Boolean(p.pa),
      agreement: p.ag || '',
      log: Array.isArray(p.lg) ? p.lg : []
    });
    if (['bidding', 'round_over', 'game_over'].includes(p.ph)) s.phase = p.ph;
    if (p.wn === 0 || p.wn === 1) s.winner = p.wn;
    return s;
  }

  return {
    DEFAULT_RULES,
    normalizeRules,
    makeRng,
    rollDice,
    totalDice,
    isWildActive,
    countMatching,
    countAllMatching,
    isValidBid,
    getLegalBids,
    minBidForFace,
    cloneState,
    createMatch,
    applyBid,
    applyChallenge,
    applyExact,
    startNextRound,
    encodeState,
    decodeState
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = LiarsEngine;
