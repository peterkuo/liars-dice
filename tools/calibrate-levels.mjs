import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const LiarsEngine = require('../engine.js');
const LiarsAI = require('../ai.js');

const MATCHES_PER_PAIR = 520; // >= 500 matches per adjacent pair (both seats balanced)

function playMatch(lvA, lvB, seed) {
  const rng = LiarsEngine.makeRng(seed);
  let s = LiarsEngine.createMatch({ rng, starter: seed % 2 });
  let illegalCount = 0;
  const latencies = { [lvA]: [], [lvB]: [] };
  let guard = 0;

  while (s.phase !== 'game_over' && guard < 120) {
    guard++;
    if (s.phase === 'round_over') {
      s = LiarsEngine.startNextRound(s, { rng });
      continue;
    }
    const lv = s.turn === 0 ? lvA : lvB;
    const t0 = performance.now();
    const act = LiarsAI.chooseAction(s, lv, rng);
    const dt = performance.now() - t0;
    latencies[lv].push(dt);

    if (act.type === 'bid') {
      if (!LiarsEngine.isValidBid(s, act.qty, act.face)) {
        illegalCount++;
        throw new Error(`Illegal bid by L${lv}: ${act.qty}x${act.face}`);
      }
      s = LiarsEngine.applyBid(s, act.qty, act.face);
    } else if (act.type === 'dudo') {
      s = LiarsEngine.applyChallenge(s);
    } else if (act.type === 'exact') {
      s = LiarsEngine.applyExact(s);
    }
  }
  return { winner: s.winner, illegalCount, latencies };
}

function p95(arr) {
  if (!arr.length) return 0;
  const sorted = arr.slice().sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
}

console.log(`Calibrating Liar's Dice L1–L6 (${MATCHES_PER_PAIR} matches per adjacent pair)...`);
const pairResults = [];
const allLatencies = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
let totalIllegalL3to6 = 0;

for (let hi = 2; hi <= 6; hi++) {
  const lo = hi - 1;
  let hiWins = 0;
  for (let i = 0; i < MATCHES_PER_PAIR; i++) {
    const swap = i % 2 === 1;
    const lv0 = swap ? lo : hi;
    const lv1 = swap ? hi : lo;
    const res = playMatch(lv0, lv1, 100000 + hi * 10000 + i);
    const hiWon = swap ? (res.winner === 1) : (res.winner === 0);
    if (hiWon) hiWins++;
    if (hi >= 3) totalIllegalL3to6 += res.illegalCount;
    allLatencies[lv0].push(...res.latencies[lv0]);
    allLatencies[lv1].push(...res.latencies[lv1]);
  }
  const winRate = hiWins / MATCHES_PER_PAIR;
  pairResults.push({ pair: `L${hi} vs L${lo}`, winRate, hiWins, total: MATCHES_PER_PAIR });
  console.log(`  L${hi} vs L${lo}: ${(winRate * 100).toFixed(1)}% (${hiWins}/${MATCHES_PER_PAIR})`);
}

// Check L6 determinism on 5 repeated evaluations of the same position
const detState = LiarsEngine.applyBid(
  LiarsEngine.createMatch({ hand0: [1, 2, 4, 4, 6], hand1: [2, 3, 5, 5, 6], starter: 1 }), 3, 5
);
const baseEval = JSON.stringify(LiarsAI.evaluatePosition(detState, 0, 6));
const baseAct = JSON.stringify(LiarsAI.chooseAction(detState, 6));
for (let k = 0; k < 5; k++) {
  assert.equal(JSON.stringify(LiarsAI.evaluatePosition(detState, 0, 6)), baseEval, 'Eval not deterministic!');
  assert.equal(JSON.stringify(LiarsAI.chooseAction(detState, 6)), baseAct, 'L6 action not deterministic!');
}

console.log('\nLatency P95:');
for (let lv = 1; lv <= 6; lv++) {
  const v = p95(allLatencies[lv]);
  const limit = lv === 6 ? 1000 : 400;
  console.log(`  L${lv}: ${v.toFixed(2)} ms (limit <= ${limit} ms)`);
  assert.ok(v <= limit, `L${lv} P95 latency exceeded: ${v} ms`);
}

assert.equal(totalIllegalL3to6, 0, 'L3-L6 produced illegal bids!');

let allInRange = true;
for (const r of pairResults) {
  if (r.winRate < 0.65 || r.winRate > 0.92) {
    console.warn(`⚠ Out of target [65%..92%]: ${r.pair} = ${(r.winRate * 100).toFixed(1)}%`);
    allInRange = false;
  }
}

if (!allInRange) {
  process.exitCode = 1;
} else {
  console.log('\n✔ ALL L1–L6 CALIBRATION GATES PASSED!');
}
