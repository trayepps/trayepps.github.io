// SM-2 Spaced Repetition System
// Quality: 0=blackout, 1=wrong, 2=hard, 3=ok, 4=good, 5=easy

const SRS_KEY = "lsa_srs_v1";
const PROGRESS_KEY = "lsa_progress_v1";

function srsLoad() {
  try { return JSON.parse(localStorage.getItem(SRS_KEY)) || {}; }
  catch { return {}; }
}

function srsSave(data) {
  localStorage.setItem(SRS_KEY, JSON.stringify(data));
}

function progressLoad() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {}; }
  catch { return {}; }
}

function progressSave(data) {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(data));
}

function getCardSRS(id) {
  const data = srsLoad();
  return data[id] || { n: 0, ef: 2.5, interval: 0, nextReview: 0, correct: 0, incorrect: 0 };
}

function updateCardSRS(id, quality) {
  // quality 0-5
  const data = srsLoad();
  const card = data[id] || { n: 0, ef: 2.5, interval: 0, nextReview: 0, correct: 0, incorrect: 0 };

  if (quality >= 3) {
    if (card.n === 0) card.interval = 1;
    else if (card.n === 1) card.interval = 6;
    else card.interval = Math.round(card.interval * card.ef);
    card.n++;
    card.correct = (card.correct || 0) + 1;
  } else {
    card.n = 0;
    card.interval = 1;
    card.incorrect = (card.incorrect || 0) + 1;
  }

  card.ef = Math.max(1.3, card.ef + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  card.nextReview = Date.now() + card.interval * 86400000;
  card.lastReview = Date.now();

  data[id] = card;
  srsSave(data);
  return card;
}

function getDueCards(scriptKey) {
  const cards = SCRIPTS[scriptKey].cards;
  const now = Date.now();
  const data = srsLoad();
  return cards.filter(c => {
    const s = data[c.id];
    return !s || s.nextReview <= now;
  });
}

function getStats(scriptKey) {
  const cards = SCRIPTS[scriptKey].cards;
  const now = Date.now();
  const data = srsLoad();
  let due = 0, learning = 0, mastered = 0, unseen = 0;
  for (const c of cards) {
    const s = data[c.id];
    if (!s) { unseen++; continue; }
    if (s.nextReview <= now) due++;
    else if (s.n >= 3 && s.interval >= 21) mastered++;
    else learning++;
  }
  return { due, learning, mastered, unseen, total: cards.length };
}

function resetScript(scriptKey) {
  const cards = SCRIPTS[scriptKey].cards;
  const data = srsLoad();
  for (const c of cards) delete data[c.id];
  srsSave(data);
}

function recordSession(scriptKey, correct, total) {
  const prog = progressLoad();
  if (!prog[scriptKey]) prog[scriptKey] = [];
  prog[scriptKey].push({ date: Date.now(), correct, total });
  // keep last 60 sessions
  if (prog[scriptKey].length > 60) prog[scriptKey] = prog[scriptKey].slice(-60);
  progressSave(prog);
}
