/**
 * Anion & Kation — Flashcard, Quiz (Solo & Duel), & Reference Table
 * Vanilla JS, zero dependencies, safe DOM rendering.
 */
(() => {
  'use strict';

  const STORAGE_KEYS = {
    theme: 'ak_theme_v1',
    starred: 'ak_starred_v1',
    bestSolo: 'ak_best_solo_v1'
  };

  // ==================== Storage Helpers ====================
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }

  // ==================== State ====================
  const state = {
    activeTab: 'flashcard',
    starred: new Set(readJSON(STORAGE_KEYS.starred, [])),
    bestSolo: readJSON(STORAGE_KEYS.bestSolo, null),

    // Flashcard state
    fcFilter: 'all',
    fcDirection: 'random',
    fcDeck: [],
    fcDirections: [],
    fcIndex: 0,
    fcFlipped: false,

    // Reference state
    refFilter: 'all',
    refQuery: '',

    // Quiz state
    quiz: null,
    timerInterval: null,
    timerRemaining: 0
  };

  // ==================== DOM Refs ====================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    deckSummary: $('#deck-summary'),
    themeToggle: $('#theme-toggle'),
    announcer: $('#live-announcer'),
    tabs: $$('.tab-btn'),
    panels: $$('.tab-panel'),

    // Flashcard
    fcFilterBtns: $$('[data-fc-filter]'),
    fcStarredCount: $('#fc-starred-count'),
    fcDirection: $('#fc-direction'),
    fcProgressText: $('#fc-progress-text'),
    fcProgressBar: $('#fc-progress-bar'),
    fcShuffleBtn: $('#fc-shuffle-btn'),
    fcEmpty: $('#fc-empty'),
    fcResetFilterBtn: $('#fc-reset-filter-btn'),
    fcStage: $('#fc-stage'),
    flashcard: $('#flashcard'),
    fcFrontFace: $('.flashcard-front'),
    fcBackFace: $('.flashcard-back'),
    fcFrontBadge: $('#fc-front-badge'),
    fcBackBadge: $('#fc-back-badge'),
    fcFrontLabel: $('#fc-front-label'),
    fcBackLabel: $('#fc-back-label'),
    fcFrontMain: $('#fc-front-main'),
    fcBackMain: $('#fc-back-main'),
    fcBackAlt: $('#fc-back-alt'),
    fcBackNote: $('#fc-back-note'),
    fcStarBtn: $('#fc-star-btn'),
    fcPrevBtn: $('#fc-prev-btn'),
    fcFlipBtn: $('#fc-flip-btn'),
    fcNextBtn: $('#fc-next-btn'),

    // Quiz setup
    quizSetup: $('#quiz-setup'),
    playerModeRadios: $$('input[name="player-mode"]'),
    quizFormatRadios: $$('input[name="quiz-format"]'),
    soloFields: $('#solo-fields'),
    duoFields: $('#duo-fields'),
    soloName: $('#input-solo-name'),
    p1Name: $('#input-p1-name'),
    p2Name: $('#input-p2-name'),
    quizFilter: $('#quiz-filter'),
    quizStarredOption: $('#quiz-starred-option'),
    quizDirection: $('#quiz-direction'),
    quizCount: $('#quiz-count'),
    quizCountLabel: $('#quiz-count-label'),
    quizTimer: $('#quiz-timer'),
    bestScoreValue: $('#best-score-value'),
    quizSetupError: $('#quiz-setup-error'),

    // Quiz active
    quizActive: $('#quiz-active'),
    quizProgressLabel: $('#quiz-progress-label'),
    quizTurnBadge: $('#quiz-turn-badge'),
    quizStopBtn: $('#quiz-stop-btn'),
    quizScoreboard: $('#quiz-scoreboard'),
    quizTimerWrap: $('#quiz-timer-wrap'),
    quizTimerFill: $('#quiz-timer-fill'),
    quizTimerNumber: $('#quiz-timer-number'),
    quizIonBadge: $('#quiz-ion-badge'),
    quizPromptLabel: $('#quiz-prompt-label'),
    quizQuestion: $('#quiz-question'),
    quizReveal: $('#quiz-reveal'),
    quizMcqOptions: $('#quiz-mcq-options'),
    quizOralControls: $('#quiz-oral-controls'),
    quizRevealBtn: $('#quiz-reveal-btn'),
    quizGradeBtns: $('#quiz-grade-btns'),
    quizWrongBtn: $('#quiz-wrong-btn'),
    quizCorrectBtn: $('#quiz-correct-btn'),
    quizFeedback: $('#quiz-feedback'),
    quizNextBtn: $('#quiz-next-btn'),

    // Quiz summary
    quizSummary: $('#quiz-summary'),
    summarySubtitle: $('#summary-subtitle'),
    summaryTitle: $('#summary-title'),
    summaryScores: $('#summary-scores'),
    summaryMissedWrap: $('#summary-missed-wrap'),
    missedCount: $('#missed-count'),
    starAllMissedBtn: $('#star-all-missed-btn'),
    summaryMissedList: $('#summary-missed-list'),
    summaryRetryMissedBtn: $('#summary-retry-missed-btn'),
    summaryRestartBtn: $('#summary-restart-btn'),
    summarySetupBtn: $('#summary-setup-btn'),

    // Reference
    refSearch: $('#ref-search'),
    refFilterBtns: $$('[data-ref-filter]'),
    refCount: $('#ref-count'),
    refTbody: $('#ref-tbody')
  };

  // ==================== Utilities ====================
  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function announce(msg) {
    els.announcer.textContent = '';
    requestAnimationFrame(() => {
      els.announcer.textContent = msg;
    });
  }

  function getFilteredIons(filter) {
    if (filter === 'anion') return ION_DATA.filter((ion) => ion.type === 'anion');
    if (filter === 'kation') return ION_DATA.filter((ion) => ion.type === 'kation');
    if (filter === 'starred') return ION_DATA.filter((ion) => state.starred.has(ion.id));
    return ION_DATA.slice();
  }

  function resolveDirection(setting) {
    if (setting === 'formula-to-name') return 'formula-to-name';
    if (setting === 'name-to-formula') return 'name-to-formula';
    return Math.random() < 0.5 ? 'formula-to-name' : 'name-to-formula';
  }

  // Safely render curated chemical formula HTML (from static ION_DATA only)
  function renderFormula(target, ion) {
    target.innerHTML = ion.html;
  }

  function toggleStar(ionId) {
    if (state.starred.has(ionId)) {
      state.starred.delete(ionId);
      announce('Dihapus dari daftar ion sulit.');
    } else {
      state.starred.add(ionId);
      announce('Ditambahkan ke daftar ion sulit.');
    }
    writeJSON(STORAGE_KEYS.starred, Array.from(state.starred));
    updateStarCounts();

    if (state.activeTab === 'flashcard') {
      const current = state.fcDeck[state.fcIndex];
      if (state.fcFilter === 'starred' && current && !state.starred.has(current.id)) {
        buildFlashcardDeck();
      } else {
        renderFlashcard();
      }
    } else if (state.activeTab === 'reference') {
      renderReferenceTable();
    }
  }

  function updateStarCounts() {
    const count = state.starred.size;
    els.fcStarredCount.textContent = String(count);
    els.quizStarredOption.textContent = `Sulit (${count})`;
    const mpStarredOption = document.querySelector('#mp-starred-option');
    if (mpStarredOption) mpStarredOption.textContent = `Sulit (${count})`;
  }

  // ==================== Theme ====================
  function initTheme() {
    const saved = readJSON(STORAGE_KEYS.theme, null);
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    }
    els.themeToggle.addEventListener('click', () => {
      const currentAttr = document.documentElement.getAttribute('data-theme');
      const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark = currentAttr ? currentAttr === 'dark' : systemDark;
      const next = isDark ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      writeJSON(STORAGE_KEYS.theme, next);
      announce(next === 'dark' ? 'Tema gelap aktif.' : 'Tema terang aktif.');
    });
  }

  // ==================== Tabs ====================
  function switchTab(tabName) {
    state.activeTab = tabName;
    els.tabs.forEach((btn) => {
      const selected = btn.dataset.tab === tabName;
      btn.setAttribute('aria-selected', String(selected));
    });
    els.panels.forEach((panel) => {
      panel.hidden = panel.id !== `panel-${tabName}`;
    });
    if (tabName === 'reference') {
      renderReferenceTable();
    } else if (tabName === 'flashcard') {
      renderFlashcard();
    }
  }

  // ==================== Flashcard Logic ====================
  function buildFlashcardDeck() {
    const pool = getFilteredIons(state.fcFilter);
    state.fcDeck = shuffle(pool);
    state.fcDirections = state.fcDeck.map(() => resolveDirection(state.fcDirection));
    state.fcIndex = 0;
    state.fcFlipped = false;
    renderFlashcard();
  }

  function renderFlashcard() {
    const total = state.fcDeck.length;
    if (total === 0) {
      els.fcEmpty.hidden = false;
      els.fcStage.hidden = true;
      els.fcProgressText.textContent = '0 kartu';
      els.fcProgressBar.style.width = '0%';
      return;
    }

    els.fcEmpty.hidden = true;
    els.fcStage.hidden = false;

    const ion = state.fcDeck[state.fcIndex];
    const dir = state.fcDirections[state.fcIndex] || 'formula-to-name';
    const isStarred = state.starred.has(ion.id);
    const typeLabel = ion.type === 'anion' ? 'Anion' : 'Kation';

    els.fcProgressText.textContent = `Kartu ${state.fcIndex + 1} dari ${total}`;
    els.fcProgressBar.style.width = `${((state.fcIndex + 1) / total) * 100}%`;

    els.fcFrontFace.dataset.type = ion.type;
    els.fcBackFace.dataset.type = ion.type;
    els.fcFrontBadge.dataset.type = ion.type;
    els.fcBackBadge.dataset.type = ion.type;
    els.fcFrontBadge.textContent = typeLabel;
    els.fcBackBadge.textContent = `${typeLabel} · ${ion.group}`;

    if (dir === 'formula-to-name') {
      els.fcFrontLabel.textContent = 'Rumus';
      els.fcBackLabel.textContent = 'Nama';
      renderFormula(els.fcFrontMain, ion);
      els.fcFrontMain.classList.add('is-formula');
      els.fcBackMain.textContent = ion.name;
      els.fcBackMain.classList.remove('is-formula');
    } else {
      els.fcFrontLabel.textContent = 'Nama';
      els.fcBackLabel.textContent = 'Rumus';
      els.fcFrontMain.textContent = ion.name;
      els.fcFrontMain.classList.remove('is-formula');
      renderFormula(els.fcBackMain, ion);
      els.fcBackMain.classList.add('is-formula');
    }

    if (ion.altName) {
      els.fcBackAlt.textContent = `Nama lain: ${ion.altName}`;
      els.fcBackAlt.hidden = false;
    } else {
      els.fcBackAlt.hidden = true;
    }

    if (ion.note) {
      els.fcBackNote.textContent = ion.note;
      els.fcBackNote.hidden = false;
    } else {
      els.fcBackNote.hidden = true;
    }

    els.flashcard.classList.toggle('is-flipped', state.fcFlipped);
    els.flashcard.setAttribute('aria-pressed', String(state.fcFlipped));
    els.fcFlipBtn.textContent = state.fcFlipped ? 'Lihat Soal' : 'Balik Kartu';

    els.fcStarBtn.setAttribute('aria-pressed', String(isStarred));
    els.fcStarBtn.setAttribute(
      'aria-label',
      isStarred ? `Hapus ${ion.name} dari daftar sulit` : `Tandai ${ion.name} sebagai sulit`
    );

    els.fcPrevBtn.disabled = total <= 1;
    els.fcNextBtn.disabled = total <= 1;
  }

  function flipFlashcard() {
    if (state.fcDeck.length === 0) return;
    state.fcFlipped = !state.fcFlipped;
    renderFlashcard();
  }

  function stepFlashcard(delta) {
    const total = state.fcDeck.length;
    if (total === 0) return;
    state.fcIndex = (state.fcIndex + delta + total) % total;
    state.fcFlipped = false;
    renderFlashcard();
  }

  // ==================== Quiz Logic ====================
  function clearQuizTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function updateBestScoreDisplay() {
    if (state.bestSolo) {
      els.bestScoreValue.textContent = `${state.bestSolo.pct}% (${state.bestSolo.score}/${state.bestSolo.total})`;
    } else {
      els.bestScoreValue.textContent = 'Belum ada';
    }
  }

  function syncQuizSetupUI() {
    const mode = $('input[name="player-mode"]:checked').value;
    const isDuo = mode === 'duo';
    els.soloFields.hidden = isDuo;
    els.duoFields.hidden = !isDuo;
    els.quizCountLabel.textContent = isDuo ? 'Soal per pemain' : 'Jumlah soal';
    if (isDuo) {
      els.quizCount.innerHTML =
        '<option value="5">5 soal / pemain</option>' +
        '<option value="10" selected>10 soal / pemain</option>' +
        '<option value="15">15 soal / pemain</option>';
    } else {
      els.quizCount.innerHTML =
        '<option value="10" selected>10 soal</option>' +
        '<option value="20">20 soal</option>' +
        '<option value="all">Semua ion</option>';
    }
  }

  function showQuizView(view) {
    els.quizSetup.hidden = view !== 'setup';
    els.quizActive.hidden = view !== 'active';
    els.quizSummary.hidden = view !== 'summary';
  }

  function buildQuizOptions(correctIon) {
    // Prefer same type (anion/kation) for meaningful distractors
    const sameType = ION_DATA.filter((ion) => ion.type === correctIon.type && ion.id !== correctIon.id);
    const otherPool = sameType.length >= 3
      ? sameType
      : ION_DATA.filter((ion) => ion.id !== correctIon.id);
    const distractors = shuffle(otherPool).slice(0, 3);
    return shuffle([correctIon, ...distractors]);
  }

  function startQuiz(overridePool = null) {
    clearQuizTimer();
    els.quizSetupError.hidden = true;

    const mode = $('input[name="player-mode"]:checked').value;
    const format = $('input[name="quiz-format"]:checked').value;
    const filter = els.quizFilter.value;
    const direction = els.quizDirection.value;
    const rawTimer = Number.parseInt(els.quizTimer.value, 10);
    const timerSec = Number.isFinite(rawTimer) ? Math.max(0, Math.min(60, rawTimer)) : 0;

    const basePool = overridePool ? overridePool.slice() : getFilteredIons(filter);
    if (basePool.length === 0) {
      els.quizSetupError.textContent = 'Belum ada ion dalam kategori yang dipilih. Tandai ion sulit terlebih dahulu atau ubah cakupan.';
      els.quizSetupError.hidden = false;
      return;
    }

    const isDuo = mode === 'duo';
    const rawCount = els.quizCount.value;
    let totalQuestions;
    if (overridePool) {
      totalQuestions = basePool.length;
    } else if (isDuo) {
      const perPlayer = Number.parseInt(rawCount, 10) || 10;
      totalQuestions = perPlayer * 2;
    } else {
      totalQuestions = rawCount === 'all' ? basePool.length : Math.min(Number.parseInt(rawCount, 10) || 10, basePool.length);
    }

    // Build question list (cycle shuffled pool if duo needs more than pool.length)
    const questions = [];
    while (questions.length < totalQuestions) {
      const batch = shuffle(basePool);
      for (const ion of batch) {
        if (questions.length >= totalQuestions) break;
        questions.push({
          ion,
          dir: resolveDirection(direction),
          options: format === 'mcq' ? buildQuizOptions(ion) : []
        });
      }
    }

    const players = isDuo
      ? [
          { name: els.p1Name.value.trim() || 'Pemain 1', score: 0, answered: 0 },
          { name: els.p2Name.value.trim() || 'Pemain 2', score: 0, answered: 0 }
        ]
      : [{ name: els.soloName.value.trim() || 'Pemain', score: 0, answered: 0 }];

    state.quiz = {
      mode,
      format,
      timerSec,
      questions,
      players,
      currentIndex: 0,
      streak: 0,
      bestStreak: 0,
      answered: false,
      missed: []
    };

    showQuizView('active');
    renderQuizQuestion();
  }

  function renderScoreboard() {
    const q = state.quiz;
    els.quizScoreboard.innerHTML = '';
    const activePlayerIndex = q.mode === 'duo' ? q.currentIndex % 2 : 0;

    q.players.forEach((player, idx) => {
      const tile = document.createElement('div');
      tile.className = 'score-tile' + (q.mode === 'duo' && idx === activePlayerIndex ? ' is-active' : '');

      const label = document.createElement('span');
      label.className = 'score-tile-label';
      label.textContent = player.name;

      const value = document.createElement('span');
      value.className = 'score-tile-value';
      value.textContent = `${player.score} / ${player.answered}`;

      tile.append(label, value);
      els.quizScoreboard.appendChild(tile);
    });

    if (q.mode === 'solo') {
      const streakTile = document.createElement('div');
      streakTile.className = 'score-tile';

      const label = document.createElement('span');
      label.className = 'score-tile-label';
      label.textContent = 'Streak';

      const value = document.createElement('span');
      value.className = 'score-tile-value';
      value.textContent = String(q.streak);

      streakTile.append(label, value);
      els.quizScoreboard.appendChild(streakTile);
    }
  }

  function startQuestionTimer() {
    clearQuizTimer();
    const q = state.quiz;
    if (!q || q.timerSec <= 0) {
      els.quizTimerWrap.hidden = true;
      return;
    }

    state.timerRemaining = q.timerSec;
    els.quizTimerWrap.hidden = false;
    updateTimerDisplay();

    state.timerInterval = setInterval(() => {
      state.timerRemaining -= 1;
      if (state.timerRemaining <= 0) {
        state.timerRemaining = 0;
        updateTimerDisplay();
        clearQuizTimer();
        handleTimeUp();
      } else {
        updateTimerDisplay();
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    const q = state.quiz;
    const pct = q.timerSec > 0 ? (state.timerRemaining / q.timerSec) * 100 : 0;
    const urgent = state.timerRemaining <= 3;
    els.quizTimerFill.style.width = `${pct}%`;
    els.quizTimerFill.classList.toggle('is-urgent', urgent);
    els.quizTimerNumber.textContent = String(state.timerRemaining);
    els.quizTimerNumber.classList.toggle('is-urgent', urgent);
  }

  function revealOralAnswer() {
    const q = state.quiz;
    if (!q || q.answered) return;
    clearQuizTimer();
    const item = q.questions[q.currentIndex];

    if (item.dir === 'formula-to-name') {
      els.quizReveal.textContent = item.ion.altName
        ? `${item.ion.name} (${item.ion.altName})`
        : item.ion.name;
    } else {
      renderFormula(els.quizReveal, item.ion);
    }
    els.quizReveal.hidden = false;
    els.quizRevealBtn.hidden = true;
    els.quizGradeBtns.hidden = false;
    announce(`Jawaban ditampilkan: ${item.dir === 'formula-to-name' ? item.ion.name : item.ion.formula}`);
  }

  function handleTimeUp() {
    const q = state.quiz;
    if (!q || q.answered) return;

    if (q.format === 'oral') {
      revealOralAnswer();
      return;
    }
    // In MCQ mode, timeout counts as wrong
    recordAnswer(false, null, true);
  }

  function recordAnswer(isCorrect, chosenId = null, timedOut = false) {
    const q = state.quiz;
    if (!q || q.answered) return;
    clearQuizTimer();
    q.answered = true;

    const item = q.questions[q.currentIndex];
    const playerIdx = q.mode === 'duo' ? q.currentIndex % 2 : 0;
    const player = q.players[playerIdx];
    player.answered += 1;

    if (isCorrect) {
      player.score += 1;
      q.streak += 1;
      if (q.streak > q.bestStreak) q.bestStreak = q.streak;
    } else {
      q.streak = 0;
      if (!q.missed.some((m) => m.id === item.ion.id)) {
        q.missed.push(item.ion);
      }
    }

    if (q.format === 'mcq') {
      const optionBtns = Array.from(els.quizMcqOptions.querySelectorAll('.mcq-option'));
      optionBtns.forEach((btn) => {
        btn.disabled = true;
        if (btn.dataset.ionId === item.ion.id) {
          btn.classList.add('is-correct');
        } else if (btn.dataset.ionId === chosenId) {
          btn.classList.add('is-wrong');
        }
      });
    } else {
      els.quizGradeBtns.hidden = true;
      els.quizRevealBtn.hidden = true;
    }

    const answerText = item.dir === 'formula-to-name' ? item.ion.name : item.ion.formula;
    els.quizFeedback.className = `quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`;
    if (timedOut) {
      els.quizFeedback.textContent = `Waktu habis! Jawaban benar: ${answerText}.`;
    } else if (isCorrect) {
      els.quizFeedback.textContent = `Benar! ${item.ion.formula} = ${item.ion.name}${item.ion.altName ? ` (${item.ion.altName})` : ''}.`;
    } else {
      els.quizFeedback.textContent = `Kurang tepat. Jawaban benar: ${item.ion.formula} = ${item.ion.name}${item.ion.altName ? ` (${item.ion.altName})` : ''}.`;
    }
    els.quizFeedback.hidden = false;

    const isLast = q.currentIndex >= q.questions.length - 1;
    els.quizNextBtn.textContent = isLast ? 'Lihat Hasil' : 'Soal Berikutnya';
    els.quizNextBtn.hidden = false;

    renderScoreboard();
    announce(els.quizFeedback.textContent);
  }

  function renderQuizQuestion() {
    const q = state.quiz;
    if (!q) return;
    const item = q.questions[q.currentIndex];
    q.answered = false;

    const playerIdx = q.mode === 'duo' ? q.currentIndex % 2 : 0;
    els.quizProgressLabel.textContent = `Soal ${q.currentIndex + 1} / ${q.questions.length}`;
    if (q.mode === 'duo') {
      els.quizTurnBadge.textContent = `Giliran: ${q.players[playerIdx].name}`;
      els.quizTurnBadge.hidden = false;
    } else {
      els.quizTurnBadge.hidden = true;
    }

    els.quizIonBadge.dataset.type = item.ion.type;
    els.quizIonBadge.textContent = item.ion.type === 'anion' ? 'Anion' : 'Kation';

    if (item.dir === 'formula-to-name') {
      els.quizPromptLabel.textContent = 'Apa nama ion ini?';
      renderFormula(els.quizQuestion, item.ion);
      els.quizQuestion.classList.add('is-formula');
    } else {
      els.quizPromptLabel.textContent = 'Apa rumus kimia ion ini?';
      els.quizQuestion.textContent = item.ion.name;
      els.quizQuestion.classList.remove('is-formula');
    }

    els.quizReveal.hidden = true;
    els.quizFeedback.hidden = true;
    els.quizNextBtn.hidden = true;

    if (q.format === 'mcq') {
      els.quizMcqOptions.hidden = false;
      els.quizOralControls.hidden = true;
      els.quizMcqOptions.innerHTML = '';

      item.options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mcq-option';
        btn.dataset.ionId = opt.id;

        const keyBadge = document.createElement('span');
        keyBadge.className = 'mcq-key';
        keyBadge.textContent = String(idx + 1);

        const label = document.createElement('span');
        label.className = 'mcq-label';
        if (item.dir === 'formula-to-name') {
          label.textContent = opt.name;
        } else {
          label.classList.add('is-formula');
          renderFormula(label, opt);
        }

        btn.append(keyBadge, label);
        btn.addEventListener('click', () => {
          recordAnswer(opt.id === item.ion.id, opt.id, false);
        });
        els.quizMcqOptions.appendChild(btn);
      });
    } else {
      els.quizMcqOptions.hidden = true;
      els.quizOralControls.hidden = false;
      els.quizRevealBtn.hidden = false;
      els.quizGradeBtns.hidden = true;
    }

    renderScoreboard();
    startQuestionTimer();
  }

  function finishQuiz() {
    clearQuizTimer();
    const q = state.quiz;
    if (!q) return;

    showQuizView('summary');
    els.summaryScores.innerHTML = '';

    if (q.mode === 'duo') {
      const [p1, p2] = q.players;
      els.summarySubtitle.textContent = 'Hasil Duel 2 Orang';
      if (p1.score > p2.score) {
        els.summaryTitle.textContent = `${p1.name} Menang!`;
      } else if (p2.score > p1.score) {
        els.summaryTitle.textContent = `${p2.name} Menang!`;
      } else {
        els.summaryTitle.textContent = 'Hasil Seri!';
      }
      q.players.forEach((p) => {
        const pct = p.answered > 0 ? Math.round((p.score / p.answered) * 100) : 0;
        els.summaryScores.appendChild(createSummaryTile(p.name, `${p.score} / ${p.answered} (${pct}%)`));
      });
    } else {
      const p = q.players[0];
      const pct = p.answered > 0 ? Math.round((p.score / p.answered) * 100) : 0;
      els.summarySubtitle.textContent = `Hasil Tes — ${p.name}`;
      els.summaryTitle.textContent = pct >= 80 ? 'Mantap!' : pct >= 50 ? 'Lumayan Bagus' : 'Ayo Latihan Lagi';
      els.summaryScores.append(
        createSummaryTile('Benar', `${p.score} / ${p.answered}`),
        createSummaryTile('Akurasi', `${pct}%`),
        createSummaryTile('Streak Terbaik', String(q.bestStreak))
      );

      // Save best solo record (minimum 5 answered questions)
      if (p.answered >= 5) {
        const prev = state.bestSolo;
        if (!prev || pct > prev.pct || (pct === prev.pct && p.answered > prev.total)) {
          state.bestSolo = { pct, score: p.score, total: p.answered };
          writeJSON(STORAGE_KEYS.bestSolo, state.bestSolo);
          updateBestScoreDisplay();
        }
      }
    }

    if (q.missed.length > 0) {
      els.summaryMissedWrap.hidden = false;
      els.summaryRetryMissedBtn.hidden = false;
      els.starAllMissedBtn.textContent = 'Tandai semua sulit';
      els.starAllMissedBtn.disabled = false;
      els.missedCount.textContent = String(q.missed.length);
      els.summaryMissedList.innerHTML = '';

      q.missed.forEach((ion) => {
        const li = document.createElement('li');
        li.className = 'missed-item';

        const left = document.createElement('div');
        const formulaSpan = document.createElement('span');
        formulaSpan.className = 'missed-formula';
        renderFormula(formulaSpan, ion);
        const nameText = document.createTextNode(` — ${ion.name}${ion.altName ? ` (${ion.altName})` : ''}`);
        left.append(formulaSpan, nameText);

        const badge = document.createElement('span');
        badge.className = 'ion-badge';
        badge.dataset.type = ion.type;
        badge.textContent = ion.type === 'anion' ? 'Anion' : 'Kation';

        li.append(left, badge);
        els.summaryMissedList.appendChild(li);
      });
    } else {
      els.summaryMissedWrap.hidden = true;
      els.summaryRetryMissedBtn.hidden = true;
    }
  }

  function createSummaryTile(labelText, valueText) {
    const tile = document.createElement('div');
    tile.className = 'score-tile';

    const label = document.createElement('span');
    label.className = 'score-tile-label';
    label.textContent = labelText;

    const value = document.createElement('span');
    value.className = 'score-tile-value';
    value.textContent = valueText;

    tile.append(label, value);
    return tile;
  }

  // ==================== Reference Table ====================
  function createStarSvg() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M12 2.5l2.9 6.1 6.7.9-4.9 4.7 1.2 6.6L12 17.6 6.1 20.8l1.2-6.6-4.9-4.7 6.7-.9L12 2.5z');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linejoin', 'round');

    svg.appendChild(path);
    return svg;
  }

  function normalizeFormula(str) {
    const map = {
      '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
      '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
      '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
      '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
      '⁺': '+', '⁻': '-', '−': '-'
    };
    return str.replace(/[₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻−]/g, (ch) => map[ch] || ch).toLowerCase();
  }

  function renderReferenceTable() {
    const query = normalizeFormula(state.refQuery.trim());
    const base = getFilteredIons(state.refFilter);
    const filtered = query
      ? base.filter((ion) => {
          return (
            ion.name.toLowerCase().includes(query) ||
            normalizeFormula(ion.formula).includes(query) ||
            (ion.altName && ion.altName.toLowerCase().includes(query)) ||
            ion.group.toLowerCase().includes(query) ||
            ion.id.toLowerCase().includes(query)
          );
        })
      : base;

    els.refCount.textContent = `Menampilkan ${filtered.length} dari ${ION_DATA.length} ion`;
    els.refTbody.innerHTML = '';

    if (filtered.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.className = 'muted';
      td.style.textAlign = 'center';
      td.style.padding = '24px';
      td.textContent = 'Tidak ada ion yang cocok dengan filter pencarian.';
      tr.appendChild(td);
      els.refTbody.appendChild(tr);
      return;
    }

    const fragment = document.createDocumentFragment();
    filtered.forEach((ion) => {
      const tr = document.createElement('tr');

      const tdFormula = document.createElement('td');
      tdFormula.className = 'td-formula';
      renderFormula(tdFormula, ion);

      const tdName = document.createElement('td');
      const strongName = document.createElement('span');
      strongName.textContent = ion.name;
      tdName.appendChild(strongName);
      if (ion.altName) {
        const alt = document.createElement('span');
        alt.className = 'td-name-alt';
        alt.textContent = ion.altName;
        tdName.appendChild(alt);
      }

      const tdType = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'ion-badge';
      badge.dataset.type = ion.type;
      badge.textContent = ion.type === 'anion' ? 'Anion' : 'Kation';
      tdType.appendChild(badge);

      const tdGroup = document.createElement('td');
      tdGroup.className = 'td-group';
      tdGroup.textContent = ion.group;

      const tdStar = document.createElement('td');
      const starBtn = document.createElement('button');
      const isStarred = state.starred.has(ion.id);
      starBtn.type = 'button';
      starBtn.className = 'row-star-btn';
      starBtn.setAttribute('aria-pressed', String(isStarred));
      starBtn.setAttribute(
        'aria-label',
        isStarred ? `Hapus ${ion.name} dari daftar sulit` : `Tandai ${ion.name} sebagai sulit`
      );
      starBtn.appendChild(createStarSvg());
      starBtn.addEventListener('click', () => toggleStar(ion.id));
      tdStar.appendChild(starBtn);

      tr.append(tdFormula, tdName, tdType, tdGroup, tdStar);
      fragment.appendChild(tr);
    });

    els.refTbody.appendChild(fragment);
  }

  // ==================== Event Bindings ====================
  function bindEvents() {
    els.tabs.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Flashcard events
    els.fcFilterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.fcFilter = btn.dataset.fcFilter;
        els.fcFilterBtns.forEach((b) => {
          const active = b.dataset.fcFilter === state.fcFilter;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        buildFlashcardDeck();
      });
    });

    els.fcDirection.addEventListener('change', () => {
      state.fcDirection = els.fcDirection.value;
      buildFlashcardDeck();
    });

    els.fcShuffleBtn.addEventListener('click', buildFlashcardDeck);
    els.fcResetFilterBtn.addEventListener('click', () => {
      state.fcFilter = 'all';
      els.fcFilterBtns.forEach((b) => {
        const active = b.dataset.fcFilter === 'all';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      buildFlashcardDeck();
    });

    els.flashcard.addEventListener('click', flipFlashcard);
    els.fcFlipBtn.addEventListener('click', flipFlashcard);
    els.fcPrevBtn.addEventListener('click', () => stepFlashcard(-1));
    els.fcNextBtn.addEventListener('click', () => stepFlashcard(1));
    els.fcStarBtn.addEventListener('click', () => {
      const current = state.fcDeck[state.fcIndex];
      if (current) toggleStar(current.id);
    });

    // Quiz events
    els.playerModeRadios.forEach((radio) => {
      radio.addEventListener('change', syncQuizSetupUI);
    });

    els.quizSetup.addEventListener('submit', (e) => {
      e.preventDefault();
      startQuiz();
    });

    els.quizStopBtn.addEventListener('click', finishQuiz);
    els.quizRevealBtn.addEventListener('click', revealOralAnswer);
    els.quizCorrectBtn.addEventListener('click', () => recordAnswer(true));
    els.quizWrongBtn.addEventListener('click', () => recordAnswer(false));

    els.quizNextBtn.addEventListener('click', () => {
      const q = state.quiz;
      if (!q) return;
      if (q.currentIndex >= q.questions.length - 1) {
        finishQuiz();
      } else {
        q.currentIndex += 1;
        renderQuizQuestion();
      }
    });

    els.summaryRestartBtn.addEventListener('click', () => startQuiz());
    els.summaryRetryMissedBtn.addEventListener('click', () => {
      if (state.quiz && state.quiz.missed.length > 0) {
        startQuiz(state.quiz.missed);
      }
    });
    els.summarySetupBtn.addEventListener('click', () => {
      clearQuizTimer();
      showQuizView('setup');
    });
    els.starAllMissedBtn.addEventListener('click', () => {
      if (!state.quiz) return;
      state.quiz.missed.forEach((ion) => state.starred.add(ion.id));
      writeJSON(STORAGE_KEYS.starred, Array.from(state.starred));
      updateStarCounts();
      els.starAllMissedBtn.textContent = 'Semua ditandai ✓';
      els.starAllMissedBtn.disabled = true;
      announce('Semua ion yang salah telah ditandai sulit.');
    });

    // Reference events
    els.refSearch.addEventListener('input', () => {
      state.refQuery = els.refSearch.value;
      renderReferenceTable();
    });

    els.refFilterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.refFilter = btn.dataset.refFilter;
        els.refFilterBtns.forEach((b) => {
          const active = b.dataset.refFilter === state.refFilter;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        renderReferenceTable();
      });
    });

    // Keyboard shortcuts (ignored while typing inside form controls)
    document.addEventListener('keydown', (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (state.activeTab === 'flashcard') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepFlashcard(1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepFlashcard(-1);
        } else if (e.key === ' ' && e.target !== els.flashcard && e.target !== els.fcFlipBtn) {
          if (tag !== 'BUTTON') {
            e.preventDefault();
            flipFlashcard();
          }
        } else if (e.key.toLowerCase() === 'f') {
          const current = state.fcDeck[state.fcIndex];
          if (current) toggleStar(current.id);
        }
      } else if (state.activeTab === 'quiz' && !els.quizActive.hidden && state.quiz) {
        const q = state.quiz;
        if (!q.answered && q.format === 'mcq' && ['1', '2', '3', '4'].includes(e.key)) {
          const btn = els.quizMcqOptions.querySelectorAll('.mcq-option')[Number(e.key) - 1];
          if (btn) btn.click();
        } else if (!q.answered && q.format === 'oral') {
          if (!els.quizRevealBtn.hidden && (e.key === ' ' || e.key === 'Enter')) {
            if (tag !== 'BUTTON') {
              e.preventDefault();
              revealOralAnswer();
            }
          } else if (!els.quizGradeBtns.hidden) {
            if (e.key.toLowerCase() === 'b') recordAnswer(true);
            if (e.key.toLowerCase() === 's') recordAnswer(false);
          }
        } else if (q.answered && !els.quizNextBtn.hidden && e.key === 'Enter' && tag !== 'BUTTON') {
          els.quizNextBtn.click();
        }
      }
    });
  }

  // ==================== Init ====================
  function init() {
    const anionCount = ION_DATA.filter((i) => i.type === 'anion').length;
    const kationCount = ION_DATA.filter((i) => i.type === 'kation').length;
    els.deckSummary.textContent = `${anionCount} anion · ${kationCount} kation (${ION_DATA.length} ion unik)`;

    initTheme();
    updateStarCounts();
    updateBestScoreDisplay();
    syncQuizSetupUI();
    bindEvents();
    buildFlashcardDeck();
    renderReferenceTable();

    // Shared helpers for multiplayer.js
    window.AK_APP = {
      switchTab,
      announce,
      getStarredIds: () => new Set(state.starred)
    };
  }

  init();
})();
