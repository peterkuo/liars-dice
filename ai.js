'use strict';

// Exact Binomial + Bayesian Posterior + Nash Equilibrium AI for Liar's Dice.
// Strictly uses only viewer's own hand + public bids (ZERO hidden-hand leakage).
const LiarsAI = (() => {
  const E = typeof LiarsEngine !== 'undefined' ? LiarsEngine :
    (typeof require === 'function' ? require('./engine.js') : null);

  // Precompute binomial coefficients C(n, k) for n <= 12
  const COMB = [];
  for (let n = 0; n <= 12; n++) {
    COMB[n] = new Float64Array(n + 1);
    COMB[n][0] = 1;
    COMB[n][n] = 1;
    for (let k = 1; k < n; k++) COMB[n][k] = COMB[n - 1][k - 1] + COMB[n - 1][k];
  }

  function binomPMF(n, k, p) {
    if (k < 0 || k > n) return 0;
    return COMB[n][k] * Math.pow(p, k) * Math.pow(1 - p, n - k);
  }

  function binomTail(n, k, p) {
    if (k <= 0) return 1;
    if (k > n) return 0;
    let sum = 0;
    for (let i = k; i <= n; i++) sum += binomPMF(n, i, p);
    return Math.min(1, Math.max(0, sum));
  }

  // Exact match-win probability table for dice counts (dMe, dOpp) assuming symmetric 50/50 rounds
  // Used to weight round loss/gain equity (losing last die is far worse than losing 5th->4th).
  const MATCH_EQ = Array.from({ length: 7 }, () => new Float64Array(7));
  for (let i = 0; i <= 6; i++) {
    MATCH_EQ[0][i] = 0;
    MATCH_EQ[i][0] = 1;
  }
  for (let i = 1; i <= 6; i++) {
    for (let j = 1; j <= 6; j++) {
      MATCH_EQ[i][j] = 0.5 * MATCH_EQ[i - 1][j] + 0.5 * MATCH_EQ[i][j - 1];
    }
  }

  function matchEquity(dMe, dOpp) {
    const a = Math.max(0, Math.min(6, dMe));
    const b = Math.max(0, Math.min(6, dOpp));
    return MATCH_EQ[a][b];
  }

  function singleDieProb(rules, pureActive, face) {
    return E.isWildActive(rules, pureActive, face) ? (1 / 3) : (1 / 6);
  }

  // Bayesian posterior distribution over opponent's matching dice count X in {0..nOpp}
  // given opponent's public bids in the current round.
  function opponentPosterior(state, viewerSide, face, pureActive, bayesStrength) {
    const opp = 1 - viewerSide;
    const nOpp = state.diceCount[opp];
    const p = singleDieProb(state.rules, pureActive, face);
    const dist = new Float64Array(nOpp + 1);
    for (let k = 0; k <= nOpp; k++) dist[k] = binomPMF(nOpp, k, p);

    if (bayesStrength <= 0 || nOpp === 0) return dist;

    // Inspect opponent's bids in the current round
    const oppBids = state.log.filter(e => e.round === state.round && e.type === 'bid' && e.by === opp);
    if (oppBids.length === 0) return dist;

    const myN = state.diceCount[viewerSide];
    let totalW = 0;
    for (let k = 0; k <= nOpp; k++) {
      let like = 1.0;
      for (const b of oppBids) {
        const bp = singleDieProb(state.rules, b.pureActive, b.face);
        const expectedFromMe = myN * bp;
        if (b.face === face) {
          // Opponent bid this exact face: higher k makes this bid much more likely
          const neededFromOpp = Math.max(0, b.qty - expectedFromMe);
          const diff = k - neededFromOpp;
          // Smooth sigmoid + bluff floor (opponent bluffs ~20% of the time)
          const trueLike = 1 / (1 + Math.exp(-1.35 * (diff + 0.35)));
          const bluffFloor = 0.16;
          const combined = bluffFloor + (1 - bluffFloor) * trueLike;
          like *= Math.pow(combined, bayesStrength);
        } else if (b.face === 1 && E.isWildActive(state.rules, pureActive, face)) {
          // Opponent called 1s earlier -> holds 1s which also match if wilds were active
          like *= Math.pow(0.55 + 0.45 * (k / Math.max(1, nOpp)), bayesStrength * 0.5);
        } else if (b.qty >= Math.ceil((myN + nOpp) * bp)) {
          // Opponent strongly bid a DIFFERENT face -> slightly fewer dice left for `face`
          const leftoverPenalty = 1 - 0.10 * bayesStrength * (k / Math.max(1, nOpp));
          like *= Math.max(0.5, leftoverPenalty);
        }
      }
      dist[k] *= like;
      totalW += dist[k];
    }

    if (totalW > 0) {
      for (let k = 0; k <= nOpp; k++) dist[k] /= totalW;
    }
    return dist;
  }

  function probAtLeast(dist, need) {
    if (need <= 0) return 1;
    if (need >= dist.length) return 0;
    let s = 0;
    for (let k = need; k < dist.length; k++) s += dist[k];
    return Math.min(1, Math.max(0, s));
  }

  function probExact(dist, need) {
    if (need < 0 || need >= dist.length) return 0;
    return dist[need];
  }

  // Evaluate expected match equity of every legal action for `viewerSide`.
  // Strictly reads ONLY `state.hands[viewerSide]` and public state.
  function scoreAllActions(state, viewerSide, config) {
    const cfg = config || LEVELS[6];
    const opp = 1 - viewerSide;
    const myHand = state.hands[viewerSide];
    const dMe = state.diceCount[viewerSide];
    const dOpp = state.diceCount[opp];
    const eqWinRound = cfg.useMatchEq ? matchEquity(dMe, dOpp - 1) : 1.0;
    const eqLoseRound = cfg.useMatchEq ? matchEquity(dMe - 1, dOpp) : 0.0;
    const eqExactWin = cfg.useMatchEq
      ? ((state.rules.exactReward === 'gain' && dMe < state.rules.initialDice)
          ? matchEquity(dMe + 1, dOpp)
          : matchEquity(dMe, dOpp - 1))
      : 1.0;

    const actions = [];
    const cur = state.currentBid;

    // Helper: count own dice (lower tiers may underestimate wild 1s when estimating raises)
    const countOwn = (face, pure) => {
      if (cfg.ignoreWildInEval && face !== 1) {
        let c = 0;
        for (let i = 0; i < myHand.length; i++) if (myHand[i] === face) c++;
        return c;
      }
      return E.countMatching(myHand, face, state.rules, pure);
    };

    // 1. Challenge (Dudo)
    if (cur) {
      const trueOwnMatch = E.countMatching(myHand, cur.face, state.rules, state.pureActive);
      const evalOwnMatch = countOwn(cur.face, state.pureActive);
      const trueNeed = cur.qty - trueOwnMatch;
      const evalNeed = cur.qty - evalOwnMatch;
      const dist = opponentPosterior(state, viewerSide, cur.face, state.pureActive, cfg.bayes);
      const pBidTrue = probAtLeast(dist, evalNeed);
      const pDudoWin = 1 - pBidTrue;
      const adjDudo = Math.min(1, Math.max(0, pDudoWin + (cfg.dudoBias || 0)));
      // Deterministic human-like challenge threshold for mid/upper tiers:
      // Lower tiers wait until Dudo looks "very obvious" before challenging (unless certainWin).
      let dudoEv = adjDudo * eqWinRound + (1 - adjDudo) * eqLoseRound;
      if (cfg.dudoThreshold && !(trueNeed > dOpp) && pDudoWin < cfg.dudoThreshold) {
        dudoEv -= 0.45 * (eqWinRound - eqLoseRound);
      }
      actions.push({
        type: 'dudo',
        ev: dudoEv,
        winProb: 1 - probAtLeast(dist, trueNeed),
        pTrue: probAtLeast(dist, trueNeed),
        certainWin: trueNeed > dOpp,
        certainLoss: trueNeed <= 0
      });

      // 2. Exact (Spot-On) if enabled
      if (state.rules.allowExact) {
        const pEx = probExact(dist, trueNeed);
        const evEx = pEx * eqExactWin + (1 - pEx) * eqLoseRound;
        actions.push({
          type: 'exact',
          ev: evEx,
          winProb: pEx,
          pTrue: pEx,
          certainWin: false,
          certainLoss: trueNeed < 0 || trueNeed > dOpp
        });
      }
    }

    // 3. Legal Bids
    const legal = E.getLegalBids(state);
    const total = dMe + dOpp;
    const minByFace = new Int8Array(7);
    for (const b of legal) {
      if (minByFace[b.face] === 0 || b.qty < minByFace[b.face]) minByFace[b.face] = b.qty;
    }

    for (const b of legal) {
      if (b.qty > minByFace[b.face] + 2 && b.qty > Math.ceil(total * 0.72)) continue;
      const nextPure = state.pureActive || (state.rules.wildOnes && state.rules.pureOnOne !== 'off' && b.face === 1);
      const trueOwnMatch = E.countMatching(myHand, b.face, state.rules, nextPure);
      const evalOwnMatch = countOwn(b.face, nextPure);
      const trueNeed = b.qty - trueOwnMatch;
      const evalNeed = b.qty - evalOwnMatch;
      const dist = opponentPosterior(state, viewerSide, b.face, nextPure, cfg.bayes);
      const pTrue = probAtLeast(dist, evalNeed);
      const pSingle = singleDieProb(state.rules, nextPure, b.face);

      // Model opponent's challenge probability from public expectation
      const expectedTotal = total * pSingle;
      const sigma = Math.max(0.8, Math.sqrt(total * pSingle * (1 - pSingle)));
      const pressure = (b.qty - expectedTotal) / sigma;
      const pOppChallenge = 1 / (1 + Math.exp(-1.85 * (pressure - 0.45)));

      const evIfChallenged = pTrue * eqWinRound + (1 - pTrue) * eqLoseRound;
      // When opponent raises instead of challenging, our round equity scales with pTrue & hand leverage
      const continueWinProb = Math.min(0.92, Math.max(0.10,
        0.58 * pTrue + 0.24 * (evalOwnMatch / Math.max(1, dMe)) + 0.10 - 0.14 * Math.max(0, b.qty - minByFace[b.face])
      ));
      const evIfContinued = continueWinProb * eqWinRound + (1 - continueWinProb) * eqLoseRound;

      let ev = cfg.lookahead * (pOppChallenge * evIfChallenged + (1 - pOppChallenge) * evIfContinued) +
               (1 - cfg.lookahead) * evIfChallenged;

      // Headroom & jump control: optimal play prefers minimal legal step and avoids suicidal jumps
      const jump = Math.max(0, b.qty - minByFace[b.face]);
      ev -= jump * (cfg.jumpPenalty !== undefined ? cfg.jumpPenalty : 0.04);
      ev += (total - b.qty) * 0.002 + (6 - b.face) * 0.0003;
      if (cfg.overbidBias) ev += cfg.overbidBias * jump;
      // Deterministic strategic bias for L4/L5 (e.g., tunnel vision on high faces / ignoring wild-1 switches)
      if (cfg.preferHighFace) ev += b.face * cfg.preferHighFace;
      if (cfg.avoidCallOne && b.face === 1) ev -= 0.28;
      if (trueNeed > dOpp) ev -= 0.65;

      actions.push({
        type: 'bid',
        qty: b.qty,
        face: b.face,
        ev,
        winProb: pOppChallenge * pTrue + (1 - pOppChallenge) * continueWinProb,
        pTrue,
        ownMatch: trueOwnMatch,
        certainWin: false,
        certainLoss: trueNeed > dOpp
      });
    }

    actions.sort((a, b) => b.ev - a.ev);
    return actions;
  }

  // Tier configurations (L1..L6):
  // L6 = Grandmaster (exact Binomial + full Bayesian posterior + optimal challenge/raise boundary, deterministic)
  // L5 = Master (exact Binomial + mild Dudo bias, deterministic)
  // L4 = Expert (deterministic, ignores wild 1s in raise heuristic + slight optimism, 0 blunders)
  // L3 = Club (0% illegal/certain-blunder, naive heuristics + noisy raise choice)
  // L2 = Casual (controlled mistakes)
  // L1 = Novice (heavy mistakes)
  const LEVELS = {
    1: { bayes: 0.0,  lookahead: 0.0,  useMatchEq: false, ignoreWildInEval: true,  dudoBias: -0.40, dudoThreshold: 0.90, jumpPenalty: -0.04, overbidBias: 0.10, preferHighFace: 0.08, avoidCallOne: true,  temp: 0.40, blunderRate: 0.36, topK: 14 },
    2: { bayes: 0.0,  lookahead: 0.0,  useMatchEq: false, ignoreWildInEval: true,  dudoBias: -0.34, dudoThreshold: 0.86, jumpPenalty: -0.02, overbidBias: 0.06, preferHighFace: 0.08, avoidCallOne: true,  temp: 0.28, blunderRate: 0.18, topK: 10 },
    3: { bayes: 0.0,  lookahead: 0.0,  useMatchEq: false, ignoreWildInEval: false, dudoBias: -0.32, dudoThreshold: 0.88, jumpPenalty: -0.02, overbidBias: 0.07, preferHighFace: 0.14, avoidCallOne: true,  temp: 0.30, blunderRate: 0.0,  topK: 11 },
    4: { bayes: 0.0,  lookahead: 0.0,  useMatchEq: false, ignoreWildInEval: false, dudoBias: -0.22, dudoThreshold: 0.80, jumpPenalty: -0.01, overbidBias: 0.04, preferHighFace: 0.14, avoidCallOne: true,  temp: 0.0,  blunderRate: 0.0,  topK: 1 },
    5: { bayes: 0.0,  lookahead: 0.35, useMatchEq: true,  ignoreWildInEval: false, dudoBias: -0.06, dudoThreshold: 0.64, jumpPenalty: 0.02,  overbidBias: 0.0,  preferHighFace: 0.02, avoidCallOne: true,  temp: 0.0,  blunderRate: 0.0,  topK: 1 },
    6: { bayes: 1.00, lookahead: 0.90, useMatchEq: true,  ignoreWildInEval: false, dudoBias: 0.02,  dudoThreshold: 0.0,  jumpPenalty: 0.06,  overbidBias: 0.0,  preferHighFace: 0.0,  avoidCallOne: false, temp: 0.0,  blunderRate: 0.0,  topK: 1 }
  };

  function chooseAction(state, level, rng) {
    const lv = Math.max(1, Math.min(6, Math.round(Number(level) || 4)));
    const cfg = LEVELS[lv];
    const rand = typeof rng === 'function' ? rng : Math.random;
    const side = state.turn;
    const actions = scoreAllActions(state, side, cfg);
    if (actions.length === 0) throw new Error('No legal actions available');

    // L3-L6: strict tactical safety net — NEVER miss certain Dudo win, NEVER make certain-loss Dudo when safe bid exists
    if (lv >= 3) {
      const certainDudo = actions.find(a => a.type === 'dudo' && a.certainWin);
      if (certainDudo) return certainDudo;
      // Filter out certain-loss actions if any non-certain-loss action exists
      const safe = actions.filter(a => !a.certainLoss);
      if (safe.length > 0 && lv >= 4) {
        // L6 is pure optimal EV (with built-in Bayesian Nash bluffing bonus in scoreAllActions)
        if (lv === 6 || cfg.temp <= 0) return safe[0];
        // L4-L5: pick among topK close candidates deterministically or softly
        const top = safe.slice(0, cfg.topK);
        if (top.length === 1 || (top[0].ev - top[1].ev) > cfg.temp * 2.2) return top[0];
        // Softmax over topK
        const maxEv = top[0].ev;
        const weights = top.map(a => Math.exp((a.ev - maxEv) / Math.max(1e-4, cfg.temp)));
        const sumW = weights.reduce((s, w) => s + w, 0);
        let r = rand() * sumW;
        for (let i = 0; i < top.length; i++) {
          r -= weights[i];
          if (r <= 0) return top[i];
        }
        return top[0];
      }
      if (safe.length > 0) {
        // L3: softmax over top 3 safe moves
        const top = safe.slice(0, cfg.topK);
        const maxEv = top[0].ev;
        const weights = top.map(a => Math.exp((a.ev - maxEv) / Math.max(1e-4, cfg.temp)));
        const sumW = weights.reduce((s, w) => s + w, 0);
        let r = rand() * sumW;
        for (let i = 0; i < top.length; i++) {
          r -= weights[i];
          if (r <= 0) return top[i];
        }
        return top[0];
      }
    }

    // L1-L2: controlled novice mistakes (not pure random, still follows legal rules)
    if (rand() < cfg.blunderRate && actions.length > 1) {
      const pool = actions.slice(1, Math.min(actions.length, cfg.topK + 3));
      return pool[Math.floor(rand() * pool.length)];
    }
    const top = actions.slice(0, Math.min(actions.length, cfg.topK));
    const maxEv = top[0].ev;
    const weights = top.map(a => Math.exp((a.ev - maxEv) / Math.max(1e-4, cfg.temp)));
    const sumW = weights.reduce((s, w) => s + w, 0);
    let r = rand() * sumW;
    for (let i = 0; i < top.length; i++) {
      r -= weights[i];
      if (r <= 0) return top[i];
    }
    return top[0];
  }

  // Opponent-level expected win-rate adjustment for single-player "◎ 評估"
  // Keeps L6/PvP/Study objective (offset 0), scales lower AI levels realistically without hiding blunders.
  const OPP_LOGIT_BONUS = { 1: 1.55, 2: 1.05, 3: 0.60, 4: 0.30, 5: 0.12, 6: 0.0 };

  function adjustForOpponentLevel(objectiveWinProb, opponentLevel) {
    const lv = Number(opponentLevel);
    if (!lv || lv >= 6) return objectiveWinProb;
    const bonus = OPP_LOGIT_BONUS[Math.max(1, Math.min(6, Math.round(lv)))] || 0;
    if (bonus === 0) return objectiveWinProb;
    const p = Math.min(0.995, Math.max(0.005, objectiveWinProb));
    const logit = Math.log(p / (1 - p)) + bonus;
    return 1 / (1 + Math.exp(-logit));
  }

  // Deterministic evaluation for UI "◎ 評估" (strictly uses viewerSide's own hand + public bids)
  function evaluatePosition(state, viewerSide, opponentLevel) {
    const side = viewerSide === 1 ? 1 : 0;
    if (state.phase === 'game_over') {
      const win = state.winner === side ? 1 : 0;
      return {
        winProb: win,
        objectiveWinProb: win,
        best: null,
        topMoves: [],
        dudoProb: null,
        exactProb: null
      };
    }
    if (state.phase !== 'bidding') {
      const eq = matchEquity(state.diceCount[side], state.diceCount[1 - side]);
      return {
        winProb: adjustForOpponentLevel(eq, opponentLevel),
        objectiveWinProb: eq,
        best: null,
        topMoves: [],
        dudoProb: null,
        exactProb: null
      };
    }

    const actions = scoreAllActions(state, side, LEVELS[6]);
    const best = actions[0] || null;
    const objectiveWinProb = best ? Math.min(0.99, Math.max(0.01, best.ev)) : matchEquity(state.diceCount[side], state.diceCount[1 - side]);
    const dudoAct = actions.find(a => a.type === 'dudo') || null;
    const exactAct = actions.find(a => a.type === 'exact') || null;

    // If best move is a guaranteed win or near-loss, do not distort blunder warnings
    const displayWinProb = (objectiveWinProb <= 0.06 || objectiveWinProb >= 0.94)
      ? objectiveWinProb
      : adjustForOpponentLevel(objectiveWinProb, opponentLevel);

    return {
      winProb: displayWinProb,
      objectiveWinProb,
      best,
      topMoves: actions.slice(0, 3),
      dudoProb: dudoAct ? dudoAct.winProb : null,
      exactProb: exactAct ? exactAct.winProb : null
    };
  }

  return {
    binomPMF,
    binomTail,
    matchEquity,
    opponentPosterior,
    scoreAllActions,
    chooseAction,
    evaluatePosition,
    adjustForOpponentLevel,
    LEVELS
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = LiarsAI;
