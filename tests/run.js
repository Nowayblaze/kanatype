const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), cp = require("child_process");
const { loadApp, memoryStorage, root } = require("./load");

loadApp();
const romaji = n => JP.number.romaji(n);
const first = n => JP.number.romaji(n)[0];

test("assets in index.html carry current ?v= versions (cache-busting)", () => {
  cp.execFileSync("node", [path.join(root, "scripts/stamp.js"), "--check"], { stdio: "pipe" });
});

test("shared reader: Numbers mode 0-100 gives exactly the readings the original implementation did", () => {
  // tests/numbers-0-100.json was generated from numbers.js as of PR #2, before the reader was shared
  const expected = JSON.parse(fs.readFileSync(path.join(__dirname, "numbers-0-100.json"), "utf8"));
  for (let n = 0; n <= 100; n++) {
    assert.deepEqual(numReadings(n), expected[n].r, "readings " + n);
    assert.equal(numKanji(n), expected[n].k, "kanji " + n);
  }
});

test("number readings: sound changes", () => {
  const cases = {
    300: "sanbyaku", 600: "roppyaku", 800: "happyaku", 100: "hyaku", 400: "yonhyaku", 700: "nanahyaku",
    1000: "sen", 3000: "sanzen", 8000: "hassen", 4000: "yonsen", 10000: "ichiman", 20000: "niman",
    30000: "sanman", 100000: "juuman", 1000000: "hyakuman", 10000000: "senman", 100000000: "ichioku",
    12345: "ichimannisensanbyakuyonjuugo", 1100: "senhyaku", 1000000000000: "icchou",
  };
  for (const [n, want] of Object.entries(cases)) {
    const got = romaji(+n);
    if (n === "1000000000000") assert.ok(got.includes("itchou") && got.includes("icchou"), "1兆 " + got);
    else assert.equal(got[0], want, n);
  }
  assert.ok(romaji(1000).includes("issen"));
  assert.ok(romaji(7000).includes("shichisen"));
  assert.ok(!romaji(300).includes("sanhyaku"));
  assert.ok(!romaji(10000).includes("man"));
});

test("number kanji", () => {
  const cases = { 0: "零", 10: "十", 100: "百", 1000: "千", 10000: "一万", 11000: "一万千", 20305: "二万三百五", 100000000: "一億", 123456789: "一億二千三百四十五万六千七百八十九" };
  for (const [n, want] of Object.entries(cases)) assert.equal(JP.number.kanji(+n), want, n);
});

test("every reading is non-empty, typed text for it is accepted, and the list is bounded", () => {
  for (const n of [0, 1, 4, 7, 9, 10, 99, 100, 777, 4747, 7777, 9999, 77777, 4444444, 99999999, 1e12, 7e13 + 4747]) {
    const r = romaji(n);
    assert.ok(r.length >= 1 && r.length <= 400, n + " has " + r.length);
    assert.ok(r.every(x => /^[a-z]+$/.test(x)), n + " " + r.slice(0, 3));
  }
  assert.throws(() => JP.number.kana(-1));
  assert.throws(() => JP.number.kana(1e16));
});

test("input normalisation", () => {
  const n = JP.normalizeInput;
  assert.equal(n("Sampun"), "sanpun");
  assert.equal(n("si ti tu hu zi"), "shichitsufuji");
  assert.equal(n("zyuu jyuu"), "juuju" + "u");
  assert.equal(n("san'en"), "sanen");
  assert.equal(n("shu chu"), "shuchu");
  assert.equal(n("s"), "s"); assert.equal(n("t"), "t");
  assert.equal(n("ichiji"), "ichiji");
});

test("kana to romaji", () => {
  const k = JP.kanaToRomaji;
  assert.deepEqual(k("じゅっぷん"), ["juppun"]);
  assert.deepEqual(k("きゅうじゅう"), ["kyuujuu"]);
  assert.deepEqual(k("さんえん"), ["sanen", "sannen"]);
  assert.deepEqual(k("さんぷん"), ["sanpun"]);
  assert.deepEqual(k("ろっぴゃく"), ["roppyaku"]);
});

test("prune drops answers shadowed by a shorter one", () => {
  assert.deepEqual(JP.prune(["sanji", "sanjichoudo", "x", "x"]), ["sanji", "x"]);
});

/* ---------- time ---------- */
const T = JP.topics.time;
const timeAnswers = (h, m, pm) => T.makeItem({ h, m, pm }, "digital").answers;
const hasA = (list, a) => assert.ok(list.includes(a), a + " not in " + list.join(","));
const lacksA = (list, a) => assert.ok(!list.includes(a), a + " should not be accepted");

test("time: hours", () => {
  hasA(timeAnswers(4, 0), "yoji"); lacksA(timeAnswers(4, 0), "yonji");
  hasA(timeAnswers(7, 0), "shichiji"); hasA(timeAnswers(7, 0), "nanaji");
  hasA(timeAnswers(9, 0), "kuji"); lacksA(timeAnswers(9, 0), "kyuuji");
  assert.equal(timeAnswers(1, 0)[0], "ichiji");
  assert.equal(timeAnswers(12, 0)[0], "juunij".concat("i"));
  assert.equal(timeAnswers(0, 0, undefined)[0], "reiji");
  hasA(timeAnswers(14, 0), "juuyoji"); hasA(timeAnswers(19, 0), "juukuji");
});

test("time: minutes follow the fun / pun rules", () => {
  const want = { 1: "ippun", 2: "nifun", 3: "sanpun", 4: "yonpun", 5: "gofun", 6: "roppun", 7: "nanafun", 8: "happun", 9: "kyuufun",
    10: "juppun", 11: "juuippun", 12: "juunifun", 15: "juugofun", 20: "nijuppun", 24: "nijuuyonpun", 30: "sanjuppun", 46: "yonjuuroppun", 57: "gojuunanafun", 59: "gojuukyuufun" };
  for (const [m, s] of Object.entries(want)) hasA(T.minuteKana(+m).flatMap(k => JP.kanaToRomaji(k)), s);
  hasA(T.minuteKana(10).flatMap(k => JP.kanaToRomaji(k)), "jippun");
  hasA(T.minuteKana(8).flatMap(k => JP.kanaToRomaji(k)), "hachifun");
});

test("time: the Minutes level asks for the minute only, no hour", () => {
  const it = T.makeItem({ h: 0, m: 19 }, "minute");
  assert.equal(it.prompt.text, "19分");
  assert.equal(it.kj, "19分");
  hasA(it.answers, "juukyuufun");
  assert.ok(!it.answers.some(a => a.includes("ji") && a.startsWith("rei") || a.startsWith("ichiji")), "no hour in the answer");
  assert.equal(it.note, "分 is ふん after 2, 5, 7 and 9");
  for (let m = 1; m < 60; m++) {
    const x = T.makeItem({ h: 0, m }, "minute");
    assert.ok(x.answers.every(a => /(fun|pun)$/.test(a)), m + "分 should end in fun/pun: " + x.answers);
    assert.ok(!x.answers.some(a => a.startsWith("reiji") || a.startsWith("zeroji") || a.startsWith("ichiji")), m + "分 has an hour");
  }
  assert.ok(T.makeItem({ h: 0, m: 30 }, "minute").answers.every(a => !a.includes("han")), "30分 is not はん");
});

test("time: half past, am/pm, 24-hour", () => {
  hasA(timeAnswers(3, 30), "sanjihan"); hasA(timeAnswers(3, 30), "sanjisanjuppun");
  assert.equal(timeAnswers(3, 30)[0], "sanjihan");
  assert.equal(timeAnswers(3, 15, true)[0], "gogosanjijuugofun");
  assert.equal(timeAnswers(9, 5, false)[0], "gozenkujigofun");
  hasA(timeAnswers(0, 0, true), "gogoreiji"); hasA(timeAnswers(0, 0, true), "gogojuuniji");
  assert.equal(timeAnswers(15, 20)[0], "juugojinijuppun");
  assert.equal(timeAnswers(23, 59)[0], "nijuusanjigojuukyuufun");
});

test("time: no answer is a prefix of another (judged as you type)", () => {
  for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) {
    const a = timeAnswers(h, m);
    for (const x of a) for (const y of a) if (x !== y) assert.ok(!y.startsWith(x), `${h}:${m} ${x} / ${y}`);
  }
});

test("time: levels build items with prompts, answers and atoms", () => {
  const sel = { levels: T.levels.map(l => l.id), formats: ["analog", "digital"] };
  const { pool, gens } = T.source(sel);
  assert.ok(pool.length > 100 && gens.length >= 4);
  for (const it of pool.concat(gens.flatMap(g => [g(), g(), g()]))) {
    assert.ok(it.key && it.prompt.kind && it.answers.length && it.atoms.length && it.kj, JSON.stringify(it));
    assert.equal(it.romaji, it.answers[0]);
  }
  // digital-only level ignores the clock-face format
  const only = T.source({ levels: ["h24"], formats: ["analog"] });
  assert.equal(only.gens[0]().prompt.kind, "digital");
  // formats filter
  assert.ok(T.source({ levels: ["onhour"], formats: ["analog"] }).pool.every(i => i.prompt.kind === "analog"));
});

test("time: vocab contains every answer of every item (so a right answer is never called wrong)", () => {
  const v = T.vocab();
  const { pool, gens } = T.source({ levels: T.levels.map(l => l.id), formats: ["analog", "digital"] });
  for (const it of pool.concat(gens.flatMap(g => Array.from({ length: 200 }, g)))) for (const a of it.answers) assert.ok(v.has(a), a);
  assert.ok(v.has("yoji") && v.has("yonji") && !v.has("qxz"));   // yonji is a known trap: red as soon as typed (not accepted as an answer)
});

/* ---------- money ---------- */
const M = JP.topics.money;
const yen = a => M.makeItem(a).answers;

test("money: yen readings and sound changes", () => {
  const want = { 1: "ichien", 4: "yoen", 14: "juuyoen", 40: "yonjuuen", 94: "kyuujuuyoen", 100: "hyakuen", 300: "sanbyakuen", 600: "roppyakuen",
    800: "happyakuen", 1000: "senen", 3000: "sanzenen", 8000: "hassenen", 10000: "ichimanen", 35000: "sanmangosenen", 120000: "juunimanen" };
  for (const [a, s] of Object.entries(want)) hasA(yen(+a), s);
  lacksA(yen(4), "yonen"); lacksA(yen(10000), "manen"); lacksA(yen(9), "kuen");
  hasA(yen(3), "sannen"); hasA(yen(7), "shichien"); hasA(yen(7), "nanaen");
  assert.equal(yen(5000)[0], "gosenen");
});

test("money: no answer is a prefix of another", () => {
  for (const a of [1, 3, 4, 7, 10, 30, 300, 1000, 3000, 7777, 10000, 40000, 100000000, 5e8 + 4]) {
    const l = yen(a);
    for (const x of l) for (const y of l) if (x !== y) assert.ok(!y.startsWith(x), a + " " + x + " / " + y);
  }
});

test("money: levels build items", () => {
  const { pool, gens } = M.source({ levels: M.levels.map(l => l.id), formats: [] });
  assert.equal(M.source({ levels: ["coins"] }).pool.length, 10);
  assert.equal(M.source({ levels: ["small"] }).pool.length, 99);
  for (const it of pool.concat(gens.flatMap(g => Array.from({ length: 50 }, g)))) {
    assert.ok(it.amount > 0 && it.answers.length && it.atoms.length && it.prompt.kind, JSON.stringify(it));
    if (it.prompt.kind === "pile") assert.equal(it.prompt.total, it.prompt.parts.reduce((s, p) => s + p.value * p.count, 0));
  }
});

/* ---------- scheduler ---------- */
test("scheduler: short pool shows every item once per round; misses come back", () => {
  const src = () => T.source({ levels: ["onhour"], formats: ["digital"] });
  const s = JP.makeScheduler({ storageKey: "t1", source: src, storage: memoryStorage() });
  const seen = [];
  for (let i = 0; i < 12; i++) seen.push(s.next().key);
  assert.equal(new Set(seen).size, 12);
  const it = s.next();
  s.record(it, false); s.requeue(it);
  assert.equal(it.atoms.every(a => s.stat(a).box === 0), true);
  assert.ok(s.left() <= 12);
});

test("scheduler: generated levels give rounds of varied items and persist stats", () => {
  const storage = memoryStorage();
  const src = () => M.source({ levels: ["thousands"] });
  const s = JP.makeScheduler({ storageKey: "m1", source: src, storage });
  const keys = new Set();
  for (let i = 0; i < 20; i++) { const it = s.next(); keys.add(it.key); s.record(it, true); s.noteSeen(it); }
  assert.ok(keys.size >= 15);
  const s2 = JP.makeScheduler({ storageKey: "m1", source: src, storage });
  assert.ok(Object.keys(JSON.parse(storage.getItem("m1"))).length > 0);
  assert.equal(s2.cls("p3:3") === "" || typeof s2.cls("p3:3") === "string", true);
  s2.reset();
  assert.equal(storage.getItem("m1"), "{}");
});

test("money: vocab holds the classic wrong readings and every right answer shape", () => {
  const v = M.vocab();
  for (const a of ["yonen", "sanhyakuen", "rokuhyakuen", "hachihyakuen", "sansenen", "ichihyakuen", "sanzen" + "en", "senen", "yoen", "sanbyakuen"]) assert.ok(v.has(a), a);
  assert.ok(!v.has("qxz"));
  const { pool } = M.source({ levels: ["coins", "small", "hundreds"] });
  for (const it of pool) for (const a of it.answers) assert.ok(v.has(a), a);
});

test("scheduler (endless): no immediate repeats, weak items favoured, misses return soon", () => {
  const src = () => T.source({ levels: ["onhour"], formats: ["digital"] });
  const s = JP.makeScheduler({ storageKey: "e1", source: src, storage: memoryStorage(), endless: true });
  let prev = null;
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const it = s.next();
    assert.notEqual(it.key, prev, "no repeat back to back");
    prev = it.key; seen.add(it.key);
    s.noteSeen(it); s.record(it, true);
  }
  assert.ok(seen.size >= 10, "covers most of the pool, got " + seen.size);
  const miss = s.next();
  s.record(miss, false); s.requeue(miss);
  const next5 = [1, 2, 3, 4, 5].map(() => s.next().key);
  assert.ok(next5.includes(miss.key), "missed item returns within 5 questions");
});

test("scheduler (endless): small pools still work and generated levels vary", () => {
  const s = JP.makeScheduler({ storageKey: "e2", source: () => M.source({ levels: ["coins"] }), storage: memoryStorage(), endless: true });
  for (let i = 0; i < 40; i++) assert.ok(s.next().key);
  const g = JP.makeScheduler({ storageKey: "e3", source: () => M.source({ levels: ["thousands"] }), storage: memoryStorage(), endless: true });
  assert.ok(new Set(Array.from({ length: 30 }, () => g.next().key)).size >= 20);
});

test("numbers: hundreds ranges build the right pools and read correctly", () => {
  const run = code => require("vm").runInThisContext(code);   // numbers.js globals live in the shared script scope
  assert.equal(run("NUM_RANGES.length"), 20);
  assert.deepEqual(run("NUM_RANGES.slice(0, 3).map(r => r[0])"), [0, 11, 21]);   // old positions unchanged
  assert.deepEqual(run("numSel = new Set([10]); numPool()"), [100, 200, 300, 400, 500, 600, 700, 800, 900]);
  assert.equal(run("numSel = new Set([11]); numPool().length"), 99);
  assert.equal(run("numPool()[0]"), 101);
  assert.equal(run("numReadings(300)[0]"), "sanbyaku");
  assert.equal(run("numReadings(808)[0]"), "happyakuhachi");
  assert.equal(run("numKanji(999)"), "九百九十九");
  assert.ok(run('numVocab().has("roppyaku") && !numVocab().has("qxz")'));
});

/* ---------- counters ---------- */
const CT = JP.topics.counters;
const cnt = (c, n) => CT.makeItem(c, n, "text").answers;

test("counters: readings and sound changes", () => {
  hasA(cnt("tsu", 1), "hitotsu"); hasA(cnt("tsu", 3), "mittsu"); hasA(cnt("tsu", 9), "kokonotsu"); hasA(cnt("tsu", 10), "too");
  lacksA(cnt("tsu", 3), "santsu");
  hasA(cnt("nin", 1), "hitori"); hasA(cnt("nin", 2), "futari"); hasA(cnt("nin", 3), "sannin"); hasA(cnt("nin", 4), "yonin");
  hasA(cnt("nin", 7), "shichinin"); hasA(cnt("nin", 7), "nananin"); lacksA(cnt("nin", 4), "yonnin"); lacksA(cnt("nin", 1), "ichinin");
  const hon = { 1: "ippon", 2: "nihon", 3: "sanbon", 4: "yonhon", 5: "gohon", 6: "roppon", 7: "nanahon", 8: "happon", 9: "kyuuhon", 10: "juppon" };
  for (const [n, s] of Object.entries(hon)) hasA(cnt("hon", +n), s);
  hasA(cnt("hon", 10), "jippon"); lacksA(cnt("hon", 3), "sanhon"); lacksA(cnt("hon", 1), "ichihon");
  hasA(cnt("hiki", 1), "ippiki"); hasA(cnt("hiki", 3), "sanbiki"); hasA(cnt("hiki", 6), "roppiki"); hasA(cnt("hiki", 8), "happiki"); hasA(cnt("hiki", 4), "yonhiki");
  hasA(cnt("mai", 3), "sanmai"); hasA(cnt("mai", 10), "juumai");
});

test("counters: no answer is a prefix of another", () => {
  for (const c of ["tsu", "nin", "hon", "mai", "hiki"]) for (let n = 1; n <= 10; n++) {
    const l = cnt(c, n);
    for (const x of l) for (const y of l) if (x !== y) assert.ok(!y.startsWith(x), c + n + " " + x + " / " + y);
  }
});

test("counters: levels, pictures and vocab", () => {
  const all = CT.levels.map(l => l.id);
  assert.deepEqual(all, ["tsu", "nin", "hon", "mai", "hiki"]);
  assert.equal(CT.source({ levels: all, formats: ["text"] }).pool.length, 50);
  assert.equal(CT.source({ levels: ["hon"], formats: ["text", "picture"] }).pool.length, 20);
  const pic = CT.makeItem("hon", 3, "picture");
  assert.equal(pic.prompt.count, 3);
  for (const id of all) for (let n = 1; n <= 10; n++) {
    const it = CT.makeItem(id, n, "picture");
    assert.ok(JP.promptIcons.includes(it.prompt.icon), id + " has a drawn icon");
    assert.equal((JP.renderPrompt(it.prompt).match(/<svg/g) || []).length, n, id + n + ": one icon per thing");
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(JP.renderPrompt(it.prompt)), "no emoji characters");
  }
  assert.ok(pic.prompt.caption && pic.note && pic.atoms[0] === "hon:3");
  const v = CT.vocab();
  for (const it of CT.source({ levels: all, formats: ["text"] }).pool) for (const a of it.answers) assert.ok(v.has(a), a);
  for (const w of ["sanhon", "yonnin", "ichitsu", "hitonin", "ichihon", "yohon"]) assert.ok(v.has(w), w + " is a known trap");
  assert.ok(!v.has("qxz"));
});
