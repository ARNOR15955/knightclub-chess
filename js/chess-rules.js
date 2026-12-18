/**
 * Complete FIDE Chess Rules, SAN/FEN/PGN Engine, and Opening Detector.
 * Zero external dependencies. Squares are indexed 0..63 where 0 = a8, 7 = h8, 56 = a1, 63 = h1.
 */

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const PIECE_VALUES = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const FILES = 'abcdefgh';
const RANKS = '87654321';

export function squareToAlgebraic(sq) {
  if (sq < 0 || sq > 63) return '-';
  return FILES[sq & 7] + RANKS[sq >> 3];
}

export function algebraicToSquare(alg) {
  if (!alg || alg.length < 2) return -1;
  const f = FILES.indexOf(alg[0]);
  const r = RANKS.indexOf(alg[1]);
  if (f === -1 || r === -1) return -1;
  return r * 8 + f;
}

export function pieceColor(p) {
  if (!p) return null;
  return p === p.toUpperCase() ? 'w' : 'b';
}

export function pieceType(p) {
  return p ? p.toLowerCase() : null;
}

function isWhitePiece(p) {
  return p !== null && p === p.toUpperCase();
}

function isBlackPiece(p) {
  return p !== null && p === p.toLowerCase();
}

export function isLightSquare(sq) {
  const r = sq >> 3;
  const f = sq & 7;
  return (r + f) % 2 === 0;
}

const KNIGHT_DELTAS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];
const KING_DELTAS = QUEEN_DIRS;

// Curated opening book recognition (UCI prefix -> Spanish/English name & ECO)
const OPENINGS = [
  { uci: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6', eco: 'B90', es: 'Defensa Siciliana: Variante Najdorf', en: 'Sicilian Defense: Najdorf Variation' },
  { uci: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6', eco: 'B70', es: 'Defensa Siciliana: Variante del Dragón', en: 'Sicilian Defense: Dragon Variation' },
  { uci: 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4', eco: 'B32', es: 'Defensa Siciliana Abierta', en: 'Open Sicilian Defense' },
  { uci: 'e2e4 c7c5 c2c3', eco: 'B22', es: 'Defensa Siciliana: Variante Alapín', en: 'Sicilian Defense: Alapin Variation' },
  { uci: 'e2e4 c7c5', eco: 'B20', es: 'Defensa Siciliana', en: 'Sicilian Defense' },
  { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6', eco: 'C70', es: 'Apertura Española (Ruy López): Morphy', en: 'Ruy Lopez: Morphy Defense' },
  { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6', eco: 'C65', es: 'Apertura Española: Defensa Berlinesa', en: 'Ruy Lopez: Berlin Defense' },
  { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5', eco: 'C60', es: 'Apertura Española (Ruy López)', en: 'Ruy Lopez' },
  { uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', eco: 'C50', es: 'Apertura Italiana: Giuoco Piano', en: 'Italian Game: Giuoco Piano' },
  { uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6', eco: 'C55', es: 'Defensa de los Dos Caballos', en: 'Two Knights Defense' },
  { uci: 'e2e4 e7e5 g1f3 b8c6 f1c4', eco: 'C50', es: 'Apertura Italiana', en: 'Italian Game' },
  { uci: 'e2e4 e7e5 g1f3 b8c6 d2d4', eco: 'C44', es: 'Apertura Escocesa', en: 'Scotch Game' },
  { uci: 'e2e4 e7e5 g1f3 g8f6', eco: 'C42', es: 'Defensa Petrov (Rusa)', en: 'Petrov Defense' },
  { uci: 'e2e4 e7e5 f2f4', eco: 'C30', es: 'Gambito de Rey', en: "King's Gambit" },
  { uci: 'e2e4 e7e5', eco: 'C20', es: 'Apertura Abierta', en: 'King Pawn Game' },
  { uci: 'e2e4 e7e6 d2d4 d7d5', eco: 'C00', es: 'Defensa Francesa', en: 'French Defense' },
  { uci: 'e2e4 c7c6 d2d4 d7d5', eco: 'B12', es: 'Defensa Caro-Kann', en: 'Caro-Kann Defense' },
  { uci: 'e2e4 d7d5', eco: 'B01', es: 'Defensa Escandinava', en: 'Scandinavian Defense' },
  { uci: 'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6', eco: 'B07', es: 'Defensa Pirc', en: 'Pirc Defense' },
  { uci: 'e2e4 g8f6', eco: 'B02', es: 'Defensa Alekhine', en: "Alekhine's Defense" },
  { uci: 'd2d4 d7d5 c2c4 e7e6', eco: 'D30', es: 'Gambito de Dama Declinado', en: "Queen's Gambit Declined" },
  { uci: 'd2d4 d7d5 c2c4 c7c6', eco: 'D10', es: 'Defensa Eslava', en: 'Slav Defense' },
  { uci: 'd2d4 d7d5 c2c4 d5c4', eco: 'D20', es: 'Gambito de Dama Aceptado', en: "Queen's Gambit Accepted" },
  { uci: 'd2d4 d7d5 c2c4', eco: 'D06', es: 'Gambito de Dama', en: "Queen's Gambit" },
  { uci: 'd2d4 d7d5 c1f4', eco: 'D02', es: 'Sistema Londres', en: 'London System' },
  { uci: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7', eco: 'E60', es: 'Defensa India de Rey', en: "King's Indian Defense" },
  { uci: 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4', eco: 'E20', es: 'Defensa Nimzo-India', en: 'Nimzo-Indian Defense' },
  { uci: 'd2d4 g8f6 c2c4 c7c5 d4d5', eco: 'A60', es: 'Defensa Benoni', en: 'Benoni Defense' },
  { uci: 'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6', eco: 'E12', es: 'Defensa India de Dama', en: "Queen's Indian Defense" },
  { uci: 'd2d4 f7f5', eco: 'A80', es: 'Defensa Holandesa', en: 'Dutch Defense' },
  { uci: 'c2c4 e7e5', eco: 'A20', es: 'Apertura Inglesa: Siciliana Invertida', en: 'English Opening: Reversed Sicilian' },
  { uci: 'c2c4', eco: 'A10', es: 'Apertura Inglesa', en: 'English Opening' },
  { uci: 'g1f3 d7d5', eco: 'A06', es: 'Apertura Réti', en: 'Réti Opening' },
  { uci: 'g1f3', eco: 'A04', es: 'Apertura Zukertort', en: 'Zukertort Opening' },
  { uci: 'd2d4', eco: 'D00', es: 'Apertura de Peón de Dama', en: "Queen's Pawn Opening" },
  { uci: 'e2e4', eco: 'B00', es: 'Apertura de Peón de Rey', en: "King's Pawn Opening" },
];

export function detectOpening(uciMoves) {
  if (!uciMoves || uciMoves.length === 0) return null;
  const line = uciMoves.join(' ');
  for (const op of OPENINGS) {
    if (line === op.uci || line.startsWith(op.uci + ' ')) {
      return op;
    }
  }
  return null;
}

export class ChessGame {
  constructor(fen = INITIAL_FEN) {
    this.loadFen(fen);
  }

  loadFen(fen) {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) {
      throw new Error('Invalid FEN: ' + fen);
    }

    this.board = new Array(64).fill(null);
    const rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('Invalid FEN board');

    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          f += parseInt(ch, 10);
        } else {
          this.board[r * 8 + f] = ch;
          f++;
        }
      }
    }

    this.turn = parts[1] === 'b' ? 'b' : 'w';

    const castlingStr = parts[2];
    this.castling = {
      K: castlingStr.includes('K'),
      Q: castlingStr.includes('Q'),
      k: castlingStr.includes('k'),
      q: castlingStr.includes('q'),
    };

    this.enPassant = parts[3] === '-' ? -1 : algebraicToSquare(parts[3]);
    this.halfmoveClock = parts[4] ? parseInt(parts[4], 10) : 0;
    this.fullmoveNumber = parts[5] ? parseInt(parts[5], 10) : 1;

    this.initialFen = fen;
    this.history = [];
    this.positionCounts = new Map();
    const key = this.positionKey();
    this.positionCounts.set(key, 1);
  }

  clone() {
    const g = new ChessGame(this.toFen());
    return g;
  }

  positionKey() {
    let rows = [];
    for (let r = 0; r < 8; r++) {
      let row = '';
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.board[r * 8 + f];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            row += empty;
            empty = 0;
          }
          row += p;
        }
      }
      if (empty > 0) row += empty;
      rows.push(row);
    }
    const c =
      (this.castling.K ? 'K' : '') +
      (this.castling.Q ? 'Q' : '') +
      (this.castling.k ? 'k' : '') +
      (this.castling.q ? 'q' : '') || '-';
    const ep = this.enPassant === -1 ? '-' : squareToAlgebraic(this.enPassant);
    return `${rows.join('/')} ${this.turn} ${c} ${ep}`;
  }

  toFen() {
    return `${this.positionKey()} ${this.halfmoveClock} ${this.fullmoveNumber}`;
  }

  findKing(color) {
    const target = color === 'w' ? 'K' : 'k';
    for (let i = 0; i < 64; i++) {
      if (this.board[i] === target) return i;
    }
    return -1;
  }

  isSquareAttacked(sq, byColor) {
    const r = sq >> 3;
    const f = sq & 7;
    const isAttacker = byColor === 'w' ? isWhitePiece : isBlackPiece;

    // Pawns: if attacked by white pawn, white pawn sits on r+1 (below)
    const pawnDir = byColor === 'w' ? 1 : -1;
    const pawnPiece = byColor === 'w' ? 'P' : 'p';
    const pr = r + pawnDir;
    if (pr >= 0 && pr < 8) {
      if (f - 1 >= 0 && this.board[pr * 8 + (f - 1)] === pawnPiece) return true;
      if (f + 1 < 8 && this.board[pr * 8 + (f + 1)] === pawnPiece) return true;
    }

    // Knights
    const knightPiece = byColor === 'w' ? 'N' : 'n';
    for (const [dr, df] of KNIGHT_DELTAS) {
      const nr = r + dr;
      const nf = f + df;
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        if (this.board[nr * 8 + nf] === knightPiece) return true;
      }
    }

    // King
    const kingPiece = byColor === 'w' ? 'K' : 'k';
    for (const [dr, df] of KING_DELTAS) {
      const nr = r + dr;
      const nf = f + df;
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        if (this.board[nr * 8 + nf] === kingPiece) return true;
      }
    }

    // Bishops / Queens (diagonal)
    const bPiece = byColor === 'w' ? 'B' : 'b';
    const qPiece = byColor === 'w' ? 'Q' : 'q';
    for (const [dr, df] of BISHOP_DIRS) {
      let nr = r + dr;
      let nf = f + df;
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const p = this.board[nr * 8 + nf];
        if (p) {
          if (isAttacker(p) && (p === bPiece || p === qPiece)) return true;
          break;
        }
        nr += dr;
        nf += df;
      }
    }

    // Rooks / Queens (orthogonal)
    const rPiece = byColor === 'w' ? 'R' : 'r';
    for (const [dr, df] of ROOK_DIRS) {
      let nr = r + dr;
      let nf = f + df;
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const p = this.board[nr * 8 + nf];
        if (p) {
          if (isAttacker(p) && (p === rPiece || p === qPiece)) return true;
          break;
        }
        nr += dr;
        nf += df;
      }
    }

    return false;
  }

  inCheck(color = this.turn) {
    const kingSq = this.findKing(color);
    if (kingSq === -1) return false;
    return this.isSquareAttacked(kingSq, color === 'w' ? 'b' : 'w');
  }

  generatePseudoLegalMoves(fromSquare = -1) {
    const moves = [];
    const color = this.turn;
    const isOwn = color === 'w' ? isWhitePiece : isBlackPiece;
    const isEnemy = color === 'w' ? isBlackPiece : isWhitePiece;
    const opp = color === 'w' ? 'b' : 'w';

    const startSq = fromSquare >= 0 ? fromSquare : 0;
    const endSq = fromSquare >= 0 ? fromSquare : 63;

    for (let sq = startSq; sq <= endSq; sq++) {
      const p = this.board[sq];
      if (!p || !isOwn(p)) continue;

      const r = sq >> 3;
      const f = sq & 7;
      const type = p.toLowerCase();

      if (type === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startRank = color === 'w' ? 6 : 1;
        const promoRank = color === 'w' ? 0 : 7;

        const oneStep = (r + dir) * 8 + f;
        if (r + dir >= 0 && r + dir < 8 && !this.board[oneStep]) {
          if (r + dir === promoRank) {
            for (const promo of ['q', 'r', 'b', 'n']) {
              moves.push({ from: sq, to: oneStep, piece: p, captured: null, promotion: promo });
            }
          } else {
            moves.push({ from: sq, to: oneStep, piece: p, captured: null });
            if (r === startRank) {
              const twoStep = (r + dir * 2) * 8 + f;
              if (!this.board[twoStep]) {
                moves.push({ from: sq, to: twoStep, piece: p, captured: null, doublePush: true });
              }
            }
          }
        }

        // Captures
        for (const df of [-1, 1]) {
          const nf = f + df;
          const nr = r + dir;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          const targetSq = nr * 8 + nf;
          const targetPiece = this.board[targetSq];
          if (targetPiece && isEnemy(targetPiece)) {
            if (nr === promoRank) {
              for (const promo of ['q', 'r', 'b', 'n']) {
                moves.push({ from: sq, to: targetSq, piece: p, captured: targetPiece, promotion: promo });
              }
            } else {
              moves.push({ from: sq, to: targetSq, piece: p, captured: targetPiece });
            }
          } else if (targetSq === this.enPassant) {
            const capSq = r * 8 + nf;
            moves.push({
              from: sq,
              to: targetSq,
              piece: p,
              captured: this.board[capSq],
              enPassant: true,
              enPassantCapSq: capSq,
            });
          }
        }
      } else if (type === 'n') {
        for (const [dr, df] of KNIGHT_DELTAS) {
          const nr = r + dr;
          const nf = f + df;
          if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
          const to = nr * 8 + nf;
          const target = this.board[to];
          if (!target || isEnemy(target)) {
            moves.push({ from: sq, to, piece: p, captured: target });
          }
        }
      } else if (type === 'b' || type === 'r' || type === 'q') {
        const dirs = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
        for (const [dr, df] of dirs) {
          let nr = r + dr;
          let nf = f + df;
          while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
            const to = nr * 8 + nf;
            const target = this.board[to];
            if (!target) {
              moves.push({ from: sq, to, piece: p, captured: null });
            } else {
              if (isEnemy(target)) {
                moves.push({ from: sq, to, piece: p, captured: target });
              }
              break;
            }
            nr += dr;
            nf += df;
          }
        }
      } else if (type === 'k') {
        for (const [dr, df] of KING_DELTAS) {
          const nr = r + dr;
          const nf = f + df;
          if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
          const to = nr * 8 + nf;
          const target = this.board[to];
          if (!target || isEnemy(target)) {
            moves.push({ from: sq, to, piece: p, captured: target });
          }
        }

        // Castling
        if (color === 'w' && sq === 60 && !this.isSquareAttacked(60, opp)) {
          if (
            this.castling.K &&
            this.board[63] === 'R' &&
            !this.board[61] &&
            !this.board[62] &&
            !this.isSquareAttacked(61, opp) &&
            !this.isSquareAttacked(62, opp)
          ) {
            moves.push({ from: 60, to: 62, piece: p, captured: null, castle: 'K' });
          }
          if (
            this.castling.Q &&
            this.board[56] === 'R' &&
            !this.board[59] &&
            !this.board[58] &&
            !this.board[57] &&
            !this.isSquareAttacked(59, opp) &&
            !this.isSquareAttacked(58, opp)
          ) {
            moves.push({ from: 60, to: 58, piece: p, captured: null, castle: 'Q' });
          }
        } else if (color === 'b' && sq === 4 && !this.isSquareAttacked(4, opp)) {
          if (
            this.castling.k &&
            this.board[7] === 'r' &&
            !this.board[5] &&
            !this.board[6] &&
            !this.isSquareAttacked(5, opp) &&
            !this.isSquareAttacked(6, opp)
          ) {
            moves.push({ from: 4, to: 6, piece: p, captured: null, castle: 'k' });
          }
          if (
            this.castling.q &&
            this.board[0] === 'r' &&
            !this.board[3] &&
            !this.board[2] &&
            !this.board[1] &&
            !this.isSquareAttacked(3, opp) &&
            !this.isSquareAttacked(2, opp)
          ) {
            moves.push({ from: 4, to: 2, piece: p, captured: null, castle: 'q' });
          }
        }
      }
    }

    return moves;
  }

  getLegalMoves(fromSquare = -1) {
    const pseudo = this.generatePseudoLegalMoves(fromSquare);
    const legal = [];
    const us = this.turn;

    for (const m of pseudo) {
      this._applyRaw(m);
      const illegal = this.inCheck(us);
      this._unapplyRaw(m);
      if (!illegal) {
        legal.push(m);
      }
    }
    return legal;
  }

  _applyRaw(m) {
    m._prevCastling = { ...this.castling };
    m._prevEnPassant = this.enPassant;
    m._prevHalfmove = this.halfmoveClock;
    m._prevFullmove = this.fullmoveNumber;
    m._prevTurn = this.turn;

    this.board[m.to] = m.promotion
      ? this.turn === 'w'
        ? m.promotion.toUpperCase()
        : m.promotion.toLowerCase()
      : m.piece;
    this.board[m.from] = null;

    if (m.enPassant) {
      this.board[m.enPassantCapSq] = null;
    }

    if (m.castle) {
      if (m.castle === 'K') {
        this.board[61] = 'R';
        this.board[63] = null;
      } else if (m.castle === 'Q') {
        this.board[59] = 'R';
        this.board[56] = null;
      } else if (m.castle === 'k') {
        this.board[5] = 'r';
        this.board[7] = null;
      } else if (m.castle === 'q') {
        this.board[3] = 'r';
        this.board[0] = null;
      }
    }

    // Update castling rights
    if (m.piece === 'K') {
      this.castling.K = false;
      this.castling.Q = false;
    } else if (m.piece === 'k') {
      this.castling.k = false;
      this.castling.q = false;
    }
    if (m.from === 63 || m.to === 63) this.castling.K = false;
    if (m.from === 56 || m.to === 56) this.castling.Q = false;
    if (m.from === 7 || m.to === 7) this.castling.k = false;
    if (m.from === 0 || m.to === 0) this.castling.q = false;

    // Update en passant
    if (m.doublePush) {
      this.enPassant = (m.from + m.to) >> 1;
    } else {
      this.enPassant = -1;
    }

    // Clocks
    if (m.piece.toLowerCase() === 'p' || m.captured) {
      this.halfmoveClock = 0;
    } else {
      this.halfmoveClock++;
    }
    if (this.turn === 'b') {
      this.fullmoveNumber++;
    }
    this.turn = this.turn === 'w' ? 'b' : 'w';
  }

  _unapplyRaw(m) {
    this.turn = m._prevTurn;
    this.castling = m._prevCastling;
    this.enPassant = m._prevEnPassant;
    this.halfmoveClock = m._prevHalfmove;
    this.fullmoveNumber = m._prevFullmove;

    this.board[m.from] = m.piece;
    if (m.enPassant) {
      this.board[m.to] = null;
      this.board[m.enPassantCapSq] = m.captured;
    } else {
      this.board[m.to] = m.captured;
    }

    if (m.castle) {
      if (m.castle === 'K') {
        this.board[63] = 'R';
        this.board[61] = null;
      } else if (m.castle === 'Q') {
        this.board[56] = 'R';
        this.board[59] = null;
      } else if (m.castle === 'k') {
        this.board[7] = 'r';
        this.board[5] = null;
      } else if (m.castle === 'q') {
        this.board[0] = 'r';
        this.board[3] = null;
      }
    }
  }

  _moveToSan(move, allLegalMoves) {
    if (move.castle === 'K' || move.castle === 'k') return 'O-O';
    if (move.castle === 'Q' || move.castle === 'q') return 'O-O-O';

    const type = move.piece.toLowerCase();
    const toAlg = squareToAlgebraic(move.to);
    const fromAlg = squareToAlgebraic(move.from);
    let san = '';

    if (type === 'p') {
      if (move.captured) {
        san += fromAlg[0] + 'x';
      }
      san += toAlg;
      if (move.promotion) {
        san += '=' + move.promotion.toUpperCase();
      }
    } else {
      san += type.toUpperCase();
      // Disambiguation
      const others = allLegalMoves.filter(
        (m) => m.to === move.to && m.from !== move.from && m.piece === move.piece
      );
      if (others.length > 0) {
        const sameFile = others.some((m) => (m.from & 7) === (move.from & 7));
        const sameRank = others.some((m) => (m.from >> 3) === (move.from >> 3));
        if (!sameFile) {
          san += fromAlg[0];
        } else if (!sameRank) {
          san += fromAlg[1];
        } else {
          san += fromAlg;
        }
      }
      if (move.captured) san += 'x';
      san += toAlg;
    }

    return san;
  }

  makeMove(moveInput) {
    const legal = this.getLegalMoves();
    let match = null;

    if (typeof moveInput === 'string') {
      // UCI string like 'e2e4' or 'e7e8q'
      const from = algebraicToSquare(moveInput.slice(0, 2));
      const to = algebraicToSquare(moveInput.slice(2, 4));
      const promo = moveInput.length >= 5 ? moveInput[4].toLowerCase() : null;
      match = legal.find(
        (m) => m.from === from && m.to === to && (m.promotion || null) === promo
      );
    } else if (moveInput && typeof moveInput === 'object') {
      const promo = moveInput.promotion ? moveInput.promotion.toLowerCase() : null;
      match = legal.find(
        (m) => m.from === moveInput.from && m.to === moveInput.to && (m.promotion || null) === promo
      );
    }

    if (!match) return null;

    const baseSan = this._moveToSan(match, legal);
    const uci =
      squareToAlgebraic(match.from) +
      squareToAlgebraic(match.to) +
      (match.promotion ? match.promotion : '');

    this._applyRaw(match);

    const oppMoves = this.getLegalMoves();
    const isCheck = this.inCheck(this.turn);
    let suffix = '';
    if (isCheck) {
      suffix = oppMoves.length === 0 ? '#' : '+';
    }

    const fenAfter = this.toFen();
    const posKey = this.positionKey();
    const count = (this.positionCounts.get(posKey) || 0) + 1;
    this.positionCounts.set(posKey, count);

    const record = {
      ...match,
      san: baseSan + suffix,
      uci,
      check: isCheck,
      checkmate: isCheck && oppMoves.length === 0,
      fenAfter,
      posKey,
    };

    this.history.push(record);
    return record;
  }

  undoMove() {
    if (this.history.length === 0) return null;
    const last = this.history.pop();
    const count = this.positionCounts.get(last.posKey) || 1;
    if (count <= 1) {
      this.positionCounts.delete(last.posKey);
    } else {
      this.positionCounts.set(last.posKey, count - 1);
    }
    this._unapplyRaw(last);
    return last;
  }

  isInsufficientMaterial() {
    const pieces = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (!p || p.toLowerCase() === 'k') continue;
      pieces.push({ p: p.toLowerCase(), sq });
    }
    if (pieces.length === 0) return true;
    if (pieces.length === 1) {
      return pieces[0].p === 'n' || pieces[0].p === 'b';
    }
    if (pieces.length === 2 && pieces[0].p === 'b' && pieces[1].p === 'b') {
      return isLightSquare(pieces[0].sq) === isLightSquare(pieces[1].sq);
    }
    return false;
  }

  getGameStatus() {
    const legal = this.getLegalMoves();
    const inCheck = this.inCheck(this.turn);

    if (legal.length === 0) {
      if (inCheck) {
        return {
          over: true,
          reason: 'checkmate',
          winner: this.turn === 'w' ? 'b' : 'w',
          result: this.turn === 'w' ? '0-1' : '1-0',
        };
      }
      return {
        over: true,
        reason: 'stalemate',
        winner: null,
        result: '1/2-1/2',
      };
    }

    const posKey = this.positionKey();
    if ((this.positionCounts.get(posKey) || 0) >= 3) {
      return {
        over: true,
        reason: 'repetition',
        winner: null,
        result: '1/2-1/2',
      };
    }

    if (this.halfmoveClock >= 100) {
      return {
        over: true,
        reason: 'fifty_move',
        winner: null,
        result: '1/2-1/2',
      };
    }

    if (this.isInsufficientMaterial()) {
      return {
        over: true,
        reason: 'insufficient',
        winner: null,
        result: '1/2-1/2',
      };
    }

    return {
      over: false,
      inCheck,
      legalCount: legal.length,
    };
  }

  getCapturedAndMaterial() {
    const startCounts = {
      w: { q: 1, r: 2, b: 2, n: 2, p: 8 },
      b: { q: 1, r: 2, b: 2, n: 2, p: 8 },
    };
    const current = {
      w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
      b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    };
    let whiteMat = 0;
    let blackMat = 0;

    for (let i = 0; i < 64; i++) {
      const p = this.board[i];
      if (!p) continue;
      const t = p.toLowerCase();
      if (t === 'k') continue;
      if (isWhitePiece(p)) {
        current.w[t]++;
        whiteMat += PIECE_VALUES[t];
      } else {
        current.b[t]++;
        blackMat += PIECE_VALUES[t];
      }
    }

    const capturedByWhite = []; // black pieces missing
    const capturedByBlack = []; // white pieces missing
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      const missB = Math.max(0, startCounts.b[t] - current.b[t]);
      for (let i = 0; i < missB; i++) capturedByWhite.push(t);
      const missW = Math.max(0, startCounts.w[t] - current.w[t]);
      for (let i = 0; i < missW; i++) capturedByBlack.push(t.toUpperCase());
    }

    return {
      capturedByWhite,
      capturedByBlack,
      diff: whiteMat - blackMat,
    };
  }

  toPgn({ whiteName = 'Jugador', blackName = 'Bot', event = 'Grandmaster Arena' } = {}) {
    const status = this.getGameStatus();
    const result = status.over ? status.result : '*';
    const now = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    const headers = [
      `[Event "${event}"]`,
      `[Site "Grandmaster Arena Web"]`,
      `[Date "${now}"]`,
      `[White "${whiteName}"]`,
      `[Black "${blackName}"]`,
      `[Result "${result}"]`,
    ];
    if (this.initialFen !== INITIAL_FEN) {
      headers.push(`[FEN "${this.initialFen}"]`);
    }

    let movesText = '';
    for (let i = 0; i < this.history.length; i++) {
      if (i % 2 === 0) {
        movesText += `${Math.floor(i / 2) + 1}. `;
      }
      movesText += this.history[i].san + ' ';
    }
    movesText += result;

    return headers.join('\n') + '\n\n' + movesText.trim();
  }
}
