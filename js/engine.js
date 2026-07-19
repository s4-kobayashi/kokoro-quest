// ゲーミフィケーションエンジン: セーブ・日付・日替わり抽選・XP/レベル・streak・バッジ
const SKILLS = {
  grit:      { label: "やり抜く力",       color: "var(--yuyake)" },
  self:      { label: "自制心",           color: "var(--sora)" },
  social:    { label: "協調性",           color: "var(--wakaba)" },
  emotion:   { label: "感情コントロール", color: "var(--sumire)" },
  esteem:    { label: "自己肯定感",       color: "var(--himawari)" },
  curiosity: { label: "好奇心",           color: "var(--momo)" },
};
const SKILL_KEYS = Object.keys(SKILLS);
const GAME_DEFS = {
  breath: { label: "こきゅうトレ",     skill: "emotion" },
  wait:   { label: "がまんチャレンジ", skill: "self" },
  memory: { label: "きおくカード",     skill: "grit" },
  puzzle: { label: "だんどりパズル",   skill: "grit" },
};
const SAVE_KEY = "kokoroQuestSave_v1";
// 進化: レベル閾値ごとの5段階
const EVOLUTION_LEVELS = [1, 4, 8, 14, 22];

// ---- 日付(デバッグ用に window.KQ_DEBUG_DATE = "2026-07-20" で上書き可) ----
function getToday() {
  if (window.KQ_DEBUG_DATE) return window.KQ_DEBUG_DATE;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dayDiff(a, b) {
  return Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
}
// 日付シードの決定的乱数(mulberry32)
function seededRandom(seedStr) {
  let h = 1779033703;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

// ---- セーブ ----
function defaultState() {
  return {
    version: 1,
    xp: 0,
    level: 1,
    skillXP: {},
    streak: { cur: 0, best: 0, lastActive: null, omamori: 1 },
    stats: { questsDone: 0, quizDone: 0, quizBest: 0, missionsDone: 0, journalDone: 0, bestStreak: 0, games: {} },
    badges: {},
    quizSeen: {},
    journal: [],
    daily: null,
    lastLoginBonus: null,
  };
}
function isPlainObject(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
// 破損セーブでもデフォルト形状に矯正する深めのマージ(ネストが壊れていたらデフォルトを採用)
function reconcileState(s) {
  const d = defaultState(); // 汚さないフォールバック用の pristine 既定値
  if (!isPlainObject(s)) return d;
  const out = defaultState(); // 別インスタンスに一つずつ検証して積む
  out.version       = 1;
  out.xp            = Number.isFinite(s.xp) ? s.xp : d.xp;
  out.level         = Number.isFinite(s.level) ? s.level : d.level;
  out.lastLoginBonus = typeof s.lastLoginBonus === "string" ? s.lastLoginBonus : d.lastLoginBonus;
  out.skillXP  = isPlainObject(s.skillXP)  ? s.skillXP  : d.skillXP;
  out.badges   = isPlainObject(s.badges)   ? s.badges   : d.badges;
  out.quizSeen = isPlainObject(s.quizSeen) ? s.quizSeen : d.quizSeen;
  out.streak   = isPlainObject(s.streak)   ? Object.assign(defaultState().streak, s.streak) : d.streak;
  out.stats    = isPlainObject(s.stats)    ? Object.assign(defaultState().stats,  s.stats)  : d.stats;
  out.stats.games = isPlainObject(out.stats.games) ? out.stats.games : {};
  out.journal  = Array.isArray(s.journal)  ? s.journal  : d.journal;
  out.daily    = isPlainObject(s.daily) && Array.isArray(s.daily.quests) ? s.daily : d.daily;
  return out;
}
function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultState();
    return reconcileState(JSON.parse(raw));
  } catch (e) {
    return defaultState();
  }
}
function saveState(state) {
  // にっき履歴の無制限成長を抑える(直近60件のみ保持)
  if (state.journal && state.journal.length > 60) {
    state.journal = state.journal.slice(-60);
  }
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) {
    // QuotaExceeded/ プライベートブラウジング等でもアプリを落とさない
  }
}

// ---- レベルカーブ: レベル n→n+1 に必要なXP = 40 + 20*(n-1)、最大30 ----
function xpToNext(level) { return 40 + 20 * (level - 1); }
function levelFromXP(xp) {
  let level = 1, rest = xp;
  while (level < 30 && rest >= xpToNext(level)) { rest -= xpToNext(level); level++; }
  return { level, rest, need: level >= 30 ? 0 : xpToNext(level) };
}
function evolutionStage(level) {
  let stage = 0;
  EVOLUTION_LEVELS.forEach((l, i) => { if (level >= l) stage = i; });
  return stage; // 0..4
}

// ---- 日替わりクエスト3件(クイズ1・ミッション/にっき1・ゲーム1、領域が偏らない) ----
function buildDaily(state, day) {
  const rnd = seededRandom("kq-" + day);
  const quiz = QUIZZES[Math.floor(rnd() * QUIZZES.length)];
  // ミッションはクイズと別領域から選ぶ
  let otherMissions = MISSIONS.filter(m => m.skill !== quiz.skill);
  if (otherMissions.length === 0) otherMissions = MISSIONS; // データ配分が崩れても落とさない
  const useJournal = Math.floor(rnd() * 3) === 0; // 3日に1回ペースでにっき
  const mission = otherMissions[Math.floor(rnd() * otherMissions.length)];
  const gameKeys = Object.keys(GAME_DEFS);
  const game = gameKeys[Math.floor(rnd() * gameKeys.length)];
  const quests = [
    { type: "quiz", refId: quiz.id, done: false },
    useJournal ? { type: "journal", refId: null, done: false }
               : { type: "mission", refId: mission.id, done: false },
    { type: "game", refId: game, done: false },
  ];
  return { day, quests };
}
function ensureDaily(state) {
  const today = getToday();
  if (!state.daily || state.daily.day !== today) {
    state.daily = buildDaily(state, today);
    saveState(state);
  }
  return state.daily;
}

// ---- streak: その日はじめてクエストを1つクリアした時に更新 ----
function touchStreak(state) {
  const today = getToday();
  const st = state.streak;
  if (st.lastActive === today) return null;
  let event = null;
  if (st.lastActive === null) {
    st.cur = 1; event = "start";
  } else {
    const gap = dayDiff(st.lastActive, today);
    if (gap === 1) { st.cur += 1; event = "continue"; }
    else if (gap === 2 && st.omamori > 0) { st.omamori -= 1; st.cur += 1; event = "omamori"; }
    else if (gap > 1) { st.cur = 1; event = "reset"; }
  }
  st.lastActive = today;
  if (st.cur > st.best) st.best = st.cur;
  state.stats.bestStreak = st.best;
  // 7日ごとにおまもり補充(最大1)。ただし今このティックで消費した日は補充しない(消費コストの相殺を防ぐ)
  if (st.cur > 0 && st.cur % 7 === 0 && event !== "omamori") st.omamori = 1;
  return event;
}

// ---- XP付与。戻り値: { leveled, newLevel, evolved } ----
function addXP(state, amount, skill) {
  const before = levelFromXP(state.xp);
  state.xp += amount;
  if (skill) state.skillXP[skill] = (state.skillXP[skill] || 0) + amount;
  const after = levelFromXP(state.xp);
  state.level = after.level;
  const evolved = evolutionStage(after.level) > evolutionStage(before.level);
  saveState(state);
  return { leveled: after.level > before.level, newLevel: after.level, evolved };
}

// ---- バッジ判定。新規解除の配列を返す ----
function checkBadges(state) {
  const unlocked = [];
  BADGES.forEach(b => {
    if (!state.badges[b.id] && b.cond(state)) {
      state.badges[b.id] = getToday();
      unlocked.push(b);
    }
  });
  if (unlocked.length) saveState(state);
  return unlocked;
}

// ---- ログインボーナス(1日1回 +5XP) ----
function claimLoginBonus(state) {
  const today = getToday();
  if (state.lastLoginBonus === today) return false;
  state.lastLoginBonus = today;
  addXP(state, 5, null);
  return true;
}

// ---- クエスト完了処理(共通): daily の該当スロットを done にし、streak/バッジ更新 ----
function completeQuest(state, type) {
  ensureDaily(state);
  const slot = state.daily.quests.find(q => q.type === type && !q.done);
  let isQuestClear = false;
  if (slot) { slot.done = true; isQuestClear = true; state.stats.questsDone += 1; }
  const streakEvent = isQuestClear ? touchStreak(state) : null;
  saveState(state);
  return { isQuestClear, streakEvent };
}

// ---- 週間ふりかえり用: 直近7日のにっき + 領域XP ----
function weeklySummary(state) {
  const today = getToday();
  const recent = state.journal.filter(j => dayDiff(j.day, today) < 7);
  return { entries: recent, skillXP: state.skillXP };
}
