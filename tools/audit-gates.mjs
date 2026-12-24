import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const LiarsCrypto = require('../crypto.js');
const LiarsEngine = require('../engine.js');
const LiarsAI = require('../ai.js');
const LiarsClassics = require('../classics.js');
const LiarsP2P = require('../p2p.js');

const report = [];
function pass(gate, detail) {
  console.log(`✔ [${gate}] ${detail}`);
  report.push({ gate, status: 'PASS', detail });
}

// =========================================================================
// GATE 1: Independent Reference Model Differential Testing (3,000+ rounds)
// =========================================================================
function refIsWild(rules, pureActive, face) {
  if (!rules.wildOnes) return false;
  if (face === 1) return false;
  if (rules.pureOnOne !== 'off' && pureActive) return false;
  return true;
}

function refCount(h0, h1, face, rules, pureActive) {
  const wild = refIsWild(rules, pureActive, face);
  let c = 0;
  for (const d of [...h0, ...h1]) {
    if (d === face || (wild && d === 1)) c++;
  }
  return c;
}

function refValidBid(cur, qty, face, total, rules, pureActive) {
  if (!Number.isInteger(qty) || !Number.isInteger(face)) return false;
  if (qty < 1 || qty > total || face < 1 || face > 6) return false;
  if (!cur) return true;
  if (rules.wildOnes && (rules.pureOnOne === 'dudo' || rules.pureOnOne === 'off')) {
    if (rules.pureOnOne === 'dudo' && !pureActive && cur.face !== 1 && face === 1) {
      return qty >= Math.ceil(cur.qty / 2);
    }
    if (rules.pureOnOne === 'off' && cur.face !== 1 && face === 1) {
      return qty >= Math.ceil(cur.qty / 2);
    }
    if (cur.face === 1 && face !== 1) return qty >= cur.qty * 2 + 1;
    if (cur.face === 1 && face === 1) return qty > cur.qty;
  }
  return qty > cur.qty || (qty === cur.qty && face > cur.face);
}

function runGate1(engineMod = LiarsEngine) {
  const ruleSets = [
    { initialDice: 5, wildOnes: true, pureOnOne: 'dudo', allowExact: false },
    { initialDice: 5, wildOnes: true, pureOnOne: 'same', allowExact: false },
    { initialDice: 5, wildOnes: false, pureOnOne: 'off', allowExact: false },
    { initialDice: 5, wildOnes: true, pureOnOne: 'dudo', allowExact: true, exactReward: 'gain' },
    { initialDice: 4, wildOnes: true, pureOnOne: 'off', allowExact: true, exactReward: 'deduct' }
  ];
  const rng = engineMod.makeRng(20261225);
  let totalRounds = 0;
  let totalBidsChecked = 0;

  for (const rset of ruleSets) {
    for (let m = 0; m < 120; m++) {
      let s = engineMod.createMatch({ rules: rset, rng });
      let refPureActive = false;
      let guard = 0;
      while (s.phase !== 'game_over' && guard < 40) {
        guard++;
        assert.equal(s.pureActive, refPureActive, 'pureActive state diverged from reference model');
        // Check every (qty, face) validity against reference
        const total = s.diceCount[0] + s.diceCount[1];
        for (let q = 1; q <= total; q++) {
          for (let f = 1; f <= 6; f++) {
            const actualValid = engineMod.isValidBid(s, q, f);
            const expectedValid = refValidBid(s.currentBid, q, f, total, s.rules, refPureActive);
            assert.equal(actualValid, expectedValid, `Bid validity mismatch ${q}x${f}`);
            totalBidsChecked++;
          }
        }
        const legal = engineMod.getLegalBids(s);
        const doShowdown = s.currentBid && (legal.length === 0 || rng() < 0.32);
        if (doShowdown) {
          const doExact = s.rules.allowExact && rng() < 0.45;
          const prevD0 = s.diceCount[0], prevD1 = s.diceCount[1];
          const refActual = refCount(s.hands[0], s.hands[1], s.currentBid.face, s.rules, refPureActive);
          const actor = s.turn;
          const bidder = s.currentBid.by;
          if (doExact) {
            s = engineMod.applyExact(s);
            assert.equal(s.lastResolution.actual, refActual);
            const hit = refActual === s.lastResolution.bidQty;
            assert.equal(s.lastResolution.exactHit, hit);
            if (hit) {
              if (s.rules.exactReward === 'gain' && (actor === 0 ? prevD0 : prevD1) < s.rules.initialDice) {
                assert.equal(s.diceCount[actor], (actor === 0 ? prevD0 : prevD1) + 1);
              } else {
                assert.equal(s.diceCount[bidder], (bidder === 0 ? prevD0 : prevD1) - 1);
              }
            } else {
              assert.equal(s.diceCount[actor], (actor === 0 ? prevD0 : prevD1) - 1);
            }
          } else {
            s = engineMod.applyChallenge(s);
            assert.equal(s.lastResolution.actual, refActual);
            const bidOk = refActual >= s.lastResolution.bidQty;
            const expLoser = bidOk ? actor : bidder;
            assert.equal(s.lastResolution.loser, expLoser);
            assert.equal(s.diceCount[expLoser], (expLoser === 0 ? prevD0 : prevD1) - 1);
          }
          totalRounds++;
          if (s.diceCount[0] === 0) {
            assert.equal(s.phase, 'game_over');
            assert.equal(s.winner, 1);
          } else if (s.diceCount[1] === 0) {
            assert.equal(s.phase, 'game_over');
            assert.equal(s.winner, 0);
          } else {
            assert.equal(s.phase, 'round_over');
            s = engineMod.startNextRound(s, { rng });
            refPureActive = false;
          }
        } else {
          const pick = legal[Math.floor(rng() * legal.length)];
          if (s.rules.wildOnes && s.rules.pureOnOne !== 'off' && pick.face === 1) refPureActive = true;
          s = engineMod.applyBid(s, pick.qty, pick.face);
        }
      }
    }
  }
  assert.ok(totalRounds >= 3000, `Expected >=3000 rounds, got ${totalRounds}`);
  return { totalRounds, totalBidsChecked };
}

const g1 = runGate1();
pass('Gate 1: Differential Reference Model', `${g1.totalRounds} rounds & ${g1.totalBidsChecked} bid checks matched 100% across 5 rulesets`);

// =========================================================================
// GATE 2: Property-Based Invariants, Symmetry & Zero-Leakage
// =========================================================================
function runGate2() {
  const rng = LiarsEngine.makeRng(998877);
  for (let i = 0; i < 200; i++) {
    const s0 = LiarsEngine.createMatch({ rng, agreement: 'Loser buys tea' });
    // Encode / Decode round-trip
    const encoded = LiarsEngine.encodeState(s0);
    const decoded = LiarsEngine.decodeState(encoded);
    assert.deepEqual(decoded.hands, s0.hands);
    assert.deepEqual(decoded.diceCount, s0.diceCount);
    assert.equal(decoded.agreement, 'Loser buys tea');

    // Player 0 / Player 1 symmetry
    const swapped = LiarsEngine.createMatch({
      rules: s0.rules,
      hand0: s0.hands[1],
      hand1: s0.hands[0],
      starter: 1 - s0.starter
    });
    const ev0 = LiarsAI.evaluatePosition(s0, s0.turn, 6);
    const ev1 = LiarsAI.evaluatePosition(swapped, swapped.turn, 6);
    assert.ok(Math.abs(ev0.objectiveWinProb - ev1.objectiveWinProb) < 1e-9, 'Symmetry mismatch');

    // Zero hidden-hand leakage: changing opponent's hand MUST NOT change viewer's evaluation or action scores
    const sLeakTest = LiarsEngine.cloneState(s0);
    sLeakTest.hands[1] = [6, 6, 6, 6, 6];
    const sLeakTest2 = LiarsEngine.cloneState(s0);
    sLeakTest2.hands[1] = [1, 1, 1, 1, 1];
    const a1 = LiarsAI.evaluatePosition(sLeakTest, 0, 6);
    const a2 = LiarsAI.evaluatePosition(sLeakTest2, 0, 6);
    assert.equal(a1.objectiveWinProb, a2.objectiveWinProb, 'AI leaked opponent hidden dice!');
    assert.deepEqual(a1.best, a2.best, 'AI best move leaked opponent hidden dice!');
  }

  // Game-over lock
  const endS = LiarsEngine.createMatch({ hand0: [2], hand1: [5], starter: 0 });
  const bS = LiarsEngine.applyBid(endS, 2, 2);
  const done = LiarsEngine.applyChallenge(bS);
  assert.equal(done.phase, 'game_over');
  assert.equal(LiarsEngine.getLegalBids(done).length, 0);
  assert.throws(() => LiarsEngine.applyBid(done, 1, 1));
  assert.throws(() => LiarsEngine.applyChallenge(done));
}

runGate2();
pass('Gate 2: Invariants, Symmetry & Zero-Leakage', '200 round-trips, P0/P1 symmetry, zero hidden-hand leakage & game-over lock verified');

// =========================================================================
// GATE 3: Probability Boundary, SHA-256 NIST Vectors & Tactical Regression
// =========================================================================
function runGate3(aiMod = LiarsAI, cryptoMod = LiarsCrypto) {
  // NIST FIPS 180-4 SHA-256 vectors verified against Node's native crypto
  const vectors = ['', 'abc', 'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '防作弊吹牛骰|SHA256|🎲'];
  for (const v of vectors) {
    const expected = crypto.createHash('sha256').update(v, 'utf8').digest('hex');
    assert.equal(cryptoMod.sha256(v), expected, 'SHA-256 mismatch on vector: ' + v);
  }

  // Exact binomial check: P(X >= 2 | n=5, p=1/3) = 1 - (2/3)^5 - 5*(1/3)*(2/3)^4 = 131/243
  assert.ok(Math.abs(aiMod.binomTail(5, 2, 1 / 3) - (131 / 243)) < 1e-12);

  // Tactical 1: 0% impossible bid MUST be challenged by L3..L6
  const sImp = LiarsEngine.applyBid(
    LiarsEngine.createMatch({ hand0: [3], hand1: [5], starter: 1 }), 2, 5
  );
  for (let lv = 3; lv <= 6; lv++) {
    const act = aiMod.chooseAction(sImp, lv, LiarsEngine.makeRng(lv));
    assert.equal(act.type, 'dudo', `L${lv} missed guaranteed 0% impossible Dudo!`);
  }

  // Tactical 2: 100% certain-true bid MUST NOT be challenged by L3..L6
  const sCert = LiarsEngine.applyBid(
    LiarsEngine.createMatch({ hand0: [1, 4], hand1: [3, 6], starter: 1 }), 2, 4
  );
  for (let lv = 3; lv <= 6; lv++) {
    const act = aiMod.chooseAction(sCert, lv, LiarsEngine.makeRng(lv));
    assert.notEqual(act.type, 'dudo', `L${lv} challenged a guaranteed true bid!`);
  }

  // Tactical 3: High-probability non-certain Dudo (pure mode 5v5, 0 threes in hand, opp bids 4x3 -> P(true)=0.33%)
  const sProbDudo = LiarsEngine.applyBid(
    LiarsEngine.createMatch({ rules: { wildOnes: false }, hand0: [2, 2, 4, 5, 6], hand1: [3, 3, 5, 5, 6], starter: 1 }), 4, 3
  );
  const evalProb = aiMod.evaluatePosition(sProbDudo, 0, 6);
  assert.ok(evalProb.dudoProb > 0.95, `Expected dudoProb > 0.95, got ${evalProb.dudoProb}`);
  assert.equal(aiMod.chooseAction(sProbDudo, 6).type, 'dudo', 'L6 must challenge 0.33% overbid!');

  // Opponent-level expected win rate monotonicity
  const sMid = LiarsEngine.createMatch({ hand0: [1, 2, 4, 5, 6], hand1: [2, 3, 4, 5, 6], starter: 0 });
  const w1 = aiMod.evaluatePosition(sMid, 0, 1).winProb;
  const w3 = aiMod.evaluatePosition(sMid, 0, 3).winProb;
  const w6 = aiMod.evaluatePosition(sMid, 0, 6).winProb;
  assert.ok(w1 > w3 && w3 > w6, `Expected monotonic opponentLevel winProb: L1=${w1} > L3=${w3} > L6=${w6}`);

  // All 8 Classics puzzles replay cleanly
  assert.ok(LiarsClassics.PUZZLES.length >= 8);
  for (const p of LiarsClassics.PUZZLES) {
    let ps = LiarsEngine.createMatch({ rules: p.rules, hand0: p.hand0, hand1: p.hand1, starter: p.starter });
    for (const m of p.moves) {
      if (m.type === 'bid') ps = LiarsEngine.applyBid(ps, m.qty, m.face);
      else if (m.type === 'dudo') ps = LiarsEngine.applyChallenge(ps);
      else if (m.type === 'exact') ps = LiarsEngine.applyExact(ps);
    }
  }
}

runGate3();
pass('Gate 3: Probability, NIST SHA-256 & Tactical Regression', '4 NIST SHA-256 vectors, exact binomials, L3-L6 tactical locks, opponentLevel & 8 puzzles passed');

// =========================================================================
// GATE 5: P2P Fault Injection & Anti-Cheat Adversarial Testing
// =========================================================================
function runGate5(p2pMod = LiarsP2P, cryptoMod = LiarsCrypto) {
  const host = p2pMod.createProtocol({ roomCode: 'K7P2', matchId: 'm-test-1', role: 'host' });
  const guest = p2pMod.createProtocol({ roomCode: 'K7P2', matchId: 'm-test-1', role: 'guest' });
  let s = LiarsEngine.createMatch({ roomCode: 'K7P2', matchId: 'm-test-1', hand0: [1, 2, 4, 5, 6], hand1: [2, 3, 3, 5, 6], starter: 0 });

  const hc = host.resetRound(1, s.hands[0], 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  const gc = guest.resetRound(1, s.hands[1], 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');

  // Fault 1: Bid before commit locked -> MUST REJECT
  const earlyBid = { type: 'bid', roomCode: 'K7P2', matchId: 'm-test-1', round: 1, seq: 1, from: 1, qty: 2, face: 3 };
  assert.equal(host.receive(earlyBid, s).error, 'commit-not-locked');

  // Normal commit exchange
  assert.equal(host.receive(gc, s).ok, true);
  assert.equal(guest.receive(hc, s).ok, true);
  assert.equal(host.roundState.commitsReady, true);

  // Fault 2: Duplicate packet -> MUST REJECT
  assert.equal(host.receive(gc, s).error, 'duplicate-or-old-seq');

  // Fault 3: Out-of-order seq -> MUST REJECT
  const ooo = { type: 'bid', roomCode: 'K7P2', matchId: 'm-test-1', round: 1, seq: 9, from: 1, qty: 2, face: 3 };
  assert.equal(host.receive(ooo, s).error, 'out-of-order-seq');

  // Fault 4: Stale match replay -> MUST REJECT
  const stale = { type: 'bid', roomCode: 'K7P2', matchId: 'm-OLD', round: 1, seq: 2, from: 1, qty: 2, face: 3 };
  assert.equal(host.receive(stale, s).error, 'stale-match-replay');

  // Fault 5: Wrong sender -> MUST REJECT
  const wrongFrom = { type: 'bid', roomCode: 'K7P2', matchId: 'm-test-1', round: 1, seq: 2, from: 0, qty: 2, face: 3 };
  assert.equal(host.receive(wrongFrom, s).error, 'wrong-sender');

  // Zero-leakage spectator snapshot during bidding
  const snap = p2pMod.buildSpectatorSnapshot(s, { verified: true, spectatorCount: 3 });
  assert.equal(snap.revealedHands, null);
  const snapJson = JSON.stringify(snap);
  assert.ok(!snapJson.includes('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), 'Spectator snapshot leaked nonce!');
  assert.ok(!snapJson.includes('"hands"'), 'Spectator snapshot leaked hands!');

  // Normal bid flow
  const b1 = host.makeActionPacket({ type: 'bid', qty: 3, face: 4 }, 1);
  assert.equal(guest.receive(b1, s).ok, true);
  s = LiarsEngine.applyBid(s, 3, 4);

  // Fault 6: Illegal bid -> MUST REJECT
  const badBid = { type: 'bid', roomCode: 'K7P2', matchId: 'm-test-1', round: 1, seq: 2, from: 1, qty: 2, face: 4 };
  assert.equal(host.receive(badBid, s).error, 'illegal-bid');

  // Mutual-consent Undo packet accepted
  const undoReq = guest.makeActionPacket({ type: 'undo_req' }, 1);
  assert.equal(host.receive(undoReq, s).event, 'undo_req');

  // Adversarial Cheat Test A: Opponent tampers with 1 die on Reveal -> MUST DETECT CHEAT
  const tamperedReveal = guest.makeRevealPacket(1);
  tamperedReveal.dice = [1, 1, 1, 1, 1]; // forged!
  const cheatRes = host.receive(tamperedReveal, s);
  assert.equal(cheatRes.ok, false);
  assert.equal(cheatRes.cheat, true);
  assert.equal(cheatRes.reason, 'hash-mismatch');

  // Adversarial Cheat Test B: Dice count mismatch on Reveal
  const checkCount = cryptoMod.verifyCommit(
    gc.commit, 'K7P2', 'm-test-1', 1, 'p1', [2, 3, 3, 5], 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 5
  );
  assert.equal(checkCount.ok, false);
  assert.equal(checkCount.reason, 'dice-count-mismatch');

  // Honest reveal succeeds
  const hostRev = host.makeRevealPacket(1);
  const okRev = guest.receive(hostRev, s);
  assert.equal(okRev.ok, true);
  assert.equal(okRev.event, 'reveal_verified');
}

runGate5();
pass('Gate 5: P2P Fault Injection & Anti-Cheat', 'Replay, out-of-order, early bid, illegal bid, forged dice reveal & spectator zero-leakage all verified');

// =========================================================================
// GATE 4: Isolated Targeted Mutation Testing (12 P0/P1 Mutants -> 100% KILLED)
// =========================================================================
const srcCrypto = readFileSync(new URL('../crypto.js', import.meta.url), 'utf8');
const srcEngine = readFileSync(new URL('../engine.js', import.meta.url), 'utf8');
const srcAI = readFileSync(new URL('../ai.js', import.meta.url), 'utf8');
const srcP2P = readFileSync(new URL('../p2p.js', import.meta.url), 'utf8');

function loadIsolated({ cryptoSrc = srcCrypto, engineSrc = srcEngine, aiSrc = srcAI, p2pSrc = srcP2P }) {
  const ctx = { console, Math, Number, Array, Object, Set, Map, JSON, String, Boolean, Error, Uint8Array, Uint32Array, Int8Array, Float64Array, DataView, TextEncoder };
  const c = runInNewContext(cryptoSrc + '\nLiarsCrypto;', ctx);
  ctx.LiarsCrypto = c;
  const e = runInNewContext(engineSrc + '\nLiarsEngine;', ctx);
  ctx.LiarsEngine = e;
  const a = runInNewContext(aiSrc + '\nLiarsAI;', ctx);
  ctx.LiarsAI = a;
  const p = runInNewContext(p2pSrc + '\nLiarsP2P;', ctx);
  return { LiarsCrypto: c, LiarsEngine: e, LiarsAI: a, LiarsP2P: p };
}

const MUTANTS = [
  { id: 'M01', file: 'engine', desc: 'Disable wild 1s counting', find: 'if (dice[i] === face || (wild && dice[i] === 1)) n++;', replace: 'if (dice[i] === face) n++;', test: m => runGate1(m.LiarsEngine) },
  { id: 'M02', file: 'engine', desc: 'Skip pureActive on calling 1', find: 'if (brokeWild) next.pureActive = true;', replace: 'if (false) next.pureActive = true;', test: m => runGate1(m.LiarsEngine) },
  { id: 'M03', file: 'engine', desc: 'Break Dudo half-qty rule for 1s', find: 'return qty >= Math.ceil(cur.qty / 2);', replace: 'return qty >= cur.qty;', test: m => runGate1(m.LiarsEngine) },
  { id: 'M04', file: 'engine', desc: 'Break Dudo 2q+1 return rule', find: 'return qty >= cur.qty * 2 + 1;', replace: 'return qty >= cur.qty + 1;', test: m => runGate1(m.LiarsEngine) },
  { id: 'M05', file: 'engine', desc: 'Off-by-one Dudo actual >= qty', find: 'const bidSucceeded = actual >= qty;', replace: 'const bidSucceeded = actual > qty;', test: m => runGate1(m.LiarsEngine) },
  { id: 'M06', file: 'engine', desc: 'Break Exact equality check', find: 'const exactHit = actual === qty;', replace: 'const exactHit = actual >= qty;', test: m => runGate1(m.LiarsEngine) },
  { id: 'M07', file: 'engine', desc: 'Break zero-dice game_over check', find: 'if (next.diceCount[loser] <= 0) {', replace: 'if (next.diceCount[loser] < 0) {', test: m => runGate1(m.LiarsEngine) },
  { id: 'M08', file: 'crypto', desc: 'Bypass SHA-256 hash mismatch check', find: 'if (actual !== expectedCommit) return { ok: false, reason: \'hash-mismatch\', actual };', replace: 'if (false) return { ok: false, reason: \'hash-mismatch\', actual };', test: m => runGate5(m.LiarsP2P, m.LiarsCrypto) },
  { id: 'M09', file: 'crypto', desc: 'Bypass dice count check in verifyCommit', find: 'if (Number.isInteger(expectedCount) && dice.length !== expectedCount) {', replace: 'if (false) {', test: m => runGate5(m.LiarsP2P, m.LiarsCrypto) },
  { id: 'M10', file: 'p2p', desc: 'Leak hidden hands into spectator snapshot', find: 'revealedHands: revealed && state.lastResolution ? [', replace: 'hands: state.hands, revealedHands: revealed && state.lastResolution ? [', test: m => runGate5(m.LiarsP2P, m.LiarsCrypto) },
  { id: 'M11', file: 'p2p', desc: 'Disable P2P duplicate/replay protection', find: 'if (seenPacketKeys.has(key) || pkt.seq < expectedInSeq) {', replace: 'if (false) {', test: m => runGate5(m.LiarsP2P, m.LiarsCrypto) },
  { id: 'M12', file: 'ai', desc: 'Invert Dudo win probability in AI EV', find: 'const pDudoWin = 1 - pBidTrue;', replace: 'const pDudoWin = pBidTrue;', test: m => runGate3(m.LiarsAI, m.LiarsCrypto) }
];

let killed = 0;
for (const mut of MUTANTS) {
  const opts = {};
  if (mut.file === 'engine') {
    assert.ok(srcEngine.includes(mut.find), 'Mutant target missing: ' + mut.id);
    opts.engineSrc = srcEngine.replace(mut.find, mut.replace);
  } else if (mut.file === 'crypto') {
    assert.ok(srcCrypto.includes(mut.find), 'Mutant target missing: ' + mut.id);
    opts.cryptoSrc = srcCrypto.replace(mut.find, mut.replace);
  } else if (mut.file === 'p2p') {
    assert.ok(srcP2P.includes(mut.find), 'Mutant target missing: ' + mut.id);
    opts.p2pSrc = srcP2P.replace(mut.find, mut.replace);
  } else if (mut.file === 'ai') {
    assert.ok(srcAI.includes(mut.find), 'Mutant target missing: ' + mut.id);
    opts.aiSrc = srcAI.replace(mut.find, mut.replace);
  }
  const iso = loadIsolated(opts);
  let survived = false;
  try {
    mut.test(iso);
    survived = true;
  } catch {
    killed++;
  }
  assert.equal(survived, false, `Mutant ${mut.id} (${mut.desc}) SURVIVED!`);
}
pass('Gate 4: Isolated Mutation Testing', `${killed}/${MUTANTS.length} (100%) P0/P1 mutants KILLED`);
console.log('\nALL HEADLESS QUALITY GATES PASSED!');
