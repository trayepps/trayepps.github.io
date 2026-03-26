/* ===== STATE ===== */
const state = {
  page: 'home',
  script: null,
  drillMode: null,
  drillCards: [],
  drillIndex: 0,
  drillCorrect: 0,
  drillTotal: 0,
  flipped: false,
  mcAnswered: false,
  streak: 0,
  xp: 0,
};

/* ===== XP / STREAK ===== */
function loadMeta() {
  try { return JSON.parse(localStorage.getItem('lsa_meta')) || { streak: 0, xp: 0, lastDay: null }; }
  catch { return { streak: 0, xp: 0, lastDay: null }; }
}
function saveMeta(m) { localStorage.setItem('lsa_meta', JSON.stringify(m)); }
function gainXP(amount) {
  const m = loadMeta();
  const today = new Date().toDateString();
  if (m.lastDay !== today) {
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    m.streak = (m.lastDay === yesterday) ? m.streak + 1 : 1;
    m.lastDay = today;
  }
  m.xp = (m.xp || 0) + amount;
  saveMeta(m);
  state.streak = m.streak;
  state.xp = m.xp;
  renderXP();
}
function renderXP() {
  const m = loadMeta();
  const lvl = Math.floor(m.xp / 100) + 1;
  const pct = (m.xp % 100);
  document.getElementById('xpFill').style.width = pct + '%';
  document.getElementById('streakLabel').textContent = `🔥 ${m.streak}d  ⭐ Lv${lvl}`;
}

/* ===== ROUTING ===== */
function navigate(page, scriptKey, mode) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + page).classList.add('active');
  state.page = page;
  if (scriptKey) state.script = scriptKey;
  if (mode) state.drillMode = mode;
  window.scrollTo(0, 0);
}

/* ===== HOME ===== */
function renderHome() {
  const grid = document.getElementById('scriptsGrid');
  grid.innerHTML = '';
  Object.entries(SCRIPTS).forEach(([key, script]) => {
    const stats = getStats(key);
    const pct = Math.round(((stats.learning + stats.mastered) / stats.total) * 100);
    const card = document.createElement('div');
    card.className = 'script-card anim-up';
    card.style.setProperty('--card-color', script.color);
    card.innerHTML = `
      <span class="script-card-icon char">${script.icon}</span>
      <h3>${script.name}</h3>
      <div class="lang">${script.lang}</div>
      <p>${script.description}</p>
      <div class="stats-chips">
        ${stats.due    ? `<span class="chip chip-due">${stats.due} due</span>` : ''}
        ${stats.learning ? `<span class="chip chip-learn">${stats.learning} learning</span>` : ''}
        ${stats.mastered ? `<span class="chip chip-master">${stats.mastered} mastered</span>` : ''}
        ${stats.unseen ? `<span class="chip chip-unseen">${stats.unseen} new</span>` : ''}
      </div>
      <div class="script-progress-bar">
        <div class="script-progress-fill" style="width:${pct}%;background:${script.color}"></div>
      </div>`;
    card.addEventListener('click', () => showScriptDetail(key));
    grid.appendChild(card);
  });
}

/* ===== SCRIPT DETAIL ===== */
function showScriptDetail(key) {
  state.script = key;
  const script = SCRIPTS[key];
  const stats = getStats(key);

  document.getElementById('detailTitle').textContent = script.name;
  document.getElementById('detailLang').textContent = script.lang;
  document.getElementById('detailDesc').textContent = script.description;

  // stats
  document.getElementById('statDue').textContent = stats.due;
  document.getElementById('statLearning').textContent = stats.learning;
  document.getElementById('statMastered').textContent = stats.mastered;
  document.getElementById('statTotal').textContent = stats.total;

  // progress chart
  drawProgressChart(key);

  // character table
  renderCharTable(key);

  navigate('detail');
}

function drawProgressChart(key) {
  const canvas = document.getElementById('progressChart');
  if (!canvas) return;
  const prog = progressLoad();
  const sessions = (prog[key] || []).slice(-20);
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.offsetWidth || 600;
  canvas.height = 120;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!sessions.length) {
    ctx.fillStyle = '#8892a4';
    ctx.font = '14px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No sessions yet — start drilling!', canvas.width / 2, 60);
    return;
  }
  const w = canvas.width, h = canvas.height;
  const pad = 20;
  const barW = Math.min(30, (w - pad * 2) / sessions.length - 4);
  sessions.forEach((s, i) => {
    const pct = s.total ? s.correct / s.total : 0;
    const barH = (h - pad * 2) * pct;
    const x = pad + i * ((w - pad * 2) / sessions.length);
    const y = h - pad - barH;
    const green = Math.round(pct * 200);
    ctx.fillStyle = `rgb(${100 - Math.round(pct * 80)},${green},96)`;
    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, 3);
    ctx.fill();
  });
}

function renderCharTable(key) {
  const script = SCRIPTS[key];
  const container = document.getElementById('charTableWrap');
  const srsData = srsLoad();
  const now = Date.now();

  // build group list
  const groups = [...new Set(script.cards.map(c => c.group))];

  // group tabs
  let tabsHtml = `<div class="group-tabs"><button class="group-tab active" data-g="all">All</button>`;
  groups.forEach(g => { tabsHtml += `<button class="group-tab" data-g="${g}">${g}</button>`; });
  tabsHtml += '</div>';

  const gridDiv = `<div class="char-table" id="charGrid"></div>`;
  container.innerHTML = tabsHtml + gridDiv;

  function fillGrid(filter) {
    const grid = document.getElementById('charGrid');
    grid.innerHTML = '';
    script.cards.filter(c => filter === 'all' || c.group === filter).forEach(c => {
      const s = srsData[c.id];
      let cls = '';
      if (s) {
        if (s.nextReview <= now) cls = 'due';
        else if (s.n >= 3 && s.interval >= 21) cls = 'mastered';
        else cls = 'learning';
      }
      const tile = document.createElement('div');
      tile.className = `char-tile ${cls}`;
      tile.innerHTML = `<span class="ct-char">${c.char}</span><span class="ct-rom">${c.romaji}</span>`;
      tile.title = c.example || '';
      grid.appendChild(tile);
    });
  }

  fillGrid('all');
  container.querySelectorAll('.group-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('.group-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      fillGrid(btn.dataset.g);
    });
  });
}

/* ===== DRILL LAUNCHER ===== */
function startDrill(mode) {
  const key = state.script;
  const script = SCRIPTS[key];
  let cards;

  if (mode === 'srs') {
    cards = getDueCards(key);
    if (!cards.length) {
      alert('No cards due! Come back later or use Free Drill.');
      return;
    }
    // shuffle
    cards = cards.sort(() => Math.random() - 0.5).slice(0, 20);
  } else {
    // free drill — all cards shuffled
    cards = [...script.cards].sort(() => Math.random() - 0.5).slice(0, 20);
  }

  state.drillMode = mode;
  state.drillCards = cards;
  state.drillIndex = 0;
  state.drillCorrect = 0;
  state.drillTotal = cards.length;

  if (mode === 'flashcard' || mode === 'srs') startFlashcard();
  else if (mode === 'mc') startMC();
  else if (mode === 'type') startType();
}

/* ===== FLASHCARD DRILL ===== */
function startFlashcard() {
  const isSRS = state.drillMode === 'srs';
  navigate('drill');
  const wrap = document.getElementById('drillContent');
  renderFlashcard(wrap, isSRS);
}

function renderFlashcard(container, isSRS) {
  const card = state.drillCards[state.drillIndex];
  if (!card) { showSessionComplete(); return; }

  updateDrillProgress();
  state.flipped = false;

  const srsInfo = isSRS ? getCardSRS(card.id) : null;

  container.innerHTML = `
    <div class="flashcard pop" id="fc">
      <div class="flashcard-inner">
        <div class="flashcard-face flashcard-front">
          <span class="fc-char char">${card.char}</span>
          <span class="fc-hint">tap to reveal</span>
        </div>
        <div class="flashcard-face flashcard-back">
          <span class="fc-romaji">${card.romaji}</span>
          ${card.example ? `<span class="fc-example">${card.example}</span>` : ''}
          ${card.tone !== undefined ? renderToneIndicator(card.tone) : ''}
        </div>
      </div>
    </div>
    <p class="flip-hint">Click / tap card to flip</p>
    <div class="srs-buttons" id="srsButtons" style="display:none">
      <button class="srs-btn again" data-q="1">Again<span class="srs-interval">&lt;1d</span></button>
      <button class="srs-btn hard"  data-q="2">Hard<span class="srs-interval">${fmtInterval(srsInfo, 2)}</span></button>
      <button class="srs-btn good"  data-q="4">Good<span class="srs-interval">${fmtInterval(srsInfo, 4)}</span></button>
      <button class="srs-btn easy"  data-q="5">Easy<span class="srs-interval">${fmtInterval(srsInfo, 5)}</span></button>
    </div>
    ${!isSRS ? `<div style="display:flex;gap:1rem;margin-top:1rem">
      <button class="btn btn-secondary" id="prevBtn" ${state.drillIndex===0?'disabled':''}>← Prev</button>
      <button class="btn btn-primary" id="nextBtn">Next →</button>
    </div>` : ''}`;

  const fc = document.getElementById('fc');
  fc.addEventListener('click', () => {
    if (!state.flipped) {
      state.flipped = true;
      fc.classList.add('flipped');
      if (isSRS) document.getElementById('srsButtons').style.display = 'flex';
    }
  });

  if (isSRS) {
    document.querySelectorAll('.srs-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const q = parseInt(btn.dataset.q);
        updateCardSRS(card.id, q);
        if (q >= 3) state.drillCorrect++;
        gainXP(q >= 3 ? 5 : 1);
        state.drillIndex++;
        const wrap = document.getElementById('drillContent');
        renderFlashcard(wrap, true);
      });
    });
  } else {
    document.getElementById('nextBtn')?.addEventListener('click', () => {
      state.drillIndex++;
      const wrap = document.getElementById('drillContent');
      renderFlashcard(wrap, false);
    });
    document.getElementById('prevBtn')?.addEventListener('click', () => {
      if (state.drillIndex > 0) state.drillIndex--;
      const wrap = document.getElementById('drillContent');
      renderFlashcard(wrap, false);
    });
  }
}

function fmtInterval(srs, quality) {
  if (!srs) return '';
  let ef = srs.ef; let n = srs.n; let interval = srs.interval;
  ef = Math.max(1.3, ef + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (quality >= 3) {
    if (n === 0) interval = 1;
    else if (n === 1) interval = 6;
    else interval = Math.round(interval * ef);
  } else interval = 1;
  return interval + 'd';
}

function renderToneIndicator(tone) {
  const colors = TONE_COLORS;
  const names  = TONE_NAMES;
  if (tone === undefined) return '';
  return `<div class="fc-tone-line" style="color:${colors[tone]}">${TONE_CURVES[tone]}</div>
          <span class="fc-example">${names[tone]} tone</span>`;
}

/* ===== MULTIPLE CHOICE DRILL ===== */
function startMC() {
  navigate('drill');
  renderMC(document.getElementById('drillContent'));
}

function renderMC(container) {
  const card = state.drillCards[state.drillIndex];
  if (!card) { showSessionComplete(); return; }

  updateDrillProgress();
  state.mcAnswered = false;

  const allCards = SCRIPTS[state.script].cards;
  // pick 3 distractors from same group if possible, else random
  const pool = allCards.filter(c => c.id !== card.id);
  const sameGroup = pool.filter(c => c.group === card.group);
  const distractorPool = sameGroup.length >= 3 ? sameGroup : pool;
  const distractors = shuffle(distractorPool).slice(0, 3);
  const options = shuffle([card, ...distractors]);

  container.innerHTML = `
    <div class="mc-question pop">
      <span class="mc-char char">${card.char}</span>
      <p class="mc-prompt">What is the reading of this character?</p>
    </div>
    <div class="mc-options">
      ${options.map(o => `
        <button class="mc-opt" data-id="${o.id}" data-correct="${o.id === card.id}">
          ${o.romaji}
        </button>`).join('')}
    </div>`;

  container.querySelectorAll('.mc-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.mcAnswered) return;
      state.mcAnswered = true;
      const correct = btn.dataset.correct === 'true';

      container.querySelectorAll('.mc-opt').forEach(b => {
        b.disabled = true;
        if (b.dataset.correct === 'true') b.classList.add('correct');
      });
      if (!correct) {
        btn.classList.add('wrong');
        btn.classList.add('shake');
      }

      if (correct) { state.drillCorrect++; gainXP(10); }
      else { gainXP(2); }
      updateCardSRS(card.id, correct ? 4 : 1);

      setTimeout(() => {
        state.drillIndex++;
        renderMC(document.getElementById('drillContent'));
      }, 900);
    });
  });
}

/* ===== TYPE-IN DRILL ===== */
function startType() {
  navigate('drill');
  renderType(document.getElementById('drillContent'));
}

function renderType(container) {
  const card = state.drillCards[state.drillIndex];
  if (!card) { showSessionComplete(); return; }

  updateDrillProgress();

  container.innerHTML = `
    <div class="type-question pop">
      <span class="mc-char char">${card.char}</span>
      <p class="mc-prompt">Type the romanization (romaji / pronunciation)</p>
      <input class="type-input" id="typeInput" autocomplete="off" autocorrect="off"
             spellcheck="false" placeholder="type here…" />
      <div class="type-feedback" id="typeFeedback"></div>
    </div>
    <button class="type-btn" id="typeSubmit">Check</button>
    <button class="type-btn btn-secondary" id="typeSkip" style="background:var(--surface2);margin-left:0.5rem">Skip</button>`;

  const input = document.getElementById('typeInput');
  const feedback = document.getElementById('typeFeedback');
  input.focus();

  let answered = false;

  function checkAnswer() {
    if (answered) { advance(); return; }
    answered = true;
    const val = input.value.trim().toLowerCase();
    // allow any variant that matches the start of romaji or full romaji
    const accepted = card.romaji.toLowerCase().split('/').map(s => s.trim());
    const correct = accepted.some(a => val === a || a.startsWith(val + ' ') || val === a.split(' ')[0]);

    if (correct) {
      input.classList.add('correct');
      feedback.innerHTML = `<span style="color:var(--success)">Correct!</span>`;
      state.drillCorrect++;
      gainXP(10);
      updateCardSRS(card.id, 4);
    } else {
      input.classList.add('wrong');
      input.classList.add('shake');
      feedback.innerHTML = `<span style="color:var(--danger)">Answer: <strong>${card.romaji}</strong></span>`;
      updateCardSRS(card.id, 1);
      gainXP(2);
    }
    document.getElementById('typeSubmit').textContent = 'Next →';
  }

  function advance() {
    state.drillIndex++;
    renderType(document.getElementById('drillContent'));
  }

  document.getElementById('typeSubmit').addEventListener('click', checkAnswer);
  document.getElementById('typeSkip').addEventListener('click', () => {
    if (!answered) {
      feedback.innerHTML = `<span style="color:var(--text-muted)">Skipped — Answer: <strong>${card.romaji}</strong></span>`;
      answered = true;
      document.getElementById('typeSubmit').textContent = 'Next →';
    } else { advance(); }
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') checkAnswer(); });
}

/* ===== SESSION COMPLETE ===== */
function showSessionComplete() {
  const correct = state.drillCorrect;
  const total = state.drillCards.length;
  const pct = total ? Math.round((correct / total) * 100) : 0;
  recordSession(state.script, correct, total);

  const wrap = document.getElementById('drillContent');
  const m = loadMeta();
  wrap.innerHTML = `
    <div class="session-complete anim-up">
      <h2>${pct >= 80 ? '🎉 Great job!' : pct >= 50 ? '👍 Keep going!' : '💪 Keep practicing!'}</h2>
      <div class="big-score">${pct}%</div>
      <p style="color:var(--text-muted)">${correct} / ${total} correct · +${correct * 5} XP</p>
      <p style="color:var(--text-muted);margin-top:0.5rem">Streak: 🔥 ${m.streak} days</p>
      <div class="session-actions">
        <button class="btn btn-primary" id="btnAgain">Drill Again</button>
        <button class="btn btn-secondary" id="btnBack">Back to Script</button>
        <button class="btn btn-secondary" id="btnHome">Home</button>
      </div>
    </div>`;

  document.getElementById('btnAgain').addEventListener('click', () => startDrill(state.drillMode));
  document.getElementById('btnBack').addEventListener('click', () => { showScriptDetail(state.script); });
  document.getElementById('btnHome').addEventListener('click', () => { renderHome(); navigate('home'); });
}

/* ===== HELPERS ===== */
function shuffle(arr) { return [...arr].sort(() => Math.random() - 0.5); }

function updateDrillProgress() {
  const pct = (state.drillIndex / state.drillCards.length) * 100;
  document.getElementById('drillProgressFill').style.width = pct + '%';
  document.getElementById('drillCounter').textContent =
    `${state.drillIndex + 1} / ${state.drillCards.length}`;
}

/* ===== REFERENCE PAGE ===== */
function renderReference(key) {
  const script = SCRIPTS[key];
  const ref = document.getElementById('refContent');

  if (key === 'pinyin') {
    ref.innerHTML = renderPinyinRef();
  } else {
    const groups = [...new Set(script.cards.map(c => c.group))];
    let html = `<h3 style="margin-bottom:1.5rem">${script.name} Reference Chart</h3>`;
    groups.forEach(g => {
      const cards = script.cards.filter(c => c.group === g);
      html += `<h4 style="margin:1.2rem 0 0.5rem;text-transform:capitalize;color:var(--text-muted)">${g}</h4>
               <div class="char-table">`;
      cards.forEach(c => {
        html += `<div class="char-tile"><span class="ct-char">${c.char}</span><span class="ct-rom">${c.romaji}</span></div>`;
      });
      html += `</div>`;
    });
    ref.innerHTML = html;
  }
}

function renderPinyinRef() {
  return `
    <h3 style="margin-bottom:1rem">Mandarin Tones</h3>
    <div style="display:flex;gap:1rem;flex-wrap:wrap;margin-bottom:2rem">
      ${TONE_NAMES.map((name, i) => `
        <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:1rem;min-width:100px;text-align:center">
          <div style="font-size:2.5rem;color:${TONE_COLORS[i]};font-weight:900">${TONE_CURVES[i]}</div>
          <div style="font-size:0.8rem;color:var(--text-muted)">${name}</div>
        </div>`).join('')}
    </div>
    <h3 style="margin-bottom:1rem">Initials</h3>
    <div class="char-table">
      ${SCRIPTS.pinyin.cards.filter(c=>c.group==='initials').map(c =>
        `<div class="char-tile"><span class="ct-char" style="font-size:1.4rem;font-family:inherit">${c.char}</span><span class="ct-rom">${c.romaji.split('(')[0]}</span></div>`
      ).join('')}
    </div>
    <h3 style="margin:1.5rem 0 1rem">Finals</h3>
    <div class="char-table">
      ${SCRIPTS.pinyin.cards.filter(c=>c.group==='finals').map(c =>
        `<div class="char-tile"><span class="ct-char" style="font-size:1.4rem;font-family:inherit">${c.char}</span><span class="ct-rom">${c.romaji}</span></div>`
      ).join('')}
    </div>`;
}

/* ===== BOOT ===== */
document.addEventListener('DOMContentLoaded', () => {
  renderHome();
  renderXP();

  // nav
  document.getElementById('navHome').addEventListener('click', () => { renderHome(); navigate('home'); });
  document.getElementById('navLogoLink').addEventListener('click', () => { renderHome(); navigate('home'); });
  document.getElementById('navRef').addEventListener('click', () => { renderReference('hiragana'); navigate('reference'); });

  // detail page buttons
  document.getElementById('detailBack').addEventListener('click', () => { renderHome(); navigate('home'); });
  document.getElementById('btnSRS').addEventListener('click', () => startDrill('srs'));
  document.getElementById('btnFlash').addEventListener('click', () => startDrill('flashcard'));
  document.getElementById('btnMC').addEventListener('click', () => startDrill('mc'));
  document.getElementById('btnType').addEventListener('click', () => startDrill('type'));

  // drill quit
  document.getElementById('drillQuit').addEventListener('click', () => showScriptDetail(state.script));

  // reference page script selector
  document.querySelectorAll('.ref-script-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.ref-script-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderReference(btn.dataset.script);
    });
  });
  // default reference
  renderReference('hiragana');
});
