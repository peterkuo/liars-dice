'use strict';

// P2P Commit-Reveal protocol & WebRTC (PeerJS) session manager for Liar's Dice.
// Transport-agnostic core (createProtocol) allows deterministic fault-injection testing in Node.js.
const LiarsP2P = (() => {
  const Crypto = typeof LiarsCrypto !== 'undefined' ? LiarsCrypto :
    (typeof require === 'function' ? require('./crypto.js') : null);
  const Engine = typeof LiarsEngine !== 'undefined' ? LiarsEngine :
    (typeof require === 'function' ? require('./engine.js') : null);

  const ROOM_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const MAX_SPECTATORS = 8;

  function randomRoomCode() {
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    return out;
  }

  // Zero-leakage spectator snapshot: NEVER exposes unrevealed hands or nonces!
  function buildSpectatorSnapshot(state, meta) {
    const revealed = state.phase === 'round_over' || state.phase === 'game_over';
    return {
      type: 'spectator_sync',
      roomCode: state.roomCode,
      matchId: state.matchId,
      round: state.round,
      rules: Object.assign({}, state.rules),
      agreement: state.agreement || '',
      diceCount: state.diceCount.slice(),
      turn: state.turn,
      starter: state.starter,
      currentBid: state.currentBid ? Object.assign({}, state.currentBid) : null,
      pureActive: state.pureActive,
      phase: state.phase,
      winner: state.winner,
      commits: [state.commits[0], state.commits[1]],
      // Hands are strictly omitted until round is revealed!
      revealedHands: revealed && state.lastResolution ? [
        state.lastResolution.hands[0].slice(),
        state.lastResolution.hands[1].slice()
      ] : null,
      lastResolution: revealed && state.lastResolution ? {
        type: state.lastResolution.type,
        round: state.lastResolution.round,
        challenger: state.lastResolution.challenger,
        bidder: state.lastResolution.bidder,
        bidQty: state.lastResolution.bidQty,
        bidFace: state.lastResolution.bidFace,
        actual: state.lastResolution.actual,
        loser: state.lastResolution.loser,
        winnerOfRound: state.lastResolution.winnerOfRound,
        delta: state.lastResolution.delta.slice(),
        verified: Boolean(meta && meta.verified)
      } : null,
      log: state.log.slice(-40),
      spectatorCount: meta ? (meta.spectatorCount || 0) : 0
    };
  }

  // Pure protocol state machine with strict packet validation, replay protection,
  // SHA-256 Commit-Reveal verification, and mutual-consent Undo / Computer Assist.
  function createProtocol(opts) {
    const roomCode = String(opts.roomCode || randomRoomCode()).toUpperCase();
    const matchId = String(opts.matchId || ('m' + Math.random().toString(36).slice(2, 10)));
    const mySide = opts.role === 'guest' ? 1 : 0; // host = 0, guest = 1
    const oppSide = 1 - mySide;
    const myRoleTag = mySide === 0 ? 'p0' : 'p1';
    const oppRoleTag = oppSide === 0 ? 'p0' : 'p1';

    let expectedInSeq = 1;
    let outSeq = 0;
    const seenPacketKeys = new Set();

    const roundState = {
      round: 1,
      myCommit: null,
      myDice: null,
      myNonce: null,
      oppCommit: null,
      oppDice: null,
      oppNonce: null,
      commitsReady: false,
      revealed: false,
      cheatDetected: null
    };

    function nextSeq() {
      outSeq += 1;
      return outSeq;
    }

    function resetRound(roundNum, myDice, customNonce) {
      const c = Crypto.createCommit(roomCode, matchId, roundNum, myRoleTag, myDice, customNonce);
      roundState.round = roundNum;
      roundState.myCommit = c.commit;
      roundState.myDice = c.dice.slice();
      roundState.myNonce = c.nonce;
      roundState.oppCommit = null;
      roundState.oppDice = null;
      roundState.oppNonce = null;
      roundState.commitsReady = false;
      roundState.revealed = false;
      roundState.cheatDetected = null;
      return {
        type: 'commit',
        roomCode,
        matchId,
        round: roundNum,
        seq: nextSeq(),
        from: mySide,
        commit: c.commit
      };
    }

    function makeActionPacket(action, roundNum) {
      return Object.assign({
        roomCode,
        matchId,
        round: roundNum,
        seq: nextSeq(),
        from: mySide
      }, action);
    }

    function makeRevealPacket(roundNum) {
      return {
        type: 'reveal',
        roomCode,
        matchId,
        round: roundNum,
        seq: nextSeq(),
        from: mySide,
        dice: roundState.myDice ? roundState.myDice.slice() : [],
        nonce: roundState.myNonce || ''
      };
    }

    function receive(pkt, currentState) {
      if (!pkt || typeof pkt !== 'object') return { ok: false, error: 'malformed-packet' };
      if (pkt.roomCode && pkt.roomCode !== roomCode) return { ok: false, error: 'wrong-room' };
      if (pkt.matchId !== matchId) return { ok: false, error: 'stale-match-replay' };
      if (pkt.from !== oppSide) return { ok: false, error: 'wrong-sender' };
      if (!Number.isInteger(pkt.seq) || pkt.seq < 1) return { ok: false, error: 'invalid-seq' };

      const key = pkt.matchId + ':' + pkt.seq;
      if (seenPacketKeys.has(key) || pkt.seq < expectedInSeq) {
        return { ok: false, error: 'duplicate-or-old-seq' };
      }
      if (pkt.seq > expectedInSeq) {
        return { ok: false, error: 'out-of-order-seq', expected: expectedInSeq, got: pkt.seq };
      }

      // Accept sequence progression only after semantic validation
      if (pkt.type === 'commit') {
        if (pkt.round !== roundState.round) return { ok: false, error: 'wrong-round' };
        if (typeof pkt.commit !== 'string' || !/^[0-9a-f]{64}$/.test(pkt.commit)) {
          return { ok: false, error: 'invalid-commit-hash' };
        }
        if (roundState.oppCommit) return { ok: false, error: 'duplicate-commit' };
        seenPacketKeys.add(key);
        expectedInSeq += 1;
        roundState.oppCommit = pkt.commit;
        roundState.commitsReady = Boolean(roundState.myCommit && roundState.oppCommit);
        return { ok: true, event: 'commit_received', commitsReady: roundState.commitsReady };
      }

      if (pkt.type === 'bid' || pkt.type === 'dudo' || pkt.type === 'exact') {
        if (!roundState.commitsReady) return { ok: false, error: 'commit-not-locked' };
        if (pkt.round !== roundState.round) return { ok: false, error: 'wrong-round' };
        if (currentState) {
          if (currentState.phase !== 'bidding') return { ok: false, error: 'not-bidding-phase' };
          if (currentState.turn !== oppSide) return { ok: false, error: 'not-opponent-turn' };
          if (pkt.type === 'bid' && !Engine.isValidBid(currentState, pkt.qty, pkt.face)) {
            return { ok: false, error: 'illegal-bid' };
          }
          if ((pkt.type === 'dudo' || pkt.type === 'exact') && !currentState.currentBid) {
            return { ok: false, error: 'no-active-bid' };
          }
          if (pkt.type === 'exact' && !currentState.rules.allowExact) {
            return { ok: false, error: 'exact-disabled' };
          }
        }
        seenPacketKeys.add(key);
        expectedInSeq += 1;
        return { ok: true, event: 'action_received', action: pkt };
      }

      if (pkt.type === 'reveal') {
        if (pkt.round !== roundState.round) return { ok: false, error: 'wrong-round' };
        if (!roundState.oppCommit) return { ok: false, error: 'missing-prior-commit' };
        const expectedCount = currentState ? currentState.diceCount[oppSide] : undefined;
        const check = Crypto.verifyCommit(
          roundState.oppCommit, roomCode, matchId, pkt.round, oppRoleTag, pkt.dice, pkt.nonce, expectedCount
        );
        seenPacketKeys.add(key);
        expectedInSeq += 1;
        if (!check.ok) {
          roundState.cheatDetected = { reason: check.reason, round: pkt.round, offender: oppSide };
          return { ok: false, error: 'cheat-detected', reason: check.reason, cheat: true };
        }
        roundState.oppDice = pkt.dice.slice().sort((a, b) => a - b);
        roundState.oppNonce = pkt.nonce;
        roundState.revealed = true;
        return { ok: true, event: 'reveal_verified', dice: roundState.oppDice, nonce: pkt.nonce };
      }

      if (['undo_req', 'undo_res', 'assist_req', 'assist_res', 'resign', 'next_round'].includes(pkt.type)) {
        seenPacketKeys.add(key);
        expectedInSeq += 1;
        return { ok: true, event: pkt.type, packet: pkt };
      }

      return { ok: false, error: 'unknown-packet-type' };
    }

    return {
      roomCode,
      matchId,
      mySide,
      oppSide,
      roundState,
      resetRound,
      makeActionPacket,
      makeRevealPacket,
      receive,
      nextSeq
    };
  }

  // Lazy PeerJS CDN loader for live browser P2P only (never runs in offline.html without user clicking P2P)
  let peerLoadPromise = null;
  function loadPeerJS() {
    if (typeof window === 'undefined') return Promise.reject(new Error('No browser window'));
    if (typeof window.Peer === 'function') return Promise.resolve(window.Peer);
    if (location.protocol === 'file:') return Promise.reject(new Error('P2P requires HTTPS or HTTP'));
    if (peerLoadPromise) return peerLoadPromise;
    peerLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.setAttribute('src', 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js');
      s.onload = () => typeof window.Peer === 'function' ? resolve(window.Peer) : reject(new Error('PeerJS load failed'));
      s.onerror = () => { peerLoadPromise = null; reject(new Error('PeerJS network error')); };
      document.head.appendChild(s);
    });
    return peerLoadPromise;
  }

  return {
    MAX_SPECTATORS,
    randomRoomCode,
    buildSpectatorSnapshot,
    createProtocol,
    loadPeerJS
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = LiarsP2P;
