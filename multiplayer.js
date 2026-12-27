/**
 * Anion & Kation — Mabar Online (PeerJS / WebRTC P2P)
 * Host-authoritative star topology (2–8 pemain), 100% static (GitHub Pages ready).
 */
(() => {
  'use strict';

  const PEERJS_CDN = 'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js';
  const ROOM_PREFIX = 'anionkation-p2p-';
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const MAX_PLAYERS = 8;
  const REVEAL_DELAY_MS = 2500;
  const NAME_STORAGE_KEY = 'ak_mp_name_v1';

  const ICE_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  const $ = (sel) => document.querySelector(sel);

  const els = {
    entry: $('#mp-entry'),
    playerName: $('#mp-player-name'),
    filter: $('#mp-filter'),
    direction: $('#mp-direction'),
    count: $('#mp-count'),
    timer: $('#mp-timer'),
    createBtn: $('#mp-create-btn'),
    joinForm: $('#mp-join-form'),
    roomInput: $('#mp-room-input'),
    joinBtn: $('#mp-join-btn'),
    entryStatus: $('#mp-entry-status'),
    entryError: $('#mp-entry-error'),

    lobby: $('#mp-lobby'),
    roleBadge: $('#mp-role-badge'),
    lobbyInfo: $('#mp-lobby-info'),
    leaveLobbyBtn: $('#mp-leave-lobby-btn'),
    roomCode: $('#mp-room-code'),
    copyCodeBtn: $('#mp-copy-code-btn'),
    copyLinkBtn: $('#mp-copy-link-btn'),
    playerCount: $('#mp-player-count'),
    playerList: $('#mp-player-list'),
    lobbySettings: $('#mp-lobby-settings'),
    lobbyNotice: $('#mp-lobby-notice'),
    startBtn: $('#mp-start-btn'),
    guestWaitMsg: $('#mp-guest-wait-msg'),

    game: $('#mp-game'),
    progressLabel: $('#mp-progress-label'),
    answeredPill: $('#mp-answered-pill'),
    leaveGameBtn: $('#mp-leave-game-btn'),
    scoreboard: $('#mp-scoreboard'),
    timerFill: $('#mp-timer-fill'),
    timerNumber: $('#mp-timer-number'),
    ionBadge: $('#mp-ion-badge'),
    promptLabel: $('#mp-prompt-label'),
    question: $('#mp-question'),
    options: $('#mp-options'),
    feedback: $('#mp-feedback'),
    hostNextBtn: $('#mp-host-next-btn'),

    summary: $('#mp-summary'),
    winnerTitle: $('#mp-winner-title'),
    standings: $('#mp-standings'),
    missedWrap: $('#mp-missed-wrap'),
    missedCount: $('#mp-missed-count'),
    missedList: $('#mp-missed-list'),
    rematchBtn: $('#mp-rematch-btn'),
    backLobbyBtn: $('#mp-back-lobby-btn'),
    exitBtn: $('#mp-exit-btn')
  };

  if (!els.entry) return;

  const ionById = new Map(ION_DATA.map((ion) => [ion.id, ion]));

  // ==================== State ====================
  let peerLoadPromise = null;
  let peer = null;
  let role = null; // 'host' | 'guest' | null
  let myId = null;
  let roomCode = '';
  let phase = 'entry'; // 'entry' | 'lobby' | 'playing' | 'reveal' | 'summary'
  let players = []; // [{ id, name, score, correct, isHost }]
  let settings = null;

  // Host-only
  const guestConns = new Map(); // peerId -> DataConnection
  let hostDeck = [];
  let hostQuestionIdx = 0;
  let hostAnswers = new Map(); // playerId -> { optionId, points, isCorrect }
  let hostMissedIds = new Set();
  let questionStartMs = 0;
  let revealTimeout = null;

  // Guest-only
  let hostConn = null;

  // Shared active question view
  let currentQuestion = null; // { index, total, ionId, dir, optionIds, timerSec }
  let answeredPlayerIds = new Set();
  let localAnswered = false;
  let timerInterval = null;
  let timerEndMs = 0;

  // ==================== Utilities ====================
  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function generateCode() {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    return code;
  }

  function sanitizeName(raw, fallback) {
    const cleaned = String(raw || '').trim().slice(0, 20);
    return cleaned || fallback;
  }

  function announce(msg) {
    if (window.AK_APP && window.AK_APP.announce) window.AK_APP.announce(msg);
  }

  function showView(view) {
    els.entry.hidden = view !== 'entry';
    els.lobby.hidden = view !== 'lobby';
    els.game.hidden = view !== 'game';
    els.summary.hidden = view !== 'summary';
  }

  function setEntryError(msg) {
    els.entryError.textContent = msg || '';
    els.entryError.hidden = !msg;
  }

  function setEntryStatus(msg) {
    els.entryStatus.textContent = msg || '';
    els.entryStatus.hidden = !msg;
  }

  function setBusy(busy) {
    els.createBtn.disabled = busy;
    els.joinBtn.disabled = busy;
  }

  function loadPeerJS() {
    if (typeof window.Peer === 'function') return Promise.resolve();
    if (peerLoadPromise) return peerLoadPromise;

    peerLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PEERJS_CDN;
      script.async = true;
      script.onload = () => {
        if (typeof window.Peer === 'function') {
          resolve();
        } else {
          peerLoadPromise = null;
          reject(new Error('Library PeerJS gagal diinisialisasi.'));
        }
      };
      script.onerror = () => {
        peerLoadPromise = null;
        reject(new Error('Gagal memuat PeerJS. Periksa koneksi internet kamu.'));
      };
      document.head.appendChild(script);
    });
    return peerLoadPromise;
  }

  function clearTimers() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (revealTimeout) {
      clearTimeout(revealTimeout);
      revealTimeout = null;
    }
  }

  function cleanupSession(errorMsg = '') {
    clearTimers();
    guestConns.forEach((conn) => {
      try { conn.close(); } catch { /* ignore */ }
    });
    guestConns.clear();
    if (hostConn) {
      try { hostConn.close(); } catch { /* ignore */ }
      hostConn = null;
    }
    if (peer) {
      try { peer.destroy(); } catch { /* ignore */ }
      peer = null;
    }
    role = null;
    myId = null;
    roomCode = '';
    phase = 'entry';
    players = [];
    currentQuestion = null;
    localAnswered = false;
    setBusy(false);
    setEntryStatus('');
    setEntryError(errorMsg);
    showView('entry');
  }

  function saveName(name) {
    try { localStorage.setItem(NAME_STORAGE_KEY, name); } catch { /* ignore */ }
  }

  function loadName() {
    try { return localStorage.getItem(NAME_STORAGE_KEY) || ''; } catch { return ''; }
  }

  function getFilteredPool(filter) {
    if (filter === 'anion') return ION_DATA.filter((i) => i.type === 'anion');
    if (filter === 'kation') return ION_DATA.filter((i) => i.type === 'kation');
    if (filter === 'starred') {
      const starred = window.AK_APP && window.AK_APP.getStarredIds ? window.AK_APP.getStarredIds() : new Set();
      return ION_DATA.filter((i) => starred.has(i.id));
    }
    return ION_DATA.slice();
  }

  function formatSettingsSummary(s) {
    if (!s) return '';
    const filterMap = { all: 'Semua ion', anion: 'Anion', kation: 'Kation', starred: 'Ion sulit' };
    const dirMap = { random: 'Arah acak', 'formula-to-name': 'Rumus → Nama', 'name-to-formula': 'Nama → Rumus' };
    return `${s.count} soal · ${s.timerSec} dtk/soal · ${filterMap[s.filter] || s.filter} · ${dirMap[s.direction] || s.direction}`;
  }

  function broadcast(payload) {
    guestConns.forEach((conn) => {
      if (conn.open) {
        try { conn.send(payload); } catch { /* ignore */ }
      }
    });
  }

  function getPublicPlayers(answeredSet = null) {
    return players.map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      correct: p.correct,
      isHost: p.isHost,
      answered: answeredSet ? answeredSet.has(p.id) : false
    }));
  }

  // ==================== UI Rendering ====================
  function renderLobby() {
    showView('lobby');
    els.roomCode.textContent = roomCode;
    els.roleBadge.textContent = role === 'host' ? 'Host' : 'Pemain';
    els.roleBadge.dataset.type = role === 'host' ? 'kation' : 'anion';
    els.playerCount.textContent = String(players.length);
    els.lobbyInfo.textContent = players.length >= 2
      ? 'Siap dimulai!'
      : 'Bagikan kode/link ke temanmu';
    els.lobbySettings.textContent = formatSettingsSummary(settings);

    els.playerList.innerHTML = '';
    players.forEach((p) => {
      const li = document.createElement('li');
      li.className = 'mp-player-item' + (p.id === myId ? ' is-me' : '');

      const nameSpan = document.createElement('span');
      nameSpan.textContent = p.name;
      li.appendChild(nameSpan);

      if (p.isHost || p.id === myId) {
        const tag = document.createElement('span');
        tag.className = 'mp-player-tag';
        tag.textContent = p.isHost ? 'Host' : 'Kamu';
        li.appendChild(tag);
      }

      els.playerList.appendChild(li);
    });

    if (role === 'host') {
      els.startBtn.hidden = false;
      els.guestWaitMsg.hidden = true;
      els.startBtn.disabled = players.length < 2;
      els.startBtn.textContent = players.length < 2
        ? 'Menunggu minimal 2 pemain...'
        : `Mulai Mabar (${players.length} pemain)`;
    } else {
      els.startBtn.hidden = true;
      els.guestWaitMsg.hidden = false;
    }
  }

  function renderScoreboard(playerList, answeredIds = null) {
    els.scoreboard.innerHTML = '';
    const sorted = playerList.slice().sort((a, b) => b.score - a.score);
    sorted.forEach((p) => {
      const tile = document.createElement('div');
      const isAnswered = p.answered || (answeredIds && answeredIds.has(p.id));
      tile.className = 'score-tile' + (isAnswered ? ' is-answered' : '') + (p.id === myId ? ' is-active' : '');

      const label = document.createElement('span');
      label.className = 'score-tile-label';
      label.textContent = p.id === myId ? `${p.name} (Kamu)` : p.name;

      const value = document.createElement('span');
      value.className = 'score-tile-value';
      value.textContent = `${p.score} pts`;

      tile.append(label, value);
      els.scoreboard.appendChild(tile);
    });
  }

  function startVisualTimer(timerSec) {
    if (timerInterval) clearInterval(timerInterval);
    timerEndMs = Date.now() + timerSec * 1000;

    const update = () => {
      const leftMs = Math.max(0, timerEndMs - Date.now());
      const leftSec = Math.ceil(leftMs / 1000);
      const pct = timerSec > 0 ? (leftMs / (timerSec * 1000)) * 100 : 0;
      const urgent = leftSec <= 3;

      els.timerFill.style.width = `${pct}%`;
      els.timerFill.classList.toggle('is-urgent', urgent);
      els.timerNumber.textContent = String(leftSec);
      els.timerNumber.classList.toggle('is-urgent', urgent);

      if (leftMs <= 0) {
        clearInterval(timerInterval);
        timerInterval = null;
        if (role === 'host' && phase === 'playing') {
          hostRevealQuestion();
        }
      }
    };

    update();
    timerInterval = setInterval(update, 120);
  }

  function renderQuestionView(msg) {
    currentQuestion = msg;
    answeredPlayerIds = new Set();
    localAnswered = false;
    phase = 'playing';
    showView('game');

    const ion = ionById.get(msg.ionId);
    if (!ion) return;

    els.progressLabel.textContent = `Soal ${msg.index + 1} / ${msg.total}`;
    els.answeredPill.textContent = `0 / ${msg.players.length} menjawab`;
    els.ionBadge.dataset.type = ion.type;
    els.ionBadge.textContent = ion.type === 'anion' ? 'Anion' : 'Kation';

    if (msg.dir === 'formula-to-name') {
      els.promptLabel.textContent = 'Apa nama ion ini?';
      els.question.innerHTML = ion.html;
      els.question.classList.add('is-formula');
    } else {
      els.promptLabel.textContent = 'Apa rumus kimia ion ini?';
      els.question.textContent = ion.name;
      els.question.classList.remove('is-formula');
    }

    els.options.innerHTML = '';
    msg.optionIds.forEach((optId, idx) => {
      const optIon = ionById.get(optId);
      if (!optIon) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mcq-option';
      btn.dataset.ionId = optIon.id;

      const keyBadge = document.createElement('span');
      keyBadge.className = 'mcq-key';
      keyBadge.textContent = String(idx + 1);

      const label = document.createElement('span');
      label.className = 'mcq-label';
      if (msg.dir === 'formula-to-name') {
        label.textContent = optIon.name;
      } else {
        label.classList.add('is-formula');
        label.innerHTML = optIon.html;
      }

      btn.append(keyBadge, label);
      btn.addEventListener('click', () => submitAnswer(optIon.id));
      els.options.appendChild(btn);
    });

    els.feedback.hidden = true;
    els.hostNextBtn.hidden = true;
    renderScoreboard(msg.players);
    startVisualTimer(msg.timerSec);
  }

  function renderRevealView(msg) {
    phase = 'reveal';
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }

    const correctIon = ionById.get(msg.correctIonId);
    const myResult = msg.results && msg.results[myId];

    Array.from(els.options.querySelectorAll('.mcq-option')).forEach((btn) => {
      btn.disabled = true;
      btn.style.borderColor = '';
      if (btn.dataset.ionId === msg.correctOptionId) {
        btn.classList.add('is-correct');
      } else if (myResult && btn.dataset.ionId === myResult.optionId && !myResult.isCorrect) {
        btn.classList.add('is-wrong');
      }
    });

    const isCorrect = Boolean(myResult && myResult.isCorrect);
    els.feedback.className = `quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`;
    const info = correctIon ? `${correctIon.formula} = ${correctIon.name}` : '';

    if (isCorrect) {
      els.feedback.textContent = `Benar! +${myResult.points} poin · ${info}`;
    } else if (myResult && myResult.optionId) {
      els.feedback.textContent = `Kurang tepat (0 poin). Jawaban: ${info}`;
    } else {
      els.feedback.textContent = `Waktu habis (0 poin). Jawaban: ${info}`;
    }
    els.feedback.hidden = false;

    if (role === 'host') {
      els.hostNextBtn.textContent = msg.isLast ? 'Lihat Hasil Sekarang' : 'Lanjut Sekarang';
      els.hostNextBtn.hidden = false;
    }

    renderScoreboard(msg.players);
    announce(els.feedback.textContent);
  }

  function renderSummaryView(msg) {
    clearTimers();
    phase = 'summary';
    showView('summary');

    const standings = msg.standings || [];
    if (standings.length >= 2 && standings[0].score === standings[1].score) {
      els.winnerTitle.textContent = 'Hasil Seri!';
    } else if (standings.length > 0) {
      els.winnerTitle.textContent = `${standings[0].name} Menang!`;
    } else {
      els.winnerTitle.textContent = 'Pertandingan Selesai';
    }

    els.standings.innerHTML = '';
    standings.forEach((p, idx) => {
      const li = document.createElement('li');
      li.className = 'mp-standing-row' + (idx === 0 ? ' is-first' : '');

      const left = document.createElement('div');
      left.className = 'mp-standing-left';

      const rank = document.createElement('span');
      rank.className = 'mp-rank';
      rank.textContent = `#${idx + 1}`;

      const name = document.createElement('span');
      name.className = 'mp-standing-name';
      name.textContent = p.id === myId ? `${p.name} (Kamu)` : p.name;

      left.append(rank, name);

      const score = document.createElement('span');
      score.className = 'mp-standing-score';
      score.textContent = `${p.score} pts (${p.correct}/${msg.total})`;

      li.append(left, score);
      els.standings.appendChild(li);
    });

    const missedIds = msg.missedIds || [];
    if (missedIds.length > 0) {
      els.missedWrap.hidden = false;
      els.missedCount.textContent = String(missedIds.length);
      els.missedList.innerHTML = '';
      missedIds.forEach((id) => {
        const ion = ionById.get(id);
        if (!ion) return;
        const li = document.createElement('li');
        li.className = 'missed-item';

        const left = document.createElement('div');
        const f = document.createElement('span');
        f.className = 'missed-formula';
        f.innerHTML = ion.html;
        left.append(f, document.createTextNode(` — ${ion.name}`));

        const badge = document.createElement('span');
        badge.className = 'ion-badge';
        badge.dataset.type = ion.type;
        badge.textContent = ion.type === 'anion' ? 'Anion' : 'Kation';

        li.append(left, badge);
        els.missedList.appendChild(li);
      });
    } else {
      els.missedWrap.hidden = true;
    }

    els.rematchBtn.hidden = role !== 'host';
    els.backLobbyBtn.hidden = role !== 'host';
  }

  // ==================== Host Logic ====================
  async function createRoom() {
    setEntryError('');
    const pool = getFilteredPool(els.filter.value);
    if (pool.length < 4) {
      setEntryError('Cakupan ion yang dipilih minimal harus berisi 4 ion untuk mode Pilihan Ganda.');
      return;
    }

    const hostName = sanitizeName(els.playerName.value, 'Host');
    saveName(hostName);
    setBusy(true);
    setEntryStatus('Menghubungkan ke server room (PeerJS)...');

    try {
      await loadPeerJS();
    } catch (err) {
      setBusy(false);
      setEntryStatus('');
      setEntryError(err.message);
      return;
    }

    settings = {
      filter: els.filter.value,
      direction: els.direction.value,
      count: Number.parseInt(els.count.value, 10) || 10,
      timerSec: Number.parseInt(els.timer.value, 10) || 10
    };

    tryCreateHostPeer(hostName, 0);
  }

  function tryCreateHostPeer(hostName, attempt) {
    if (attempt >= 5) {
      cleanupSession('Gagal membuat kode room unik. Coba lagi.');
      return;
    }

    const candidate = generateCode();
    const peerId = ROOM_PREFIX + candidate;
    const p = new window.Peer(peerId, { config: ICE_CONFIG });
    peer = p;

    p.on('open', (id) => {
      role = 'host';
      myId = id;
      roomCode = candidate;
      phase = 'lobby';
      players = [{ id: myId, name: hostName, score: 0, correct: 0, isHost: true }];
      setBusy(false);
      setEntryStatus('');
      els.lobbyNotice.hidden = true;
      renderLobby();
    });

    p.on('connection', (conn) => handleGuestConnection(conn));

    p.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        try { p.destroy(); } catch { /* ignore */ }
        tryCreateHostPeer(hostName, attempt + 1);
      } else {
        cleanupSession(`Koneksi bermasalah (${err.type || 'error'}). Pastikan koneksi internet stabil.`);
      }
    });
  }

  function handleGuestConnection(conn) {
    conn.on('data', (data) => {
      if (!data || typeof data !== 'object') return;

      if (data.type === 'join') {
        if (phase !== 'lobby') {
          conn.send({ type: 'error', message: 'Pertandingan sudah dimulai. Tunggu ronde berikutnya.' });
          setTimeout(() => conn.close(), 300);
          return;
        }
        if (players.length >= MAX_PLAYERS) {
          conn.send({ type: 'error', message: 'Room sudah penuh (maksimal 8 pemain).' });
          setTimeout(() => conn.close(), 300);
          return;
        }

        const guestName = sanitizeName(data.name, `Pemain ${players.length + 1}`);
        guestConns.set(conn.peer, conn);
        players.push({ id: conn.peer, name: guestName, score: 0, correct: 0, isHost: false });

        conn.send({
          type: 'welcome',
          playerId: conn.peer,
          roomCode,
          settings,
          players: getPublicPlayers(),
          phase
        });

        broadcast({ type: 'roster', players: getPublicPlayers(), settings });
        renderLobby();
        announce(`${guestName} bergabung ke room.`);
      } else if (data.type === 'answer') {
        if (phase !== 'playing') return;
        if (data.index !== hostQuestionIdx) return;
        recordHostAnswer(conn.peer, data.optionId);
      } else if (data.type === 'leave') {
        removeGuest(conn.peer);
      }
    });

    conn.on('close', () => removeGuest(conn.peer));
    conn.on('error', () => removeGuest(conn.peer));
  }

  function removeGuest(peerId) {
    if (!guestConns.has(peerId)) return;
    guestConns.delete(peerId);
    const removed = players.find((p) => p.id === peerId);
    players = players.filter((p) => p.id !== peerId);
    hostAnswers.delete(peerId);

    if (removed) {
      announce(`${removed.name} keluar dari room.`);
    }

    if (phase === 'lobby') {
      broadcast({ type: 'roster', players: getPublicPlayers(), settings });
      renderLobby();
    } else if (phase === 'playing') {
      if (players.length < 2) {
        els.feedback.className = 'quiz-feedback is-wrong';
        els.feedback.textContent = 'Pemain lain keluar. Pertandingan berakhir.';
        els.feedback.hidden = false;
        setTimeout(() => hostFinishMatch(), 1200);
        return;
      }
      els.answeredPill.textContent = `${hostAnswers.size} / ${players.length} menjawab`;
      broadcast({
        type: 'player_answered',
        playerId: peerId,
        answeredCount: hostAnswers.size,
        totalPlayers: players.length
      });
      renderScoreboard(getPublicPlayers(hostAnswers));
      if (hostAnswers.size >= players.length) {
        hostRevealQuestion();
      }
    }
  }

  function buildHostDeck() {
    const pool = getFilteredPool(settings.filter);
    const questions = [];
    while (questions.length < settings.count) {
      const batch = shuffle(pool);
      for (const ion of batch) {
        if (questions.length >= settings.count) break;
        const sameType = ION_DATA.filter((x) => x.type === ion.type && x.id !== ion.id);
        const distractors = shuffle(sameType.length >= 3 ? sameType : ION_DATA.filter((x) => x.id !== ion.id)).slice(0, 3);
        const dir = settings.direction === 'random'
          ? (Math.random() < 0.5 ? 'formula-to-name' : 'name-to-formula')
          : settings.direction;

        questions.push({
          ionId: ion.id,
          dir,
          optionIds: shuffle([ion.id, ...distractors.map((d) => d.id)])
        });
      }
    }
    return questions;
  }

  function hostStartMatch() {
    if (role !== 'host' || players.length < 2) return;
    clearTimers();
    players.forEach((p) => { p.score = 0; p.correct = 0; });
    hostDeck = buildHostDeck();
    hostQuestionIdx = 0;
    hostMissedIds = new Set();
    hostSendQuestion();
  }

  function hostSendQuestion() {
    if (revealTimeout) {
      clearTimeout(revealTimeout);
      revealTimeout = null;
    }
    const q = hostDeck[hostQuestionIdx];
    hostAnswers = new Map();
    questionStartMs = Date.now();

    const msg = {
      type: 'question',
      index: hostQuestionIdx,
      total: hostDeck.length,
      ionId: q.ionId,
      dir: q.dir,
      optionIds: q.optionIds,
      timerSec: settings.timerSec,
      players: getPublicPlayers()
    };

    broadcast(msg);
    renderQuestionView(msg);
  }

  function recordHostAnswer(playerId, optionId) {
    if (hostAnswers.has(playerId) || phase !== 'playing') return;
    const q = hostDeck[hostQuestionIdx];
    const isCorrect = optionId === q.ionId;
    const elapsedMs = Date.now() - questionStartMs;
    const totalMs = settings.timerSec * 1000;
    const remainingRatio = totalMs > 0 ? Math.max(0, (totalMs - elapsedMs) / totalMs) : 0;
    const points = isCorrect ? 100 + Math.round(remainingRatio * 50) : 0;

    hostAnswers.set(playerId, { optionId, points, isCorrect });

    const player = players.find((p) => p.id === playerId);
    if (player && isCorrect) {
      player.score += points;
      player.correct += 1;
    }
    if (!isCorrect) {
      hostMissedIds.add(q.ionId);
    }

    els.answeredPill.textContent = `${hostAnswers.size} / ${players.length} menjawab`;
    renderScoreboard(getPublicPlayers(hostAnswers));
    broadcast({
      type: 'player_answered',
      playerId,
      answeredCount: hostAnswers.size,
      totalPlayers: players.length
    });

    if (hostAnswers.size >= players.length) {
      hostRevealQuestion();
    }
  }

  function hostRevealQuestion() {
    if (phase !== 'playing') return;
    const q = hostDeck[hostQuestionIdx];
    const resultsObj = {};

    players.forEach((p) => {
      const ans = hostAnswers.get(p.id);
      if (ans) {
        resultsObj[p.id] = ans;
      } else {
        resultsObj[p.id] = { optionId: null, points: 0, isCorrect: false };
        hostMissedIds.add(q.ionId);
      }
    });

    const isLast = hostQuestionIdx >= hostDeck.length - 1;
    const msg = {
      type: 'reveal',
      index: hostQuestionIdx,
      correctIonId: q.ionId,
      correctOptionId: q.ionId,
      results: resultsObj,
      players: getPublicPlayers(),
      isLast
    };

    broadcast(msg);
    renderRevealView(msg);

    revealTimeout = setTimeout(() => {
      hostAdvance();
    }, REVEAL_DELAY_MS);
  }

  function hostAdvance() {
    if (role !== 'host') return;
    if (revealTimeout) {
      clearTimeout(revealTimeout);
      revealTimeout = null;
    }
    if (hostQuestionIdx >= hostDeck.length - 1 || players.length < 2) {
      hostFinishMatch();
    } else {
      hostQuestionIdx += 1;
      hostSendQuestion();
    }
  }

  function hostFinishMatch() {
    const standings = players.slice().sort((a, b) => b.score - a.score || b.correct - a.correct);
    const msg = {
      type: 'finished',
      standings,
      total: hostDeck.length,
      missedIds: Array.from(hostMissedIds)
    };
    broadcast(msg);
    renderSummaryView(msg);
  }

  function hostBackToLobby() {
    if (role !== 'host') return;
    clearTimers();
    phase = 'lobby';
    players.forEach((p) => { p.score = 0; p.correct = 0; });
    broadcast({ type: 'back_to_lobby', players: getPublicPlayers(), settings });
    renderLobby();
  }

  // ==================== Guest Logic ====================
  async function joinRoom(e) {
    if (e) e.preventDefault();
    setEntryError('');

    const code = els.roomInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) {
      setEntryError('Masukkan kode room 5 karakter dari temanmu.');
      els.roomInput.focus();
      return;
    }

    const guestName = sanitizeName(els.playerName.value, 'Pemain');
    saveName(guestName);
    setBusy(true);
    setEntryStatus(`Menghubungkan ke room ${code}...`);

    try {
      await loadPeerJS();
    } catch (err) {
      setBusy(false);
      setEntryStatus('');
      setEntryError(err.message);
      return;
    }

    const p = new window.Peer({ config: ICE_CONFIG });
    peer = p;
    role = 'guest';
    roomCode = code;

    p.on('open', (id) => {
      myId = id;
      const conn = p.connect(ROOM_PREFIX + code, { reliable: true });
      hostConn = conn;

      conn.on('open', () => {
        conn.send({ type: 'join', name: guestName });
      });

      conn.on('data', (data) => handleHostMessage(data));

      conn.on('close', () => {
        if (role === 'guest') {
          cleanupSession('Koneksi ke host terputus atau room telah ditutup.');
        }
      });

      conn.on('error', () => {
        cleanupSession('Gagal terhubung ke room tersebut. Pastikan kode benar.');
      });
    });

    p.on('error', (err) => {
      if (err.type === 'peer-unavailable') {
        cleanupSession(`Room ${code} tidak ditemukan atau host sudah menutup tab.`);
      } else {
        cleanupSession(`Gagal bergabung (${err.type || 'error'}). Coba lagi.`);
      }
    });
  }

  function handleHostMessage(data) {
    if (!data || typeof data !== 'object') return;

    switch (data.type) {
      case 'error':
        cleanupSession(data.message || 'Tidak dapat bergabung ke room.');
        break;
      case 'welcome':
        myId = data.playerId;
        roomCode = data.roomCode;
        settings = data.settings;
        players = data.players;
        phase = data.phase;
        setBusy(false);
        setEntryStatus('');
        renderLobby();
        break;
      case 'roster':
        settings = data.settings;
        players = data.players;
        if (phase === 'lobby') renderLobby();
        break;
      case 'question':
        renderQuestionView(data);
        break;
      case 'player_answered':
        els.answeredPill.textContent = `${data.answeredCount} / ${data.totalPlayers} menjawab`;
        if (data.playerId) answeredPlayerIds.add(data.playerId);
        if (currentQuestion && currentQuestion.players) {
          renderScoreboard(currentQuestion.players, answeredPlayerIds);
        }
        break;
      case 'reveal':
        renderRevealView(data);
        break;
      case 'finished':
        renderSummaryView(data);
        break;
      case 'back_to_lobby':
        clearTimers();
        settings = data.settings;
        players = data.players;
        phase = 'lobby';
        renderLobby();
        break;
      default:
        break;
    }
  }

  // ==================== Shared Answer Submission ====================
  function submitAnswer(optionId) {
    if (localAnswered || phase !== 'playing' || !currentQuestion) return;
    localAnswered = true;

    Array.from(els.options.querySelectorAll('.mcq-option')).forEach((btn) => {
      btn.disabled = true;
      if (btn.dataset.ionId === optionId) {
        btn.style.borderColor = 'var(--primary)';
      }
    });

    els.feedback.className = 'quiz-feedback';
    els.feedback.textContent = 'Jawaban terkirim! Menunggu pemain lain...';
    els.feedback.hidden = false;

    if (role === 'host') {
      recordHostAnswer(myId, optionId);
    } else if (hostConn && hostConn.open) {
      hostConn.send({ type: 'answer', index: currentQuestion.index, optionId });
    }
  }

  function leaveRoom() {
    if (role === 'guest' && hostConn && hostConn.open) {
      try { hostConn.send({ type: 'leave' }); } catch { /* ignore */ }
    }
    cleanupSession('');
  }

  async function copyText(text, btn, doneLabel) {
    const original = btn.textContent;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = doneLabel;
    } catch {
      // Fallback for non-secure or restricted clipboard
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch { /* ignore */ }
      document.body.removeChild(ta);
      btn.textContent = doneLabel;
    }
    setTimeout(() => { btn.textContent = original; }, 1600);
  }

  // ==================== Bindings & Init ====================
  function bindEvents() {
    els.createBtn.addEventListener('click', createRoom);
    els.joinForm.addEventListener('submit', joinRoom);
    els.roomInput.addEventListener('input', () => {
      els.roomInput.value = els.roomInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    });

    els.copyCodeBtn.addEventListener('click', () => copyText(roomCode, els.copyCodeBtn, 'Tersalin ✓'));
    els.copyLinkBtn.addEventListener('click', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('room', roomCode);
      copyText(url.toString(), els.copyLinkBtn, 'Link Tersalin ✓');
    });

    els.startBtn.addEventListener('click', hostStartMatch);
    els.hostNextBtn.addEventListener('click', hostAdvance);
    els.rematchBtn.addEventListener('click', hostStartMatch);
    els.backLobbyBtn.addEventListener('click', hostBackToLobby);

    els.leaveLobbyBtn.addEventListener('click', leaveRoom);
    els.leaveGameBtn.addEventListener('click', leaveRoom);
    els.exitBtn.addEventListener('click', leaveRoom);

    // Keyboard shortcuts 1–4 during Mabar active round
    document.addEventListener('keydown', (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (els.game.hidden || phase !== 'playing' || localAnswered) return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        const btn = els.options.querySelectorAll('.mcq-option')[Number(e.key) - 1];
        if (btn && !btn.disabled) btn.click();
      }
    });
  }

  function init() {
    const savedName = loadName();
    if (savedName) els.playerName.value = savedName;

    bindEvents();

    // Auto-open Mabar tab if ?room=XXXXX is in URL
    const params = new URLSearchParams(window.location.search);
    const urlRoom = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (urlRoom) {
      els.roomInput.value = urlRoom;
      setTimeout(() => {
        if (window.AK_APP && window.AK_APP.switchTab) {
          window.AK_APP.switchTab('mabar');
        }
        els.playerName.focus();
      }, 0);
    }
  }

  init();
})();
