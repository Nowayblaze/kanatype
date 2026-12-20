// Topic: counters (つ, 人, 本, 枚, 匹), numbers 1-10. Needs reading.js (JP).
// Each counter is a table of kana readings per number; everything else (items, levels, vocab) is shared code.
//   つ  own words: ひとつ ふたつ みっつ ... とお (no sound-change pattern)
//   人  ひとり, ふたり, then にん: よにん (not よんにん), しちにん / ななにん
//   本  ほん / ぼん / ぽん: いっぽん にほん さんぼん よんほん ごほん ろっぽん ななほん はっぽん きゅうほん じゅっぽん
//   枚  まい, never changes
//   匹  ひき / びき / ぴき, same pattern as 本
// See docs/TOPICS.md for what is accepted and why.

(function (JP) {
  "use strict";

  const D = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう", "じゅう"];
  // 本 and 匹 take ぽん/ぴき after 1, 6, 8, 10 (いっ ろっ はっ じゅっ), ぼん/びき after 3, and ほん/ひき after the rest.
  // tbl = { h, b, p } endings. 8 also accepts はち + ほん/ひき; 10 also じっ.
  const HON = { h: "ほん", b: "ぼん", p: "ぽん" }, HIKI = { h: "ひき", b: "びき", p: "ぴき" };
  function soundChange(n, tbl) {
    if (n === 1) return ["いっ" + tbl.p];
    if (n === 6) return ["ろっ" + tbl.p];
    if (n === 8) return ["はっ" + tbl.p, "はち" + tbl.h];
    if (n === 10) return ["じゅっ" + tbl.p, "じっ" + tbl.p];
    return [D[n] + (n === 3 ? tbl.b : tbl.h)];
  }

  const TSU = ["", "ひとつ", "ふたつ", "みっつ", "よっつ", "いつつ", "むっつ", "ななつ", "やっつ", "ここのつ", "とお"];

  const COUNTERS = {
    tsu: { id: "tsu", mark: "つ", label: "General (つ)", desc: "tsu", things: [["🍎", "apples"], ["🍪", "cookies"], ["🎁", "presents"]],
      kana: n => [TSU[n]] },
    nin: { id: "nin", mark: "人", label: "People (人)", desc: "ri · nin", things: [["🧑", "people"], ["🧒", "children"], ["👩‍🍳", "cooks"]],
      kana: n => n === 1 ? ["ひとり"] : n === 2 ? ["ふたり"] : n === 4 ? ["よにん"] : n === 7 ? ["ななにん", "しちにん"] : [D[n] + "にん"] },
    hon: { id: "hon", mark: "本", label: "Long things (本)", desc: "on", things: [["✏️", "pencils"], ["🍌", "bananas"], ["🍾", "bottles"]],
      kana: n => soundChange(n, HON) },
    mai: { id: "mai", mark: "枚", label: "Flat things (枚)", desc: "mai", things: [["📄", "sheets of paper"], ["🎫", "tickets"], ["✉️", "envelopes"]],
      kana: n => n === 7 ? ["ななまい", "しちまい"] : [D[n] + "まい"] },
    hiki: { id: "hiki", mark: "匹", label: "Small animals (匹)", desc: "ki", things: [["🐟", "fish"], ["🐱", "cats"], ["🐶", "dogs"]],
      kana: n => soundChange(n, HIKI) },
  };
  const ORDER = ["tsu", "nin", "hon", "mai", "hiki"];

  function noteFor(c, n, kanas) {
    const k = kanas[0];
    if (c.id === "tsu") return n === 10 ? "10 is とお (no つ)" : n === 1 ? "つ counting: ひとつ, ふたつ, みっつ … not いちつ" : "つ has its own words: " + n + "つ is " + k + ", not " + D[n] + "つ";
    if (c.id === "nin") {
      if (n === 1) return "1人 is ひとり, not いちにん";
      if (n === 2) return "2人 is ふたり, not ににん";
      if (n === 4) return "4人 is よにん, not よんにん";
      if (n === 7) return "7人 is しちにん or ななにん";
      return "人 after a number is にん (" + k + ")";
    }
    if (c.id === "mai") return n === 4 ? "枚 never changes: 4枚 is よんまい" : "枚 never changes: まい (" + k + ")";
    const kind = c.id === "hon" ? "本" : "匹";
    const e = k.slice(-2) === "ぽん" || k.slice(-2) === "ぴき" ? (c.id === "hon" ? "ぽん" : "ぴき") : k.slice(-2);
    return kind + ": " + n + " → " + e + " (" + k + ")";
  }

  function makeItem(counterId, n, format) {
    const c = COUNTERS[counterId];
    const kanas = c.kana(n);
    const answers = JP.prune(kanas.flatMap(k => JP.kanaToRomaji(k)));
    const thing = c.things[(n + c.mark.charCodeAt(0)) % c.things.length];
    const prompt = format === "picture"
      ? { kind: "counter", text: n + c.mark, pics: thing[0].repeat(n), caption: thing[1] }
      : { kind: "counter", text: n + c.mark };
    return {
      topic: "counters",
      key: "counters:" + format + ":" + counterId + ":" + n,
      prompt,
      answers,
      romaji: answers[0],
      kana: kanas[0],
      kj: n + c.mark,
      note: noteFor(c, n, kanas),
      atoms: [counterId + ":" + n],
    };
  }

  const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };

  // a level is one counter; both formats are always available
  function build(counterId, fmts) {
    const pool = [];
    range(1, 10).forEach(n => fmts.forEach(f => pool.push(makeItem(counterId, n, f))));
    return { pool, gens: [] };
  }

  let vocabCache = null;
  // Every complete reading someone might type: the right ones for every counter, plus the plain-but-wrong ones
  // (さんほん, よんにん, いちつ, ひとにん ...), so the app can mark those red at once while half-typed text waits.
  function vocab() {
    if (vocabCache) return vocabCache;
    const set = new Set();
    const addKana = k => JP.kanaToRomaji(k).forEach(r => set.add(r));
    for (const id of ORDER) for (let n = 1; n <= 10; n++) COUNTERS[id].kana(n).forEach(addKana);
    for (let n = 1; n <= 10; n++) {
      const nums = [D[n]].concat(n === 4 ? ["よ", "し"] : n === 7 ? ["しち"] : n === 9 ? ["く"] : [], n === 1 ? ["ひと"] : n === 2 ? ["ふた"] : []);
      for (const d of nums) {
        for (const end of ["つ", "にん", "り", "まい", "ほん", "ぼん", "ぽん", "ひき", "びき", "ぴき"]) addKana(d + end);
        if (n === 1 || n === 6 || n === 8 || n === 10) { const s = { 1: "いっ", 6: "ろっ", 8: "はっ", 10: "じゅっ" }[n]; addKana(s + "ぽん"); addKana(s + "ぴき"); }
      }
    }
    return (vocabCache = set);
  }

  JP.topics.counters = {
    id: "counters",
    name: "Counters",
    glyph: "本",
    defaultLevel: "tsu",
    example: "hitotsu, sanbon\u2026",
    vocab,
    desc: "Count things in Japanese: つ, 人, 本, 枚 and 匹. Type the reading in romaji.",
    formats: [{ id: "text", label: "Number + counter" }, { id: "picture", label: "With picture" }],
    levels: ORDER.map(id => ({ id, label: COUNTERS[id].label, desc: COUNTERS[id].desc, formats: null })),
    source(sel) {
      const f = (sel.formats || []).filter(x => x === "text" || x === "picture");
      const fmts = f.length ? f : ["text"];
      const pool = [], gens = [];
      ORDER.filter(id => sel.levels.includes(id)).forEach(id => { const s = build(id, fmts); pool.push(...s.pool); gens.push(...s.gens); });
      return { pool, gens };
    },
    makeItem, COUNTERS,
  };
})(globalThis.JP);
