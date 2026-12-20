const kanaEl = document.getElementById("kana");
const tipEl = document.getElementById("tip");
const practiceEl = document.getElementById("practice");
const answerEl = document.getElementById("answer");
const feedbackEl = document.getElementById("feedback");
const scoreEl = document.getElementById("score");
const toggleBtn = document.getElementById("toggle");
const modeEl = document.getElementById("mode");
const availEl = document.getElementById("avail");
const hintEl = document.getElementById("practice-hint");
const choicesEl = document.getElementById("choices");
const starEl = document.getElementById("star");
const nudgeEl = document.getElementById("nudge");
const togglesEl = document.querySelector(".toggles");
const tabsEl = document.getElementById("tabs");
const panelsEl = document.getElementById("panels");
const pickerHintEl = document.getElementById("picker-hint");
const PICKER_HINT = pickerHintEl.textContent;
const modeBtn = document.getElementById("mode-btn");
const modeBtnName = document.getElementById("mode-btn-name");
const modeBtnGlyph = document.getElementById("mode-btn-glyph");
const overlayEl = document.getElementById("sheet-overlay");
const titleEl = document.getElementById("mode-title");
const descEl = document.getElementById("mode-desc");
const resetBtn = document.getElementById("reset");
const roundBar = document.getElementById("roundbar");
const roundFill = document.getElementById("roundfill");
const toolbarEl = document.querySelector(".toolbar");
const MODE_INFO = {
  kana:    { name: "Kana",    glyph: "あ", desc: "Type the romaji for each kana. Tick the columns you want to practise, and mix hiragana with katakana if you like." },
  words:   { name: "Words",   glyph: "語", desc: "Type whole words in romaji. Words made only of your ticked columns come up, favouring the ones with your weaker kana." },
  numbers: { name: "Numbers", glyph: "数", desc: "Type the reading of each number in romaji. Every number in your ranges shows up once per round, and the ones you miss come back sooner." },
  money:   { name: "Money",   glyph: "円", desc: "Read prices and amounts of yen and type them in romaji. Pick the levels you want; the ones you miss come back sooner." },
  counters: { name: "Counters", glyph: "本", desc: "Count things in Japanese: つ, 人, 本, 枚 and 匹. Type the reading in romaji. Pick the counters you want; the ones you miss come back sooner." },
  time:    { name: "Time",    glyph: "時", desc: "Read the time in Japanese and type it in romaji. Pick the levels you want; the ones you miss come back sooner." }
};
// Topic modes: Time (and Money, ...) are defined in topics/*.js and share the screens below.
const TOPIC_MODES = ["time", "money", "counters"];
const TOPIC_PANEL = "topic";     // id of the Setup panel used by topic modes
const groupEls = [...document.querySelectorAll(".toggles input")];

const ROWS_KEY = "kanatype.rows";
const TAB_KEY = "kanatype.tab";
const MODE_KEY = "kanatype.mode";
const OK_HOLD_MS = 450;       // counting modes: how long the green "correct" state stays before the next question
const LOCK_MS = 450;          // after a wrong answer, ignore keystrokes so fast typers don't overshoot
const HOVER_REVEAL_MS = 350;  // hover delay before the answer is revealed (avoids accidental reveals)
const MIN_WORDS = 5;          // words needed in the pool before Words mode can start
const COOLDOWN = 20;          // a word is not repeated within this many words
const LOCK_MSG = "Tick a few more columns to unlock words";
const EMPTY_MSG = "Tick at least one option to start";
const NUDGE_KEY = "kanatype.nudged";
const MINE = "mine";          // id of the "Your words" tab (Words mode only)
const NUMS = "nums";          // id of the Numbers tab (Numbers mode only)

let selected = loadRows();
let activeScript = loadScript();
let mode = loadMode();        // "kana" | "words" | "numbers"
let running = false;
let paused = false, pauseStart = 0;
let current = null;           // kana item {ch, answers, romaji, row} or word item (see WORDS in words.js)
let shownAt = 0;
let missedThis = false;       // a miss (wrong answer or revealed answer) was already recorded for this item
let lockUntil = 0, lockedValue = "";
let okHold = false, okTimer = null, okValue = "";   // counting modes: green confirmation before moving on
let holdValue = "";           // what the box shows while a finished word waits for Enter
let hoverTimer = null;
let sessionCorrect = 0, sessionTotal = 0;
let streak = 0, bestStreak = 0;   // topic modes: right first time in a row
// Words mode state
let wstate = null;            // per-word progress: { n kana done, last timestamp, ms[], failed index, revealed }
let holding = false, holdTimer = null;
let sessionWords = 0, sessionMs = 0;
let recent = [];
// Meaning check: every 8-10 words, a quick 3-option "what does it mean?" after a correct word
let checking = false, checkAnswered = false, checkOptions = [];
let sinceCheck = 0, nextCheck = rollNextCheck();
function rollNextCheck() { return 8 + Math.floor(Math.random() * 3); }

const WORD_BY_W = Object.fromEntries(WORDS.map(x => [x.w, x]));
const cells = new Map();      // kana -> table cell element
const heads = new Map();      // row id -> column checkbox

/* ---------- persistence ---------- */
function loadRows() {
  try {
    const raw = JSON.parse(localStorage.getItem(ROWS_KEY));
    if (Array.isArray(raw)) {
      // older saves used plain ids like "ka"; those were hiragana columns
      const ids = raw.map(id => ROWS.some(r => r.id === id) ? id : "h-" + id);
      const valid = ids.filter(id => ROWS.some(r => r.id === id));
      if (valid.length) return new Set(valid);
    }
  } catch (e) {}
  return new Set(["h-a"]);
}
function loadScript() {
  try {
    const s = localStorage.getItem(TAB_KEY);
    if (SCRIPTS.some(x => x.id === s)) return s;
    if (s === MINE && loadMode() === "words") return s;
  } catch (e) {}
  return SCRIPTS[0].id;
}
function loadMode() {
  try { const m = localStorage.getItem(MODE_KEY); if (m === "words" || m === "numbers" || TOPIC_MODES.includes(m)) return m; } catch (e) {}
  return "kana";
}
function saveRows() {
  try { localStorage.setItem(ROWS_KEY, JSON.stringify([...selected])); } catch (e) {}
}

/* ---------- kana table (column picker + confidence in one), one tab per script ---------- */
function buildTable() {
  tabsEl.innerHTML = "";
  panelsEl.innerHTML = "";
  SCRIPTS.forEach(s => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.dataset.script = s.id;
    tab.addEventListener("click", () => setTab(s.id));
    tabsEl.appendChild(tab);

    const panel = document.createElement("div");
    panel.className = "table-scroll";
    panel.dataset.script = s.id;
    const table = document.createElement("div");
    table.className = "table";
    panel.appendChild(table);
    panelsEl.appendChild(panel);

    const firstDakuten = s.rows.findIndex(r => r.group === "dakuten");
    const spacer = () => { const d = document.createElement("div"); d.className = "spacer"; table.appendChild(d); };

    s.rows.forEach((r, i) => {
      if (i === firstDakuten) spacer();
      const head = document.createElement("label");
      head.className = "colhead";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.addEventListener("change", () => toggleRow(r.id, cb.checked));
      head.append(cb, document.createTextNode(r.label));
      table.appendChild(head);
      heads.set(r.id, cb);
    });
    for (let slot = 0; slot < 5; slot++) {
      s.rows.forEach((r, i) => {
        if (i === firstDakuten) spacer();
        const cell = document.createElement("div");
        const idx = r.slots.indexOf(slot);
        if (idx === -1) {
          cell.className = "cell empty";
        } else {
          const [ch, ro] = r.kana[idx];
          cell.className = "cell";
          cell.innerHTML = '<div class="ch">' + ch + '</div><div class="ro">' + ro + "</div>";
          cells.set(ch, cell);
        }
        table.appendChild(cell);
      });
    }
  });

  // "Your words": third tab, only shown in Words mode
  const mineTab = document.createElement("button");
  mineTab.type = "button";
  mineTab.setAttribute("role", "tab");
  mineTab.dataset.script = MINE;
  mineTab.addEventListener("click", () => setTab(MINE));
  tabsEl.appendChild(mineTab);
  const minePanel = document.createElement("div");
  minePanel.className = "table-scroll mine";
  minePanel.dataset.script = MINE;
  panelsEl.appendChild(minePanel);

  // Numbers: only shown in Numbers mode
  const numTab = document.createElement("button");
  numTab.type = "button";
  numTab.setAttribute("role", "tab");
  numTab.dataset.script = NUMS;
  numTab.addEventListener("click", () => {});
  tabsEl.appendChild(numTab);
  const numPanel = document.createElement("div");
  numPanel.className = "table-scroll nums";
  numPanel.dataset.script = NUMS;
  panelsEl.appendChild(numPanel);

  // Topic modes (Time, ...): one shared Setup panel
  const topicPanel = document.createElement("div");
  topicPanel.className = "table-scroll topic-setup";
  topicPanel.dataset.script = TOPIC_PANEL;
  panelsEl.appendChild(topicPanel);
}

/* ---------- Topic modes: levels + format picker, scheduler ---------- */
const TOPIC_SEL_KEY = "kanatype.topicsel.";
const topicSelCache = {}, topicSchedCache = {};
function isTopicMode() { return TOPIC_MODES.includes(mode); }
function topic() { return JP.topics[mode]; }
function topicSel() {
  const t = topic();
  if (!topicSelCache[t.id]) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(TOPIC_SEL_KEY + t.id)); } catch (e) {}
    const levels = (saved && saved.levels || []).filter(id => t.levels.some(l => l.id === id));
    const formats = (saved && saved.formats || []).filter(id => t.formats.some(f => f.id === id));
    topicSelCache[t.id] = {
      levels: levels.length ? levels : [t.defaultLevel || t.levels[0].id],
      formats: formats.length ? formats : t.formats.map(f => f.id),
    };
  }
  return topicSelCache[t.id];
}
function saveTopicSel() { try { localStorage.setItem(TOPIC_SEL_KEY + topic().id, JSON.stringify(topicSel())); } catch (e) {} }
function topicSched() {
  const t = topic();
  if (!topicSchedCache[t.id]) topicSchedCache[t.id] = JP.makeScheduler({ storageKey: "kanatype.topic." + t.id, endless: true, source: () => t.source(topicSel()) });
  return topicSchedCache[t.id];
}
function renderTopicSetup() {
  const panel = panelsEl.querySelector('[data-script="' + TOPIC_PANEL + '"]');
  const t = topic(), sel = topicSel();
  panel.innerHTML = "";
  const src = t.source(sel);
  const head = document.createElement("div");
  head.className = "nums-head";
  head.innerHTML = "<h2>Levels</h2><span>" + (src.gens.length ? "endless, new questions every time" : src.pool.length + " questions, endless mix") + "</span>";
  head.appendChild(selectButtons(() => setAllTopicLevels(true), () => setAllTopicLevels(false)));
  panel.appendChild(head);
  const grid = document.createElement("div");
  grid.className = "levels";
  t.levels.forEach(l => {
    const label = document.createElement("label");
    const on = sel.levels.includes(l.id);
    label.className = "level" + (on ? " on" : "");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = on;
    cb.addEventListener("change", () => toggleTopicLevel(l.id, cb.checked));
    const text = document.createElement("span");
    text.innerHTML = '<span class="lname"></span><span class="ldesc"></span>';
    text.querySelector(".lname").textContent = l.label;
    text.querySelector(".ldesc").textContent = l.desc;
    label.append(cb, text);
    grid.appendChild(label);
  });
  panel.appendChild(grid);
  if (t.formats.length) {
    const row = document.createElement("div");
    row.className = "formats";
    row.append(document.createTextNode("Show as"));
    t.formats.forEach(f => {
      const label = document.createElement("label");
      const on = sel.formats.includes(f.id);
      label.className = "fmt" + (on ? " on" : "");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = on;
      cb.addEventListener("change", () => toggleTopicFormat(f.id, cb.checked));
      label.append(cb, document.createTextNode(f.label));
      row.appendChild(label);
    });
    panel.appendChild(row);
  }
}
function topicSelectionChanged() {
  saveTopicSel();
  topicSched().resetSession();
  updateTable();
  updateModeUI();
  if (running && isTopicMode()) showNext();
}
function setAllTopicLevels(on) {
  topicSel().levels = on ? topic().levels.map(l => l.id) : [];
  saveTopicSel();
  topicSched().resetSession();
  if (!on && running) stop();
  updateTable();
  updateModeUI();
  if (on && running && isTopicMode()) showNext();
}
function toggleTopicLevel(id, on) {
  const sel = topicSel();
  const next = new Set(sel.levels);
  if (on) next.add(id); else next.delete(id);
  if (!next.size) next.add(id);              // always keep at least one level
  sel.levels = topic().levels.map(l => l.id).filter(x => next.has(x));
  topicSelectionChanged();
}
function toggleTopicFormat(id, on) {
  const sel = topicSel();
  const next = new Set(sel.formats);
  if (on) next.add(id); else next.delete(id);
  if (!next.size) next.add(id);
  sel.formats = topic().formats.map(f => f.id).filter(x => next.has(x));
  topicSelectionChanged();
}

/* ---------- Numbers: range picker + one tile per number ---------- */
function renderNumbers() {
  const panel = panelsEl.querySelector('[data-script="' + NUMS + '"]');
  panel.innerHTML = "";
  const head = document.createElement("div");
  head.className = "nums-head";
  head.innerHTML = "<h2>Ranges</h2><span>" + numPool().length + " numbers selected</span>";
  head.appendChild(selectButtons(() => setAllNumRanges(true), () => setAllNumRanges(false)));
  panel.appendChild(head);
  const ranges = document.createElement("div");
  ranges.className = "num-ranges";
  NUM_RANGES.forEach((r, i) => {
    const label = document.createElement("label");
    label.className = "colhead" + (numSel.has(i) ? " on" : "");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = numSel.has(i);
    cb.addEventListener("change", () => toggleNumRange(i, cb.checked));
    label.append(cb, document.createTextNode(numRangeLabel(r)));
    ranges.appendChild(label);
  });
  panel.appendChild(ranges);
  const grid = document.createElement("div");
  grid.className = "num-grid";
  numPool().forEach(n => {
    const cell = document.createElement("div");
    cell.className = "cell" + numClass(n);
    cell.innerHTML = '<div class="ch">' + n + '</div><div class="ro">' + numKanji(n) + "</div>";
    grid.appendChild(cell);
  });
  panel.appendChild(grid);
}
function setAllNumRanges(on) {
  numSel = on ? new Set(NUM_RANGES.map((_, i) => i)) : new Set();
  saveNumSel();
  resetNumberSession();
  if (!on && running) stop();
  updateTable();
  updateModeUI();
  if (on && running && mode === "numbers") showNext();
}
function toggleNumRange(i, on) {
  if (on) numSel.add(i); else numSel.delete(i);
  if (!numSel.size) numSel.add(i);          // always keep at least one range
  saveNumSel();
  resetNumberSession();
  updateTable();
  updateModeUI();
  if (running && mode === "numbers") showNext();
}

/* ---------- "Your words": words seen, known and saved ---------- */
function renderMine() {
  const panel = panelsEl.querySelector('[data-script="' + MINE + '"]');
  const top = panel.scrollTop;
  const items = Object.entries(wordStats)
    .map(([w, s]) => ({ w, s, def: WORD_BY_W[w] }))
    .filter(x => x.def && (x.s.seen > 0 || x.s.starred));
  items.sort((a, b) => (b.s.starred ? 1 : 0) - (a.s.starred ? 1 : 0) || (b.s.last || 0) - (a.s.last || 0));
  const seen = items.filter(x => x.s.seen > 0).length;
  const known = items.filter(x => isKnown(x.w)).length;
  const saved = items.filter(x => x.s.starred).length;
  panel.innerHTML = "";
  const summary = document.createElement("div");
  summary.className = "mine-summary";
  summary.innerHTML = "<span><b>" + seen + "</b> seen</span><span><b>" + known + "</b> known</span><span><b>" + saved + "</b> saved</span>";
  panel.appendChild(summary);
  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "mine-empty";
    empty.textContent = "Words you complete will appear here with their meaning. Star the ones you want to keep reviewing.";
    panel.appendChild(empty);
  }
  items.forEach(({ w, s, def }) => {
    const row = document.createElement("div");
    row.className = "mine-row";
    const word = document.createElement("span");
    word.className = "mw";
    word.textContent = w;
    if (def.k) { const k = document.createElement("small"); k.textContent = def.k; word.appendChild(k); }
    const mean = document.createElement("span");
    mean.className = "mm";
    mean.textContent = def.m;
    const meta = document.createElement("span");
    meta.className = "ms";
    meta.textContent = "seen " + s.seen;
    const badge = document.createElement("span");
    if (isKnown(w)) { badge.className = "known"; badge.textContent = "known"; }
    const star = document.createElement("button");
    star.type = "button";
    star.className = "st" + (s.starred ? " on" : "");
    star.textContent = s.starred ? "★" : "☆";
    star.setAttribute("aria-label", (s.starred ? "Unsave " : "Save ") + w);
    star.addEventListener("click", () => { toggleStar(w); updateStarUI(); renderMine(); });
    row.append(word, mean, meta, badge, star);
    panel.appendChild(row);
  });
  panel.scrollTop = top;
}

function groupRows(script, group) {
  return ROWS.filter(r => r.script === script && (group === "all" || r.group === group));
}

function updateTable() {
  ROWS.forEach(r => {
    heads.get(r.id).checked = selected.has(r.id);
    r.kana.forEach(([ch]) => {
      const c = confidence(ch);
      const cls = c === null ? "" : c < 0.5 ? " s-low" : c < 0.8 ? " s-mid" : " s-high";
      cells.get(ch).className = "cell" + cls + (selected.has(r.id) ? "" : " off");
    });
  });
  // "Your words" only exists in Words mode and the numbers tab in Numbers mode; fall back to a script tab otherwise
  if (activeScript === MINE && mode !== "words") activeScript = lastScript;
  if (mode === "numbers") activeScript = NUMS;
  else if (isTopicMode()) activeScript = TOPIC_PANEL;
  else if (activeScript === NUMS || activeScript === TOPIC_PANEL) activeScript = lastScript;
  // tabs: label, selected state, and how many columns are ticked in that script
  tabsEl.querySelectorAll("button").forEach(tab => {
    tab.setAttribute("aria-selected", tab.dataset.script === activeScript);
    if (tab.dataset.script === NUMS) { tab.hidden = true; return; }
    if (mode === "numbers" || isTopicMode()) { tab.hidden = true; return; }
    tab.hidden = false;
    if (tab.dataset.script === MINE) {
      const seen = Object.values(wordStats).filter(s => s.seen > 0).length;
      tab.hidden = mode !== "words";
      tab.innerHTML = "Your words" + (seen ? '<span class="badge">' + seen + "</span>" : "");
      return;
    }
    const s = SCRIPTS.find(x => x.id === tab.dataset.script);
    const n = s.rows.filter(r => selected.has(r.id)).length;
    tab.innerHTML = s.label + (n ? '<span class="badge">' + n + "</span>" : "");
  });
  panelsEl.querySelectorAll(".table-scroll").forEach(p => { p.hidden = p.dataset.script !== activeScript; });
  if (activeScript === MINE) renderMine();
  if (activeScript === NUMS) renderNumbers();
  if (activeScript === TOPIC_PANEL) renderTopicSetup();
  // All / Regular / Dakuten toggles act on the visible script (not on "Your words", Numbers or topics)
  const kanaTable = activeScript !== MINE && activeScript !== NUMS && activeScript !== TOPIC_PANEL;
  toolbarEl.hidden = activeScript === NUMS || activeScript === TOPIC_PANEL;
  togglesEl.hidden = !kanaTable;
  document.getElementById("kana-sel").hidden = !kanaTable;
  if (kanaTable) {
    groupEls.forEach(cb => {
      const rows = groupRows(activeScript, cb.dataset.group);
      const n = rows.filter(r => selected.has(r.id)).length;
      cb.checked = n === rows.length;
      cb.indeterminate = n > 0 && n < rows.length;
    });
  }
  updateNudge();
}

let lastScript = activeScript === MINE ? SCRIPTS[0].id : activeScript;
function setTab(id) {
  activeScript = id;
  if (id !== MINE) lastScript = id;
  try { localStorage.setItem(TAB_KEY, id); } catch (e) {}
  updateTable();
}

/* ---------- one-time "Word mode unlocked" hint ---------- */
// Shown in Kana mode once about three columns are known at amber or better.
function columnsAmberOrBetter() {
  return ROWS.filter(r => r.kana.every(([ch]) => { const c = confidence(ch); return c !== null && c >= 0.5; })).length;
}
function nudgeSeen() {
  try { return localStorage.getItem(NUDGE_KEY) === "1"; } catch (e) { return false; }
}
function markNudgeSeen() {
  try { localStorage.setItem(NUDGE_KEY, "1"); } catch (e) {}
}
function updateNudge() {
  nudgeEl.hidden = nudgeSeen() || mode !== "kana" || columnsAmberOrBetter() < 3;
}
nudgeEl.addEventListener("click", () => setMode("words"));

function inPool(item) {
  if (item.isNumber) return numSel.size > 0;
  if (item.isTopic) return true;
  return item.isWord ? item.rows.every(r => selected.has(r)) : selected.has(item.row);
}

// Small "Select all / Deselect all" pair used by every picker.
function selectButtons(onAll, onNone) {
  const wrap = document.createElement("div");
  wrap.className = "sel-actions";
  [["Select all", onAll], ["Deselect all", onNone]].forEach(([label, fn]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", fn);
    wrap.appendChild(b);
  });
  return wrap;
}

function setRows(ids, allowEmpty) {
  selected = new Set(ids);
  if (selected.size === 0 && !allowEmpty) selected.add(ROWS[0].id); // single clicks always keep at least one row; Deselect all may empty it
  saveRows();
  updateTable();
  updateModeUI();
  if (running) {
    if (selected.size === 0) stop();
    else if (mode === "words" && eligibleWords().length < MIN_WORDS) stop(); // not enough words left to practice
    else if (!inPool(current)) showNext();
  }
}
function toggleRow(id, on) {
  const next = new Set(selected);
  if (on) next.add(id); else next.delete(id);
  setRows([...next]);
}
function setScriptRows(on) {
  const next = new Set(selected);
  groupRows(activeScript, "all").forEach(r => on ? next.add(r.id) : next.delete(r.id));
  setRows([...next], true);
}
document.getElementById("kana-sel").append(...selectButtons(() => setScriptRows(true), () => setScriptRows(false)).children);
groupEls.forEach(cb => cb.addEventListener("change", () => {
  const next = new Set(selected);
  groupRows(activeScript, cb.dataset.group).forEach(r => cb.checked ? next.add(r.id) : next.delete(r.id));
  setRows([...next]);
}));

/* ---------- Kana | Words mode ---------- */
function eligibleWords() {
  return WORDS.filter(x => x.supported && x.rows.every(r => selected.has(r)));
}

function idleGlyph() { return mode === "words" ? "ことば" : mode === "numbers" ? "数" : isTopicMode() ? topic().glyph : "かな"; }

// Keeps the mode switch, the idle card, the Start button and the "N words available" line in sync.
function updateModeUI() {
  const isWords = mode === "words";
  modeEl.querySelectorAll("button").forEach(b => { if (b.dataset.mode === mode) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  const info = MODE_INFO[mode];
  titleEl.textContent = info.name;
  descEl.textContent = info.desc;
  modeBtnName.textContent = info.name;
  modeBtnGlyph.textContent = info.glyph;
  document.title = info.name + " \u00b7 kanatype";
  resetBtn.textContent = "Reset " + info.name + " progress";
  const isTopic = isTopicMode();
  document.querySelector(".legend").hidden = isTopic;   // the colour key belongs to the kana and number tables
  roundBar.hidden = !(mode === "numbers" && running);
  const isNums = mode === "numbers";
  availEl.hidden = !isWords && !isNums && !isTopic;
  const n = isWords ? eligibleWords().length : 0;
  if (isWords) {
    availEl.textContent = n + (n === 1 ? " word" : " words") + " available with your selection" +
      (n < SUPPORTED_WORD_COUNT ? " · tick more columns to unlock more" : "");
  } else if (isNums) {
    availEl.textContent = numPool().length + " numbers in your selection · every one appears once per round";
  } else if (isTopic) {
    const src = topic().source(topicSel());
    availEl.textContent = "Endless practice from your levels" + (src.gens.length ? "" : " (" + src.pool.length + " questions)") + " · the ones you miss come back sooner";
  }
  hintEl.textContent = isWords
    ? "Type the word in romaji. Press Enter if you don't know it to see the answer, and Enter again for the next word. Hover the word to peek (counts as a miss). Esc stops."
    : isTopic
    ? "Type the reading in romaji (" + topic().example + "). It turns green when it is right and moves on by itself. Press Enter to check an answer you are unsure of, hover over the question to reveal it (counts as a miss), Esc to stop."
    : isNums
    ? "Type the number in romaji (ichi, ni, san\u2026). It turns green when it is right and moves on by itself. Press Enter to check an answer you are unsure of, hover over the number to reveal it (counts as a miss), Esc to stop."
    : "Hover over the kana to reveal the answer (it counts as a miss). Press Esc to stop.";
  pickerHintEl.textContent = isNums
    ? "Tick ranges to practice them. Numbers you miss come back sooner. Colours show how well you know each number."
    : isTopic
    ? "Tick the levels you want to practise. You can mix them; the ones you miss come back sooner."
    : PICKER_HINT;
  const locked = isWords && n < MIN_WORDS;
  const empty = (mode === "numbers" && numSel.size === 0) || (isTopic && topicSel().levels.length === 0) || ((mode === "kana" || isWords) && selected.size === 0);
  toggleBtn.disabled = (locked || empty) && !running;
  if (!running) {
    kanaEl.textContent = idleGlyph();
    kanaEl.classList.toggle("word", isWords);
    kanaEl.classList.remove("topic");
    kanaEl.classList.add("idle");
    if (empty) setFeedback(EMPTY_MSG, true);
    else if (locked) setFeedback(LOCK_MSG, true);
    else if (feedbackEl.textContent === LOCK_MSG || feedbackEl.textContent === EMPTY_MSG) setFeedback("");
  }
}

function setMode(m) {
  closeSheet();
  if (m === mode) return;
  if (running) stop();
  mode = m;
  try { localStorage.setItem(MODE_KEY, mode); } catch (e) {}
  if (mode === "words") markNudgeSeen();               // they found Words mode, so no hint needed
  if (mode !== "words" && activeScript === MINE) setTab(lastScript); // "Your words" is Words-mode only
  sessionCorrect = sessionTotal = sessionWords = sessionMs = 0;
  setFeedback("");
  renderScore();
  updateModeUI();
  updateTable();
}
modeEl.querySelectorAll("button").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));

/* ---------- picking the next item (weighted towards weak kana) ---------- */
function weightedPick(options, weights) {
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) {
    r -= weights[i];
    if (r <= 0) return options[i];
  }
  return options[options.length - 1];
}

function pool() { return ALL_KANA.filter(k => selected.has(k.row)); }

function pickNext() {
  if (mode === "numbers") return nextNumber();
  if (isTopicMode()) { const it = topicSched().next(); it.isTopic = true; it.ch = it.kj; return it; }
  const p = pool();
  const options = p.length > 1 ? p.filter(k => !current || k.ch !== current.ch) : p;
  return weightedPick(options, options.map(k => weight(k.ch)));
}

// Common words that contain your weak kana come up most: frequency weight x weakness.
function pickNextWord() {
  const p = eligibleWords();
  const cd = Math.min(COOLDOWN, p.length - 1);
  const banned = new Set(cd > 0 ? recent.slice(-cd) : []);
  let options = p.filter(x => !banned.has(x.w));
  if (!options.length) options = p;
  const weights = options.map(x => {
    const ws = x.kana.map(e => weight(e.ch));
    const mean = ws.reduce((a, b) => a + b, 0) / ws.length;
    return (0.5 + 1 / (1 + x.rank / 60)) * (mean + Math.max(...ws));
  });
  const picked = weightedPick(options, weights);
  recent.push(picked.w);
  if (recent.length > COOLDOWN) recent.shift();
  return picked;
}

/* ---------- practice loop ---------- */
function wpm() { return sessionMs > 0 ? Math.round(sessionWords / (sessionMs / 60000)) : 0; }
function accuracy() { return sessionTotal ? Math.round(100 * sessionCorrect / sessionTotal) : 0; }

function renderScore() {
  if (mode === "words") {
    scoreEl.textContent = sessionWords
      ? sessionWords + (sessionWords === 1 ? " word" : " words") + " · " + wpm() + " wpm · " + accuracy() + "%"
      : "0 words";
  } else if (mode === "numbers" && running) {
    scoreEl.textContent = sessionCorrect + " / " + sessionTotal + " · round " + numRound + " · " + numLeft() + " to go";
    roundFill.style.width = (numRoundSize ? 100 * (numRoundSize - numLeft()) / numRoundSize : 0) + "%";
  } else if (isTopicMode() && running) {
    scoreEl.textContent = sessionCorrect + " / " + sessionTotal + " · longest streak " + bestStreak;
  } else {
    scoreEl.textContent = sessionCorrect + " / " + sessionTotal;
  }
}

function setFeedback(text, info) {
  feedbackEl.textContent = text;
  feedbackEl.classList.toggle("info", !!info);
}

// Clears the meaning-check and star UI (used when moving to the next word and on stop).
function resetWordExtras() {
  checking = false;
  checkAnswered = false;
  choicesEl.hidden = true;
  choicesEl.innerHTML = "";
  starEl.hidden = true;
  if (running) {
    answerEl.disabled = false;
    answerEl.placeholder = "romaji";
  }
}

function updateStarUI() {
  if (!current || !current.isWord) return;
  const on = isStarred(current.w);
  starEl.classList.toggle("on", on);
  starEl.textContent = on ? "★" : "☆";
  starEl.title = on ? "Saved – click to unsave" : "Save this word";
  starEl.setAttribute("aria-label", starEl.title);
}
starEl.addEventListener("click", () => {
  if (!current || !current.isWord) return;
  toggleStar(current.w);
  updateStarUI();
  if (activeScript === MINE) renderMine();
  clearTimeout(holdTimer);   // they are interacting, so don't whisk the word away
  updateTable();
});

/* ----- meaning check: retrieval practice every 8-10 words ----- */
function shuffled(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startMeaningCheck() {
  checking = true;
  checkAnswered = false;
  // wrong options: meanings of other words you can read (fall back to any word)
  const other = x => x.supported && x.m !== current.m;
  let wrongs = [...new Set(shuffled(eligibleWords().filter(other)).map(x => x.m))];
  if (wrongs.length < 2) wrongs = [...new Set(shuffled(WORDS.filter(other)).map(x => x.m))];
  checkOptions = shuffled([current.m, ...wrongs.slice(0, 2)]);
  choicesEl.innerHTML = "";
  checkOptions.forEach((text, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = (i + 1) + ". " + text;
    b.addEventListener("click", () => chooseOption(i));
    choicesEl.appendChild(b);
  });
  choicesEl.hidden = false;
  setFeedback("What does it mean?", true);
  answerEl.disabled = true;
  answerEl.placeholder = "Pick 1, 2 or 3";
  answerEl.blur();
}

function chooseOption(i) {
  if (!checking || checkAnswered || paused) return;
  checkAnswered = true;
  const ok = checkOptions[i] === current.m;
  recordMeaningCheck(current.w, ok);
  choicesEl.querySelectorAll("button").forEach((b, j) => {
    b.disabled = true;
    if (checkOptions[j] === current.m) b.classList.add("correct");
    else if (j === i) b.classList.add("wrong");
  });
  setFeedback((ok ? "Correct – " : "It means ") + meaningLine() + "  ·  press Enter for the next word", ok);
  answerEl.placeholder = "Press Enter";
  if (activeScript === MINE) renderMine();
  updateTable();
}

function showNext() {
  clearTimeout(okTimer);
  okHold = false;
  clearTimeout(holdTimer);
  holding = false;
  resetWordExtras();
  if (mode === "words") {
    current = pickNextWord();
    current.isWord = true;
    current.ch = current.w;
    wstate = { n: 0, last: performance.now(), ms: [], revealed: false };
    renderWord();
  } else {
    current = pickNext();
    kanaEl.classList.remove("word");
    kanaEl.classList.toggle("topic", !!current.isTopic);
    if (current.isTopic) kanaEl.innerHTML = JP.renderPrompt(current.prompt);
    else kanaEl.textContent = current.ch;
  }
  answerEl.value = "";
  answerEl.classList.remove("wrong", "right", "ok");
  hideTip(true);
  setFeedback(current.isNumber ? current.kj : "", current.isNumber);
  missedThis = false;
  lockUntil = 0;
  shownAt = performance.now();
  if (wstate) wstate.last = shownAt;
  if (mode === "numbers" || isTopicMode()) renderScore();
}

function advance() {
  showNext();
  answerEl.focus();
}

/* ----- word display: plain text, one fixed size for every word ----- */
function renderWord() {
  kanaEl.classList.add("word");
  kanaEl.textContent = current.w;
}

// "猫 · cat": the usual kanji spelling (if any) and the meaning, shown after the word is answered
function meaningLine() {
  return (current.k ? current.k + "  ·  " : "") + current.m;
}

// How far through the word is `val`? done = kana fully typed. If `val` can't be the start of any
// accepted spelling, the kana at index `done` is the one that went wrong. Tries every accepted
// spelling of each kana (si/shi, n/nn, ...), backtracking where they differ.
function parseWord(item, val) {
  let reach = 0, valid = false;
  (function walk(i, pos) {
    if (i > reach) reach = i;
    if (pos === val.length) { valid = true; return; }
    if (i >= item.alts.length) return;
    for (const a of item.alts[i]) {
      if (val.startsWith(a, pos)) walk(i + 1, pos + a.length);
      else if (a.startsWith(val.slice(pos))) valid = true;   // still typing kana i
    }
  })(0, 0);
  return { done: reach, valid };
}

function wordProgress(val) {
  const p = parseWord(current, val);
  const total = current.kana.length;
  while (wstate.n < Math.min(p.done, total)) {
    const now = performance.now();
    wstate.ms[wstate.n] = now - wstate.last;
    wstate.last = now;
    wstate.n++;
  }
}

// Record at most one result per kana shown: the first wrong answer or reveal counts as the miss.
function markMiss() {
  if (missedThis) return;
  missedThis = true;
  if (current.isNumber) { recordNumResult(current.n, false); requeueNumber(current.n); }
  else if (current.isTopic) { topicSched().record(current, false); topicSched().requeue(current); streak = 0; }
  else recordResult(current.ch, false, performance.now() - shownAt);
  sessionTotal++;
  renderScore();
  updateTable();
}

// The answer appears as a speech bubble above the kana. After a wrong answer it stays
// (pinned) until the next kana; when revealed by hovering it hides again on mouse-leave.
let tipPinned = false;
function showTip(pin) {
  tipEl.textContent = current.romaji;
  tipEl.classList.add("show");
  if (pin) tipPinned = true;
}
function hideTip(force) {
  if (force) tipPinned = false;
  if (!tipPinned) tipEl.classList.remove("show");
}
function showAnswer() { showTip(true); }

function acceptKana() {
  if (current.isNumber) {
    if (!missedThis) { recordNumResult(current.n, true); sessionTotal++; sessionCorrect++; }
    noteNumSeen(current.n);
  } else if (current.isTopic) {
    if (!missedThis) { topicSched().record(current, true); sessionTotal++; sessionCorrect++; streak++; bestStreak = Math.max(bestStreak, streak); }
    topicSched().noteSeen(current);
  } else if (!missedThis) {
    recordResult(current.ch, true, performance.now() - shownAt);
    sessionTotal++;
    sessionCorrect++;
  }
  renderScore();
  updateTable();
  if (current.isNumber || current.isTopic) { confirmThenNext(); return; }   // counting: show green for a moment, then move on
  showNext();
  answerEl.classList.add("right");
}

// Counting modes: a correct answer turns the box green and stays for a split second, then the next question
// appears by itself. Enter skips the wait.
function confirmThenNext() {
  okHold = true;
  okValue = answerEl.value;
  hideTip(true);
  answerEl.classList.remove("wrong");
  answerEl.classList.add("ok");
  setFeedback(current.isTopic ? current.kj + " \u00b7 " + current.kana : current.kj, true);
  clearTimeout(okTimer);
  okTimer = setTimeout(finishConfirm, OK_HOLD_MS);
}
function finishConfirm() {
  clearTimeout(okTimer);
  if (!okHold) return;
  okHold = false;
  if (running) { showNext(); answerEl.focus(); }
}

// Words are not judged while you type. A correct answer turns the box green and ends the turn;
// Enter with an empty or wrong answer gives up and shows the answer. Either way the word stays on
// screen with its meaning until Enter is pressed again.
function acceptWord() {
  const now = performance.now();
  const total = current.kana.length;
  while (wstate.n < total) {            // make sure every kana is marked complete
    wstate.ms[wstate.n] = now - wstate.last;
    wstate.last = now;
    wstate.n++;
  }
  const ok = !missedThis;               // false if the answer was peeked at by hovering
  if (ok) { sessionTotal++; sessionCorrect++; }
  // Every kana in the word gets a correct, unless the answer was revealed first (no credit then).
  if (!wstate.revealed) current.kana.forEach((e, i) => recordResult(e.ch, true, wstate.ms[i]));
  const took = now - shownAt;
  recordWord(current.w, ok, took);
  sessionWords++;
  sessionMs += took;
  renderScore();
  updateTable();
  answerEl.classList.remove("wrong");
  answerEl.classList.add("ok");         // green outline
  holdValue = answerEl.value;
  hideTip(true);
  starEl.hidden = false;
  updateStarUI();
  if (activeScript === MINE) renderMine();
  // Every 8-10 words, ask for the meaning instead of showing it (needs enough words for options).
  // The kanji spelling is held back too, since it could give the meaning away.
  sinceCheck++;
  answerEl.placeholder = "Press Enter";
  if (sinceCheck >= nextCheck && WORDS.filter(x => x.supported).length >= 3) {
    sinceCheck = 0;
    nextCheck = rollNextCheck();
    startMeaningCheck();
    return;
  }
  setFeedback(meaningLine() + "  ·  press Enter for the next word", true);
  holding = true;
}

// Enter with nothing typed, or a wrong/unfinished answer: the learner doesn't know it, so show the
// answer and meaning. Kana typed correctly before the point of failure get credit, the kana where it
// went wrong gets a miss, and the rest are left alone. An empty answer changes no kana stats.
function giveUpWord() {
  if (!running || paused || checking || holding || !current || !current.isWord) return;
  const val = answerEl.value.trim().toLowerCase();
  const now = performance.now();
  const total = current.kana.length;
  if (val) wordProgress(val);
  if (!missedThis) { missedThis = true; sessionTotal++; }
  if (val && !wstate.revealed) {
    const failed = Math.min(parseWord(current, val).done, total - 1);
    current.kana.forEach((e, i) => {
      if (i < failed) recordResult(e.ch, true, wstate.ms[i]);
      else if (i === failed) recordResult(e.ch, false, now - wstate.last);
    });
  }
  const took = now - shownAt;
  recordWord(current.w, false, took);
  sessionMs += took;
  renderScore();
  updateTable();
  holdValue = answerEl.value;
  answerEl.classList.remove("ok", "wrong");
  void answerEl.offsetWidth;
  answerEl.classList.add("wrong");      // red outline
  showTip(true);                        // the answer, in the bubble above the word
  answerEl.placeholder = "Press Enter";
  starEl.hidden = false;
  updateStarUI();
  if (activeScript === MINE) renderMine();
  setFeedback(meaningLine() + "  ·  press Enter for the next word", true);
  holding = true;
}

function accept() { current.isWord ? acceptWord() : acceptKana(); }

function flashWrong() {
  // restart the red/shake animation, then briefly ignore keystrokes so fast typists don't overshoot
  answerEl.classList.remove("wrong");
  void answerEl.offsetWidth;
  answerEl.classList.add("wrong");
  lockedValue = answerEl.value;
  lockUntil = performance.now() + LOCK_MS;
  setTimeout(() => { if (running && answerEl.classList.contains("wrong")) answerEl.select(); }, LOCK_MS);
}

// Single kana are judged as you type: the first wrong letter marks it wrong and shows the answer.
function rejectKana(val) {
  markMiss();
  showAnswer();
  // Tell the learner what they actually typed, if it is a real kana (helps with look-alikes).
  const other = current.isNumber ? null : ALL_KANA.find(k => k.answers.includes(val));
  setFeedback("✕ " + (other ? "“" + val + "” is " + other.ch + ". " : "") + (current.note ? current.note + " · " : "") + "Type " + current.romaji + " to continue");
  flashWrong();
}

// Counting modes are forgiving while you type. Only a complete answer that is wrong (you typed another
// real reading, like "ichi" for 4) turns red straight away; anything else that is not (yet) right just
// waits. Enter judges whatever is in the box.
function isCountingItem(item) { return !!(item && (item.isNumber || item.isTopic)); }
function completeReadings(item) { return item.isNumber ? numVocab() : topic().vocab(); }
function typedValue() {
  return isCountingItem(current) ? JP.normalizeInput(answerEl.value) : answerEl.value.trim().toLowerCase();
}

function classify(val) {
  if (current.answers.includes(val)) return "right";
  if (current.answers.some(a => a.startsWith(val))) return "partial";
  return "wrong";
}

answerEl.addEventListener("input", e => {
  if (!running || paused || checking || e.isComposing) return;
  if (okHold) { answerEl.value = okValue; return; }   // counting: green confirmation in progress
  if (holding) {            // the finished word stays until Enter; the box can't be edited meanwhile
    answerEl.value = holdValue;
    return;
  }
  // A Japanese keyboard/IME turns letters into kana; answers are typed as romaji letters.
  if (/[^\x00-\x7f]/.test(answerEl.value)) {
    answerEl.value = answerEl.value.replace(/[^\x00-\x7f]/g, "");
    setFeedback("Switch your keyboard to English input and type romaji letters", true);
  }
  if (performance.now() < lockUntil) { answerEl.value = lockedValue; return; }
  const val = typedValue();
  if (!val) { answerEl.classList.remove("wrong"); return; }
  const result = classify(val);
  if (isCountingItem(current)) {
    if (result === "right") accept();
    else if (result === "wrong" && completeReadings(current).has(val)) rejectKana(val);
    else answerEl.classList.remove("wrong");   // still typing, or not a real answer yet: no red
    return;
  }
  if (current.isWord) {
    // Words: never judged while typing. Only an exactly correct answer does anything (green, turn over).
    wordProgress(val);
    if (result === "right") accept();
    return;
  }
  if (result === "right") accept();
  else if (result === "wrong") rejectKana(val);
  else answerEl.classList.remove("wrong"); // still typing something that could be right
});
answerEl.addEventListener("keydown", e => {
  if (e.key !== "Enter") return;
  if (okHold) { e.preventDefault(); finishConfirm(); return; }       // counting: skip the green pause
  if (running && !paused && isCountingItem(current)) {                 // counting: Enter judges what is typed
    const v = typedValue();
    if (v && classify(v) !== "right" && !answerEl.classList.contains("wrong") && performance.now() >= lockUntil) rejectKana(v);
    return;
  }
  if (holding) advance();                                              // read the answer, then next word
  else if (running && mode === "words") giveUpWord();                  // empty or wrong answer: show it
});
// Meaning check keys: 1-3 pick an option, Enter moves on after answering
document.addEventListener("keydown", e => {
  if (!running || paused || !checking) return;
  if (!checkAnswered && ["1", "2", "3"].includes(e.key) && checkOptions[+e.key - 1] !== undefined) {
    e.preventDefault();
    chooseOption(+e.key - 1);
  } else if (checkAnswered && e.key === "Enter") {
    e.preventDefault();
    advance();
  }
});

/* hover (or tap) the kana to reveal the answer; counts as a miss */
function reveal(pin) {
  if (!running || !current || paused || holding || checking) return;
  if (!missedThis) {
    if (current.isWord) {
      missedThis = true;
      wstate.revealed = true;
      sessionTotal++;
      renderScore();
    } else {
      markMiss();
    }
    setFeedback(current.isWord ? "Answer revealed – counts as a miss. Type it, or press Enter to skip"
                               : "Answer revealed – counts as a miss. Type it to continue", true);
  }
  showTip(pin);
}
kanaEl.addEventListener("mouseenter", () => {
  if (running && !paused) hoverTimer = setTimeout(() => reveal(false), HOVER_REVEAL_MS);
});
kanaEl.addEventListener("mouseleave", () => { clearTimeout(hoverTimer); hideTip(false); });
// Text in the kana/word can be selected with the mouse (to copy it). A click that finishes a selection
// must not count as a tap-to-reveal, and must not steal focus back to the answer box.
function hasTextSelection() {
  const s = window.getSelection();
  return !!s && !s.isCollapsed && s.toString().length > 0 && document.activeElement !== answerEl;
}
kanaEl.addEventListener("click", () => { if (!hasTextSelection()) reveal(true); }); // touch devices have no hover: tap keeps it shown
// Pressing the mouse on the word (to select it) cancels a pending hover-peek.
kanaEl.addEventListener("mousedown", () => clearTimeout(hoverTimer));

/* ---------- start / stop ---------- */
function start() {
  if (mode === "words" && eligibleWords().length < MIN_WORDS) return;
  running = true;
  paused = false;
  practiceEl.classList.remove("paused");
  sessionCorrect = sessionTotal = sessionWords = sessionMs = 0;
  recent = [];
  resetNumberSession();
  if (isTopicMode()) topicSched().resetSession();
  streak = bestStreak = 0;
  sinceCheck = 0;
  nextCheck = rollNextCheck();
  renderScore();
  toggleBtn.textContent = "Stop";
  roundBar.hidden = mode !== "numbers";
  toggleBtn.classList.add("stop");
  toggleBtn.disabled = false;
  kanaEl.classList.remove("idle");
  answerEl.disabled = false;
  answerEl.placeholder = "romaji";
  current = null;
  showNext();
  answerEl.focus();
}

function stop() {
  clearTimeout(okTimer);
  okHold = false;
  running = false;
  paused = false;
  holding = false;
  clearTimeout(holdTimer);
  resetWordExtras();
  practiceEl.classList.remove("paused");
  clearTimeout(hoverTimer);
  toggleBtn.textContent = "Start";
  toggleBtn.classList.remove("stop");
  hideTip(true);
  answerEl.value = "";
  answerEl.classList.remove("wrong", "right", "ok");
  answerEl.disabled = true;
  answerEl.placeholder = "Press Start";
  if (mode === "words" && sessionWords > 0) {
    setFeedback("Session: " + sessionWords + (sessionWords === 1 ? " word" : " words") + " · " + wpm() + " wpm · " + accuracy() + "% first try", true);
  } else if ((mode === "kana" || mode === "numbers" || isTopicMode()) && sessionTotal > 0) {
    setFeedback("Session: " + sessionCorrect + " / " + sessionTotal + " correct first try (" + accuracy() + "%)" + (isTopicMode() && bestStreak > 1 ? " · best streak " + bestStreak : ""), true);
  } else {
    setFeedback("");
  }
  current = null;
  wstate = null;
  updateModeUI();   // idle glyph, Start button state, and the "unlock words" message if needed
}

toggleBtn.addEventListener("click", () => running ? stop() : start());
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && running) stop();
  else if (e.key === "Enter" && e.target === document.body) { if (paused) resume(); else if (!running) start(); }
});

/* ---------- pause when the learner leaves the practice panel ---------- */
// The kana and input blur out and a resume prompt appears. Paused time is not counted
// towards the answer time, and hover-reveal is disabled so the answer can't be peeked at.
function pause() {
  if (!running || paused) return;
  paused = true;
  pauseStart = performance.now();
  clearTimeout(hoverTimer);
  clearTimeout(holdTimer);
  practiceEl.classList.add("paused");
  answerEl.blur();
}
function resume() {
  if (!paused) return;
  paused = false;
  const away = performance.now() - pauseStart;
  shownAt += away;
  if (wstate) wstate.last += away;
  practiceEl.classList.remove("paused");
  if (!checking) answerEl.focus();
}
document.addEventListener("mousedown", e => { if (running && !paused && !practiceEl.contains(e.target)) pause(); });
window.addEventListener("blur", pause);
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
practiceEl.addEventListener("click", e => {
  if (paused) resume();
  else if (running && e.target !== toggleBtn && !hasTextSelection()) answerEl.focus(); // keep typing after clicking the kana
});

resetBtn.addEventListener("click", () => {
  closeSheet();
  const name = MODE_INFO[mode].name;
  if (!confirm("Reset your " + name + " progress?")) return;
  if (mode === "numbers") resetNumberStats();
  else if (isTopicMode()) topicSched().reset();
  else if (mode === "words") { wordStats = {}; saveWords(); }
  else { stats = {}; saveStats(); }
  sessionCorrect = sessionTotal = sessionWords = sessionMs = 0;
  renderScore();
  updateTable();
  if (running) showNext();
});

/* ---------- phone: the mode list opens as a bottom sheet ---------- */
function setSheet(open) {
  document.body.classList.toggle("sheet-open", open);
  overlayEl.hidden = !open;
  modeBtn.setAttribute("aria-expanded", open);
}
function closeSheet() { setSheet(false); }
modeBtn.addEventListener("click", () => setSheet(!document.body.classList.contains("sheet-open")));
overlayEl.addEventListener("click", closeSheet);
document.addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("sheet-open")) closeSheet(); });

buildTable();
updateTable();
updateModeUI();
renderScore();
updateNudge();
