/**
 * Self-contained JavaScript Chess Search Worker (Fallback if Stockfish fails to load).
 * Implements Negamax + Alpha-Beta + Quiescence Search + MVV-LVA + PeSTO Tapered Evaluation.
 */

const FILES = 'abcdefgh';
const RANKS = '87654321';

// Midgame & Endgame Piece-Square Tables (from White's perspective, index 0 = a8)
const MG_VAL = { p: 82, n: 337, b: 365, r: 477, q: 1025, k: 20000 };
const EG_VAL = { p: 94, n: 281, b: 297, r: 512, q: 936, k: 20000 };
const PHASE_WEIGHT = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 };

const PST_MG = {
  p: [
      0,   0,   0,   0,   0,   0,   0,   0,
     98, 134,  61,  95,  68, 126,  34, -11,
     -6,   7,  26,  31,  65,  56,  25, -20,
    -14,  13,   6,  21,  23,  12,  17, -23,
    -27,  -2,  -5,  12,  17,   6,  10, -25,
    -26,  -4,  -4, -10,   3,   3,  33, -12,
    -35,  -1, -20, -23, -15,  24,  38, -22,
      0,   0,   0,   0,   0,   0,   0,   0,
  ],
  n: [
   -167, -89, -34, -49,  61, -97, -15,-107,
    -73, -41,  72,  36,  23,  62,   7, -17,
    -47,  60,  37,  65,  84, 129,  73,  44,
     -9,  17,  19,  53,  37,  69,  18,  22,
    -13,   4,  16,  13,  28,  19,  21,  -8,
    -23,  -9,  12,  10,  19,  17,  25, -16,
    -29, -53, -12,  -3,  -1,  18, -14, -19,
   -105, -21, -58, -33, -17, -28, -19, -23,
  ],
  b: [
    -29,   4, -82, -37, -25, -42,   7,  -8,
    -26,  16, -18, -13,  30,  59,  18, -47,
    -16,  37,  43,  40,  35,  50,  37,  -2,
     -4,   5,  19,  50,  37,  37,   7,  -2,
     -6,  13,  13,  26,  34,  12,  10,   4,
      0,  15,  15,  15,  14,  27,  18,  10,
      4,  15,  16,   0,   7,  21,  33,   1,
    -33,  -3, -14, -21, -13, -12, -39, -21,
  ],
  r: [
     32,  42,  32,  51,  63,   9,  31,  43,
     27,  32,  58,  62,  80,  67,  26,  44,
     -5,  19,  26,  36,  17,  45,  61,  16,
    -24, -11,   7,  26,  24,  35,  -8, -20,
    -36, -26, -12,  -1,   9,  -7,   6, -23,
    -45, -25, -16, -17,   3,   0,  -5, -33,
    -44, -16, -20,  -9,  -1,  11,  -6, -71,
    -19, -13,   1,  17,  16,   7, -37, -26,
  ],
  q: [
    -28,   0,  29,  12,  59,  44,  43,  45,
    -24, -39,  -5,   1, -16,  57,  28,  54,
    -13, -17,   7,   8,  29,  56,  47,  57,
    -27, -27, -16, -16,  -1,  17,  -2,   1,
     -9, -26,  -9, -10,  -2,  -4,   3,  -3,
    -14,   2, -11,  -2,  -5,   2,  14,   5,
    -35,  -8,  11,   2,   8,  15,  -3,   1,
     -1, -18,  -9,  10, -15, -25, -31, -50,
  ],
  k: [
    -65,  23,  16, -15, -56, -34,   2,  13,
     29,  -1, -20,  -7,  -8,  -4, -38, -29,
     -9,  24,   2, -16, -20,   6,  22, -22,
    -17, -20, -12, -27, -30, -25, -14, -36,
    -49,  -1, -27, -39, -46, -44, -33, -51,
    -14, -14, -22, -46, -44, -30, -15, -27,
      1,   7,  -8, -64, -43, -16,   9,   8,
    -15,  36,  12, -54,   8, -28,  24,  14,
  ],
};

const PST_EG = {
  p: [
      0,   0,   0,   0,   0,   0,   0,   0,
    178, 173, 158, 134, 147, 132, 165, 187,
     94, 100,  85,  67,  56,  53,  82,  84,
     32,  24,  13,   5,  -2,   4,  17,  17,
     13,   9,  -3,  -7,  -7,  -8,   3,  -1,
      4,   7,  -6,   1,   0,  -5,  -1,  -8,
     13,   8,   8,  10,  13,   0,   2,  -7,
      0,   0,   0,   0,   0,   0,   0,   0,
  ],
  n: PST_MG.n,
  b: PST_MG.b,
  r: PST_MG.r,
  q: PST_MG.q,
  k: [
    -74, -35, -18, -18, -11,  15,   4, -17,
    -12,  17,  14,  17,  17,  38,  23,  11,
     10,  17,  23,  15,  20,  45,  44,  13,
     -8,  22,  24,  27,  26,  33,  26,   3,
    -18,  -4,  21,  24,  27,  23,   9, -11,
    -19,  -3,  11,  21,  23,  16,   7,  -9,
    -27, -11,   4,  13,  14,   4,  -5, -17,
    -53, -34, -21, -11, -28, -14, -24, -43,
  ],
};

function sqToAlg(sq) {
  return FILES[sq & 7] + RANKS[sq >> 3];
}
function algToSq(alg) {
  if (!alg || alg === '-') return -1;
  return RANKS.indexOf(alg[1]) * 8 + FILES.indexOf(alg[0]);
}

const KNIGHT_D = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const B_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
const R_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];
const Q_DIRS = [...B_DIRS, ...R_DIRS];

class FastBoard {
  constructor(fen) {
    this.board = new Array(64).fill(null);
    const p = fen.trim().split(/\s+/);
    const rows = p[0].split('/');
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') f += parseInt(ch, 10);
        else this.board[r * 8 + f++] = ch;
      }
    }
    this.turn = p[1] === 'b' ? 'b' : 'w';
    this.castling = {
      K: p[2].includes('K'),
      Q: p[2].includes('Q'),
      k: p[2].includes('k'),
      q: p[2].includes('q'),
    };
    this.ep = p[3] === '-' ? -1 : algToSq(p[3]);
    this.halfmove = p[4] ? parseInt(p[4], 10) : 0;
  }

  inCheck(color) {
    const kTarget = color === 'w' ? 'K' : 'k';
    let kSq = -1;
    for (let i = 0; i < 64; i++) {
      if (this.board[i] === kTarget) { kSq = i; break; }
    }
    if (kSq === -1) return true;
    return this.isAttacked(kSq, color === 'w' ? 'b' : 'w');
  }

  isAttacked(sq, byColor) {
    const r = sq >> 3, f = sq & 7;
    const isW = byColor === 'w';
    const pDir = isW ? 1 : -1;
    const pawn = isW ? 'P' : 'p';
    const pr = r + pDir;
    if (pr >= 0 && pr < 8) {
      if (f > 0 && this.board[pr * 8 + f - 1] === pawn) return true;
      if (f < 7 && this.board[pr * 8 + f + 1] === pawn) return true;
    }
    const knight = isW ? 'N' : 'n';
    for (const [dr, df] of KNIGHT_D) {
      const nr = r + dr, nf = f + df;
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8 && this.board[nr * 8 + nf] === knight) return true;
    }
    const king = isW ? 'K' : 'k';
    for (const [dr, df] of Q_DIRS) {
      const nr = r + dr, nf = f + df;
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8 && this.board[nr * 8 + nf] === king) return true;
    }
    const bish = isW ? 'B' : 'b', queen = isW ? 'Q' : 'q', rook = isW ? 'R' : 'r';
    for (const [dr, df] of B_DIRS) {
      let nr = r + dr, nf = f + df;
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const piece = this.board[nr * 8 + nf];
        if (piece) {
          if (piece === bish || piece === queen) return true;
          break;
        }
        nr += dr; nf += df;
      }
    }
    for (const [dr, df] of R_DIRS) {
      let nr = r + dr, nf = f + df;
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const piece = this.board[nr * 8 + nf];
        if (piece) {
          if (piece === rook || piece === queen) return true;
          break;
        }
        nr += dr; nf += df;
      }
    }
    return false;
  }

  genMoves(capturesOnly = false) {
    const moves = [];
    const us = this.turn;
    const isW = us === 'w';
    const isOwn = (p) => p && (isW ? p === p.toUpperCase() : p === p.toLowerCase());
    const isEnemy = (p) => p && (isW ? p === p.toLowerCase() : p === p.toUpperCase());
    const opp = isW ? 'b' : 'w';

    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (!isOwn(p)) continue;
      const r = sq >> 3, f = sq & 7, t = p.toLowerCase();

      if (t === 'p') {
        const dir = isW ? -1 : 1;
        const startR = isW ? 6 : 1;
        const promoR = isW ? 0 : 7;
        const nr = r + dir;
        if (nr >= 0 && nr < 8) {
          const one = nr * 8 + f;
          if (!this.board[one]) {
            if (nr === promoR) {
              moves.push({ from: sq, to: one, p, cap: null, promo: 'q' });
              if (!capturesOnly) moves.push({ from: sq, to: one, p, cap: null, promo: 'n' });
            } else if (!capturesOnly) {
              moves.push({ from: sq, to: one, p, cap: null });
              if (r === startR) {
                const two = (r + dir * 2) * 8 + f;
                if (!this.board[two]) moves.push({ from: sq, to: two, p, cap: null, dbl: true });
              }
            }
          }
          for (const df of [-1, 1]) {
            const nf = f + df;
            if (nf < 0 || nf > 7) continue;
            const to = nr * 8 + nf;
            const target = this.board[to];
            if (isEnemy(target)) {
              if (nr === promoR) {
                moves.push({ from: sq, to, p, cap: target, promo: 'q' });
                moves.push({ from: sq, to, p, cap: target, promo: 'n' });
              } else {
                moves.push({ from: sq, to, p, cap: target });
              }
            } else if (to === this.ep) {
              const epCapSq = r * 8 + nf;
              moves.push({ from: sq, to, p, cap: this.board[epCapSq], ep: true, epCapSq });
            }
          }
        }
      } else if (t === 'n') {
        for (const [dr, df] of KNIGHT_D) {
          const nr = r + dr, nf = f + df;
          if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
          const to = nr * 8 + nf, target = this.board[to];
          if (isEnemy(target) || (!capturesOnly && !target)) {
            moves.push({ from: sq, to, p, cap: target });
          }
        }
      } else if (t === 'b' || t === 'r' || t === 'q') {
        const dirs = t === 'b' ? B_DIRS : t === 'r' ? R_DIRS : Q_DIRS;
        for (const [dr, df] of dirs) {
          let nr = r + dr, nf = f + df;
          while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
            const to = nr * 8 + nf, target = this.board[to];
            if (!target) {
              if (!capturesOnly) moves.push({ from: sq, to, p, cap: null });
            } else {
              if (isEnemy(target)) moves.push({ from: sq, to, p, cap: target });
              break;
            }
            nr += dr; nf += df;
          }
        }
      } else if (t === 'k') {
        for (const [dr, df] of Q_DIRS) {
          const nr = r + dr, nf = f + df;
          if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
          const to = nr * 8 + nf, target = this.board[to];
          if (isEnemy(target) || (!capturesOnly && !target)) {
            moves.push({ from: sq, to, p, cap: target });
          }
        }
        if (!capturesOnly) {
          if (isW && sq === 60 && !this.isAttacked(60, opp)) {
            if (this.castling.K && this.board[63] === 'R' && !this.board[61] && !this.board[62] && !this.isAttacked(61, opp) && !this.isAttacked(62, opp)) {
              moves.push({ from: 60, to: 62, p, cap: null, castle: 'K' });
            }
            if (this.castling.Q && this.board[56] === 'R' && !this.board[59] && !this.board[58] && !this.board[57] && !this.isAttacked(59, opp) && !this.isAttacked(58, opp)) {
              moves.push({ from: 60, to: 58, p, cap: null, castle: 'Q' });
            }
          } else if (!isW && sq === 4 && !this.isAttacked(4, opp)) {
            if (this.castling.k && this.board[7] === 'r' && !this.board[5] && !this.board[6] && !this.isAttacked(5, opp) && !this.isAttacked(6, opp)) {
              moves.push({ from: 4, to: 6, p, cap: null, castle: 'k' });
            }
            if (this.castling.q && this.board[0] === 'r' && !this.board[3] && !this.board[2] && !this.board[1] && !this.isAttacked(3, opp) && !this.isAttacked(2, opp)) {
              moves.push({ from: 4, to: 2, p, cap: null, castle: 'q' });
            }
          }
        }
      }
    }
    return moves;
  }

  push(m) {
    m._c = { ...this.castling };
    m._ep = this.ep;
    m._hm = this.halfmove;
    m._t = this.turn;

    this.board[m.to] = m.promo ? (this.turn === 'w' ? m.promo.toUpperCase() : m.promo) : m.p;
    this.board[m.from] = null;
    if (m.ep) this.board[m.epCapSq] = null;
    if (m.castle === 'K') { this.board[61] = 'R'; this.board[63] = null; }
    else if (m.castle === 'Q') { this.board[59] = 'R'; this.board[56] = null; }
    else if (m.castle === 'k') { this.board[5] = 'r'; this.board[7] = null; }
    else if (m.castle === 'q') { this.board[3] = 'r'; this.board[0] = null; }

    if (m.p === 'K') { this.castling.K = false; this.castling.Q = false; }
    if (m.p === 'k') { this.castling.k = false; this.castling.q = false; }
    if (m.from === 63 || m.to === 63) this.castling.K = false;
    if (m.from === 56 || m.to === 56) this.castling.Q = false;
    if (m.from === 7 || m.to === 7) this.castling.k = false;
    if (m.from === 0 || m.to === 0) this.castling.q = false;

    this.ep = m.dbl ? (m.from + m.to) >> 1 : -1;
    this.turn = this.turn === 'w' ? 'b' : 'w';
  }

  pop(m) {
    this.turn = m._t;
    this.castling = m._c;
    this.ep = m._ep;
    this.halfmove = m._hm;

    this.board[m.from] = m.p;
    if (m.ep) { this.board[m.to] = null; this.board[m.epCapSq] = m.cap; }
    else { this.board[m.to] = m.cap; }

    if (m.castle === 'K') { this.board[63] = 'R'; this.board[61] = null; }
    else if (m.castle === 'Q') { this.board[56] = 'R'; this.board[59] = null; }
    else if (m.castle === 'k') { this.board[7] = 'r'; this.board[5] = null; }
    else if (m.castle === 'q') { this.board[0] = 'r'; this.board[3] = null; }
  }

  evaluate() {
    let mgW = 0, egW = 0, mgB = 0, egB = 0, phase = 0;
    let wb = 0, bb = 0;

    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (!p) continue;
      const t = p.toLowerCase();
      phase += PHASE_WEIGHT[t];
      if (p === p.toUpperCase()) {
        if (t === 'b') wb++;
        mgW += MG_VAL[t] + PST_MG[t][sq];
        egW += EG_VAL[t] + PST_EG[t][sq];
      } else {
        if (t === 'b') bb++;
        const mir = (7 - (sq >> 3)) * 8 + (sq & 7);
        mgB += MG_VAL[t] + PST_MG[t][mir];
        egB += EG_VAL[t] + PST_EG[t][mir];
      }
    }

    if (wb >= 2) { mgW += 30; egW += 45; }
    if (bb >= 2) { mgB += 30; egB += 45; }

    const mgScore = mgW - mgB;
    const egScore = egW - egB;
    const clampedPhase = Math.min(24, phase);
    const score = ((mgScore * clampedPhase) + (egScore * (24 - clampedPhase))) / 24;
    return this.turn === 'w' ? Math.round(score) : -Math.round(score);
  }
}

let stopSearch = false;
let searchStart = 0;
let timeLimit = 1000;
let nodes = 0;

function scoreMoveOrder(m) {
  let s = 0;
  if (m.cap) s += 10000 + MG_VAL[m.cap.toLowerCase()] * 10 - MG_VAL[m.p.toLowerCase()];
  if (m.promo) s += 9000 + MG_VAL[m.promo];
  if (m.castle) s += 500;
  return s;
}

function quiescence(b, alpha, beta) {
  if ((++nodes & 2047) === 0 && Date.now() - searchStart > timeLimit) {
    stopSearch = true;
    return alpha;
  }
  const standPat = b.evaluate();
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;

  const caps = b.genMoves(true).sort((a, c) => scoreMoveOrder(c) - scoreMoveOrder(a));
  const us = b.turn;
  for (const m of caps) {
    b.push(m);
    if (b.inCheck(us)) { b.pop(m); continue; }
    const score = -quiescence(b, -beta, -alpha);
    b.pop(m);
    if (stopSearch) return alpha;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(b, depth, alpha, beta, ply) {
  if ((++nodes & 2047) === 0 && Date.now() - searchStart > timeLimit) {
    stopSearch = true;
    return alpha;
  }
  if (depth <= 0) return quiescence(b, alpha, beta);

  const us = b.turn;
  const moves = b.genMoves(false).sort((a, c) => scoreMoveOrder(c) - scoreMoveOrder(a));
  let legalCount = 0;
  let best = -999999;

  for (const m of moves) {
    b.push(m);
    if (b.inCheck(us)) { b.pop(m); continue; }
    legalCount++;
    const score = -negamax(b, depth - 1, -beta, -alpha, ply + 1);
    b.pop(m);
    if (stopSearch) return alpha;
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  if (legalCount === 0) {
    return b.inCheck(us) ? -90000 + ply : 0;
  }
  return best;
}

function searchRoot(fen, maxDepth, movetimeMs, blunderChance = 0) {
  const b = new FastBoard(fen);
  searchStart = Date.now();
  timeLimit = movetimeMs || 800;
  stopSearch = false;
  nodes = 0;

  const us = b.turn;
  const pseudo = b.genMoves(false).sort((a, c) => scoreMoveOrder(c) - scoreMoveOrder(a));
  const legal = [];
  for (const m of pseudo) {
    b.push(m);
    if (!b.inCheck(us)) legal.push(m);
    b.pop(m);
  }
  if (legal.length === 0) return { bestmove: null, scoreCp: 0 };

  let bestMove = legal[0];
  let bestScore = 0;
  const ranked = [];

  for (let d = 1; d <= Math.min(maxDepth || 6, 8); d++) {
    let alpha = -999999;
    const beta = 999999;
    let curBest = legal[0];
    let curScore = -999999;
    const iterScores = [];

    for (const m of legal) {
      b.push(m);
      const sc = -negamax(b, d - 1, -beta, -alpha, 1);
      b.pop(m);
      if (stopSearch) break;
      iterScores.push({ m, sc });
      if (sc > curScore) {
        curScore = sc;
        curBest = m;
      }
      if (sc > alpha) alpha = sc;
    }
    if (stopSearch) break;
    bestMove = curBest;
    bestScore = curScore;
    ranked.length = 0;
    ranked.push(...iterScores.sort((x, y) => y.sc - x.sc));
    if (Math.abs(bestScore) > 85000) break;
  }

  // Optional human-like inaccuracy for beginner bots
  if (blunderChance > 0 && ranked.length > 1 && Math.random() < blunderChance) {
    const pool = ranked.slice(1, Math.min(4, ranked.length));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) bestMove = pick.m;
  }

  const uci = sqToAlg(bestMove.from) + sqToAlg(bestMove.to) + (bestMove.promo || '');
  return { bestmove: uci, scoreCp: bestScore };
}

self.onmessage = (e) => {
  const { id, fen, depth, movetime, blunderChance } = e.data;
  const res = searchRoot(fen, depth, movetime, blunderChance);
  self.postMessage({ id, ...res });
};
