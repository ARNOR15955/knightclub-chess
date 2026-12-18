import {
  ChessGame,
  INITIAL_FEN,
  algebraicToSquare,
  detectOpening,
  pieceColor,
} from './chess-rules.js';
import { BOTS, BOT_CATEGORIES, getBotById } from './bots.js';
import { ChessEngineBridge } from './engine-bridge.js';
import { getPieceSvg } from './pieces.js';
import { sounds } from './sound.js';

const I18N = {
  es: {
    brandTag: 'Arena Bots',
    navBots: 'Bots',
    navMatch: 'Partida',
    navBoard: 'Tablero',
    navRecord: 'Récord',
    boardTheme: 'Estilo del Tablero',
    soundLabel: 'Sonido',
    tabChooseBot: 'Elegir Bot',
    tabMatch: 'Partida',
    playAs: 'Color',
    timeControl: 'Ritmo',
    noClock: 'Sin reloj',
    playCta: 'Jugar',
    newMatch: 'Nueva Partida',
    choosePromo: 'Elige pieza de coronación',
    rematch: 'Revancha',
    reviewBoard: 'Ver Tablero',
    openingLabel: 'Apertura',
    initialPos: 'Posición inicial',
    hint: 'Sugerencia',
    undo: 'Deshacer',
    flip: 'Girar',
    resign: 'Rendirse',
    movesTitle: 'Jugadas',
    reviewingHistory: 'Viendo jugada anterior',
    backToLive: 'Ir al vivo',
    copyPgn: 'Copiar PGN',
    wins: 'Victorias',
    draws: 'Tablas',
    losses: 'Derrotas',
    you: 'Tú',
    thinking: 'Pensando',
    depth: 'Prof.',
    engineStockfish: 'Stockfish 10',
    engineFallback: 'Motor JS',
    engineInit: 'Iniciando...',
    victory: '¡Victoria!',
    defeat: 'Derrota',
    draw: 'Tablas',
    checkmateWin: '¡Jaque mate! Has vencido al bot.',
    checkmateLose: 'Jaque mate. El bot ganó la partida.',
    stalemate: 'Tablas por ahogado.',
    repetition: 'Tablas por triple repetición.',
    fiftyMove: 'Tablas por regla de las 50 jugadas.',
    insufficient: 'Tablas por material insuficiente.',
    timeoutWin: '¡Victoria por tiempo agotado del bot!',
    timeoutLose: 'Tiempo agotado. El bot gana.',
    resigned: 'Te has rendido.',
    copiedFen: 'FEN copiado al portapapeles',
    copiedPgn: 'PGN copiado al portapapeles',
    defeatedTag: 'Vencido',
  },
  en: {
    brandTag: 'Bot Arena',
    navBots: 'Bots',
    navMatch: 'Match',
    navBoard: 'Board',
    navRecord: 'Record',
    boardTheme: 'Board Theme',
    soundLabel: 'Sound',
    tabChooseBot: 'Choose Bot',
    tabMatch: 'Match',
    playAs: 'Side',
    timeControl: 'Clock',
    noClock: 'No clock',
    playCta: 'Play',
    newMatch: 'New Match',
    choosePromo: 'Choose promotion piece',
    rematch: 'Rematch',
    reviewBoard: 'Inspect Board',
    openingLabel: 'Opening',
    initialPos: 'Starting position',
    hint: 'Hint',
    undo: 'Undo',
    flip: 'Flip',
    resign: 'Resign',
    movesTitle: 'Moves',
    reviewingHistory: 'Viewing earlier move',
    backToLive: 'Back to live',
    copyPgn: 'Copy PGN',
    wins: 'Wins',
    draws: 'Draws',
    losses: 'Losses',
    you: 'You',
    thinking: 'Thinking',
    depth: 'D',
    engineStockfish: 'Stockfish 10',
    engineFallback: 'JS Engine',
    engineInit: 'Starting...',
    victory: 'Victory!',
    defeat: 'Defeat',
    draw: 'Draw',
    checkmateWin: 'Checkmate! You defeated the bot.',
    checkmateLose: 'Checkmate. The bot won the game.',
    stalemate: 'Draw by stalemate.',
    repetition: 'Draw by threefold repetition.',
    fiftyMove: 'Draw by 50-move rule.',
    insufficient: 'Draw by insufficient material.',
    timeoutWin: 'Victory! The bot ran out of time.',
    timeoutLose: 'Time out. The bot wins.',
    resigned: 'You resigned.',
    copiedFen: 'FEN copied to clipboard',
    copiedPgn: 'PGN copied to clipboard',
    defeatedTag: 'Beaten',
  },
};

const STORAGE_KEY = 'knightclub_arena_v1';

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function savePersistentState(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function renderDifficultyBars(level) {
  let html = '<span class="diff-bars" aria-label="Dificultad">';
  for (let i = 1; i <= 5; i++) {
    html += `<span class="diff-bar b${i}${i <= level ? ' on' : ''}"></span>`;
  }
  html += '</span>';
  return html;
}

class ChessArenaApp {
  constructor() {
    const saved = loadSavedState() || {};
    this.lang = saved.lang === 'en' ? 'en' : 'es';
    this.theme = saved.theme || 'classic';
    this.soundOn = saved.soundOn !== undefined ? saved.soundOn : true;
    sounds.enabled = this.soundOn;

    this.stats = saved.stats || { wins: 0, draws: 0, losses: 0, defeated: [] };
    this.selectedBotId = saved.selectedBotId || 'mikhail';
    this.preferredColor = 'w';
    this.timeControlStr = '600+5';
    this.activeTab = 'bots'; // 'bots' | 'match'

    // Match runtime state
    this.game = new ChessGame();
    this.engine = new ChessEngineBridge();
    this.activeBot = getBotById(this.selectedBotId);
    this.playerColor = 'w';
    this.flipped = false;
    this.selectedSquare = -1;
    this.legalMovesFromSelected = [];
    this.hintMove = null;
    this.viewPly = null;
    this.botThinking = false;
    this.botThinkingDepth = null;
    this.currentQuoteKey = 'start';
    this.matchEnded = false;
    this.matchId = 0;

    // Clocks
    this.clockConfig = { baseMs: 600000, incMs: 5000, unlimited: false };
    this.clocks = { w: 600000, b: 600000 };
    this.clockInterval = null;
    this.lastTickAt = 0;

    // Eval
    this.evalState = { whiteCp: 0, whiteMate: null };
    this.dragState = null;

    this._cacheDom();
    this._bindEvents();
    this._applyTheme(this.theme);
    this._applyLang();
    this._renderBotCategories();
    this._renderBotPreview();
    this._renderStats();
    this._initEngine();
    this.startNewMatch(false); // initialize board without leaving Bots tab
  }

  _cacheDom() {
    this.el = {
      navItems: document.querySelectorAll('.nav-item[data-nav]'),
      btnNavTheme: document.getElementById('btn-nav-theme'),
      themePopover: document.getElementById('theme-popover'),
      themeOpts: document.querySelectorAll('.theme-opt'),
      engineStatus: document.getElementById('engine-status'),
      engineStatusText: document.getElementById('engine-status-text'),
      btnSound: document.getElementById('btn-sound'),
      soundIcon: document.getElementById('sound-icon'),
      btnLang: document.getElementById('btn-lang'),
      langLabel: document.getElementById('lang-label'),
      botPreviewHeader: document.getElementById('bot-preview-header'),
      panelTabs: document.querySelectorAll('.panel-tab'),
      tabBots: document.getElementById('tab-bots'),
      tabMatch: document.getElementById('tab-match'),
      botCategories: document.getElementById('bot-categories'),
      botsDefeatedBadge: document.getElementById('bots-defeated-badge'),
      moveCountBadge: document.getElementById('move-count-badge'),
      colorPicker: document.getElementById('color-picker'),
      timeControlSelect: document.getElementById('time-control-select'),
      btnStartMatch: document.getElementById('btn-start-match'),
      btnNewFromMatch: document.getElementById('btn-new-from-match'),
      topPlayerBar: document.getElementById('top-player-bar'),
      bottomPlayerBar: document.getElementById('bottom-player-bar'),
      evalBarWhite: document.getElementById('eval-bar-white'),
      evalScoreLabel: document.getElementById('eval-score-label'),
      chessboard: document.getElementById('chessboard'),
      boardArrows: document.getElementById('board-arrows'),
      promotionModal: document.getElementById('promotion-modal'),
      promotionChoices: document.getElementById('promotion-choices'),
      gameoverModal: document.getElementById('gameover-modal'),
      gameoverIcon: document.getElementById('gameover-icon'),
      gameoverTitle: document.getElementById('gameover-title'),
      gameoverSubtitle: document.getElementById('gameover-subtitle'),
      btnRematch: document.getElementById('btn-rematch'),
      btnReviewBoard: document.getElementById('btn-review-board'),
      openingName: document.getElementById('opening-name'),
      btnHint: document.getElementById('btn-hint'),
      btnUndo: document.getElementById('btn-undo'),
      btnFlip: document.getElementById('btn-flip'),
      btnResign: document.getElementById('btn-resign'),
      moveList: document.getElementById('move-list'),
      reviewBanner: document.getElementById('review-banner'),
      btnBackLive: document.getElementById('btn-back-live'),
      navFirst: document.getElementById('nav-first'),
      navPrev: document.getElementById('nav-prev'),
      navNext: document.getElementById('nav-next'),
      navLast: document.getElementById('nav-last'),
      btnCopyFen: document.getElementById('btn-copy-fen'),
      btnCopyPgn: document.getElementById('btn-copy-pgn'),
      btnDownloadPgn: document.getElementById('btn-download-pgn'),
      statsBar: document.getElementById('stats-bar'),
      statWins: document.getElementById('stat-wins'),
      statDraws: document.getElementById('stat-draws'),
      statLosses: document.getElementById('stat-losses'),
      toast: document.getElementById('toast'),
    };
    this.el.soundIcon.textContent = this.soundOn ? '🔊' : '🔇';
  }

  _persist() {
    savePersistentState({
      lang: this.lang,
      theme: this.theme,
      soundOn: this.soundOn,
      stats: this.stats,
      selectedBotId: this.selectedBotId,
    });
  }

  t(key) {
    return I18N[this.lang][key] || key;
  }

  _applyLang() {
    document.documentElement.lang = this.lang;
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      if (I18N[this.lang][key]) {
        node.textContent = I18N[this.lang][key];
      }
    });
    this.el.langLabel.textContent = this.lang === 'es' ? 'ES / EN' : 'EN / ES';
    this._updateEngineStatusBadge();
    this._renderBotCategories();
    this._renderBotPreview();
    this._updateOpeningDisplay();
    this._renderPlayerBars();
  }

  _applyTheme(theme) {
    this.theme = theme;
    document.body.className = `theme-${theme}`;
    this.el.themeOpts.forEach((opt) => {
      opt.classList.toggle('active', opt.dataset.theme === theme);
    });
    this._persist();
  }

  _switchTab(tab) {
    this.activeTab = tab;
    this.el.panelTabs.forEach((btn) => {
      const isTarget = btn.dataset.tab === tab;
      btn.classList.toggle('active', isTarget);
      btn.setAttribute('aria-selected', isTarget ? 'true' : 'false');
    });
    this.el.tabBots.classList.toggle('hidden', tab !== 'bots');
    this.el.tabBots.classList.toggle('active', tab === 'bots');
    this.el.tabMatch.classList.toggle('hidden', tab !== 'match');
    this.el.tabMatch.classList.toggle('active', tab === 'match');

    this.el.navItems.forEach((item) => {
      if (item.dataset.nav === 'bots') item.classList.toggle('active', tab === 'bots');
      else if (item.dataset.nav === 'match') item.classList.toggle('active', tab === 'match');
      else item.classList.remove('active');
    });

    this._renderBotPreview();
  }

  async _initEngine() {
    const type = await this.engine.init();
    this._updateEngineStatusBadge(type);
    this._triggerLiveEval();
  }

  _updateEngineStatusBadge(type = this.engine.engineType) {
    if (type === 'stockfish') {
      this.el.engineStatus.classList.add('ready');
      this.el.engineStatusText.textContent = this.t('engineStockfish');
    } else if (type === 'fallback') {
      this.el.engineStatus.classList.add('ready');
      this.el.engineStatusText.textContent = this.t('engineFallback');
    } else {
      this.el.engineStatus.classList.remove('ready');
      this.el.engineStatusText.textContent = this.t('engineInit');
    }
  }

  _bindEvents() {
    // Left navigation rail
    this.el.navItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nav = btn.dataset.nav;
        if (nav === 'bots') this._switchTab('bots');
        else if (nav === 'match') this._switchTab('match');
        else if (nav === 'stats') {
          this._switchTab('match');
          this.el.statsBar.classList.remove('highlight-pulse');
          void this.el.statsBar.offsetWidth;
          this.el.statsBar.classList.add('highlight-pulse');
        }
      });
    });

    this.el.btnNavTheme.addEventListener('click', (e) => {
      e.stopPropagation();
      this.el.themePopover.classList.toggle('hidden');
    });

    this.el.themeOpts.forEach((opt) => {
      opt.addEventListener('click', () => {
        this._applyTheme(opt.dataset.theme);
        this.el.themePopover.classList.add('hidden');
      });
    });

    document.addEventListener('click', (e) => {
      if (!this.el.themePopover.classList.contains('hidden')) {
        if (!this.el.themePopover.contains(e.target) && e.target !== this.el.btnNavTheme) {
          this.el.themePopover.classList.add('hidden');
        }
      }
    });

    // Right panel tabs
    this.el.panelTabs.forEach((btn) => {
      btn.addEventListener('click', () => this._switchTab(btn.dataset.tab));
    });

    this.el.btnSound.addEventListener('click', () => {
      this.soundOn = !this.soundOn;
      sounds.enabled = this.soundOn;
      this.el.soundIcon.textContent = this.soundOn ? '🔊' : '🔇';
      this._persist();
    });

    this.el.btnLang.addEventListener('click', () => {
      this.lang = this.lang === 'es' ? 'en' : 'es';
      this._applyLang();
      this._persist();
    });

    this.el.colorPicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      this.el.colorPicker.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      this.preferredColor = btn.dataset.color;
    });

    this.el.timeControlSelect.addEventListener('change', (e) => {
      this.timeControlStr = e.target.value;
    });

    this.el.btnStartMatch.addEventListener('click', () => this.startNewMatch(true));
    this.el.btnNewFromMatch.addEventListener('click', () => this.startNewMatch(true));
    this.el.btnRematch.addEventListener('click', () => this.startNewMatch(true));
    this.el.btnReviewBoard.addEventListener('click', () => {
      this.el.gameoverModal.classList.add('hidden');
    });

    this.el.btnFlip.addEventListener('click', () => {
      this.flipped = !this.flipped;
      this._renderBoard();
      this._renderPlayerBars();
      this._renderArrows();
    });

    this.el.btnHint.addEventListener('click', () => this._requestHint());
    this.el.btnUndo.addEventListener('click', () => this._handleUndo());
    this.el.btnResign.addEventListener('click', () => this._handleResign());

    // History navigation
    this.el.navFirst.addEventListener('click', () => this._jumpToPly(0));
    this.el.navPrev.addEventListener('click', () => {
      const cur = this.viewPly === null ? this.game.history.length : this.viewPly;
      this._jumpToPly(Math.max(0, cur - 1));
    });
    this.el.navNext.addEventListener('click', () => {
      if (this.viewPly === null) return;
      this._jumpToPly(this.viewPly + 1);
    });
    this.el.navLast.addEventListener('click', () => this._jumpToPly(null));
    this.el.btnBackLive.addEventListener('click', () => this._jumpToPly(null));

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        const cur = this.viewPly === null ? this.game.history.length : this.viewPly;
        if (cur > 0) this._jumpToPly(cur - 1);
      } else if (e.key === 'ArrowRight') {
        if (this.viewPly !== null) this._jumpToPly(this.viewPly + 1);
      } else if (e.key === 'f' || e.key === 'F') {
        this.flipped = !this.flipped;
        this._renderBoard();
        this._renderPlayerBars();
        this._renderArrows();
      }
    });

    // Export
    this.el.btnCopyFen.addEventListener('click', () => {
      navigator.clipboard?.writeText(this._getDisplayedGame().toFen());
      this._showToast(this.t('copiedFen'));
    });

    this.el.btnCopyPgn.addEventListener('click', () => {
      navigator.clipboard?.writeText(this._buildPgn());
      this._showToast(this.t('copiedPgn'));
    });

    this.el.btnDownloadPgn.addEventListener('click', () => {
      const blob = new Blob([this._buildPgn()], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `knightclub-${this.activeBot.id}.pgn`;
      a.click();
      URL.revokeObjectURL(url);
    });

    // Board interaction
    this.el.chessboard.addEventListener('pointerdown', (e) => this._onBoardPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onWindowPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onWindowPointerUp(e));
  }

  _buildPgn() {
    const wName = this.playerColor === 'w' ? this.t('you') : `${this.activeBot.name} (${this.activeBot.elo})`;
    const bName = this.playerColor === 'b' ? this.t('you') : `${this.activeBot.name} (${this.activeBot.elo})`;
    return this.game.toPgn({ whiteName: wName, blackName: bName, event: 'KnightClub Arena' });
  }

  _showToast(msg) {
    this.el.toast.textContent = msg;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.el.toast.classList.add('hidden'), 2300);
  }

  _renderBotCategories() {
    const defeatedSet = new Set(this.stats.defeated || []);
    this.el.botsDefeatedBadge.textContent = `${defeatedSet.size}/${BOTS.length}`;
    this.el.botCategories.innerHTML = '';

    for (const cat of BOT_CATEGORIES) {
      const groupBots = BOTS.filter((b) => b.category === cat.id);
      if (groupBots.length === 0) continue;

      const groupEl = document.createElement('div');
      groupEl.className = 'cat-group';

      const header = document.createElement('div');
      header.className = 'cat-group-title';
      header.innerHTML = `<span>${cat.icon} ${cat.label[this.lang]}</span><span>${groupBots.filter((b) => defeatedSet.has(b.id)).length}/${groupBots.length}</span>`;
      groupEl.appendChild(header);

      const cardsWrap = document.createElement('div');
      cardsWrap.className = 'cat-cards';

      for (const bot of groupBots) {
        const isDefeated = defeatedSet.has(bot.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `bot-card${bot.id === this.selectedBotId ? ' selected' : ''}`;
        btn.dataset.botId = bot.id;

        btn.innerHTML = `
          <div class="bot-avatar" style="background:${bot.accentBg}; color:${bot.badge}">${bot.icon}</div>
          <div class="bot-card-main">
            <div class="bot-card-top">
              <span class="bot-name">${bot.name}</span>
              <span class="bot-elo" style="color:${bot.badge}">${bot.elo}</span>
            </div>
            <div class="bot-card-bottom">
              <span class="bot-style-mini">${bot.styleIcon} ${bot.title[this.lang]}</span>
              <span style="display:inline-flex;align-items:center;gap:6px;">
                ${isDefeated ? `<span class="defeated-check">✓</span>` : ''}
                ${renderDifficultyBars(bot.difficulty)}
              </span>
            </div>
          </div>
        `;

        btn.addEventListener('click', () => {
          this.selectedBotId = bot.id;
          this._persist();
          this._renderBotCategories();
          this._renderBotPreview();
        });

        cardsWrap.appendChild(btn);
      }

      groupEl.appendChild(cardsWrap);
      this.el.botCategories.appendChild(groupEl);
    }
  }

  _renderBotPreview() {
    // When on the Bots tab, preview the currently selected bot; on Match tab, preview activeBot
    const bot = this.activeTab === 'bots' ? getBotById(this.selectedBotId) : this.activeBot;
    const isActiveMatchBot = bot.id === this.activeBot.id;
    const quote = isActiveMatchBot
      ? bot.quotes[this.lang][this.currentQuoteKey] || bot.quotes[this.lang].start
      : bot.quotes[this.lang].start;

    const thinkingHtml =
      isActiveMatchBot && this.botThinking
        ? `<span class="thinking-pill"><span class="spinner"></span>${
            this.botThinkingDepth ? `${this.t('depth')} ${this.botThinkingDepth}` : this.t('thinking')
          }</span>`
        : '';

    this.el.botPreviewHeader.innerHTML = `
      <div class="preview-top">
        <div class="preview-avatar" style="background:${bot.accentBg}; color:${bot.badge}">${bot.icon}</div>
        <div class="preview-title-wrap">
          <div class="preview-name-line">
            <span class="preview-name">${bot.name}</span>
            <span class="preview-elo-pill" style="color:${bot.badge}">${bot.elo} ELO</span>
          </div>
          <div class="preview-subtitle">
            <span>${bot.tier[this.lang]} · ${bot.title[this.lang]}</span>
            ${renderDifficultyBars(bot.difficulty)}
          </div>
        </div>
      </div>
      <p class="preview-desc">${bot.description[this.lang]}</p>
      <div class="preview-quote-bubble">
        <span>"${quote}"</span>
        ${thinkingHtml}
      </div>
    `;
  }

  _renderStats() {
    this.el.statWins.textContent = this.stats.wins;
    this.el.statDraws.textContent = this.stats.draws;
    this.el.statLosses.textContent = this.stats.losses;
  }

  _parseTimeControl(tcStr) {
    if (!tcStr || tcStr === 'none') {
      return { baseMs: 0, incMs: 0, unlimited: true };
    }
    const [baseSec, incSec] = tcStr.split('+').map((n) => parseInt(n, 10));
    return {
      baseMs: (baseSec || 600) * 1000,
      incMs: (incSec || 0) * 1000,
      unlimited: false,
    };
  }

  startNewMatch(switchToMatchTab = true) {
    this.matchId++;
    this.engine.cancelAll();
    clearInterval(this.clockInterval);
    this.clockInterval = null;

    this.activeBot = getBotById(this.selectedBotId);
    if (this.preferredColor === 'random') {
      this.playerColor = Math.random() < 0.5 ? 'w' : 'b';
    } else {
      this.playerColor = this.preferredColor;
    }

    this.flipped = this.playerColor === 'b';
    this.game = new ChessGame(INITIAL_FEN);
    this.selectedSquare = -1;
    this.legalMovesFromSelected = [];
    this.hintMove = null;
    this.viewPly = null;
    this.botThinking = false;
    this.botThinkingDepth = null;
    this.currentQuoteKey = 'start';
    this.matchEnded = false;
    this.evalState = { whiteCp: 0, whiteMate: null };

    this.clockConfig = this._parseTimeControl(this.timeControlStr);
    this.clocks = {
      w: this.clockConfig.baseMs,
      b: this.clockConfig.baseMs,
    };
    this.lastTickAt = 0;

    this.el.gameoverModal.classList.add('hidden');
    this.el.promotionModal.classList.add('hidden');
    this.el.reviewBanner.classList.add('hidden');

    if (switchToMatchTab) {
      this._switchTab('match');
    } else {
      this._renderBotPreview();
    }

    this._renderEvalBar();
    this._updateOpeningDisplay();
    this._renderMoveHistory();
    this._renderPlayerBars();
    this._renderBoard();
    this._renderArrows();
    this._updateControlButtons();

    if (this.game.turn !== this.playerColor) {
      this._scheduleBotTurn();
    }
  }

  _setBotQuote(eventKey) {
    this.currentQuoteKey = eventKey;
    this._renderBotPreview();
  }

  _setBotThinking(active, depth = null) {
    this.botThinking = active;
    this.botThinkingDepth = depth;
    this._renderBotPreview();
  }

  _startClockLoopIfNeeded() {
    if (this.clockConfig.unlimited || this.clockInterval || this.matchEnded) return;
    if (this.game.history.length === 0) return;

    this.lastTickAt = performance.now();
    this.clockInterval = setInterval(() => {
      if (this.matchEnded) {
        clearInterval(this.clockInterval);
        this.clockInterval = null;
        return;
      }
      const now = performance.now();
      const dt = now - this.lastTickAt;
      this.lastTickAt = now;

      const side = this.game.turn;
      this.clocks[side] = Math.max(0, this.clocks[side] - dt);
      this._updateClockDisplays();

      if (this.clocks[side] <= 0) {
        this._endByTimeout(side);
      }
    }, 100);
  }

  _formatClock(ms) {
    if (this.clockConfig.unlimited) return '∞';
    const totalSec = Math.ceil(ms / 1000);
    if (ms < 10000) return (ms / 1000).toFixed(1) + 's';
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  _renderPlayerBars() {
    const mat = this._getDisplayedGame().getCapturedAndMaterial();

    const makeBarData = (color) => {
      const isPlayer = color === this.playerColor;
      const caps = color === 'w' ? mat.capturedByWhite : mat.capturedByBlack;
      const adv = color === 'w' ? mat.diff : -mat.diff;
      return {
        color,
        name: isPlayer ? this.t('you') : this.activeBot.name,
        elo: isPlayer ? (color === 'w' ? '♔' : '♚') : `${this.activeBot.elo}`,
        icon: isPlayer ? (color === 'w' ? '♔' : '♚') : this.activeBot.icon,
        accentBg: isPlayer ? 'rgba(129, 182, 76, 0.16)' : this.activeBot.accentBg,
        caps,
        adv,
      };
    };

    const topColor = this.flipped ? 'w' : 'b';
    const bottomColor = this.flipped ? 'b' : 'w';

    this._renderSinglePlayerBar(this.el.topPlayerBar, makeBarData(topColor));
    this._renderSinglePlayerBar(this.el.bottomPlayerBar, makeBarData(bottomColor));
  }

  _renderSinglePlayerBar(container, info) {
    const isTurn = !this.matchEnded && this.viewPly === null && this.game.turn === info.color;
    const isLow = !this.clockConfig.unlimited && this.clocks[info.color] < 15000;
    const capsHtml = info.caps.map((p) => `<span class="cap-piece-mini">${getPieceSvg(p)}</span>`).join('');
    const advHtml = info.adv > 0 ? `<span class="mat-diff">+${info.adv}</span>` : '';

    container.innerHTML = `
      <div class="player-meta">
        <div class="player-badge" style="background:${info.accentBg}">${info.icon}</div>
        <div>
          <div class="player-name-row">
            <span class="player-name">${info.name}</span>
            <span class="player-elo">${info.elo}</span>
          </div>
          <div class="captured-row">${capsHtml}${advHtml}</div>
        </div>
      </div>
      <div class="clock-box ${isTurn ? 'active-turn' : ''} ${isLow ? 'low-time' : ''}" data-clock-color="${info.color}">
        ${this._formatClock(this.clocks[info.color])}
      </div>
    `;
  }

  _updateClockDisplays() {
    document.querySelectorAll('[data-clock-color]').forEach((box) => {
      const c = box.dataset.clockColor;
      box.textContent = this._formatClock(this.clocks[c]);
      box.classList.toggle('low-time', !this.clockConfig.unlimited && this.clocks[c] < 15000);
    });
  }

  _getDisplayedGame() {
    if (this.viewPly === null || this.viewPly >= this.game.history.length) {
      return this.game;
    }
    const snapshot = new ChessGame(INITIAL_FEN);
    for (let i = 0; i < this.viewPly; i++) {
      snapshot.makeMove(this.game.history[i].uci);
    }
    return snapshot;
  }

  _sqToVisual(sq) {
    const r = sq >> 3;
    const f = sq & 7;
    return { vRow: this.flipped ? 7 - r : r, vCol: this.flipped ? 7 - f : f };
  }

  _visualToSq(vRow, vCol) {
    const r = this.flipped ? 7 - vRow : vRow;
    const f = this.flipped ? 7 - vCol : vCol;
    return r * 8 + f;
  }

  _renderBoard() {
    const g = this._getDisplayedGame();
    const isLive = this.viewPly === null;
    const lastMove = isLive
      ? this.game.history[this.game.history.length - 1]
      : this.viewPly > 0
      ? this.game.history[this.viewPly - 1]
      : null;

    const checkedKingSq = g.inCheck(g.turn) ? g.findKing(g.turn) : -1;
    const legalTargets = new Map();
    if (isLive) {
      for (const m of this.legalMovesFromSelected) legalTargets.set(m.to, m);
    }

    this.el.chessboard.innerHTML = '';

    for (let vRow = 0; vRow < 8; vRow++) {
      for (let vCol = 0; vCol < 8; vCol++) {
        const sq = this._visualToSq(vRow, vCol);
        const r = sq >> 3;
        const f = sq & 7;
        const isLight = (r + f) % 2 === 0;

        const cell = document.createElement('div');
        cell.className = `square ${isLight ? 'light' : 'dark'}`;
        cell.dataset.sq = sq;

        if (lastMove && (lastMove.from === sq || lastMove.to === sq)) cell.classList.add('last-move');
        if (isLive && this.selectedSquare === sq) cell.classList.add('selected');
        if (checkedKingSq === sq) cell.classList.add('in-check');

        if (vCol === 0) {
          const rankLbl = document.createElement('span');
          rankLbl.className = 'coord-rank';
          rankLbl.textContent = '87654321'[r];
          cell.appendChild(rankLbl);
        }
        if (vRow === 7) {
          const fileLbl = document.createElement('span');
          fileLbl.className = 'coord-file';
          fileLbl.textContent = 'abcdefgh'[f];
          cell.appendChild(fileLbl);
        }

        const piece = g.board[sq];
        if (piece) {
          const pWrap = document.createElement('div');
          pWrap.className = 'piece-wrap';
          pWrap.innerHTML = getPieceSvg(piece);
          cell.appendChild(pWrap);
        }

        if (legalTargets.has(sq)) {
          const marker = document.createElement('div');
          marker.className = piece ? 'legal-capture' : 'legal-dot';
          cell.appendChild(marker);
        }

        this.el.chessboard.appendChild(cell);
      }
    }
  }

  _renderArrows() {
    const svg = this.el.boardArrows;
    const defs = svg.querySelector('defs');
    svg.innerHTML = '';
    if (defs) svg.appendChild(defs);

    if (!this.hintMove || this.viewPly !== null) return;

    const fromV = this._sqToVisual(this.hintMove.from);
    const toV = this._sqToVisual(this.hintMove.to);
    const x1 = fromV.vCol * 100 + 50;
    const y1 = fromV.vRow * 100 + 50;
    const x2 = toV.vCol * 100 + 50;
    const y2 = toV.vRow * 100 + 50;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ex = x2 - (dx / len) * 18;
    const ey = y2 - (dy / len) * 18;

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', ex);
    line.setAttribute('y2', ey);
    line.setAttribute('stroke', 'rgba(129, 182, 76, 0.88)');
    line.setAttribute('stroke-width', '14');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('marker-end', 'url(#arrow-head-hint)');
    svg.appendChild(line);
  }

  _onBoardPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.matchEnded || this.viewPly !== null || this.botThinking) return;
    if (this.game.turn !== this.playerColor) return;

    const sqEl = e.target.closest('.square');
    if (!sqEl) return;
    const sq = parseInt(sqEl.dataset.sq, 10);
    const piece = this.game.board[sq];

    if (this.selectedSquare !== -1 && this.legalMovesFromSelected.some((m) => m.to === sq)) {
      this._attemptPlayerMove(this.selectedSquare, sq);
      return;
    }

    if (piece && pieceColor(piece) === this.playerColor) {
      this.selectedSquare = sq;
      this.legalMovesFromSelected = this.game.getLegalMoves(sq);
      this._renderBoard();

      const pieceWrap = this.el.chessboard.querySelector(`.square[data-sq="${sq}"] .piece-wrap`);
      const boardRect = this.el.chessboard.getBoundingClientRect();
      this.dragState = {
        fromSq: sq,
        piece,
        startX: e.clientX,
        startY: e.clientY,
        dragging: false,
        ghost: null,
        sqSize: boardRect.width / 8,
        pieceWrap,
      };
    } else {
      this.selectedSquare = -1;
      this.legalMovesFromSelected = [];
      this._renderBoard();
    }
  }

  _onWindowPointerMove(e) {
    if (!this.dragState) return;
    const dx = e.clientX - this.dragState.startX;
    const dy = e.clientY - this.dragState.startY;

    if (!this.dragState.dragging && Math.hypot(dx, dy) > 6) {
      this.dragState.dragging = true;
      if (this.dragState.pieceWrap) this.dragState.pieceWrap.classList.add('dragging-source');
      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.style.width = `${this.dragState.sqSize * 0.92}px`;
      ghost.style.height = `${this.dragState.sqSize * 0.92}px`;
      ghost.innerHTML = getPieceSvg(this.dragState.piece);
      document.body.appendChild(ghost);
      this.dragState.ghost = ghost;
    }

    if (this.dragState.dragging && this.dragState.ghost) {
      this.dragState.ghost.style.left = `${e.clientX}px`;
      this.dragState.ghost.style.top = `${e.clientY}px`;
    }
  }

  _onWindowPointerUp(e) {
    if (!this.dragState) return;
    const ds = this.dragState;
    this.dragState = null;

    if (ds.ghost) ds.ghost.remove();
    if (ds.pieceWrap) ds.pieceWrap.classList.remove('dragging-source');

    if (ds.dragging) {
      const targetEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.square');
      if (targetEl) {
        const toSq = parseInt(targetEl.dataset.sq, 10);
        if (toSq !== ds.fromSq && this.legalMovesFromSelected.some((m) => m.to === toSq)) {
          this._attemptPlayerMove(ds.fromSq, toSq);
          return;
        }
      }
      this._renderBoard();
    }
  }

  async _attemptPlayerMove(fromSq, toSq) {
    const matching = this.legalMovesFromSelected.filter((m) => m.from === fromSq && m.to === toSq);
    if (matching.length === 0) return;

    let promotion = null;
    if (matching.some((m) => m.promotion)) {
      promotion = await this._promptPromotion(this.playerColor);
    }

    const record = this.game.makeMove({ from: fromSq, to: toSq, promotion });
    if (!record) return;

    if (this.activeTab === 'bots') {
      this._switchTab('match');
    }

    this._onMoveCommitted(record, true);
  }

  _promptPromotion(color) {
    return new Promise((resolve) => {
      this.el.promotionChoices.innerHTML = '';
      for (const p of ['q', 'r', 'b', 'n']) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'promo-btn';
        btn.innerHTML = getPieceSvg(color === 'w' ? p.toUpperCase() : p);
        btn.addEventListener('click', () => {
          this.el.promotionModal.classList.add('hidden');
          resolve(p);
        });
        this.el.promotionChoices.appendChild(btn);
      }
      this.el.promotionModal.classList.remove('hidden');
    });
  }

  _onMoveCommitted(record, isHumanMove) {
    this.selectedSquare = -1;
    this.legalMovesFromSelected = [];
    this.hintMove = null;
    this.viewPly = null;

    const movedColor = isHumanMove ? this.playerColor : this.playerColor === 'w' ? 'b' : 'w';
    if (!this.clockConfig.unlimited && this.game.history.length > 1) {
      this.clocks[movedColor] += this.clockConfig.incMs;
    }

    if (record.check) sounds.playCheck();
    else if (record.castle) sounds.playCastle();
    else if (record.captured) sounds.playCapture();
    else sounds.playMove();

    this._startClockLoopIfNeeded();
    this._renderBoard();
    this._renderArrows();
    this._renderMoveHistory();
    this._renderPlayerBars();
    this._updateOpeningDisplay();
    this._updateControlButtons();

    const status = this.game.getGameStatus();
    if (status.over) {
      this._finishGame(status);
      return;
    }

    if (!isHumanMove) {
      if (record.checkmate || record.check) this._setBotQuote('check');
      else if (record.captured) this._setBotQuote('capture');
    }

    this._triggerLiveEval();

    if (this.game.turn !== this.playerColor) {
      this._scheduleBotTurn();
    }
  }

  async _scheduleBotTurn() {
    const curMatch = this.matchId;
    this._setBotThinking(true);

    const res = await this.engine.getBotMove(this.game, this.activeBot, (info) => {
      if (curMatch !== this.matchId) return;
      this._setBotThinking(true, info.depth);
      if (info.cp !== null || info.mate !== null) {
        const turn = this.game.turn;
        this.evalState = {
          whiteCp: info.cp !== null ? (turn === 'w' ? info.cp : -info.cp) : 0,
          whiteMate: info.mate !== null ? (turn === 'w' ? info.mate : -info.mate) : null,
        };
        this._renderEvalBar();
      }
    });

    if (curMatch !== this.matchId || this.matchEnded) return;
    this._setBotThinking(false);

    if (!res || res.cancelled || !res.bestmove) return;

    const record = this.game.makeMove(res.bestmove);
    if (record) this._onMoveCommitted(record, false);
  }

  async _triggerLiveEval() {
    if (this.matchEnded) return;
    const fen = this.game.toFen();
    const turn = this.game.turn;
    const res = await this.engine.analyzePosition(fen, turn, { depth: 11, movetime: 400 });
    if (!res || this.game.toFen() !== fen) return;
    this.evalState = { whiteCp: res.whiteCp, whiteMate: res.whiteMate };
    this._renderEvalBar();

    if (this.game.history.length > 6 && res.whiteMate === null) {
      const botAdv = this.playerColor === 'w' ? -res.whiteCp : res.whiteCp;
      if (botAdv > 320 && Math.random() < 0.35) this._setBotQuote('winning');
      else if (botAdv < -320 && Math.random() < 0.35) this._setBotQuote('losing');
    }
  }

  _renderEvalBar() {
    const { whiteCp, whiteMate } = this.evalState;
    let pct = 50;
    let label = '0.0';

    if (whiteMate !== null) {
      pct = whiteMate > 0 ? 100 : 0;
      label = `${whiteMate > 0 ? '' : '-'}M${Math.abs(whiteMate)}`;
    } else {
      const pawns = whiteCp / 100;
      pct = 50 + 50 * (2 / (1 + Math.exp(-0.0038 * whiteCp)) - 1);
      pct = Math.max(4, Math.min(96, pct));
      label = (pawns > 0 ? '+' : '') + pawns.toFixed(1);
    }

    this.el.evalBarWhite.style.height = `${pct}%`;
    this.el.evalScoreLabel.textContent = label;
  }

  async _requestHint() {
    if (this.matchEnded || this.botThinking || this.viewPly !== null) return;
    if (this.game.turn !== this.playerColor) return;

    const fen = this.game.toFen();
    const res = await this.engine.analyzePosition(fen, this.game.turn, { depth: 13, movetime: 650 });
    if (!res || !res.bestmove || this.game.toFen() !== fen) return;

    const from = algebraicToSquare(res.bestmove.slice(0, 2));
    const to = algebraicToSquare(res.bestmove.slice(2, 4));
    this.hintMove = { from, to };
    this._renderArrows();
  }

  _handleUndo() {
    if (this.matchEnded || this.game.history.length === 0) return;

    this.engine.cancelAll();
    this._setBotThinking(false);
    this.hintMove = null;
    this.viewPly = null;

    if (this.game.turn === this.playerColor && this.game.history.length >= 2) {
      this.game.undoMove();
      this.game.undoMove();
    } else if (this.game.turn !== this.playerColor) {
      this.game.undoMove();
    } else {
      return;
    }

    this.selectedSquare = -1;
    this.legalMovesFromSelected = [];
    this._renderBoard();
    this._renderArrows();
    this._renderMoveHistory();
    this._renderPlayerBars();
    this._updateOpeningDisplay();
    this._updateControlButtons();
    this._triggerLiveEval();
  }

  _handleResign() {
    if (this.matchEnded) return;
    this.engine.cancelAll();
    this._setBotThinking(false);
    const botColor = this.playerColor === 'w' ? 'b' : 'w';
    this._finishGame({ over: true, reason: 'resign', winner: botColor });
  }

  _endByTimeout(loserColor) {
    this.engine.cancelAll();
    this._setBotThinking(false);
    const winner = loserColor === 'w' ? 'b' : 'w';
    this._finishGame({ over: true, reason: 'timeout', winner });
  }

  _finishGame(status) {
    this.matchEnded = true;
    clearInterval(this.clockInterval);
    this.clockInterval = null;
    this._setBotThinking(false);
    this._updateControlButtons();
    this._renderPlayerBars();

    const playerWon = status.winner === this.playerColor;
    const isDraw = status.winner === null;

    let icon = '🤝';
    let title = this.t('draw');
    let sub = this.t(status.reason) || '';

    if (playerWon) {
      icon = '🏆';
      title = this.t('victory');
      if (status.reason === 'checkmate') sub = this.t('checkmateWin');
      else if (status.reason === 'timeout') sub = this.t('timeoutWin');

      this.stats.wins++;
      if (!this.stats.defeated.includes(this.activeBot.id)) {
        this.stats.defeated.push(this.activeBot.id);
      }
      this._setBotQuote('lose');
      sounds.playGameEnd(true);
    } else if (isDraw) {
      this.stats.draws++;
      if (status.reason === 'stalemate') sub = this.t('stalemate');
      else if (status.reason === 'repetition') sub = this.t('repetition');
      else if (status.reason === 'fifty_move') sub = this.t('fiftyMove');
      else if (status.reason === 'insufficient') sub = this.t('insufficient');
      sounds.playGameEnd(false);
    } else {
      icon = '🤖';
      title = this.t('defeat');
      if (status.reason === 'checkmate') sub = this.t('checkmateLose');
      else if (status.reason === 'timeout') sub = this.t('timeoutLose');
      else if (status.reason === 'resign') sub = this.t('resigned');

      this.stats.losses++;
      this._setBotQuote('win');
      sounds.playGameEnd(false);
    }

    if (status.reason === 'checkmate') {
      this.evalState = { whiteCp: 0, whiteMate: status.winner === 'w' ? 1 : -1 };
      this._renderEvalBar();
    }

    this._persist();
    this._renderStats();
    this._renderBotCategories();

    this.el.gameoverIcon.textContent = icon;
    this.el.gameoverTitle.textContent = title;
    this.el.gameoverSubtitle.textContent = sub;
    this.el.gameoverModal.classList.remove('hidden');
  }

  _updateOpeningDisplay() {
    const uciMoves = this.game.history.map((h) => h.uci);
    const op = detectOpening(uciMoves);
    this.el.openingName.textContent = op ? `${op.eco} · ${op[this.lang]}` : this.t('initialPos');
  }

  _renderMoveHistory() {
    const hist = this.game.history;
    const activePly = this.viewPly === null ? hist.length : this.viewPly;
    this.el.moveCountBadge.textContent = `${Math.ceil(hist.length / 2)}`;
    this.el.moveList.innerHTML = '';

    for (let i = 0; i < hist.length; i += 2) {
      const row = document.createElement('div');
      row.className = 'move-row';

      const num = document.createElement('span');
      num.className = 'move-num';
      num.textContent = `${Math.floor(i / 2) + 1}.`;
      row.appendChild(num);

      const wBtn = document.createElement('button');
      wBtn.type = 'button';
      wBtn.className = `move-cell${activePly === i + 1 ? ' active-ply' : ''}`;
      wBtn.textContent = hist[i].san;
      wBtn.addEventListener('click', () => this._jumpToPly(i + 1));
      row.appendChild(wBtn);

      if (hist[i + 1]) {
        const bBtn = document.createElement('button');
        bBtn.type = 'button';
        bBtn.className = `move-cell${activePly === i + 2 ? ' active-ply' : ''}`;
        bBtn.textContent = hist[i + 1].san;
        bBtn.addEventListener('click', () => this._jumpToPly(i + 2));
        row.appendChild(bBtn);
      } else {
        row.appendChild(document.createElement('span'));
      }

      this.el.moveList.appendChild(row);
    }

    if (this.viewPly === null) {
      this.el.moveList.scrollTop = this.el.moveList.scrollHeight;
    }
  }

  _jumpToPly(ply) {
    if (ply === null || ply >= this.game.history.length) {
      this.viewPly = null;
      this.el.reviewBanner.classList.add('hidden');
    } else {
      this.viewPly = Math.max(0, ply);
      this.el.reviewBanner.classList.remove('hidden');
    }
    this.selectedSquare = -1;
    this.legalMovesFromSelected = [];
    this._renderBoard();
    this._renderArrows();
    this._renderMoveHistory();
    this._renderPlayerBars();
  }

  _updateControlButtons() {
    const canAct = !this.matchEnded;
    this.el.btnHint.disabled = !canAct || this.game.turn !== this.playerColor;
    this.el.btnUndo.disabled = !canAct || this.game.history.length < (this.game.turn === this.playerColor ? 2 : 1);
    this.el.btnResign.disabled = !canAct;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.chessArena = new ChessArenaApp();
});
