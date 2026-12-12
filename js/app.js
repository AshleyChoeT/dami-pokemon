/* =========================================================
   다미의 포켓몬 도감 — 앱 로직
   ========================================================= */
'use strict';

window.__errors = window.__errors || [];
window.addEventListener('error', (e) => { window.__errors.push('error: ' + (e.message || e.error)); });
window.addEventListener('unhandledrejection', (e) => { window.__errors.push('promise: ' + e.reason); });

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.prototype.slice.call(root.querySelectorAll(sel));
const pad2 = (n) => (n < 10 ? '0' : '') + n;
const LS_KEY = 'dami-pokemon-v1';
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function dk(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function todayDate() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
/* 받침에 따라 '이/가' 붙이기 */
function josaIga(word) {
  const last = String(word).charCodeAt(String(word).length - 1);
  const batchim = (last - 0xAC00) % 28 !== 0;
  return word + (batchim ? '이' : '가');
}

window.imgFallback = function (img) {
  img.onerror = null;
  img.src = 'assets/ball.svg';
  img.classList.add('is-fallback');
};

/* =========================================================
   상태
   ========================================================= */
function defaultState() {
  const now = new Date().toISOString();
  return {
    version: 1,
    createdAt: now,
    updatedAt: now,
    balls: 1,
    candy: 1,
    berries: 5,
    registered: {},     /* { [번호]: { date, count } } */
    pokemons: [],       /* [{ uid, id, intimacy, slot }] */
    days: {},           /* { 'YYYY-MM-DD': { habits:{}, reading:{}, craft:{}, habitClaimed, readingClaimed, craftClaimed } } */
    habits: DEFAULT_HABITS.map((i) => ({ ...i })),
    reading: DEFAULT_READING.map((i) => ({ ...i })),
    craft: DEFAULT_CRAFT.map((i) => ({ ...i })),
    customPokemon: [],  /* [{ id, name, rarity, addedAt }] */
    pity: 0,
    pin: '9999',
    bg: 'playground',
    recent: [],
    opens: 0,
    battle: { wins: 0, losses: 0 },
    stageOpen: true,    /* 놀이터 정원 제한 없이 모두 꺼내 놓았는지 (예전 저장 파일 1회 변환용) */
  };
}

function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : d);
  const out = { ...base };
  out.balls = num(raw.balls, base.balls);
  out.candy = num(raw.candy, base.candy);
  out.berries = num(raw.berries, base.berries);
  out.pity = Math.min(9, num(raw.pity, 0));
  out.opens = num(raw.opens, 0);
  out.pin = (typeof raw.pin === 'string' && /^\d{4}$/.test(raw.pin)) ? raw.pin : '9999';
  out.bg = BACKGROUNDS.some((b) => b.key === raw.bg) ? raw.bg : 'playground';
  out.battle = {
    wins: num(raw.battle && raw.battle.wins, 0),
    losses: num(raw.battle && raw.battle.losses, 0),
  };

  const cleanItems = (arr, fallback, prefix, defEmoji) => {
    if (!Array.isArray(arr) || !arr.length) return fallback;
    const seen = new Set();
    const items = [];
    arr.forEach((it, idx) => {
      if (!it || typeof it !== 'object' || !String(it.name || '').trim()) return;
      let id = typeof it.id === 'string' && it.id ? it.id : prefix + (idx + 1);
      while (seen.has(id)) id = prefix + Math.random().toString(36).slice(2, 7);
      seen.add(id);
      items.push({
        id,
        emoji: String(it.emoji || defEmoji || (prefix === 'h' ? '✅' : '📖')).slice(0, 4),
        name: String(it.name).slice(0, 20),
        desc: String(it.desc || '').slice(0, 30),
      });
    });
    return items.length ? items : fallback;
  };
  out.habits = cleanItems(raw.habits, base.habits, 'h');
  out.reading = cleanItems(raw.reading, base.reading, 'r');
  /* 종이접기 보너스는 나중에 추가된 항목 — 예전 저장 파일에는 없으니 기본값으로 채워요 */
  out.craft = cleanItems(raw.craft, base.craft, 'b', '⛵');

  /* 커스텀 포켓몬: 기본 도감과 번호가 겹치지 않게 */
  const builtInIds = new Set(POKEMON.map((p) => p.n));
  const customSeen = new Set();
  out.customPokemon = Array.isArray(raw.customPokemon)
    ? raw.customPokemon.reduce((acc, c) => {
        if (!c || typeof c !== 'object') return acc;
        const id = Number(c.id);
        const name = String(c.name || '').trim();
        if (!Number.isInteger(id) || id < 1 || id > 1025 || !name) return acc;
        if (builtInIds.has(id) || customSeen.has(id)) return acc;
        customSeen.add(id);
        acc.push({
          id,
          name: name.slice(0, 12),
          rarity: ['common', 'rare', 'legend'].includes(c.rarity) ? c.rarity : 'common',
          addedAt: typeof c.addedAt === 'string' ? c.addedAt : new Date().toISOString(),
        });
        return acc;
      }, [])
    : [];

  const knownIds = new Set(builtInIds);
  out.customPokemon.forEach((c) => knownIds.add(c.id));

  out.registered = (raw.registered && typeof raw.registered === 'object') ? raw.registered : {};
  Object.keys(out.registered).forEach((k) => {
    const id = Number(k);
    if (!knownIds.has(id)) { delete out.registered[k]; return; }
    const v = out.registered[k];
    if (!v || typeof v !== 'object') out.registered[k] = { date: new Date().toISOString(), count: 1 };
    else out.registered[k] = { date: typeof v.date === 'string' ? v.date : new Date().toISOString(), count: num(v.count, 1) || 1 };
  });

  out.pokemons = Array.isArray(raw.pokemons) ? raw.pokemons.reduce((acc, p) => {
    if (!p || typeof p !== 'object') return acc;
    const id = Number(p.id);
    if (!knownIds.has(id)) return acc;
    acc.push({
      uid: typeof p.uid === 'string' && p.uid ? p.uid : uid(),
      id,
      intimacy: Math.max(0, Math.min(MAX_INTIMACY, num(p.intimacy, 0))),
      slot: (Number.isInteger(p.slot) && p.slot >= 0) ? p.slot : null,
    });
    return acc;
  }, []) : [];

  /* 중복 자리 정리 */
  const usedSlots = new Set();
  out.pokemons.forEach((p) => {
    if (p.slot != null) {
      if (usedSlots.has(p.slot)) p.slot = null;
      else usedSlots.add(p.slot);
    }
  });

  /* 예전 저장 파일: 놀이터가 8마리로 차서 볼 속에 남아 있던 친구들을 한 번만 다 꺼내 놓아요 */
  const stageCramped = raw.stageOpen !== true;
  out.stageOpen = true;
  if (stageCramped) {
    let next = 0;
    out.pokemons.forEach((p) => {
      if (p.slot != null) return;
      while (usedSlots.has(next)) next++;
      p.slot = next;
      usedSlots.add(next);
    });
  }

  /* 보유한 포켓몬은 반드시 도감에 등록 */
  out.pokemons.forEach((p) => {
    if (!out.registered[p.id]) out.registered[p.id] = { date: new Date().toISOString(), count: 1 };
  });

  out.days = (raw.days && typeof raw.days === 'object') ? raw.days : {};
  Object.keys(out.days).forEach((k) => {
    const d = out.days[k];
    if (!d || typeof d !== 'object') { delete out.days[k]; return; }
    d.habits = (d.habits && typeof d.habits === 'object') ? d.habits : {};
    d.reading = (d.reading && typeof d.reading === 'object') ? d.reading : {};
    d.craft = (d.craft && typeof d.craft === 'object') ? d.craft : {};
    d.habitClaimed = !!d.habitClaimed;
    d.readingClaimed = !!d.readingClaimed;
    d.craftClaimed = !!d.craftClaimed;
  });

  out.recent = Array.isArray(raw.recent)
    ? raw.recent.filter((r) => r && knownIds.has(Number(r.id))).slice(0, 8).map((r) => ({
        id: Number(r.id), isNew: !!r.isNew, at: Number(r.at) || Date.now(), gift: !!r.gift, evolved: !!r.evolved,
      }))
    : [];

  out.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt;
  return out;
}

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return defaultState();
    return normalizeState(JSON.parse(raw));
  } catch (err) {
    window.__errors.push('load: ' + err);
    return defaultState();
  }
}

let state = loadState();
let DEX_CACHE = null;
function invalidateDex() { DEX_CACHE = null; }

function getDex() {
  if (!DEX_CACHE) {
    DEX_CACHE = POKEMON.concat(state.customPokemon.map((c) => ({
      n: c.id,
      name: c.name,
      types: ['노말'],
      rarity: c.rarity,
      group: 'custom',
      evo: [],
      desc: '엄마가 도감에 새로 추가한 친구예요!',
      custom: true,
    }))).sort((a, b) => a.n - b.n);
  }
  return DEX_CACHE;
}
function dexOf(id) { return getDex().find((p) => p.n === Number(id)) || null; }

function save() {
  state.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  } catch (err) {
    window.__errors.push('save: ' + err);
    toast('저장 공간이 부족해요. 💾 저장으로 백업해 주세요');
  }
}

/* =========================================================
   화면 상태
   ========================================================= */
const ui = {
  tab: 'homework',
  dexFilter: 'all',
  selUid: null,
  calY: null,
  calM: null,
  battle: null,
  mom: null,
  bubbleTs: 0,
};

/* =========================================================
   공통 계산
   ========================================================= */
function dayRec(key) {
  const k = key || dk(new Date());
  if (!state.days[k]) state.days[k] = { habits: {}, reading: {}, craft: {}, habitClaimed: false, readingClaimed: false, craftClaimed: false };
  const rec = state.days[k];
  rec.habits = rec.habits || {};
  rec.reading = rec.reading || {};
  rec.craft = rec.craft || {};
  return rec;
}
function habitsDone() { const rec = dayRec(); return state.habits.filter((i) => rec.habits[i.id]).length; }
function readingDone() { const rec = dayRec(); return state.reading.filter((i) => rec.reading[i.id]).length; }
function habitsComplete() { const rec = dayRec(); return state.habits.length > 0 && state.habits.every((i) => rec.habits[i.id]); }
function readingComplete() { const rec = dayRec(); return state.reading.length > 0 && state.reading.every((i) => rec.reading[i.id]); }
function craftDone() { const rec = dayRec(); return state.craft.filter((i) => rec.craft[i.id]).length; }
function craftComplete() { const rec = dayRec(); return state.craft.length > 0 && state.craft.every((i) => rec.craft[i.id]); }
/* 오늘 보너스까지 합쳐 받은 몬스터볼 수 (하루 최대 3개) */
function ballsClaimedToday() {
  const rec = dayRec();
  return (rec.habitClaimed ? 1 : 0) + (rec.readingClaimed ? 1 : 0) + (rec.craftClaimed ? 1 : 0);
}
const MAX_BALLS_PER_DAY = 3;
function collectedCount() { return getDex().filter((d) => state.registered[d.n]).length; }
function ownedOf(id) { return state.pokemons.filter((p) => p.id === Number(id)); }
function selectedMon() { return state.pokemons.find((p) => p.uid === ui.selUid) || null; }
/* 놀이터 자리는 정원 제한 없이 이어서 붙여요 */
function freeSlot() {
  const used = new Set(state.pokemons.filter((p) => p.slot != null).map((p) => p.slot));
  let i = 0;
  while (used.has(i)) i++;
  return i;
}
function intimacyLevel(p) { return Math.min(20, Math.floor(p.intimacy / INTIMACY_PER_LEVEL) + 1); }
function rarityOf(d) { return RARITY[d.rarity] || RARITY.common; }
function typeChip(t) {
  return '<span class="type-chip" style="background:' + (TYPE_COLORS[t] || '#A79B84') + '">' + esc(t) + '</span>';
}
function rarityChip(d) {
  const map = { common: '#8D9A6E', rare: '#5D86BF', epic: '#8B63C4', legend: '#C09228' };
  return '<span class="type-chip" style="background:' + (map[d.rarity] || '#8D9A6E') + '">' + RARITY[d.rarity].label + '</span>';
}

/* =========================================================
   토스트 · 색종이
   ========================================================= */
function toast(msg) {
  const root = $('#toast-root');
  if (!root) return;
  while (root.children.length >= 2) root.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 2350);
}
function confetti(count) {
  const n = count || 36;
  const colors = ['#E1503C', '#F0A43F', '#F7D06B', '#7FAF62', '#6E9BD1', '#B58AD6', '#EF8FA6'];
  const wrap = document.createElement('div');
  wrap.className = 'confetti';
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.style.left = (Math.random() * 100) + '%';
    s.style.background = colors[i % colors.length];
    s.style.animationDuration = (1.1 + Math.random() * 1.2) + 's';
    s.style.animationDelay = (Math.random() * 0.4) + 's';
    s.style.width = (6 + Math.random() * 8) + 'px';
    s.style.height = (9 + Math.random() * 10) + 'px';
    wrap.appendChild(s);
  }
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 2800);
}

/* =========================================================
   헤더 · 상태 카드
   ========================================================= */
function renderTodayLine() {
  const el = $('#today-line');
  if (!el) return;
  const d = new Date();
  el.textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WEEKDAYS[d.getDay()] + '요일 · 오늘도 화이팅!';
}

function renderStats() {
  const el = $('#stats');
  if (!el) return;
  el.innerHTML =
    '<div class="stat stat--ball"><div class="stat__icon">🔴</div><div class="stat__body">' +
      '<div class="stat__value">' + state.balls + '<small> 개</small></div>' +
      '<div class="stat__label">내 몬스터볼</div></div></div>' +
    '<div class="stat stat--dex"><div class="stat__icon">📖</div><div class="stat__body">' +
      '<div class="stat__value">' + collectedCount() + ' <small>/ ' + getDex().length + '</small></div>' +
      '<div class="stat__label">도감 수집</div></div></div>' +
    '<div class="stat stat--candy"><div class="stat__icon">🍬</div><div class="stat__body">' +
      '<div class="stat__value">' + state.candy + '<small> 개</small></div>' +
      '<div class="stat__label">진화 사탕</div></div></div>';
}

/* =========================================================
   탭
   ========================================================= */
function switchTab(tab) {
  if (!['homework', 'calendar', 'dex', 'evolve', 'battle'].includes(tab)) return;
  ui.tab = tab;
  $$('#tabbar .tab').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('is-active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  ['homework', 'calendar', 'dex', 'evolve', 'battle'].forEach((t) => {
    const v = $('#view-' + t);
    if (v) v.hidden = t !== tab;
  });
  renderTab();
  if (tab !== 'dex') roamClear();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function renderTab() {
  if (ui.tab === 'homework') renderHomework();
  else if (ui.tab === 'calendar') renderCalendar();
  else if (ui.tab === 'dex') renderDex();
  else if (ui.tab === 'evolve') renderEvolve();
  else if (ui.tab === 'battle') renderBattle();
}
function renderAll() { renderTodayLine(); renderStats(); renderTab(); }

/* =========================================================
   숙제 탭
   ========================================================= */
function checkRowHTML(it, checked) {
  return '<li><button class="check-item ' + (checked ? 'done' : '') + '" data-check="' + esc(it.id) + '" type="button">' +
    '<span class="tick">✓</span>' +
    '<span class="check-text"><strong>' + esc(it.emoji) + ' ' + esc(it.name) + '</strong><span>' + esc(it.desc) + '</span></span>' +
  '</button></li>';
}

/* 첫 화면: 매일 습관 3개 + 독서 보너스를 한 카드 안에 함께 보여 줍니다. */
function renderHomework() {
  const view = $('#view-homework');
  if (!view) return;
  view.innerHTML =
    '<div class="card today-card">' +
      habitsSectionHTML() +
      readingSectionHTML() +
      craftSectionHTML() +
      dailyBallHTML() +
    '</div>' +
    giftCardHTML();
}

function habitsSectionHTML() {
  const rec = dayRec();
  const items = state.habits;
  const done = habitsDone();
  const complete = habitsComplete();
  const claimed = !!rec.habitClaimed;
  const rows = items.map((it) => checkRowHTML(it, rec.habits[it.id])).join('');
  return '<div class="today-section">' +
    '<div class="card-head"><h2>🧼 오늘 할 일</h2><span class="count-pill">' + done + ' / ' + items.length + '</span></div>' +
    '<p class="card-sub">매일매일 스스로 해 보는 습관이에요.</p>' +
    (items.length ? '<ul class="check-list">' + rows + '</ul>'
      : '<div class="empty"><strong>아직 할 일이 없어요</strong>엄마 모드에서 습관을 추가해 주세요!</div>') +
    '<button class="claim-btn ' + (claimed ? 'is-claimed' : (complete ? 'is-ready' : '')) + '" data-claim="habit" type="button" ' + (claimed || !complete ? 'disabled' : '') + '>' +
      (claimed ? '오늘 몬스터볼 받았어요 ✓' : '몬스터볼 1개 받기') +
    '</button>' +
    (claimed || complete
      ? '<p class="hint-center">' + (claimed ? '내일 또 만나요! 🌙' : '모두 체크했어요! 몬스터볼을 받아 보세요 🎁') + '</p>'
      : '') +
  '</div>';
}

function readingSectionHTML() {
  const rec = dayRec();
  const items = state.reading;
  const done = readingDone();
  const complete = readingComplete();
  const claimed = !!rec.readingClaimed;
  const rows = items.map((it) => checkRowHTML(it, rec.reading[it.id])).join('');
  return '<div class="today-section today-section--bonus">' +
    '<div class="bonus-head"><h2 class="bonus-title">📖 보너스 · 책 읽기</h2><span class="bonus-count">' + done + ' / ' + items.length + '</span></div>' +
    '<p class="card-sub">책을 스스로 읽으면 보너스 몬스터볼을 받아요.</p>' +
    (items.length ? '<ul class="check-list check-list--bonus">' + rows + '</ul>'
      : '<div class="empty"><strong>아직 책 목록이 없어요</strong>엄마 모드에서 독서 항목을 추가해 주세요!</div>') +
    '<button class="claim-btn ' + (claimed ? 'is-claimed' : (complete ? 'is-ready' : '')) + '" data-claim="reading" type="button" ' + (claimed || !complete ? 'disabled' : '') + '>' +
      (claimed ? '오늘 보너스 받았어요 ✓' : '보너스 몬스터볼 1개 받기') +
    '</button>' +
    (claimed || complete
      ? '<p class="hint-center">' + (claimed ? '책 읽기 완료! 내일 또 읽어요 🌙' : '한 권 읽었어요! 보너스 몬스터볼을 받아요 🎁') + '</p>'
      : '') +
  '</div>';
}

function claimButtonHTML(claimed, complete, claimKey, claimedText, readyText) {
  return '<button class="claim-btn ' + (claimed ? 'is-claimed' : (complete ? 'is-ready' : '')) + '" data-claim="' + claimKey + '" type="button" ' + (claimed || !complete ? 'disabled' : '') + '>' +
    (claimed ? claimedText : readyText) +
  '</button>';
}

/* 종이접기 보너스 — 책 읽기 바로 아래, 하루 세 번째 몬스터볼 */
function craftSectionHTML() {
  const rec = dayRec();
  const items = state.craft;
  const done = craftDone();
  const complete = craftComplete();
  const claimed = !!rec.craftClaimed;
  const rows = items.map((it) => checkRowHTML(it, rec.craft[it.id])).join('');
  return '<div class="today-section today-section--bonus today-section--craft">' +
    '<div class="bonus-head"><h2 class="bonus-title">⛵ 보너스 · 종이접기</h2><span class="bonus-count">' + done + ' / ' + items.length + '</span></div>' +
    '<p class="card-sub">색종이로 배를 접으면 보너스 몬스터볼을 받아요.</p>' +
    (items.length ? '<ul class="check-list check-list--bonus">' + rows + '</ul>'
      : '<div class="empty"><strong>아직 종이접기 항목이 없어요</strong>엄마 모드에서 항목을 추가해 주세요!</div>') +
    claimButtonHTML(claimed, complete, 'craft', '오늘 보너스 받았어요 ✓', '보너스 몬스터볼 1개 받기') +
    (claimed || complete
      ? '<p class="hint-center">' + (claimed ? '종이접기 완료! 내일 또 접어요 🌙' : '배를 접었어요! 보너스 몬스터볼을 받아요 🎁') + '</p>'
      : '') +
  '</div>';
}

/* 오늘 몬스터볼 3개 중 몇 개 받았는지 */
function dailyBallHTML() {
  const got = ballsClaimedToday();
  return '<p class="hint-center today-balls">🔴 오늘 몬스터볼 <b>' + got + '</b> / ' + MAX_BALLS_PER_DAY + '개 받았어요</p>';
}

function giftCardHTML() {
  const recent = state.recent.slice(0, 4);
  const left = 10 - state.pity;
  const recentHTML = recent.length ? '<div class="recent-list">' + recent.map((r) => {
    const d = dexOf(r.id); if (!d) return '';
    const when = new Date(r.at || Date.now());
    return '<div class="recent-item">' +
      '<img src="' + artwork(d.n) + '" alt="' + esc(d.name) + '" loading="lazy" onerror="window.imgFallback(this)">' +
      '<div><strong>' + esc(d.name) + '</strong><span>' + (when.getMonth() + 1) + '월 ' + when.getDate() + '일 · ' + (r.evolved ? '진화!' : r.gift ? '엄마 선물' : '몬스터볼') + '</span></div>' +
      (r.isNew ? '<span class="new-tag">NEW</span>' : '') +
    '</div>';
  }).join('') + '</div>' : '';

  return '<div class="card">' +
    '<div class="card-head"><h2>🔴 몬스터볼·선물</h2><span class="count-pill">🔴 ' + state.balls + '개</span></div>' +
    '<p class="card-sub">몬스터볼을 열면 새로운 친구를 만날 수 있어요!</p>' +
    '<div class="gift-hero">' +
      '<div class="gift-counter">🔴 나의 몬스터볼 <b>' + state.balls + '</b>개</div>' +
      '<div class="ball-stage"><div class="ball-big" aria-hidden="true"><div class="ball-big__btn"></div></div></div>' +
      '<div class="gift-actions">' +
        '<button class="claim-btn ' + (state.balls > 0 ? 'is-ready' : '') + '" data-open="ball" type="button" ' + (state.balls > 0 ? '' : 'disabled') + '>' +
          (state.balls > 0 ? '몬스터볼 열기!' : '몬스터볼이 없어요') +
        '</button>' +
      '</div>' +
      '<div class="gift-meta"><span class="mini-chip">🍬 진화 사탕 ' + state.candy + '</span><span class="mini-chip">🍓 열매 ' + state.berries + '</span><span class="mini-chip">🎁 받은 선물 ' + state.opens + '번</span></div>' +
      '<p class="pity">' + (state.pity >= 5 ? '🌈 전설의 기운이 모이고 있어요! ' + left + '번째 몬스터볼엔 전설이 와요!' : '새 친구가 나올까요? 두근두근!') + '</p>' +
    '</div>' +
  '</div>' +
  (recentHTML ? '<div class="card"><div class="card-head"><h2>🍀 최근에 만난 친구</h2></div>' + recentHTML + '</div>' : '');
}

/* ---------- 숙제 동작 ---------- */
function bucketKeyOf(id) {
  if (state.habits.some((i) => i.id === id)) return 'habits';
  if (state.reading.some((i) => i.id === id)) return 'reading';
  if (state.craft.some((i) => i.id === id)) return 'craft';
  return null;
}

function toggleCheck(id) {
  const rec = dayRec();
  const key = bucketKeyOf(id);
  if (!key) return;
  const bucket = rec[key];
  bucket[id] = !bucket[id];
  save();
  if (ui.tab === 'homework') renderHomework();
  if (bucket[id]) {
    const el = $('[data-check="' + id + '"]');
    if (el) el.classList.add('done');
  }
}

function claimReward(type) {
  const rec = dayRec();
  if (type === 'habit') {
    if (rec.habitClaimed || !habitsComplete()) return;
    rec.habitClaimed = true;
    state.balls += 1;
    save();
    renderStats(); renderHomework();
    confetti(22);
    toast('🔴 몬스터볼 1개를 받았어요!');
  } else if (type === 'reading') {
    if (rec.readingClaimed || !readingComplete()) return;
    rec.readingClaimed = true;
    state.balls += 1;
    save();
    renderStats(); renderHomework();
    confetti(22);
    toast('📖 보너스 몬스터볼 1개를 받았어요!');
  } else if (type === 'craft') {
    if (rec.craftClaimed || !craftComplete()) return;
    rec.craftClaimed = true;
    state.balls += 1;
    save();
    renderStats(); renderHomework();
    confetti(22);
    toast('⛵ 종이접기 보너스 몬스터볼 1개를 받았어요!');
  }
}

/* =========================================================
   몬스터볼 열기
   ========================================================= */
function openPokeball() {
  if (state.balls < 1) { toast('몬스터볼이 없어요! 숙제를 다 하면 받을 수 있어요 🔴'); return; }
  state.balls -= 1;
  const result = drawPokemon();
  save();
  renderStats();
  if (ui.tab === 'homework') renderHomework();
  showOpenModal(result);
}

function drawPokemon() {
  const dex = getDex();
  const pool = dex.filter((p) => p.rarity !== 'epic');
  const legends = pool.filter((p) => p.rarity === 'legend');
  const forced = state.pity >= 9 && legends.length > 0;
  let chosen = null;
  if (forced) {
    chosen = pick(legends);
  } else {
    const total = pool.reduce((s, p) => s + (RARITY[p.rarity] ? RARITY[p.rarity].weight : 0), 0);
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= (RARITY[pool[i].rarity] ? RARITY[pool[i].rarity].weight : 0);
      if (r <= 0) { chosen = pool[i]; break; }
    }
    if (!chosen) chosen = pool[pool.length - 1];
  }

  const isNew = !state.registered[chosen.n];
  if (chosen.rarity === 'legend') state.pity = 0;
  else state.pity = Math.min(9, state.pity + 1);
  state.opens += 1;

  let newUid = null;
  if (isNew) {
    state.registered[chosen.n] = { date: new Date().toISOString(), count: 1 };
    newUid = uid();
    state.pokemons.push({ uid: newUid, id: chosen.n, intimacy: 0, slot: freeSlot() });
  } else {
    state.candy += 1;
    state.berries += 3;
    const reg = state.registered[chosen.n] || { date: new Date().toISOString(), count: 0 };
    reg.count = (reg.count || 0) + 1;
    state.registered[chosen.n] = reg;
  }
  state.recent.unshift({ id: chosen.n, isNew, at: Date.now() });
  state.recent = state.recent.slice(0, 8);
  return { dex: chosen, isNew, uid: newUid };
}

function showOpenModal(res) {
  openModal(
    '<div class="open-stage" id="open-stage"><div class="ball-big open-ball" id="open-ball"><div class="ball-big__btn"></div></div></div>' +
    '<p class="open-title" id="open-title">몬스터볼이 흔들흔들…</p>' +
    '<p class="open-sub" id="open-sub">어떤 친구가 나올까요?</p>' +
    '<div id="open-reveal" hidden></div>',
    'open-modal', { closable: true, hideClose: true }
  );
  const ball = $('#open-ball');
  if (ball) ball.classList.add('shake');
  setTimeout(() => { const b = $('#open-ball'); if (b) b.classList.add('burst'); }, 1500);
  setTimeout(() => revealResult(res), 1800);
}

function revealResult(res) {
  const stage = $('#open-stage');
  if (!stage) return;
  const r = res.dex;
  const reward = res.isNew ? '' :
    '<div class="result-rewards"><span class="reward-card">🍬 진화 사탕 <b>+1</b></span><span class="reward-card">🍓 열매 <b>+3</b></span></div>';
  stage.hidden = true;
  const title = $('#open-title'); if (title) title.hidden = true;
  const sub = $('#open-sub'); if (sub) sub.hidden = true;
  const box = $('#open-reveal');
  if (!box) return;
  box.hidden = false;
  box.innerHTML =
    '<p class="result-kicker">' + (res.isNew ? '도감 등록 완료! ✨' : '이미 만난 친구!') + '</p>' +
    '<img class="result-sprite" src="' + artwork(r.n) + '" alt="' + esc(r.name) + '" onerror="window.imgFallback(this)">' +
    '<h3 class="result-name">' + esc(r.name) + '</h3>' +
    '<div class="result-types">' + r.types.map(typeChip).join('') + '</div>' +
    '<p class="result-desc">' + esc(r.desc) + '</p>' +
    reward +
    '<div class="modal-actions">' +
      '<button class="ghost-btn" data-close-modal type="button">확인</button>' +
      (res.isNew ? '<button class="primary-btn" data-goto="dex" type="button">도감에서 보기</button>' : '') +
    '</div>' +
    '<p class="open-sub" style="margin:12px 0 0">' + (res.isNew
      ? '놀이터에 나와 있을 거예요! 🛝'
      : '다음엔 새 친구가 나올지도 몰라요!') + '</p>';
  if (res.isNew) confetti(46);
}

/* =========================================================
   도감 탭 — 놀이터 + 도감 그리드
   ========================================================= */
function renderDex() {
  const view = $('#view-dex');
  if (!view) return;
  if (ui.selUid && !state.pokemons.some((p) => p.uid === ui.selUid)) ui.selUid = null;
  if (!ui.selUid) {
    const first = state.pokemons.find((p) => p.slot != null) || state.pokemons[0];
    ui.selUid = first ? first.uid : null;
  }
  view.innerHTML = playgroundHTML() + dexGridHTML();
  startRoam();
}

function playgroundHTML() {
  const bg = BACKGROUNDS.find((b) => b.key === state.bg) || BACKGROUNDS[1];
  const placed = placedMons();
  const spots = stageLayout(placed);
  const scale = stageScale(placed.length);
  const crowded = placed.length > 14;
  const mons = placed.map((p, i) => {
    const d = dexOf(p.id); if (!d) return '';
    const s = roamPt(spots[i] || { x: 50, y: 85 });
    const dir = ROAM.dir[p.uid] || 1;
    return '<button class="stage-mon ' + (p.uid === ui.selUid ? 'is-sel' : '') + '" style="left:' + s.x.toFixed(2) + '%;top:' + s.y.toFixed(2) + '%;z-index:' + roamZ(s.y) + '" data-mon="' + p.uid + '" type="button" aria-label="' + esc(d.name) + '">' +
      '<span class="mon-body" style="--dir:' + dir + '"><img src="' + artwork(d.n) + '" alt="' + esc(d.name) + '" loading="lazy" onerror="window.imgFallback(this)"></span>' +
      '<span class="stage-mon__name">' + esc(d.name) + '</span>' +
    '</button>';
  }).join('');
  const empty = placed.length === 0
    ? '<div class="stage-empty"><div><img src="assets/ball.svg" alt=""><span>아직 놀이터에 친구가 없어요.<br>몬스터볼을 열어 친구를 초대해 보세요!</span></div></div>'
    : '';

  return '<div class="card playground-card">' +
    '<div class="card-head"><h2>🛝 다미의 포켓몬 놀이터</h2><span class="count-pill">' + placed.length + '마리 노는 중</span></div>' +
    '<div class="bg-tabs">' + BACKGROUNDS.map((b) =>
      '<button class="bg-tab ' + (b.key === state.bg ? 'is-active' : '') + '" data-bg="' + b.key + '" type="button"><span class="bg-tab__emoji">' + b.emoji + '</span>' + b.label + '</button>'
    ).join('') + '</div>' +
    '<div class="stage' + (crowded ? ' is-crowded' : '') + '" id="stage" style="--mon:' + scale + ';background-image:url(\'' + bg.src + '\')">' + empty + mons + '</div>' +
    '<p class="stage-hint">친구들이 뛰어놀고 있어요! 눌러서 대사를 듣고, 쓰다듬거나 열매 간식을 주세요 🍓</p>' +
    petDetailHTML() +
  '</div>';
}

/* =========================================================
   놀이터 자유 이동 — 걷기·달리기·데굴데굴·점프
   ========================================================= */
const ROAM = {
  pos: {},        /* uid -> { x, y } 현재 위치(%) */
  base: {},       /* uid -> { x, y } 놀이터에 처음 나온 자리(%) */
  dir: {},        /* uid -> 1 | -1 바라보는 방향 */
  timers: [],
};
/* 놀이터 구역 — 친구가 많으면 무대 위쪽까지 넓게 써요 */
let ROAM_AREA = { minX: 13, maxX: 87, minY: 68, maxY: 93 };
const ROAM_REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function roamZ(y) { return 2 + Math.round((y - 40) * 0.55); }
function roamPt(pt) {
  return {
    x: Math.max(ROAM_AREA.minX, Math.min(ROAM_AREA.maxX, Number(pt.x) || 50)),
    y: Math.max(ROAM_AREA.minY, Math.min(ROAM_AREA.maxY, Number(pt.y) || 85)),
  };
}

/* =========================================================
   놀이터 배치 — 정원 제한 없이 가진 친구 모두 함께
   ========================================================= */
function stageArea(count) {
  if (count <= 8) return { minX: 13, maxX: 87, minY: 68, maxY: 93 };
  const t = Math.min(1, (count - 8) / 30);
  return { minX: 13 - 6 * t, maxX: 87 + 6 * t, minY: 68 - 10 * t, maxY: 93 };
}
function stageScale(count) {
  if (count <= 8) return 1;
  return Math.max(0.62, Math.round((1 - (count - 8) * 0.014) * 100) / 100);
}
function hash01(i, salt) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}
function stagePositions(count) {
  const n = Math.max(0, count);
  if (!n) return [];
  if (n <= 8) return STAGE_SLOTS.slice(0, n).map((s) => ({ x: s.x, y: s.y }));
  const a = stageArea(n);
  const cols = Math.max(4, Math.ceil(Math.sqrt(n * 2.4)));
  const rows = Math.ceil(n / cols);
  const cw = (a.maxX - a.minX) / cols;
  const rh = (a.maxY - a.minY) / rows;
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    const x = a.minX + cw * (c + 0.5) + (hash01(i, 3) - 0.5) * cw * 0.5;
    const y = a.minY + rh * (r + 0.5) + (hash01(i, 7) - 0.5) * rh * 0.5;
    out.push({ x: Math.max(a.minX, Math.min(a.maxX, x)), y: Math.max(a.minY, Math.min(a.maxY, y)) });
  }
  return out;
}
/* 이미 서 있는 친구들에서 가장 먼 빈 자리를 골라요 */
function pickOpenSpot(cands, taken) {
  let best = cands[0] || { x: 50, y: 85 };
  let bestD = -1;
  cands.forEach((c) => {
    if (taken.some((t) => Math.abs(t.x - c.x) < 0.4 && Math.abs(t.y - c.y) < 0.4)) return;
    let d = 1e9;
    if (taken.length) {
      d = Infinity;
      taken.forEach((t) => { d = Math.min(d, Math.hypot(t.x - c.x, (t.y - c.y) * 2)); });
    }
    if (d > bestD) { bestD = d; best = c; }
  });
  return { x: best.x, y: best.y };
}
function placedMons() {
  return state.pokemons.filter((p) => p.slot != null).sort((a, b) => a.slot - b.slot);
}
/* 친구별 놀이터 자리 — 이미 뛰놀던 친구는 그 자리를 지켜요 */
function stageLayout(placed) {
  ROAM_AREA = stageArea(placed.length);
  const cands = stagePositions(placed.length);
  const taken = [];
  const out = placed.map((p) => {
    const cur = ROAM.pos[p.uid];
    let spot;
    if (cur) spot = roamPt(cur);
    else spot = roamPt(pickOpenSpot(cands, taken));
    taken.push(spot);
    ROAM.base[p.uid] = spot;
    return spot;
  });
  return out;
}

function roamClear() {
  ROAM.timers.forEach((id) => clearTimeout(id));
  ROAM.timers.length = 0;
}
function roamAfter(fn, ms) {
  const id = setTimeout(() => {
    const i = ROAM.timers.indexOf(id);
    if (i >= 0) ROAM.timers.splice(i, 1);
    fn();
  }, ms);
  ROAM.timers.push(id);
  return id;
}
function roamEl(uid) {
  const stage = $('#stage');
  if (!stage) return null;
  const el = stage.querySelector('[data-mon="' + uid + '"]');
  return el && stage.contains(el) ? el : null;
}
function roamTarget(cur, dist, jitterY) {
  const others = Object.keys(ROAM.pos).map((k) => ROAM.pos[k]).filter((o) => o && o !== cur);
  let best = null;
  for (let i = 0; i < 6; i++) {
    const sign = Math.random() < 0.5 ? -1 : 1;
    let x = cur.x + sign * dist * (0.7 + Math.random() * 0.6);
    if (x < ROAM_AREA.minX || x > ROAM_AREA.maxX) x = cur.x - sign * dist * (0.7 + Math.random() * 0.6);
    x = Math.max(ROAM_AREA.minX, Math.min(ROAM_AREA.maxX, x));
    const y = Math.max(ROAM_AREA.minY, Math.min(ROAM_AREA.maxY, cur.y + (Math.random() * 2 - 1) * jitterY));
    best = { x: x, y: y };
    const crowded = others.some((o) => Math.abs(o.x - x) < 12 && Math.abs(o.y - y) < 8);
    if (!crowded && Math.abs(x - cur.x) > dist * 0.45) break;
  }
  return best || { x: cur.x, y: cur.y };
}
function roamFace(el, dx) {
  const body = el.querySelector('.mon-body');
  if (!body) return;
  if (dx < -0.6) { body.style.setProperty('--dir', '-1'); ROAM.dir[el.dataset.mon] = -1; }
  else if (dx > 0.6) { body.style.setProperty('--dir', '1'); ROAM.dir[el.dataset.mon] = 1; }
}
function roamSetDir(el, uid, dir) {
  ROAM.dir[uid] = dir;
  const body = el.querySelector('.mon-body');
  if (body) body.style.setProperty('--dir', String(dir));
}
function roamAnim(el, cls, ms) {
  ['is-walking', 'is-running', 'is-rolling', 'is-jumping', 'is-idle', 'is-looking', 'is-cheer'].forEach((c) => el.classList.remove(c));
  void el.offsetWidth;
  if (!cls) return;
  el.classList.add(cls);
  if (ms) roamAfter(() => { if (el.classList.contains(cls)) el.classList.remove(cls); }, ms);
}
function roamDust(el, n) {
  const stage = $('#stage');
  const uid = el.dataset.mon;
  const pos = ROAM.pos[uid];
  if (!stage || !pos) return;
  for (let i = 0; i < n; i++) {
    const d = document.createElement('span');
    d.className = 'dust';
    d.style.left = (pos.x + (Math.random() * 8 - 4)) + '%';
    d.style.top = (pos.y - Math.random() * 2) + '%';
    d.style.animationDelay = (i * 0.08) + 's';
    stage.appendChild(d);
    setTimeout(() => d.remove(), 700);
  }
}
function roamMove(el, uid, target, dur, cls, ease) {
  const cur = ROAM.pos[uid] || { x: 50, y: 80 };
  roamFace(el, target.x - cur.x);
  el.style.transition = 'left ' + dur + 's ' + (ease || 'ease-in-out') + ', top ' + dur + 's ' + (ease || 'ease-in-out');
  el.style.left = target.x.toFixed(2) + '%';
  el.style.top = target.y.toFixed(2) + '%';
  el.style.zIndex = String(roamZ(target.y));
  ROAM.pos[uid] = { x: target.x, y: target.y };
  roamAnim(el, cls, dur * 1000 + 60);
}

const ROAM_POOL = ['walk', 'walk', 'walk', 'walk', 'run', 'run', 'roll', 'jump', 'jump', 'idle', 'look'];
function roamPick() {
  if (ROAM_REDUCED) return Math.random() < 0.6 ? 'walk' : 'idle';
  return ROAM_POOL[Math.floor(Math.random() * ROAM_POOL.length)];
}

function roamStep(uid) {
  const el = roamEl(uid);
  const p = state.pokemons.find((x) => x.uid === uid);
  if (!el || !p || p.slot == null) return;
  const cur = ROAM.pos[uid] || { x: 50, y: 80 };
  const act = roamPick();

  if (act === 'idle') {
    roamAnim(el, 'is-idle');
    roamAfter(() => roamStep(uid), 700 + Math.random() * 1700);
    return;
  }
  if (act === 'look') {
    roamAnim(el, 'is-looking');
    roamSetDir(el, uid, (ROAM.dir[uid] || 1) * -1);
    roamAfter(() => {
      if (Math.random() < 0.4) { const el2 = roamEl(uid); if (el2) roamSetDir(el2, uid, (ROAM.dir[uid] || 1) * -1); }
      roamStep(uid);
    }, 420 + Math.random() * 620);
    return;
  }
  if (act === 'jump') {
    const hop = roamTarget(cur, 5, 2);
    const dur = 0.72;
    roamFace(el, hop.x - cur.x);
    el.style.transition = 'left ' + dur + 's ease-out, top ' + dur + 's ease-out';
    el.style.left = hop.x.toFixed(2) + '%';
    el.style.top = hop.y.toFixed(2) + '%';
    el.style.zIndex = String(roamZ(hop.y) + 4);
    ROAM.pos[uid] = { x: hop.x, y: hop.y };
    roamAnim(el, 'is-jumping');
    roamAfter(() => roamStep(uid), 780 + Math.random() * 520);
    return;
  }
  if (act === 'roll') {
    const dist = 12 + Math.random() * 20;
    const target = roamTarget(cur, dist, 7);
    const dur = Math.max(0.7, dist / 17);
    const spin = dur / Math.max(2, Math.round(dist / 7));
    const img = el.querySelector('img');
    if (img) img.style.animationDuration = Math.max(0.26, Math.min(0.6, spin)).toFixed(2) + 's';
    roamMove(el, uid, target, dur, 'is-rolling', 'linear');
    roamDust(el, 2);
    roamAfter(() => {
      const i2 = roamEl(uid) && roamEl(uid).querySelector('img');
      if (i2) i2.style.animationDuration = '';
      roamStep(uid);
    }, dur * 1000 + 180);
    return;
  }
  if (act === 'run') {
    const dist = 20 + Math.random() * 26;
    const target = roamTarget(cur, dist, 9);
    const dur = Math.max(0.55, dist / 34);
    roamMove(el, uid, target, dur, 'is-running');
    roamDust(el, 2);
    roamAfter(() => roamStep(uid), dur * 1000 + 150 + Math.random() * 420);
    return;
  }
  /* walk */
  const dist = 9 + Math.random() * 17;
  const target = roamTarget(cur, dist, 6);
  const dur = Math.max(1.0, dist / 7);
  roamMove(el, uid, target, dur, 'is-walking');
  roamAfter(() => roamStep(uid), dur * 1000 + 220 + Math.random() * 700);
}

function startRoam() {
  roamClear();
  const stage = $('#stage');
  if (!stage) return;
  const placed = placedMons();
  const spots = stageLayout(placed);
  /* 지금 놀이터에 있는 친구 위치만 남기기 */
  const keep = {};
  placed.forEach((p, i) => { keep[p.uid] = spots[i]; });
  ROAM.pos = keep;

  placed.forEach((p, i) => {
    const el = roamEl(p.uid);
    if (!el) return;
    if (ROAM.dir[p.uid] == null) ROAM.dir[p.uid] = Math.random() < 0.5 ? -1 : 1;
    roamSetDir(el, p.uid, ROAM.dir[p.uid]);
    /* 친구가 많을 때는 차례대로 조금씩 늦게 출발 */
    roamAfter(() => roamStep(p.uid), 260 + i * Math.max(120, 2400 / Math.max(6, placed.length)) + Math.random() * 700);
  });
}

/* 놀이터에서 친구를 골랐을 때 — 무대를 다시 그리지 않아 뛰놀던 위치 그대로 */
function selectMonInPlace(uid) {
  const stage = $('#stage');
  if (!stage) { renderDex(); return; }
  const list = stage.querySelectorAll('.stage-mon');
  if (!list.length) { renderDex(); return; }
  list.forEach((b) => b.classList.toggle('is-sel', b.dataset.mon === uid));
  const detail = $('#pet-detail');
  if (detail) detail.outerHTML = petDetailHTML();
  else renderDex();
}

function roamCheer(uid) {
  const el = roamEl(uid);
  if (!el) return;
  roamAnim(el, 'is-cheer', 900);
}

function monPos(p) {
  return ROAM.pos[p.uid] || ROAM.base[p.uid] || { x: 50, y: 85 };
}

/* ---------- 진화 사탕 먹이기 (놀이터·도감 상세 공통) ---------- */
function evoCandyCost(d) {
  const e = d && Array.isArray(d.evo) ? d.evo[0] : null;
  const c = e ? Number(e.cost) : NaN;
  return Number.isFinite(c) && c > 0 ? c : EVO_COST;
}
function canEvolve(d) {
  return !!(d && Array.isArray(d.evo) && d.evo.length);
}
function evoButtonsHTML(p, d) {
  if (!p || !canEvolve(d)) return '';
  const cost = evoCandyCost(d);
  const can = state.candy >= cost;
  const multiple = d.evo.length > 1;
  return d.evo.map((e) => {
    const t = dexOf(e.to);
    if (!t) return '';
    const label = multiple
      ? '🍬 ' + esc(t.name)
      : (can ? '🍬 진화하기' : '🍬 사탕 ' + cost + '개 필요');
    return '<button class="pet-btn pet-btn--evo" data-evo-uid="' + p.uid + '" data-to="' + Number(e.to) + '" type="button"' +
      (can ? '' : ' disabled aria-disabled="true" title="🍬 진화 사탕이 모자라요"') + '>' + label + '</button>';
  }).join('');
}
function evoNoteText(d) {
  if (!canEvolve(d)) return '쓰다듬으면 친밀도가 올라가요. 열매를 주면 5만큼 쑥쑥!';
  const cost = evoCandyCost(d);
  const can = state.candy >= cost;
  const target = d.evo.length > 1
    ? d.evo.map((e) => esc(dexOf(e.to) ? dexOf(e.to).name : '')).join(' · ') + ' 중 하나'
    : esc(dexOf(d.evo[0].to) ? dexOf(d.evo[0].to).name : '');
  if (!can) return '🍬 진화 사탕 ' + cost + '개가 필요해요. 같은 친구를 또 만나면 사탕을 받아요!';
  return '🍬 사탕 ' + cost + '개를 먹이면 ' + target + '로 진화해요!';
}

function petDetailHTML() {
  const p = selectedMon();
  if (!p) {
    return '<div class="pet-detail"><div class="pet-empty"><img src="assets/ball.svg" alt=""><div>놀이터에 친구를 초대하면<br>여기에서 함께 놀 수 있어요!</div></div></div>';
  }
  const d = dexOf(p.id);
  if (!d) return '';
  const lvl = intimacyLevel(p);
  const isMax = lvl >= 20;
  const pct = Math.round(Math.min(1, p.intimacy / MAX_INTIMACY) * 100);
  return '<div class="pet-detail" id="pet-detail">' +
    '<img class="pet-detail__sprite" src="' + artwork(d.n) + '" alt="' + esc(d.name) + '" onerror="window.imgFallback(this)">' +
    '<div class="pet-detail__body">' +
      '<div class="pet-detail__top">' +
        '<span class="pet-detail__name">' + esc(d.name) + '</span>' +
        '<span class="lvl ' + (isMax ? 'is-max' : '') + '">❤️ 친밀도 Lv.' + lvl + (isMax ? ' (MAX!)' : '') + '</span>' +
      '</div>' +
      '<div class="type-chips">' + d.types.map(typeChip).join('') + rarityChip(d) + '</div>' +
      '<div class="intimacy"><div class="intimacy__bar"><i style="width:' + pct + '%"></i></div><span class="intimacy__num">' + p.intimacy + ' / ' + MAX_INTIMACY + '</span></div>' +
    '</div>' +
    '<div class="pet-actions">' +
      '<button class="pet-btn pet-btn--pet" data-pet="pet" data-uid="' + p.uid + '" type="button">👋 쓰다듬기</button>' +
      '<button class="pet-btn pet-btn--berry" data-pet="berry" data-uid="' + p.uid + '" type="button" ' + (state.berries < 1 ? 'disabled' : '') + '>🍓 열매 주기 (' + state.berries + ')</button>' +
      evoButtonsHTML(p, d) +
      (p.slot == null
        ? '<button class="pet-btn pet-btn--place" data-pet="place" data-uid="' + p.uid + '" type="button">🌳 놀이터로</button>'
        : '<button class="pet-btn pet-btn--ball" data-pet="ball" data-uid="' + p.uid + '" type="button">🔴 볼에 넣기</button>') +
    '</div>' +
    '<p class="pet-detail__note">' + evoNoteText(d) + '</p>' +
  '</div>';
}

function dexGridHTML() {
  const dex = getDex();
  const filters = [['all', '전체'], ['kanto', '관동지방'], ['penguin', '팽도리'], ['legend', '전설']];
  if (state.customPokemon.length) filters.push(['custom', '커스텀']);
  const list = ui.dexFilter === 'all' ? dex : dex.filter((p) => p.group === ui.dexFilter);
  return '<div class="card">' +
    '<div class="card-head"><h2>📖 포켓몬 도감</h2><span class="count-pill">' + collectedCount() + ' / ' + dex.length + '</span></div>' +
    '<p class="card-sub">모은 친구는 컬러로, 못 만난 친구는 실루엣으로 보여요.</p>' +
    '<div class="filter-chips">' + filters.map(([k, l]) =>
      '<button class="chip ' + (ui.dexFilter === k ? 'is-active' : '') + '" data-filter="' + k + '" type="button">' + l + '</button>'
    ).join('') + '</div>' +
    '<div class="dex-grid">' + list.map(dexCardHTML).join('') + '</div>' +
  '</div>';
}

function dexCardHTML(d) {
  const reg = state.registered[d.n];
  const locked = !reg;
  const mons = ownedOf(d.n);
  const inBall = mons.length > 0 && mons.every((p) => p.slot == null);
  const r = rarityOf(d);
  const sub = locked ? '' : (mons.length > 1 ? mons.length + '마리' : (inBall ? '볼 속' : '놀이터'));
  return '<button class="dex-card ' + (locked ? 'is-locked' : '') + '" data-dex="' + d.n + '" type="button" aria-label="' + (locked ? '아직 만나지 못한 포켓몬' : esc(d.name)) + '">' +
    '<span class="dex-card__no">No.' + String(d.n).padStart(3, '0') + '</span>' +
    '<span class="dex-card__badge ' + r.cls + '">' + r.label + '</span>' +
    '<img src="' + artwork(d.n) + '" alt="" loading="lazy" onerror="window.imgFallback(this)">' +
    '<span class="dex-card__name">' + (locked ? '???' : esc(d.name)) + '</span>' +
    '<span class="dex-card__sub">' + (locked ? '' : esc(sub)) + '</span>' +
  '</button>';
}

function openPokemonModal(id) {
  const d = dexOf(id);
  if (!d) return;
  if (!state.registered[id]) {
    toast('아직 만나지 못한 친구예요! 몬스터볼을 열어 보세요 🔴');
    return;
  }
  const mons = ownedOf(id);
  const p = mons[0];
  if (!p) { toast('지금은 볼 속에 있어요'); return; }
  const lvl = intimacyLevel(p);
  openModal(
    '<div style="text-align:center">' +
      '<img class="result-sprite" src="' + artwork(d.n) + '" alt="' + esc(d.name) + '" onerror="window.imgFallback(this)">' +
      '<h3 class="result-name">' + esc(d.name) + '</h3>' +
      '<div class="result-types">' + d.types.map(typeChip).join('') + rarityChip(d) + '</div>' +
      '<p class="result-desc">' + esc(d.desc) + '</p>' +
      '<p class="intimacy__num" style="margin-top:6px">❤️ 친밀도 Lv.' + lvl + ' · ' + (mons.length > 1 ? mons.length + '마리 보유' : '1마리 보유') + '</p>' +
      '<div class="modal-actions" style="flex-direction:column">' +
        evoButtonsHTML(p, d) +
        (p.slot == null
          ? '<button class="primary-btn" data-pet="place" data-uid="' + p.uid + '" type="button">🌳 놀이터로 보내기</button>'
          : '<button class="ghost-btn" data-pet="ball" data-uid="' + p.uid + '" type="button" style="margin:0">🔴 볼에 넣기</button>') +
        '<button class="ghost-btn" data-close-modal type="button">닫기</button>' +
      '</div>' +
      (canEvolve(d) ? '<p class="open-sub" style="margin:4px 0 0">' + evoNoteText(d) + '</p>' : '') +
    '</div>',
    '', { closable: true }
  );
}

/* ---------- 놀이터 상호작용 ---------- */
function actPet(kind, uidStr) {
  const p = state.pokemons.find((x) => x.uid === uidStr);
  if (!p) return;
  const d = dexOf(p.id);
  if (!d) return;

  if (kind === 'pet' || kind === 'berry') {
    ui.selUid = p.uid;
    if (kind === 'berry') {
      if (state.berries < 1) { toast('🍓 열매가 없어요! 배틀에서 이기면 열매를 받아요'); return; }
      state.berries -= 1;
      p.intimacy = Math.min(MAX_INTIMACY, p.intimacy + 5);
      say(p.uid, pick(BERRY_LINES));
      hearts(p, '🍓');
    } else {
      p.intimacy = Math.min(MAX_INTIMACY, p.intimacy + 1);
      say(p.uid, pick(PET_LINES));
      hearts(p, '❤️');
    }
    roamCheer(p.uid);
    save();
    const el = $('#pet-detail');
    if (el) el.outerHTML = petDetailHTML();
    const nameEl = $('.pet-detail__name');
    if (nameEl && nameEl.textContent !== d.name) renderDex();
    return;
  }

  if (kind === 'ball') {
    p.slot = null;
    save();
    if (ui.tab === 'dex') renderDex();
    closeModal();
    toast('🔴 ' + josaIga(d.name) + ' 볼에 들어갔어요!');
  } else if (kind === 'place') {
    p.slot = freeSlot();
    ui.selUid = p.uid;
    save();
    if (ui.tab === 'dex') renderDex();
    closeModal();
    toast('🌳 ' + josaIga(d.name) + ' 놀이터로 나왔어요!');
  }
}

let bubbleTimer = null;
function say(uidStr, text) {
  const stage = $('#stage');
  if (!stage) return;
  const p = state.pokemons.find((x) => x.uid === uidStr);
  const old = stage.querySelector('.bubble');
  if (old) old.remove();
  if (!p || p.slot == null) return;
  const s = monPos(p);
  const b = document.createElement('div');
  b.className = 'bubble';
  b.style.left = Math.min(78, Math.max(22, s.x)) + '%';
  b.style.top = Math.max(16, s.y - 24) + '%';
  b.textContent = text;
  stage.appendChild(b);
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => b.remove(), 3600);
}
function hearts(p, emoji) {
  const stage = $('#stage');
  if (!stage || p.slot == null) return;
  const s = monPos(p);
  for (let i = 0; i < 2; i++) {
    const el = document.createElement('span');
    el.className = 'hearts';
    el.textContent = emoji;
    el.style.left = (s.x + (Math.random() * 8 - 4)) + '%';
    el.style.top = (s.y - 8) + '%';
    el.style.animationDelay = (i * 0.12) + 's';
    stage.appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }
}

/* =========================================================
   캘린더
   ========================================================= */
function renderCalendar() {
  const view = $('#view-calendar');
  if (!view) return;
  const now = new Date();
  if (ui.calY == null || ui.calM == null) { ui.calY = now.getFullYear(); ui.calM = now.getMonth(); }
  const y = ui.calY, m = ui.calM;
  const firstDow = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const todayKey = dk(now);
  const cells = [];
  let habitStamps = 0, readingStamps = 0, craftStamps = 0;

  for (let i = 0; i < firstDow; i++) cells.push('<div class="cal-day is-empty"></div>');
  for (let d = 1; d <= daysInMonth; d++) {
    const key = y + '-' + pad2(m + 1) + '-' + pad2(d);
    const rec = state.days[key];
    const dow = (firstDow + d - 1) % 7;
    const dateObj = new Date(y, m, d);
    const future = dateObj > todayDate();
    const hs = !!(rec && state.habits.length && state.habits.every((i) => rec.habits && rec.habits[i.id]));
    const rs = !!(rec && state.reading.length && state.reading.every((i) => rec.reading && rec.reading[i.id]));
    const cs = !!(rec && state.craft.length && state.craft.every((i) => rec.craft && rec.craft[i.id]));
    if (hs) habitStamps++;
    if (rs) readingStamps++;
    if (cs) craftStamps++;
    cells.push('<div class="cal-day ' + (dow === 0 ? 'sun' : dow === 6 ? 'sat' : '') + ' ' + (key === todayKey ? 'is-today' : '') + ' ' + (future ? 'is-future' : '') + ' ' + (hs || rs || cs ? 'has-stamp' : '') + '" data-cal-day="' + key + '">' +
      '<span class="cal-day__num">' + d + '</span>' +
      '<span class="cal-day__stamps">' + (hs ? '🧼' : '') + (rs ? '📖' : '') + (cs ? '⛵' : '') + '</span>' +
    '</div>');
  }
  const tail = (7 - ((firstDow + daysInMonth) % 7)) % 7;
  for (let i = 0; i < tail; i++) cells.push('<div class="cal-day is-empty"></div>');

  view.innerHTML = '<div class="card">' +
    '<div class="cal-head">' +
      '<div class="cal-title">' + y + '년 ' + (m + 1) + '월</div>' +
      '<div class="cal-nav">' +
        '<button data-cal-nav="-1" type="button" aria-label="이전 달">‹</button>' +
        '<button data-cal-nav="0" type="button" aria-label="이번 달" style="font-size:12px">오늘</button>' +
        '<button data-cal-nav="1" type="button" aria-label="다음 달">›</button>' +
      '</div>' +
    '</div>' +
    '<div class="cal-grid">' +
      ['일', '월', '화', '수', '목', '금', '토'].map((d, i) => '<div class="cal-dow ' + (i === 0 ? 'sun' : i === 6 ? 'sat' : '') + '">' + d + '</div>').join('') +
      cells.join('') +
    '</div>' +
    '<div class="cal-legend"><span>🧼 습관 모두 완료</span><span>📖 독서 완료</span><span>⛵ 종이접기 완료</span></div>' +
    '<div class="cal-summary"><span class="mini-chip">🧼 이번 달 습관 ' + habitStamps + '번</span><span class="mini-chip">📖 이번 달 독서 ' + readingStamps + '번</span><span class="mini-chip">⛵ 이번 달 종이접기 ' + craftStamps + '번</span></div>' +
    '<p class="hint-center">도장을 모아 보세요! 오늘 기록은 숙제 탭에서 체크해요.</p>' +
  '</div>';
}

function calDayInfo(key) {
  const rec = state.days[key];
  if (!rec) { toast('이 날은 기록이 없어요'); return; }
  const h = state.habits.filter((i) => rec.habits && rec.habits[i.id]).length;
  const r = state.reading.filter((i) => rec.reading && rec.reading[i.id]).length;
  const c = state.craft.filter((i) => rec.craft && rec.craft[i.id]).length;
  if (!h && !r && !c) { toast('이 날은 기록이 없어요'); return; }
  const d = new Date(key.split('-')[0], Number(key.split('-')[1]) - 1, Number(key.split('-')[2]));
  toast((d.getMonth() + 1) + '월 ' + d.getDate() + '일 · 습관 ' + h + '/' + state.habits.length + ' · 독서 ' + r + '/' + state.reading.length + ' · 종이접기 ' + c + '/' + state.craft.length);
}

/* =========================================================
   진화
   ========================================================= */
const CHAINS = [[1, 2, 3], [4, 5, 6], [7, 8, 9], [172, 25, 26], [129, 130], [133, 134, 135, 136], [393, 394, 395]];

function renderEvolve() {
  const view = $('#view-evolve');
  if (!view) return;
  const groups = new Map();
  state.pokemons.forEach((p) => {
    const d = dexOf(p.id);
    if (!d || !d.evo || !d.evo.length) return;
    if (!groups.has(p.id)) groups.set(p.id, { dex: d, mons: [] });
    groups.get(p.id).mons.push(p);
  });
  const rows = Array.from(groups.values()).map((g) => {
    const d = g.dex;
    const first = g.mons[0];
    const cost = d.evo[0].cost || EVO_COST;
    const can = state.candy >= cost;
    const multiple = d.evo.length > 1;
    const pics = '<img src="' + artwork(d.n) + '" alt="' + esc(d.name) + '" onerror="window.imgFallback(this)">' +
      '<span class="arrow">→</span>' +
      (multiple ? '<span class="evo-q">?</span>'
        : (function () { const t = dexOf(d.evo[0].to); return t ? '<img src="' + artwork(t.n) + '" alt="' + esc(t.name) + '" onerror="window.imgFallback(this)">' : ''; })());
    const buttons = d.evo.map((e) => {
      const t = dexOf(e.to);
      if (!t) return '';
      return '<button class="evo-btn" data-evo-uid="' + first.uid + '" data-to="' + e.to + '" type="button" ' + (can ? '' : 'disabled') + '>🍬 ' + (multiple ? esc(t.name) : '진화하기') + '</button>';
    }).join('');
    return '<div class="evo-row">' +
      '<div class="evo-row__pics">' + pics + '</div>' +
      '<div class="evo-row__info">' +
        '<strong>' + esc(d.name) + (g.mons.length > 1 ? ' ×' + g.mons.length : '') + '</strong>' +
        '<span>사탕 ' + cost + '개로 ' + (multiple ? d.evo.map((e) => esc(dexOf(e.to) ? dexOf(e.to).name : '')).join(' · ') + ' 중 선택' : esc(dexOf(d.evo[0].to).name) + '로 진화해요') + '</span>' +
      '</div>' +
      '<div class="evo-btns">' + buttons + '</div>' +
    '</div>';
  }).join('');

  const chains = CHAINS.map((chain) => '<div class="chain">' + chain.map((id) => {
    const d = dexOf(id); if (!d) return '';
    const got = !!state.registered[id];
    return '<img class="' + (got ? '' : 'is-locked') + '" src="' + artwork(id) + '" alt="' + esc(d.name) + '" title="' + esc(d.name) + '" onerror="window.imgFallback(this)">' +
      '<span class="chain__name ' + (got ? '' : 'is-locked') + '">' + (got ? esc(d.name) : '???') + '</span>';
  }).join('<span class="arrow">→</span>') + '</div>').join('');

  view.innerHTML = '<div class="candy-banner">' +
      '<span class="candy-banner__icon">🍬</span>' +
      '<div class="candy-banner__text"><strong>진화 사탕</strong><span>같은 친구를 또 만나면 사탕을 받아요</span></div>' +
      '<div class="candy-banner__value">' + state.candy + '</div>' +
    '</div>' +
    '<div class="card">' +
      '<div class="card-head"><h2>✨ 진화할 수 있는 친구</h2><span class="count-pill">사탕 ' + state.candy + '개</span></div>' +
      '<p class="card-sub">사탕을 쓰면 더 멋진 모습으로 변신해요!</p>' +
      (rows || '<div class="empty"><strong>아직 진화할 수 있는 친구가 없어요</strong>몬스터볼에서 같은 친구를 만나면 사탕을 받아요. 엄마 모드에서도 선물할 수 있어요!</div>') +
    '</div>' +
    '<div class="card">' +
      '<div class="card-head"><h2>🗺️ 진화 순서표</h2></div>' +
      '<p class="card-sub">어떤 친구가 어떤 모습으로 자라는지 볼 수 있어요.</p>' +
      '<div class="evo-chains">' + chains + '</div>' +
    '</div>';
}

function evolve(uidStr, toId) {
  const p = state.pokemons.find((x) => x.uid === uidStr);
  if (!p) return;
  const from = dexOf(p.id);
  const to = dexOf(toId);
  if (!from || !to) return;
  const link = (from.evo || []).find((e) => e.to === Number(toId));
  if (!link) return;
  const cost = link.cost || EVO_COST;
  if (state.candy < cost) { toast('🍬 사탕이 모자라요! 같은 친구를 또 만나면 사탕을 받아요'); return; }
  state.candy -= cost;
  const isNew = !state.registered[toId];
  if (isNew) state.registered[toId] = { date: new Date().toISOString(), count: 1 };
  p.id = Number(toId);
  state.recent.unshift({ id: Number(toId), isNew: true, at: Date.now(), evolved: true });
  state.recent = state.recent.slice(0, 8);
  save();
  renderStats();
  renderTab();
  showEvolveModal(from, to, isNew);
}

function showEvolveModal(from, to, isNew) {
  openModal(
    '<div class="open-stage" id="evo-stage"><img class="result-sprite" id="evo-sprite" src="' + artwork(from.n) + '" alt="' + esc(from.name) + '" onerror="window.imgFallback(this)"></div>' +
    '<p class="open-title" id="evo-title">어라? 빛이 나요!</p>' +
    '<p class="open-sub" id="evo-sub">' + esc(from.name) + '의 몸이 반짝반짝…</p>' +
    '<div id="evo-reveal" hidden></div>',
    'open-modal', { closable: true, hideClose: true }
  );
  setTimeout(() => {
    const img = $('#evo-sprite');
    if (img) { img.src = artwork(to.n); img.style.animation = 'spritePop .55s cubic-bezier(.2,1.5,.5,1)'; }
    const title = $('#evo-title'); if (title) title.textContent = '축하해요! ' + josaIga(to.name) + ' 되었어요!';
    const sub = $('#evo-sub'); if (sub) sub.textContent = isNew ? '새로운 친구가 도감에 등록됐어요!' : '더 멋진 모습으로 자랐어요!';
    const box = $('#evo-reveal');
    if (box) {
      box.hidden = false;
      box.innerHTML = '<div class="modal-actions"><button class="ghost-btn" data-close-modal type="button">확인</button><button class="primary-btn" data-goto="dex" type="button">놀이터에서 보기</button></div>';
    }
  }, 1000);
  confetti(52);
}

/* =========================================================
   배틀
   ========================================================= */
const MOVES = {
  scissors: { label: '가위', emoji: '✌️' },
  rock: { label: '바위', emoji: '✊' },
  paper: { label: '보', emoji: '✋' },
};
const BEATS = { rock: 'scissors', scissors: 'paper', paper: 'rock' };
function judge(a, b) { if (a === b) return 'draw'; return BEATS[a] === b ? 'win' : 'lose'; }

function ensureBattle() {
  if (!ui.battle) {
    ui.battle = { phase: 'idle', myUid: null, wildId: null, my: 0, wild: 0, rounds: [], msg: '', result: null };
  }
  if (!ui.battle.myUid || !state.pokemons.some((p) => p.uid === ui.battle.myUid)) {
    ui.battle.myUid = state.pokemons[0] ? state.pokemons[0].uid : null;
  }
  return ui.battle;
}

function renderBattle() {
  const view = $('#view-battle');
  if (!view) return;
  if (!state.pokemons.length) {
    view.innerHTML = '<div class="card">' +
      '<div class="card-head"><h2>⚔️ 야생 포켓몬 배틀</h2></div>' +
      '<div class="empty"><strong>아직 함께 싸울 친구가 없어요</strong>몬스터볼을 열어 친구를 만나면 배틀할 수 있어요!</div>' +
      '<button class="primary-btn" data-goto="homework" type="button" style="margin-top:12px">숙제 하러 가기</button>' +
    '</div>';
    return;
  }
  const b = ensureBattle();
  const mine = state.pokemons.find((p) => p.uid === b.myUid) || state.pokemons[0];
  const myDex = mine ? dexOf(mine.id) : null;
  const wild = b.wildId ? dexOf(b.wildId) : null;
  const picks = state.pokemons.map((p) => {
    const d = dexOf(p.id); if (!d) return '';
    return '<button class="pick ' + (p.uid === b.myUid ? 'is-active' : '') + '" data-battle-pick="' + p.uid + '" type="button" ' + (b.phase === 'playing' ? 'disabled' : '') + '>' +
      '<img src="' + artwork(d.n) + '" alt="' + esc(d.name) + '" onerror="window.imgFallback(this)"><span>' + esc(d.name) + '</span>' +
    '</button>';
  }).join('');

  const dots = (n, cls) => { let s = '<div class="score-row">'; for (let i = 0; i < 2; i++) s += '<span class="score-dot ' + (i < n ? cls : '') + '"></span>'; return s + '</div>'; };

  const msg = b.msg || (b.phase === 'playing' ? '가위바위보를 골라 주세요!' : '마음에 드는 친구를 고르고 배틀을 시작해 보세요!');

  let controls = '';
  if (b.phase === 'idle') {
    controls = '<button class="primary-btn" data-start-battle type="button">배틀 시작!</button>';
  } else if (b.phase === 'playing') {
    controls = '<div class="rps">' + Object.keys(MOVES).map((k) =>
      '<button class="rps-btn" data-rps="' + k + '" type="button"><span>' + MOVES[k].emoji + '</span>' + MOVES[k].label + '</button>'
    ).join('') + '</div><p class="hint-center">3판 2선승! 먼저 2번 이기면 승리 🏆</p>';
  } else if (b.phase === 'done' && b.result) {
    controls = '<div class="battle-result"><div class="result-panel">' +
      '<h3>' + (b.result.win ? '🏆 이겼다!' : '💪 멋졌어요!') + '</h3>' +
      '<p>' + (b.result.win ? '가위바위보 배틀 승리! 다미 최고!' : '조금만 더 하면 이길 수 있어요!') + '</p>' +
      '<div class="reward-row"><span class="reward-pill">🍓 열매 +' + b.result.berries + '</span>' + (b.result.win ? '<span class="reward-pill">❤️ 친밀도 +2</span>' : '<span class="reward-pill">❤️ 친밀도 +1</span>') + '</div>' +
    '</div>' +
    '<button class="primary-btn" data-battle-again type="button" style="margin-top:10px">한 번 더 배틀!</button>' +
    '<button class="ghost-btn" data-goto="dex" type="button">놀이터 가기</button></div>';
  }

  view.innerHTML = '<div class="card battle-card">' +
    '<div class="card-head"><h2>⚔️ 야생 포켓몬 배틀</h2><span class="count-pill">🏆 ' + state.battle.wins + '승</span></div>' +
    '<p class="card-sub">내 포켓몬을 고르고 가위바위보로 3판 2선승!</p>' +
    '<div class="pick-row">' + picks + '</div>' +
    '<div class="battle-arena">' +
      '<div class="fighter" id="my-fighter"><span class="fighter__tag mine">내 포켓몬</span>'+
        '<img src="' + (myDex ? artwork(myDex.n) : 'assets/ball.svg') + '" alt="' + (myDex ? esc(myDex.name) : '') + '" onerror="window.imgFallback(this)">' +
        '<span class="fighter__name">' + (myDex ? esc(myDex.name) : '-') + '</span>' + dots(b.my, 'win') +
      '</div>' +
      '<div class="vs">VS</div>' +
      '<div class="fighter wild" id="wild-fighter"><span class="fighter__tag wild">야생</span>' +
        '<img src="' + (wild ? artwork(wild.n) : 'assets/ball.svg') + '" alt="' + (wild ? esc(wild.name) : '?') + '" onerror="window.imgFallback(this)">' +
        '<span class="fighter__name">' + (wild ? esc(wild.name) : '???') + '</span>' + dots(b.wild, 'lose') +
      '</div>' +
    '</div>' +
    '<div class="battle-msg" id="battle-msg">' + esc(msg) + '</div>' +
    controls +
    '<p class="hint-center" style="margin-top:12px">배틀에서 이기면 🍓 열매를 받아요. 열매는 놀이터 간식!</p>' +
  '</div>';
}

function startBattle() {
  const b = ensureBattle();
  const pool = getDex().filter((p) => p.rarity === 'common' || p.rarity === 'rare');
  if (!pool.length) return;
  const wild = pick(pool);
  b.phase = 'playing';
  b.wildId = wild.n;
  b.my = 0; b.wild = 0; b.rounds = []; b.result = null; b.last = null;
  b.msg = '야생 ' + josaIga(wild.name) + ' 나타났다! 가위바위보로 이겨 보자!';
  renderBattle();
}

function playRps(move) {
  const b = ensureBattle();
  if (b.phase !== 'playing') return;
  const keys = Object.keys(MOVES);
  const wildMove = pick(keys);
  const res = judge(move, wildMove);
  b.last = { move, wildMove, res };
  if (res === 'win') b.my++;
  else if (res === 'lose') b.wild++;
  b.rounds.push(res);
  const mineEl = $('#my-fighter');
  const wildEl = $('#wild-fighter');
  if (res === 'win' && wildEl) wildEl.classList.add('is-hit');
  if (res === 'lose' && mineEl) mineEl.classList.add('is-hit');
  b.msg = res === 'win' ? '이겼다! ' + MOVES[move].emoji + ' vs ' + MOVES[wildMove].emoji
    : res === 'lose' ? '아쉽다! ' + MOVES[move].emoji + ' vs ' + MOVES[wildMove].emoji
    : '비겼어요! ' + MOVES[move].emoji + ' vs ' + MOVES[wildMove].emoji + ' — 한 번 더!';
  if (b.my >= 2 || b.wild >= 2) {
    finishBattle(b);
    return;
  }
  renderBattle();
}

function finishBattle(b) {
  const mine = state.pokemons.find((p) => p.uid === b.myUid);
  const win = b.my > b.wild;
  if (win) {
    state.berries += 2;
    state.battle.wins += 1;
    if (mine) mine.intimacy = Math.min(MAX_INTIMACY, mine.intimacy + 2);
  } else {
    state.berries += 1;
    state.battle.losses += 1;
    if (mine) mine.intimacy = Math.min(MAX_INTIMACY, mine.intimacy + 1);
  }
  b.phase = 'done';
  b.result = { win, berries: win ? 2 : 1 };
  b.msg = win ? '🏆 이겼다! 열매 2개를 받았어요!' : '아쉽지만 멋졌어요! 위로의 열매 1개를 받았어요 🍓';
  save();
  renderStats();
  renderBattle();
  if (win) confetti(44);
  toast(win ? '🏆 배틀 승리! 🍓 열매 +2' : '🍓 위로의 열매 +1');
}

/* =========================================================
   엄마 모드
   ========================================================= */
function openMom() {
  ui.mom = {
    unlocked: false,
    tab: 'praise',
    pin: '',
    pinMsg: '',
    edit: null,
    giftPick: null,
    giftFilter: 'all',
  };
  openModal('<div id="mom-body"></div>', 'modal--wide', { closable: true });
  renderMomModal();
}

function renderMomModal() {
  const body = $('#mom-body');
  if (!body) return;
  body.innerHTML = ui.mom.unlocked ? momPanelHTML() : momPinHTML();
}

function momPinHTML() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];
  return '<div class="pin-wrap">' +
    '<span class="pin-lock">🔐</span>' +
    '<h2 class="modal__title">엄마만 열 수 있어요</h2>' +
    '<p class="modal__sub">관리 모드 비밀번호 4자리를 눌러 주세요</p>' +
    '<div class="pin-dots">' + [0, 1, 2, 3].map((i) => '<span class="pin-dot ' + (i < ui.mom.pin.length ? 'on' : '') + '"></span>').join('') + '</div>' +
    '<p class="pin-msg">' + esc(ui.mom.pinMsg || '') + '</p>' +
    '<div class="pin-pad">' + keys.map((k) => {
      const label = k === 'clear' ? '지우기' : k === 'back' ? '⌫' : k;
      return '<button class="pin-key ' + (k === 'clear' || k === 'back' ? 'pin-key--sub' : '') + '" data-pin-key="' + k + '" type="button">' + label + '</button>';
    }).join('') + '</div>' +
    '<p class="pin-hint">처음 비밀번호는 <b>9999</b>이에요.<br>엄마 모드 ⚙️ 설정에서 바꿀 수 있어요.</p>' +
  '</div>';
}

function pinKey(k) {
  if (!ui.mom) return;
  if (k === 'clear') ui.mom.pin = '';
  else if (k === 'back') ui.mom.pin = ui.mom.pin.slice(0, -1);
  else if (/^\d$/.test(k) && ui.mom.pin.length < 4) ui.mom.pin += k;
  ui.mom.pinMsg = '';
  if (ui.mom.pin.length === 4) {
    if (ui.mom.pin === state.pin) {
      ui.mom.unlocked = true;
      ui.mom.pin = '';
      renderMomModal();
      return;
    }
    ui.mom.pin = '';
    ui.mom.pinMsg = '비밀번호가 달라요. 다시 눌러 주세요.';
    renderMomModal();
    const wrap = $('.pin-wrap');
    if (wrap) { wrap.classList.add('shake'); setTimeout(() => wrap.classList.remove('shake'), 450); }
    return;
  }
  renderMomModal();
}

function momPanelHTML() {
  const tabs = [['praise', '🎁 선물'], ['todo', '📋 할 일'], ['pokemon', '🐾 포켓몬'], ['settings', '⚙️ 설정']];
  return '<h2 class="modal__title">🔓 엄마 관리 모드</h2>' +
    '<p class="modal__sub">다미 몰래 살짝 바꿀 수 있어요 😉</p>' +
    '<div class="mom-tabs">' + tabs.map(([k, l]) =>
      '<button class="mom-tab ' + (ui.mom.tab === k ? 'is-active' : '') + '" data-mom-tab="' + k + '" type="button">' + l + '</button>'
    ).join('') + '</div>' +
    (ui.mom.tab === 'praise' ? momPraiseHTML()
      : ui.mom.tab === 'todo' ? momTodoHTML()
      : ui.mom.tab === 'pokemon' ? momPokemonHTML()
      : momSettingsHTML()) +
    '<button class="ghost-btn" data-close-modal type="button">닫기</button>';
}

function momPraiseHTML() {
  return '<div class="mom-section">' +
    '<h3>🎁 칭찬 보너스</h3>' +
    '<p class="mom-help">다미가 스스로 잘했을 때 바로 선물해 주세요. 누르면 바로 지급돼요.</p>' +
    '<div class="praise-grid">' +
      '<button class="praise-btn" data-praise="ball" type="button"><b>🔴</b>몬스터볼 +1</button>' +
      '<button class="praise-btn" data-praise="candy" type="button"><b>🍬</b>사탕 +1</button>' +
      '<button class="praise-btn" data-praise="berry" type="button"><b>🍓</b>열매 +5</button>' +
    '</div>' +
    '<div class="gift-meta" style="justify-content:flex-start;margin-top:12px">' +
      '<span class="mini-chip">🔴 ' + state.balls + '</span>' +
      '<span class="mini-chip">🍬 ' + state.candy + '</span>' +
      '<span class="mini-chip">🍓 ' + state.berries + '</span>' +
      '<span class="mini-chip">📖 ' + collectedCount() + ' / ' + getDex().length + '</span>' +
    '</div>' +
  '</div>';
}

function momItemHTML(type, it) {
  const editing = ui.mom.edit && ui.mom.edit.type === type && ui.mom.edit.id === it.id;
  if (editing) {
    return '<div class="mom-item" data-edit-row="' + type + ':' + it.id + '">' +
      '<div class="edit-row">' +
        '<input class="edit-emoji" value="' + esc(it.emoji) + '" maxlength="4" aria-label="이모지">' +
        '<input class="edit-name" value="' + esc(it.name) + '" maxlength="20" aria-label="이름">' +
        '<input class="edit-desc desc-input" value="' + esc(it.desc) + '" maxlength="30" aria-label="설명">' +
      '</div>' +
      '<button class="icon-btn" data-save-item="' + type + '" data-id="' + esc(it.id) + '" type="button" aria-label="저장">💾</button>' +
      '<button class="icon-btn" data-cancel-item type="button" aria-label="취소">✕</button>' +
    '</div>';
  }
  return '<div class="mom-item">' +
    '<span class="mom-item__emoji">' + esc(it.emoji) + '</span>' +
    '<span class="mom-item__text"><strong>' + esc(it.name) + '</strong><span>' + esc(it.desc) + '</span></span>' +
    '<button class="icon-btn" data-edit-item="' + type + '" data-id="' + esc(it.id) + '" type="button" aria-label="수정">✏️</button>' +
    '<button class="icon-btn danger" data-del-item="' + type + '" data-id="' + esc(it.id) + '" type="button" aria-label="삭제">🗑️</button>' +
  '</div>';
}

function momTodoHTML() {
  return '<div class="mom-section">' +
    '<h3>🧼 매일 습관</h3>' +
    '<p class="mom-help">체크리스트 항목을 더하거나 바꿀 수 있어요. 모두 체크하면 몬스터볼 1개!</p>' +
    (state.habits.map((it) => momItemHTML('habit', it)).join('') || '<div class="empty">항목이 없어요</div>') +
    '<div class="mom-add" data-add="habit">' +
      '<input class="add-emoji" maxlength="4" placeholder="🧸" aria-label="이모지">' +
      '<input class="add-name" placeholder="할 일 이름" maxlength="20" aria-label="이름">' +
      '<input class="add-desc" placeholder="짧은 설명" maxlength="30" aria-label="설명">' +
      '<button data-add-item="habit" type="button">추가</button>' +
    '</div>' +
  '</div>' +
  '<div class="mom-section">' +
    '<h3>📖 독서 보너스</h3>' +
    '<p class="mom-help">책 목록을 추가하거나 바꿀 수 있어요. 모두 체크하면 보너스 몬스터볼!</p>' +
    (state.reading.map((it) => momItemHTML('reading', it)).join('') || '<div class="empty">항목이 없어요</div>') +
    '<div class="mom-add" data-add="reading">' +
      '<input class="add-emoji" maxlength="4" placeholder="📚" aria-label="이모지">' +
      '<input class="add-name" placeholder="책 이름" maxlength="20" aria-label="이름">' +
      '<input class="add-desc" placeholder="짧은 설명" maxlength="30" aria-label="설명">' +
      '<button data-add-item="reading" type="button">추가</button>' +
    '</div>' +
  '</div>' +
  '<div class="mom-section">' +
    '<h3>⛵ 종이접기 보너스</h3>' +
    '<p class="mom-help">만들기 항목을 추가하거나 바꿀 수 있어요. 모두 체크하면 보너스 몬스터볼! (하루 최대 3개)</p>' +
    (state.craft.map((it) => momItemHTML('craft', it)).join('') || '<div class="empty">항목이 없어요</div>') +
    '<div class="mom-add" data-add="craft">' +
      '<input class="add-emoji" maxlength="4" placeholder="✂️" aria-label="이모지">' +
      '<input class="add-name" placeholder="만들기 이름" maxlength="20" aria-label="이름">' +
      '<input class="add-desc" placeholder="짧은 설명" maxlength="30" aria-label="설명">' +
      '<button data-add-item="craft" type="button">추가</button>' +
    '</div>' +
  '</div>';
}

function momPokemonHTML() {
  const dex = getDex();
  const filter = ui.mom.giftFilter;
  const list = filter === 'all' ? dex
    : filter === 'custom' ? dex.filter((p) => p.group === 'custom')
    : dex.filter((p) => p.rarity === filter);
  const pickedId = ui.mom.giftPick;
  const picked = pickedId ? dexOf(pickedId) : null;
  const filters = [['all', '전체'], ['common', '일반'], ['rare', '희귀'], ['legend', '전설']];
  if (state.customPokemon.length) filters.push(['custom', '커스텀']);

  return '<div class="mom-section">' +
    '<h3>🎁 포켓몬 선물하기</h3>' +
    '<p class="mom-help">원하는 친구를 골라 다미에게 바로 선물할 수 있어요. 이미 있는 친구면 사탕 +1도 함께!</p>' +
    '<div class="gift-filters">' + filters.map(([k, l]) =>
      '<button class="chip ' + (filter === k ? 'is-active' : '') + '" data-gift-filter="' + k + '" type="button">' + l + '</button>'
    ).join('') + '</div>' +
    '<div class="gift-grid">' + list.map((d) =>
      '<button class="gift-cell ' + (pickedId === d.n ? 'is-picked' : '') + '" data-gift-pick="' + d.n + '" type="button" title="' + esc(d.name) + '">' +
        '<img src="' + artwork(d.n) + '" alt="' + esc(d.name) + '" loading="lazy" onerror="window.imgFallback(this)">' +
        '<span>' + esc(d.name) + '</span>' +
        (state.registered[d.n] ? '<em class="owned-dot">✓</em>' : '') +
      '</button>'
    ).join('') + '</div>' +
    (picked ? '<div class="gift-preview">' +
      '<img src="' + artwork(picked.n) + '" alt="' + esc(picked.name) + '" onerror="window.imgFallback(this)">' +
      '<div><strong>' + esc(picked.name) + '</strong><span>' + RARITY[picked.rarity].label + ' · ' + (state.registered[picked.n] ? '이미 만난 친구' : '새 친구!') + '</span></div>' +
    '</div>' : '') +
    '<button class="primary-btn" data-gift-send type="button" ' + (picked ? '' : 'disabled') + '>' +
      (picked ? esc(picked.name) + ' 선물하기 🎁' : '선물할 친구를 골라 주세요') +
    '</button>' +
  '</div>' +
  '<div class="mom-section">' +
    '<h3>➕ 새 포켓몬 직접 추가</h3>' +
    '<p class="mom-help">도감에 없는 포켓몬도 전국도감 번호만 알면 추가할 수 있어요. (예: 132 메타몽)</p>' +
    '<div class="form-grid">' +
      '<div class="form-field"><label>전국도감 번호</label><input class="custom-id" type="number" inputmode="numeric" min="1" max="1025" placeholder="132"></div>' +
      '<div class="form-field"><label>등급</label><select class="custom-rarity"><option value="common">일반</option><option value="rare">희귀</option><option value="legend">전설</option></select></div>' +
      '<div class="form-field full"><label>포켓몬 이름</label><input class="custom-name" maxlength="12" placeholder="메타몽"></div>' +
    '</div>' +
    '<div class="custom-preview"><img id="custom-preview-img" src="assets/ball.svg" alt=""><span id="custom-preview-text">번호를 입력하면 미리보기가 나와요</span></div>' +
    '<button class="primary-btn" data-add-custom type="button" style="margin-top:10px">도감에 추가하기</button>' +
    (state.customPokemon.length
      ? '<div class="custom-list">' + state.customPokemon.map((c) =>
          '<span class="custom-chip">No.' + c.id + ' ' + esc(c.name) + '<button data-custom-del="' + c.id + '" type="button" aria-label="삭제">✕</button></span>'
        ).join('') + '</div>'
      : '') +
  '</div>';
}

function momSettingsHTML() {
  return '<div class="mom-section">' +
    '<h3>🔑 비밀번호 바꾸기</h3>' +
    '<p class="mom-help">4자리 숫자로 바꿀 수 있어요. 다미가 모르는 번호로 해 주세요.</p>' +
    '<div class="form-grid">' +
      '<div class="form-field full"><label>지금 비밀번호</label><input class="pin-cur" type="password" inputmode="numeric" maxlength="4" placeholder="••••"></div>' +
      '<div class="form-field"><label>새 비밀번호</label><input class="pin-new" type="password" inputmode="numeric" maxlength="4" placeholder="••••"></div>' +
      '<div class="form-field"><label>새 비밀번호 확인</label><input class="pin-new2" type="password" inputmode="numeric" maxlength="4" placeholder="••••"></div>' +
    '</div>' +
    '<button class="ghost-btn" data-change-pin type="button" style="margin-top:10px">비밀번호 바꾸기</button>' +
  '</div>' +
  '<div class="mom-section">' +
    '<h3>🧹 오늘 기록 초기화</h3>' +
    '<p class="mom-help">오늘 체크한 습관·독서·종이접기와 받은 몬스터볼 기록만 지워요. 모은 포켓몬은 그대로예요.</p>' +
    '<button class="ghost-btn" data-reset-today type="button" style="color:#B25540;background:#FBE7E2">오늘 기록 초기화</button>' +
  '</div>' +
  '<div class="mom-section">' +
    '<h3>💾 백업 안내</h3>' +
    '<p class="mom-help">기록은 이 크롬 브라우저에 자동 저장돼요. 브라우저 기록을 지우면 사라질 수 있으니 위쪽 💾 저장을 눌러 파일로도 꼭 백업해 주세요. 다른 기기에서는 📂 불러오기로 되살릴 수 있어요.</p>' +
  '</div>';
}

function praise(kind) {
  if (kind === 'ball') { state.balls += 1; toast('🔴 몬스터볼 +1 선물!'); }
  else if (kind === 'candy') { state.candy += 1; toast('🍬 진화 사탕 +1 선물!'); }
  else if (kind === 'berry') { state.berries += 5; toast('🍓 열매 +5 선물!'); }
  else return;
  save();
  renderStats();
  renderMomModal();
  renderTab();
  confetti(16);
}

function listOf(type) {
  if (type === 'habit') return state.habits;
  if (type === 'craft') return state.craft;
  return state.reading;
}
function defaultEmojiOf(type) {
  return type === 'habit' ? '✅' : type === 'craft' ? '⛵' : '📖';
}

function addTodo(type) {
  const wrap = $('.mom-add[data-add="' + type + '"]');
  if (!wrap) return;
  const emoji = (wrap.querySelector('.add-emoji').value || '').trim() || defaultEmojiOf(type);
  const name = (wrap.querySelector('.add-name').value || '').trim();
  const desc = (wrap.querySelector('.add-desc').value || '').trim();
  if (!name) { toast('이름을 적어 주세요'); wrap.querySelector('.add-name').focus(); return; }
  const item = {
    id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    emoji: emoji.slice(0, 4),
    name: name.slice(0, 20),
    desc: desc.slice(0, 30),
  };
  listOf(type).push(item);
  save();
  renderMomModal();
  renderTab();
  toast('항목을 추가했어요');
}

async function delTodo(type, id) {
  const list = listOf(type);
  const item = list.find((i) => i.id === id);
  if (!item) return;
  const ok = await confirmDialog('항목 삭제', '“' + item.name + '”을(를) 지울까요?\n지난 기록은 그대로 남아요.', '지우기', true);
  if (!ok) return;
  if (type === 'habit') state.habits = state.habits.filter((i) => i.id !== id);
  else if (type === 'craft') state.craft = state.craft.filter((i) => i.id !== id);
  else state.reading = state.reading.filter((i) => i.id !== id);
  ui.mom.edit = null;
  save();
  renderMomModal();
  renderTab();
  toast('지웠어요');
}

function saveTodo(type, id) {
  const row = $('[data-edit-row="' + type + ':' + id + '"]');
  if (!row) return;
  const list = listOf(type);
  const item = list.find((i) => i.id === id);
  if (!item) return;
  const emoji = (row.querySelector('.edit-emoji').value || '').trim() || '✅';
  const name = (row.querySelector('.edit-name').value || '').trim();
  const desc = (row.querySelector('.edit-desc').value || '').trim();
  if (!name) { toast('이름을 적어 주세요'); row.querySelector('.edit-name').focus(); return; }
  item.emoji = emoji.slice(0, 4);
  item.name = name.slice(0, 20);
  item.desc = desc.slice(0, 30);
  ui.mom.edit = null;
  save();
  renderMomModal();
  renderTab();
  toast('수정했어요');
}

function giftPokemon(id) {
  const d = dexOf(id);
  if (!d) return;
  const already = !!state.registered[id];
  if (!already) state.registered[id] = { date: new Date().toISOString(), count: 1 };
  else state.candy += 1;
  state.pokemons.push({ uid: uid(), id: Number(id), intimacy: 0, slot: freeSlot() });
  state.recent.unshift({ id: Number(id), isNew: !already, at: Date.now(), gift: true });
  state.recent = state.recent.slice(0, 8);
  save();
  renderStats();
  renderMomModal();
  renderTab();
  confetti(34);
  toast('🎁 ' + josaIga(d.name) + ' 다미에게 갔어요!' + (already ? ' (사탕 +1도 함께)' : ''));
}

async function deleteCustom(id) {
  const d = dexOf(id);
  if (!d) return;
  const ok = await confirmDialog(d.name + ' 삭제', '도감에서 “' + d.name + '”을(를) 지울까요?\n가지고 있던 친구도 함께 사라져요.', '지우기', true);
  if (!ok) return;
  state.customPokemon = state.customPokemon.filter((c) => c.id !== Number(id));
  delete state.registered[id];
  state.pokemons = state.pokemons.filter((p) => p.id !== Number(id));
  state.recent = state.recent.filter((r) => r.id !== Number(id));
  invalidateDex();
  ui.mom.giftPick = null;
  save();
  renderStats();
  renderMomModal();
  renderTab();
  toast('도감에서 지웠어요');
}

function addCustomPokemon() {
  const idEl = $('.custom-id');
  const nameEl = $('.custom-name');
  const rarEl = $('.custom-rarity');
  if (!idEl || !nameEl || !rarEl) return;
  const id = parseInt(idEl.value, 10);
  const name = (nameEl.value || '').trim();
  const rarity = rarEl.value;
  if (!Number.isInteger(id) || id < 1 || id > 1025) { toast('전국도감 번호를 1~1025 사이로 적어 주세요'); idEl.focus(); return; }
  if (!name) { toast('포켓몬 이름을 적어 주세요'); nameEl.focus(); return; }
  if (getDex().some((p) => p.n === id)) { toast('No.' + id + '는 이미 도감에 있어요!'); return; }
  if (!['common', 'rare', 'legend'].includes(rarity)) return;
  state.customPokemon.push({ id, name: name.slice(0, 12), rarity, addedAt: new Date().toISOString() });
  invalidateDex();
  save();
  renderStats();
  renderMomModal();
  renderTab();
  confetti(20);
  toast('✨ ' + josaIga(name) + ' 도감에 추가됐어요!');
}

function changePin() {
  const cur = ($('.pin-cur') || {}).value || '';
  const n1 = ($('.pin-new') || {}).value || '';
  const n2 = ($('.pin-new2') || {}).value || '';
  if (cur !== state.pin) { toast('지금 비밀번호가 달라요'); return; }
  if (!/^\d{4}$/.test(n1)) { toast('새 비밀번호는 숫자 4자리로 해 주세요'); return; }
  if (n1 !== n2) { toast('새 비밀번호가 서로 달라요'); return; }
  state.pin = n1;
  save();
  renderMomModal();
  toast('🔑 비밀번호를 바꿨어요!');
}

async function resetToday() {
  const ok = await confirmDialog('오늘 기록 초기화', '오늘 체크한 습관·독서·종이접기 기록을 모두 지울까요?\n모은 포켓몬과 사탕은 그대로예요.', '초기화', true);
  if (!ok) return;
  state.days[dk(new Date())] = { habits: {}, reading: {}, craft: {}, habitClaimed: false, readingClaimed: false, craftClaimed: false };
  save();
  renderStats();
  renderMomModal();
  renderTab();
  toast('오늘 기록을 초기화했어요');
}

/* =========================================================
   모달 · 확인창
   ========================================================= */
function openModal(innerHTML, extraClass, opts) {
  const options = opts || {};
  const root = $('#modal-root');
  if (!root) return;
  root.innerHTML = '<div class="modal-backdrop">' +
    '<div class="modal ' + (extraClass || '') + '" data-closable="' + (options.closable === false ? 'false' : 'true') + '">' +
      (options.hideClose ? '' : '<button class="modal__close" data-close-modal type="button" aria-label="닫기">✕</button>') +
      innerHTML +
    '</div>' +
  '</div>';
  document.body.classList.add('modal-open');
}

function closeModal() {
  const root = $('#modal-root');
  if (root) root.innerHTML = '';
  document.body.classList.remove('modal-open');
}

function confirmDialog(title, message, okText, danger) {
  return new Promise((resolve) => {
    const layer = document.createElement('div');
    layer.className = 'modal-backdrop confirm-layer';
    layer.style.zIndex = '95';
    layer.innerHTML = '<div class="modal confirm-modal">' +
      '<h2 class="modal__title">' + esc(title) + '</h2>' +
      '<p class="confirm-msg">' + esc(message) + '</p>' +
      '<div class="modal-actions">' +
        '<button class="ghost-btn" data-cf="no" type="button" style="margin:0">취소</button>' +
        '<button class="primary-btn" data-cf="yes" type="button"' + (danger ? ' style="background:linear-gradient(180deg,#EA6A54,#D34A35)"' : '') + '>' + esc(okText || '확인') + '</button>' +
      '</div>' +
    '</div>';
    const done = (val) => {
      ui.confirmResolve = null;
      layer.remove();
      resolve(val);
    };
    ui.confirmResolve = done;
    layer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cf]');
      if (btn) { done(btn.dataset.cf === 'yes'); return; }
      if (e.target === layer) done(false);
    });
    document.body.appendChild(layer);
  });
}

/* =========================================================
   백업
   ========================================================= */
function downloadBackup() {
  const payload = Object.assign({}, state, {
    app: 'dami-pokemon',
    appName: '다미의 포켓몬 도감',
    savedAt: new Date().toISOString(),
  });
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  a.href = url;
  a.download = '다미의-포켓몬-도감-' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('💾 기록을 파일로 저장했어요!');
}

async function importBackup(file) {
  let raw;
  try {
    const text = await file.text();
    raw = JSON.parse(text);
  } catch (err) {
    toast('파일을 읽을 수 없어요. 저장한 JSON 파일인지 확인해 주세요');
    return;
  }
  if (!raw || typeof raw !== 'object' || (!('pokemons' in raw) && !('days' in raw) && !('customPokemon' in raw))) {
    toast('다미 도감 저장 파일이 아니에요 🙅');
    return;
  }
  const ok = await confirmDialog('불러오기', '지금 기록을 이 파일로 바꿀까요?\n지금 기록은 사라져요.', '불러오기');
  if (!ok) return;
  try {
    state = normalizeState(raw);
    invalidateDex();
    ui.selUid = null;
    ui.battle = null;
    ui.calY = null;
    ui.calM = null;
    save();
    renderAll();
    toast('📂 기록을 불러왔어요!');
  } catch (err) {
    window.__errors.push('import: ' + err);
    toast('불러오기에 실패했어요. 파일을 확인해 주세요');
  }
}

/* =========================================================
   사용법
   ========================================================= */
function openHelp() {
  openModal(
    '<h2 class="modal__title">📖 사용법</h2>' +
    '<p class="modal__sub">다미와 엄마를 위한 안내서</p>' +
    '<div class="help-body">' +
      '<h3>🧼 1. 매일 습관 체크</h3>' +
      '<p>숙제 탭에서 <b>손씻기·양말과 옷정리·가방정리</b>를 하나씩 눌러 체크해요. 3개를 모두 체크하면 <b>몬스터볼 1개 받기</b> 버튼이 주황색으로 켜져요. 누르면 그날 몬스터볼을 받을 수 있어요. (하루 1번)</p>' +
      '<h3>📖 2. 보너스 — 책 읽기 · 종이접기</h3>' +
      '<p>첫 화면 습관 목록 바로 아래 <b>보너스 · 책 읽기</b>에서 <b>한글책 1권 혼자읽기</b>를 체크하면 <b>보너스 몬스터볼 1개</b>를 받아요.</p>' +
      '<p>그 아래 <b>보너스 · 종이접기</b>에서 <b>색종이로 배 접기</b>를 체크하면 <b>보너스 몬스터볼 1개</b>를 또 받을 수 있어요. 습관 몬스터볼까지 합치면 <b>하루 최대 3개</b>! (항목마다 하루 1번)</p>' +
      '<h3>🔴 3. 몬스터볼 열기</h3>' +
      '<p>몬스터볼·선물 카드에서 <b>몬스터볼 열기!</b>를 누르면 몬스터볼이 흔들흔들… 하고 새로운 친구가 나와요. 새 친구는 도감에 등록되고 놀이터에 나와요.</p>' +
      '<p>이미 만난 친구가 또 나오면 <b>🍬 진화 사탕 +1</b>과 <b>🍓 열매 +3</b>을 받아요. 전설 포켓몬은 아주 가끔 나오고, 10번째 몬스터볼에는 꼭 한 번 만날 수 있어요! 🌈</p>' +
      '<h3>📖 4. 도감과 놀이터</h3>' +
      '<p>도감 탭 위쪽 <b>놀이터</b>에서 모은 친구들이 놀고 있어요. 걸어다니다가 뛰기도 하고, 데굴데굴 구르고 점프도 해요. 배경은 <b>놀이동산·동네 놀이터·숲속 비밀기지·축구장</b> 4가지로 바꿀 수 있어요.</p>' +
      '<p>포켓몬을 누르면 말풍선 대사가 나오고, 아래에서 <b>👋 쓰다듬기</b>(친밀도 +1), <b>🍓 열매 주기</b>(친밀도 +5), <b>🔴 볼에 넣기</b>를 할 수 있어요. 친밀도가 Lv.20이 되면 MAX!</p>' +
      '<p>아래 도감에는 41마리(엄마가 추가한 친구까지)가 있어요. 아직 못 만난 친구는 실루엣과 <b>???</b>로 보여요.</p>' +
      '<h3>✨ 5. 진화</h3>' +
      '<p>진화 탭에서 <b>🍬 진화 사탕</b>을 쓰면 친구가 더 멋진 모습으로 자라요. 이상해씨 → 이상해풀 → 이상해꽃처럼 단계가 있고, <b>이브이</b>는 샤미드·쥬피썬더·부스터 중에서 고를 수 있어요.</p>' +
      '<h3>⚔️ 6. 배틀</h3>' +
      '<p>내 포켓몬을 고르고 야생 포켓몬과 <b>가위바위보 3판 2선승</b>! 이기면 <b>🍓 열매 +2</b>와 친밀도를 받아요. 열매는 놀이터에서 주는 간식이에요.</p>' +
      '<h3>🔒 7. 엄마 모드</h3>' +
      '<p>오른쪽 위 <b>🔒 엄마</b>를 누르고 비밀번호 <b>9999</b>을 누르면 열려요.</p>' +
      '<ul>' +
        '<li><b>선물</b>: 몬스터볼 +1, 진화 사탕 +1, 열매 +5를 바로 지급</li>' +
        '<li><b>할 일</b>: 습관·독서·종이접기 항목 추가 / 수정 / 삭제</li>' +
        '<li><b>포켓몬</b>: 원하는 포켓몬 선물, 새 포켓몬 직접 추가(번호·이름·등급)</li>' +
        '<li><b>설정</b>: 비밀번호 변경, 오늘 기록 초기화</li>' +
      '</ul>' +
      '<h3>💾 8. 저장과 불러오기</h3>' +
      '<p>모든 기록은 크롬에 자동 저장돼요. 위쪽 <b>💾 저장</b>을 누르면 JSON 파일로 내려받고, <b>📂 불러오기</b>로 그 파일을 다시 불러올 수 있어요. 브라우저 기록을 지우거나 다른 기기로 옮길 때 꼭 백업해 주세요!</p>' +
      '<div class="help-note">📱 휴대폰 크롬이라면 오른쪽 위 ⋮ → <b>홈 화면에 추가</b>를 눌러 앱처럼 열 수 있어요.<br>포켓몬 그림은 인터넷에서 불러오기 때문에 인터넷이 필요해요.</div>' +
    '</div>' +
    '<button class="ghost-btn" data-close-modal type="button" style="margin-top:14px">확인</button>',
    'modal--wide', { closable: true }
  );
}

/* =========================================================
   이벤트
   ========================================================= */
function bindEvents() {
  const saveBtn = $('#btn-save'); if (saveBtn) saveBtn.addEventListener('click', downloadBackup);
  const loadBtn = $('#btn-load'); if (loadBtn) loadBtn.addEventListener('click', () => $('#file-input').click());
  const helpBtn = $('#btn-help'); if (helpBtn) helpBtn.addEventListener('click', openHelp);
  const momBtn = $('#btn-mom'); if (momBtn) momBtn.addEventListener('click', openMom);
  const fileInput = $('#file-input');
  if (fileInput) fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) importBackup(file);
  });

  $$('#tabbar .tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  document.addEventListener('click', handleClick);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (ui.confirmResolve) { ui.confirmResolve(false); return; }
    closeModal();
  });
  document.addEventListener('input', handleInput);
}

function handleClick(e) {
  const t = e.target;

  /* 모달 바깥 */
  if (t.classList && t.classList.contains('modal-backdrop')) {
    const modal = t.querySelector('.modal');
    if (!modal || modal.dataset.closable !== 'false') closeModal();
    return;
  }
  if (t.closest('[data-close-modal]')) { closeModal(); return; }

  /* 탭 이동 */
  const goto = t.closest('[data-goto]');
  if (goto) { closeModal(); switchTab(goto.dataset.goto); return; }

  /* 엄마 모달 내부 */
  const momBody = t.closest('#mom-body');
  if (momBody && handleMomClick(e, t)) return;

  /* 숙제 */
  const chk = t.closest('[data-check]');
  if (chk) { toggleCheck(chk.dataset.check); return; }
  const claim = t.closest('[data-claim]');
  if (claim) { if (!claim.disabled) claimReward(claim.dataset.claim); return; }
  const open = t.closest('[data-open="ball"]');
  if (open) { openPokeball(); return; }

  /* 도감 */
  const bgTab = t.closest('[data-bg]');
  if (bgTab) { state.bg = bgTab.dataset.bg; save(); renderDex(); return; }
  const mon = t.closest('[data-mon]');
  if (mon) {
    const uid = mon.dataset.mon;
    ui.selUid = uid;
    selectMonInPlace(uid);
    const p = state.pokemons.find((x) => x.uid === uid);
    const pd = p ? dexOf(p.id) : null;
    if (p && pd && p.slot != null) { say(p.uid, pick(HELLO_LINES).replace('{name}', pd.name)); roamCheer(p.uid); }
    return;
  }
  const petBtn = t.closest('[data-pet]');
  if (petBtn) { actPet(petBtn.dataset.pet, petBtn.dataset.uid); return; }
  const filter = t.closest('[data-filter]');
  if (filter) { ui.dexFilter = filter.dataset.filter; renderDex(); return; }
  const dexCard = t.closest('[data-dex]');
  if (dexCard) { openPokemonModal(Number(dexCard.dataset.dex)); return; }

  /* 캘린더 */
  const calNav = t.closest('[data-cal-nav]');
  if (calNav) {
    const v = Number(calNav.dataset.calNav);
    if (v === 0) { const n = new Date(); ui.calY = n.getFullYear(); ui.calM = n.getMonth(); }
    else {
      let m = ui.calM + v, y = ui.calY;
      if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; }
      ui.calM = m; ui.calY = y;
    }
    renderCalendar();
    return;
  }
  const calDay = t.closest('[data-cal-day]');
  if (calDay) { calDayInfo(calDay.dataset.calDay); return; }

  /* 진화 */
  const evo = t.closest('[data-evo-uid]');
  if (evo) { evolve(evo.dataset.evoUid, Number(evo.dataset.to)); return; }

  /* 배틀 */
  const bpick = t.closest('[data-battle-pick]');
  if (bpick) { const b = ensureBattle(); b.myUid = bpick.dataset.battlePick; b.phase = 'idle'; b.my = 0; b.wild = 0; b.wildId = null; b.result = null; b.msg = ''; renderBattle(); return; }
  const start = t.closest('[data-start-battle]');
  if (start) { startBattle(); return; }
  const rps = t.closest('[data-rps]');
  if (rps) { playRps(rps.dataset.rps); return; }
  const again = t.closest('[data-battle-again]');
  if (again) { const b = ensureBattle(); b.phase = 'idle'; b.wildId = null; b.my = 0; b.wild = 0; b.result = null; b.msg = ''; renderBattle(); return; }
}

function handleMomClick(e, t) {
  const pinBtn = t.closest('[data-pin-key]');
  if (pinBtn) { pinKey(pinBtn.dataset.pinKey); return true; }
  const tab = t.closest('[data-mom-tab]');
  if (tab) { ui.mom.tab = tab.dataset.momTab; ui.mom.edit = null; renderMomModal(); return true; }
  const praiseBtn = t.closest('[data-praise]');
  if (praiseBtn) { praise(praiseBtn.dataset.praise); return true; }
  const addBtn = t.closest('[data-add-item]');
  if (addBtn) { addTodo(addBtn.dataset.addItem); return true; }
  const editBtn = t.closest('[data-edit-item]');
  if (editBtn) { ui.mom.edit = { type: editBtn.dataset.editItem, id: editBtn.dataset.id }; renderMomModal(); return true; }
  const cancelBtn = t.closest('[data-cancel-item]');
  if (cancelBtn) { ui.mom.edit = null; renderMomModal(); return true; }
  const saveBtn = t.closest('[data-save-item]');
  if (saveBtn) { saveTodo(saveBtn.dataset.saveItem, saveBtn.dataset.id); return true; }
  const delBtn = t.closest('[data-del-item]');
  if (delBtn) { delTodo(delBtn.dataset.delItem, delBtn.dataset.id); return true; }
  const gFilter = t.closest('[data-gift-filter]');
  if (gFilter) { ui.mom.giftFilter = gFilter.dataset.giftFilter; renderMomModal(); return true; }
  const gPick = t.closest('[data-gift-pick]');
  if (gPick) { ui.mom.giftPick = Number(gPick.dataset.giftPick); renderMomModal(); return true; }
  const gSend = t.closest('[data-gift-send]');
  if (gSend) { if (ui.mom.giftPick) giftPokemon(ui.mom.giftPick); return true; }
  const cDel = t.closest('[data-custom-del]');
  if (cDel) { deleteCustom(Number(cDel.dataset.customDel)); return true; }
  const addCustom = t.closest('[data-add-custom]');
  if (addCustom) { addCustomPokemon(); return true; }
  const chPin = t.closest('[data-change-pin]');
  if (chPin) { changePin(); return true; }
  const reset = t.closest('[data-reset-today]');
  if (reset) { resetToday(); return true; }
  return false;
}

function handleInput(e) {
  const el = e.target;
  if (el.classList && el.classList.contains('custom-id')) {
    const img = $('#custom-preview-img');
    const txt = $('#custom-preview-text');
    if (!img || !txt) return;
    const v = parseInt(el.value, 10);
    if (Number.isInteger(v) && v >= 1 && v <= 1025) {
      img.src = artwork(v);
      img.onerror = () => { img.onerror = null; img.src = 'assets/ball.svg'; };
      txt.textContent = 'No.' + v + ' 그림 미리보기';
    } else {
      img.onerror = null;
      img.src = 'assets/ball.svg';
      txt.textContent = '번호를 입력하면 미리보기가 나와요';
    }
  }
}

/* =========================================================
   시작
   ========================================================= */
function init() {
  renderTodayLine();
  renderStats();
  renderTab();
  bindEvents();

  const fresh = !localStorage.getItem(LS_KEY);
  if (fresh) {
    save();
    setTimeout(() => toast('🔴 첫 몬스터볼 1개가 있어요! 숙제를 하면 더 받을 수 있어요'), 700);
  }

  let curDay = dk(new Date());
  setInterval(() => {
    const k = dk(new Date());
    if (k !== curDay) { curDay = k; renderAll(); }
  }, 60000);
}

init();
