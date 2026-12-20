// Numbers mode: counting 0-999, typed as romaji.
// Range picker data and the round scheduler (every selected number appears
// once per round; missed numbers come back sooner).

const NUM_STATS_KEY = "kanatype.numbers";
const NUM_SEL_KEY = "kanatype.numranges";

// Readings come from the shared reader in reading.js (also used by the Time and Money topics).
// Accepted spellings, canonical first. Short forms like "ju" are not accepted: they are a prefix of
// the long form, and answers are judged as you type, so "ju" would be taken before "juu" was typed.
function numReadings(n) { return JP.number.romaji(n); }
function numKanji(n) { return JP.number.kanji(n); }

const NUM_RANGES = [[0, 10]];
for (let s = 11; s <= 91; s += 10) NUM_RANGES.push([s, s + 9]);
// Hundreds come after, so saved selections (stored as positions in this list) keep their meaning.
// A third entry is a step: [100, 900, 100] is just the whole hundreds, where the sound changes live.
NUM_RANGES.push([100, 900, 100]);
for (let s = 101; s <= 901; s += 100) NUM_RANGES.push([s, s + 98]);

/* ---------- persistence ---------- */
function loadNumJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return fallback;
}
let numStats = loadNumJSON(NUM_STATS_KEY, {});
let numSel = new Set((loadNumJSON(NUM_SEL_KEY, [0]) || []).filter(i => NUM_RANGES[i]));
if (!numSel.size) numSel.add(0);

function saveNumStats() { try { localStorage.setItem(NUM_STATS_KEY, JSON.stringify(numStats)); } catch (e) {} }
function saveNumSel() { try { localStorage.setItem(NUM_SEL_KEY, JSON.stringify([...numSel])); } catch (e) {} }
function resetNumberStats() { numStats = {}; saveNumStats(); numDeck = []; numRound = 0; }

// box: 0 = missed/weak, 1-2 = learning, 3-4 = solid
function getNumStat(n) { return numStats[n] || { box: 0, seen: 0, miss: 0 }; }
function recordNumResult(n, ok) {
  const s = getNumStat(n);
  if (ok) s.box = Math.min(4, s.box + 1);
  else { s.box = 0; s.miss++; }
  numStats[n] = s;
  saveNumStats();
}
function noteNumSeen(n) {
  const s = getNumStat(n);
  s.seen++;
  numStats[n] = s;
  saveNumStats();
}
// same colour classes as the kana table
function numClass(n) {
  const s = numStats[n];
  if (!s || (!s.seen && !s.miss)) return "";
  return s.box <= 0 ? " s-low" : s.box <= 2 ? " s-mid" : " s-high";
}

/* ---------- scheduler ---------- */
let numDeck = [], numRound = 0, numRoundSize = 0, numLast = null;

function numRangeLabel(r) { return r[2] ? "100s" : r[0] + "\u2013" + r[1]; }
function numPool() {
  const p = new Set();
  [...numSel].sort((a, b) => a - b).forEach(i => { for (let n = NUM_RANGES[i][0]; n <= NUM_RANGES[i][1]; n += NUM_RANGES[i][2] || 1) p.add(n); });
  return [...p].sort((a, b) => a - b);
}
function numShuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Each round is a shuffled deck holding EVERY selected number once, so none can be missed by bad luck.
// Never-seen numbers come first. Weak numbers (missed lately, low box) get an extra copy later in the round.
function buildNumDeck() {
  const p = numPool();
  const fresh = numShuffle(p.filter(n => !getNumStat(n).seen));
  const rest = numShuffle(p.filter(n => getNumStat(n).seen));
  const d = fresh.concat(rest);
  numRoundSize = d.length;
  numShuffle(p.filter(n => getNumStat(n).seen && getNumStat(n).box <= 1)).forEach(n => {
    const from = Math.min(d.length, d.indexOf(n) + 6);
    d.splice(from + Math.floor(Math.random() * (d.length - from + 1)), 0, n);
  });
  numDeck = d;
  numRound++;
}
// A miss brings the number back a few cards later.
function requeueNumber(n) {
  numDeck.splice(Math.min(numDeck.length, 3 + Math.floor(Math.random() * 3)), 0, n);
}
function resetNumberSession() { numDeck = []; numRound = 0; numLast = null; }

function nextNumber() {
  if (!numDeck.length) buildNumDeck();
  if (numDeck[0] === numLast && numDeck.length > 1) {
    const k = numDeck.findIndex(x => x !== numLast);
    if (k > 0) [numDeck[0], numDeck[k]] = [numDeck[k], numDeck[0]];
  }
  const n = numDeck.shift();
  numLast = n;
  const r = numReadings(n);
  return { n, isNumber: true, ch: String(n), answers: r, romaji: r[0], kj: numKanji(n) };
}
function numLeft() { return Math.min(numDeck.length, numRoundSize); }

// Every complete reading of 0-999: used to tell "typed a real but wrong answer" (red at once) from "still typing".
let numVocabSet = null;
function numVocab() {
  if (!numVocabSet) { numVocabSet = new Set(); for (let n = 0; n <= 999; n++) numReadings(n).forEach(r => numVocabSet.add(r)); }
  return numVocabSet;
}
