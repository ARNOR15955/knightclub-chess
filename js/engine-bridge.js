/**
 * Engine Bridge: Manages Stockfish 10 Web Workers (Bot + Live Evaluator/Hint)
 * with automatic fallback to fallback-worker.js if needed.
 */

class StockfishSession {
  constructor(workerPath = './vendor/stockfish.js') {
    this.workerPath = workerPath;
    this.worker = null;
    this.ready = false;
    this.failed = false;
    this.queue = [];
    this.activeJob = null;
    this.initPromise = null;
  }

  init() {
    if (this.initPromise) return this.initPromise;
    this.initPromise = new Promise((resolve) => {
      try {
        this.worker = new Worker(this.workerPath);
        const timer = setTimeout(() => {
          if (!this.ready) {
            this.failed = true;
            resolve(false);
          }
        }, 4500);

        this.worker.onmessage = (e) => {
          const line = typeof e.data === 'string' ? e.data : '';
          if (!this.ready) {
            if (line === 'uciok') {
              this.worker.postMessage('isready');
            } else if (line === 'readyok') {
              clearTimeout(timer);
              this.ready = true;
              resolve(true);
            }
            return;
          }
          this._handleLine(line);
        };

        this.worker.onerror = () => {
          clearTimeout(timer);
          this.failed = true;
          resolve(false);
        };

        this.worker.postMessage('uci');
      } catch {
        this.failed = true;
        resolve(false);
      }
    });
    return this.initPromise;
  }

  _handleLine(line) {
    if (!this.activeJob) return;
    const job = this.activeJob;

    if (line.startsWith('info ')) {
      const depthMatch = line.match(/\bdepth (\d+)/);
      const multipvMatch = line.match(/\bmultipv (\d+)/);
      const cpMatch = line.match(/\bscore cp (-?\d+)/);
      const mateMatch = line.match(/\bscore mate (-?\d+)/);
      const pvMatch = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);

      const pvIdx = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;
      const depth = depthMatch ? parseInt(depthMatch[1], 10) : 0;

      if (pvMatch) {
        const info = {
          depth,
          cp: cpMatch ? parseInt(cpMatch[1], 10) : null,
          mate: mateMatch ? parseInt(mateMatch[1], 10) : null,
          move: pvMatch[1],
        };
        job.pvs.set(pvIdx, info);
        if (pvIdx === 1 && job.onInfo) {
          job.onInfo(info);
        }
      }
    } else if (line.startsWith('bestmove ')) {
      const parts = line.split(/\s+/);
      const bestmove = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
      const primaryPv = job.pvs.get(1) || null;
      const allPvs = Array.from(job.pvs.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, v]) => v);

      this.activeJob = null;
      clearTimeout(job.timeout);
      job.resolve({ bestmove, primaryPv, allPvs });
      this._pump();
    }
  }

  cancelAll() {
    while (this.queue.length > 0) {
      const j = this.queue.shift();
      j.resolve({ cancelled: true });
    }
    if (this.activeJob && this.worker) {
      this.activeJob.cancelled = true;
      this.worker.postMessage('stop');
    }
  }

  runSearch({ fen, skillLevel = 20, contempt = 0, depth = 12, movetime = 1000, multiPV = 1, onInfo = null }) {
    return new Promise((resolve) => {
      this.queue.push({ fen, skillLevel, contempt, depth, movetime, multiPV, onInfo, resolve, pvs: new Map() });
      this._pump();
    });
  }

  _pump() {
    if (this.activeJob || this.queue.length === 0 || !this.ready) return;
    const job = this.queue.shift();
    this.activeJob = job;

    const w = this.worker;
    w.postMessage(`setoption name Skill Level value ${job.skillLevel}`);
    w.postMessage(`setoption name Contempt value ${job.contempt}`);
    w.postMessage(`setoption name MultiPV value ${job.multiPV}`);
    w.postMessage(`position fen ${job.fen}`);
    w.postMessage(`go depth ${job.depth} movetime ${job.movetime}`);

    job.timeout = setTimeout(() => {
      if (this.activeJob === job) {
        w.postMessage('stop');
      }
    }, (job.movetime || 1500) + 2500);
  }
}

export class ChessEngineBridge {
  constructor() {
    this.botSession = new StockfishSession('./vendor/stockfish.js');
    this.evalSession = new StockfishSession('./vendor/stockfish.js');
    this.fallbackWorker = null;
    this.fallbackSeq = 0;
    this.fallbackPending = new Map();
    this.engineType = 'initializing';
  }

  async init() {
    const [okBot, okEval] = await Promise.all([
      this.botSession.init(),
      this.evalSession.init(),
    ]);
    if (okBot && okEval) {
      this.engineType = 'stockfish';
    } else {
      this.engineType = 'fallback';
      this._ensureFallback();
    }
    return this.engineType;
  }

  _ensureFallback() {
    if (this.fallbackWorker) return;
    this.fallbackWorker = new Worker('./js/fallback-worker.js');
    this.fallbackWorker.onmessage = (e) => {
      const { id, bestmove, scoreCp } = e.data;
      const resolver = this.fallbackPending.get(id);
      if (resolver) {
        this.fallbackPending.delete(id);
        resolver({ bestmove, scoreCp });
      }
    };
  }

  _runFallback(fen, depth, movetime, blunderChance = 0) {
    this._ensureFallback();
    return new Promise((resolve) => {
      const id = ++this.fallbackSeq;
      this.fallbackPending.set(id, resolve);
      this.fallbackWorker.postMessage({ id, fen, depth, movetime, blunderChance });
    });
  }

  _pickBookMove(game, bot) {
    if (!bot.openingBook) return null;
    const uciHist = game.history.map((h) => h.uci);
    if (uciHist.length === 0 && bot.openingBook.w?.length) {
      const choice = bot.openingBook.w[Math.floor(Math.random() * bot.openingBook.w.length)];
      return choice.split(' ')[0];
    }
    if (uciHist.length === 1) {
      const first = uciHist[0];
      let pool = null;
      if (first === 'e2e4' && bot.openingBook.b_e4) pool = bot.openingBook.b_e4;
      else if (first === 'd2d4' && bot.openingBook.b_d4) pool = bot.openingBook.b_d4;
      if (pool && pool.length) {
        return pool[Math.floor(Math.random() * pool.length)];
      }
    }
    // Check multi-move book lines
    const prefix = uciHist.join(' ');
    for (const line of bot.openingBook.w || []) {
      const parts = line.split(' ');
      if (parts.length > uciHist.length && line.startsWith(prefix + ' ')) {
        return parts[uciHist.length];
      }
    }
    return null;
  }

  async getBotMove(game, bot, onInfo = null) {
    const legalMoves = game.getLegalMoves();
    if (legalMoves.length === 0) return null;

    // 1. Check bot's curated opening repertoire on early plies
    const bookMove = this._pickBookMove(game, bot);
    if (bookMove) {
      const isLegal = legalMoves.some((m) => {
        const uci =
          'abcdefgh'[m.from & 7] + '87654321'[m.from >> 3] +
          'abcdefgh'[m.to & 7] + '87654321'[m.to >> 3] + (m.promotion || '');
        return uci === bookMove;
      });
      if (isLegal) {
        await new Promise((r) => setTimeout(r, 240));
        return { bestmove: bookMove, fromBook: true };
      }
    }

    const fen = game.toFen();
    const cfg = bot.stockfish;

    if (this.botSession.ready && !this.botSession.failed) {
      const useMultiPV = cfg.blunderChance > 0 ? 3 : 1;
      const res = await this.botSession.runSearch({
        fen,
        skillLevel: cfg.skillLevel,
        contempt: cfg.contempt,
        depth: cfg.depth,
        movetime: cfg.movetime,
        multiPV: useMultiPV,
        onInfo,
      });

      if (res.cancelled) return { cancelled: true };

      let chosen = res.bestmove;
      if (cfg.blunderChance > 0 && res.allPvs?.length > 1 && Math.random() < cfg.blunderChance) {
        const alt = res.allPvs[Math.min(res.allPvs.length - 1, 1 + Math.floor(Math.random() * 2))];
        if (alt?.move) chosen = alt.move;
      }

      return {
        bestmove: chosen,
        info: res.primaryPv,
        engine: 'stockfish',
      };
    }

    // Fallback engine
    const fb = await this._runFallback(fen, Math.min(cfg.depth, 6), cfg.movetime, cfg.blunderChance);
    return {
      bestmove: fb.bestmove,
      info: { cp: fb.scoreCp, depth: Math.min(cfg.depth, 6), move: fb.bestmove },
      engine: 'fallback',
    };
  }

  async analyzePosition(fen, turn, { depth = 11, movetime = 450 } = {}) {
    if (this.evalSession.ready && !this.evalSession.failed) {
      this.evalSession.cancelAll();
      const res = await this.evalSession.runSearch({
        fen,
        skillLevel: 20,
        contempt: 0,
        depth,
        movetime,
        multiPV: 1,
      });
      if (res.cancelled) return null;
      const pv = res.primaryPv;
      // Convert score to White's perspective
      let whiteCp = 0;
      let whiteMate = null;
      if (pv) {
        if (pv.mate !== null) {
          whiteMate = turn === 'w' ? pv.mate : -pv.mate;
        } else if (pv.cp !== null) {
          whiteCp = turn === 'w' ? pv.cp : -pv.cp;
        }
      }
      return {
        bestmove: res.bestmove,
        whiteCp,
        whiteMate,
        depth: pv?.depth || depth,
      };
    }

    const fb = await this._runFallback(fen, 4, 300, 0);
    const whiteCp = turn === 'w' ? fb.scoreCp : -fb.scoreCp;
    return {
      bestmove: fb.bestmove,
      whiteCp,
      whiteMate: null,
      depth: 4,
    };
  }

  cancelAll() {
    this.botSession.cancelAll();
    this.evalSession.cancelAll();
  }
}
