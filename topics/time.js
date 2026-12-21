// Topic: telling the time. Needs reading.js (JP).
// The reading rules live here, not in the shared number reader:
//   時  4時 よじ, 7時 しちじ (ななじ too), 9時 くじ, 0時 れいじ, 10-24時 as numbers (14時 じゅうよじ)
//   分  ぷん after 1 3 4 6 8 and 10 (いっぷん さんぷん よんぷん ろっぷん はっぷん じゅっぷん), ふん after 2 5 7 9
//   半  はん for :30, 午前 / 午後 prefixes (hours 0-11), 24-hour readings with no prefix
// See docs/TOPICS.md for the full list of what is accepted and why.

(function (JP) {
  "use strict";

  const D = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
  const HOUR_ONES = { 4: ["よ"], 7: ["しち", "なな"], 9: ["く"] };
  const MIN_ONES = {
    1: ["いっぷん"], 2: ["にふん"], 3: ["さんぷん"], 4: ["よんぷん"], 5: ["ごふん"],
    6: ["ろっぷん"], 7: ["ななふん", "しちふん"], 8: ["はっぷん", "はちふん"], 9: ["きゅうふん"],
  };

  function hourKana(h) {
    if (h === 0) return ["れいじ", "ぜろじ"];
    return JP.number.kana(h, { ones: HOUR_ONES }).map(k => k + "じ");
  }

  // 1-59 minutes
  function minuteKana(m) {
    const t = Math.floor(m / 10), o = m % 10;
    if (o === 0) return t === 1 ? ["じゅっぷん", "じっぷん"] : [D[t] + "じゅっぷん", D[t] + "じっぷん"];
    const prefix = t === 0 ? "" : t === 1 ? "じゅう" : D[t] + "じゅう";
    return MIN_ONES[o].map(x => prefix + x);
  }

  // spec: { h, m, pm }  h is the number read aloud (1-12 on a plain clock, 0-11 with 午前/午後, 0-23 in 24-hour);
  // pm is undefined (no prefix), false (午前) or true (午後)
  function kanaFor(spec) {
    const { h, m, pm } = spec;
    const prefix = pm === undefined ? "" : pm ? "ごご" : "ごぜん";
    let hours = hourKana(h);
    if (pm !== undefined && h === 0) hours = hours.concat(hourKana(12));   // 午後12時 / 午前12時 are used too
    let mins = [""];
    if (m === 30) mins = ["はん"].concat(minuteKana(30));
    else if (m > 0) mins = minuteKana(m);
    const out = [];
    for (const hh of hours) for (const mm of mins) out.push(prefix + hh + mm);
    return out;
  }

  function kanjiFor(spec) {
    const { h, m, pm } = spec;
    const p = pm === undefined ? "" : pm ? "午後" : "午前";
    return p + h + "時" + (m === 30 ? "30分 / " + p + h + "時半" : m ? m + "分" : "");
  }

  function noteFor(spec, minutesOnly) {
    const { h, m } = spec;
    const out = [];
    const d = h % 10;
    if (minutesOnly) { /* a bare "19分" has no hour to explain */ }
    else if (h === 0) out.push("0時 is れいじ");
    else if (d === 4) out.push("4時 is よじ, not よんじ");
    else if (d === 7) out.push("7時 is しちじ (ななじ is also fine)");
    else if (d === 9) out.push("9時 is くじ, not きゅうじ");
    if (m) {
      const o = m % 10;
      out.push([1, 3, 4, 6, 8].includes(o) || o === 0
        ? "分 is ぷん after 1, 3, 4, 6, 8 and 10 (" + (m % 10 === 0 ? "じゅっぷん" : MIN_ONES[o][0]) + ")"
        : "分 is ふん after 2, 5, 7 and 9");
    }
    return out.join(" · ");
  }

  function makeItem(spec, format) {
    // a "minute" prompt shows just "19分", so it asks for just the minute (じゅうきゅうふん), with no hour in front
    const minutesOnly = format === "minute";
    const kanas = minutesOnly ? minuteKana(spec.m) : kanaFor(spec);
    const answers = JP.prune(kanas.flatMap(k => JP.kanaToRomaji(k)));
    const pmKey = spec.pm === undefined ? "" : spec.pm ? "p" : "a";
    const atoms = [(spec.pm === undefined ? "h:" : "hp:") + spec.h];
    if (spec.m) atoms.push("m:" + spec.m);
    let prompt;
    const mm = String(spec.m).padStart(2, "0");
    if (format === "analog") prompt = { kind: "analog", hour: spec.h % 12, minute: spec.m, period: spec.pm === undefined ? null : spec.pm ? "午後" : "午前" };
    else if (format === "digital") prompt = { kind: "digital", text: spec.h + ":" + mm, period: spec.pm === undefined ? null : spec.pm ? "午後" : "午前" };
    else if (format === "hour") prompt = { kind: "text", text: spec.h + "時" };
    else prompt = { kind: "text", text: spec.m + "分" };
    return {
      topic: "time",
      key: "time:" + format + ":" + pmKey + spec.h + ":" + spec.m,
      prompt,
      answers,
      romaji: answers[0],
      kana: kanas[0],
      kj: minutesOnly ? spec.m + "分" : kanjiFor(spec),
      note: noteFor(spec, minutesOnly),
      atoms: format === "hour" ? [atoms[0]] : format === "minute" ? ["m:" + spec.m] : atoms,
    };
  }

  const range = (a, b, step) => { const r = []; for (let i = a; i <= b; i += step || 1) r.push(i); return r; };
  const rand = n => Math.floor(Math.random() * n);
  const pick = list => list[rand(list.length)];

  // Each level builds a { pool, gens } source for the scheduler. fmts = chosen formats ("analog", "digital").
  const BOTH = ["analog", "digital"];
  function clockPool(hours, minutes, fmts, pm) {
    const out = [];
    hours.forEach(h => minutes.forEach(m => fmts.forEach(f => out.push(makeItem({ h, m, pm }, f)))));
    return out;
  }
  const LEVELS = [
    { id: "hours", label: "Hours", desc: "1時 to 12時, including the odd ones: よじ, しちじ, くじ", formats: null,
      build: () => ({ pool: range(1, 12).map(h => makeItem({ h, m: 0 }, "hour")), gens: [] }) },
    { id: "minutes", label: "Minutes", desc: "1分 to 59分: the ふん and ぷん sound changes", formats: null,
      build: () => ({ pool: range(1, 59).map(m => makeItem({ h: 0, m }, "minute")), gens: [] }) },
    { id: "onhour", label: "On the hour", desc: "3:00, 4:00 ...", formats: BOTH,
      build: f => ({ pool: clockPool(range(1, 12), [0], f), gens: [] }) },
    { id: "half", label: "Half past", desc: "3:30 is さんじはん", formats: BOTH,
      build: f => ({ pool: clockPool(range(1, 12), [30], f), gens: [] }) },
    { id: "five", label: "Five-minute steps", desc: "3:05, 3:10, 3:15 ...", formats: BOTH,
      build: f => ({ pool: clockPool(range(1, 12), range(5, 55, 5), f), gens: [] }) },
    { id: "any", label: "Any minute", desc: "7:43, 11:08 ...", formats: BOTH,
      build: f => ({ pool: [], gens: f.map(fmt => () => makeItem({ h: 1 + rand(12), m: rand(60) }, fmt)) }) },
    { id: "ampm", label: "午前 / 午後", desc: "ごぜん and ごご before the time, hours 0 to 11", formats: BOTH,
      build: f => ({ pool: [], gens: f.map(fmt => () => makeItem({ h: rand(12), m: pick([0, 0, 30, rand(60)]), pm: Math.random() < 0.5 }, fmt)) }) },
    { id: "h24", label: "24-hour", desc: "15:20 is じゅうごじにじゅっぷん (digital only)", formats: ["digital"],
      build: () => ({ pool: [], gens: [() => makeItem({ h: rand(24), m: pick([0, 0, 30, rand(60)]) }, "digital")] }) },
  ];

  let vocabCache = null;
  JP.topics.time = {
    id: "time",
    name: "Time",
    glyph: "時",
    defaultLevel: "onhour",
    example: "sanji, gofun\u2026",
    desc: "Read the time in Japanese. Type it in romaji.",
    formats: [{ id: "analog", label: "Clock face" }, { id: "digital", label: "Digital" }],
    levels: LEVELS.map(l => ({ id: l.id, label: l.label, desc: l.desc, formats: l.formats })),
    // sel = { levels: ["onhour", ...], formats: ["analog", "digital"] } -> { pool, gens } for the scheduler
    source(sel) {
      const pool = [], gens = [];
      LEVELS.filter(l => sel.levels.includes(l.id)).forEach(l => {
        const f = l.formats ? l.formats.filter(x => sel.formats.includes(x)) : [];
        const usable = l.formats ? (f.length ? f : l.formats) : [];
        const src = l.build(usable);
        pool.push(...src.pool);
        gens.push(...src.gens);
      });
      return { pool, gens };
    },
    // every complete reading the Time topic can ask for: lets the app tell "typed another real reading" (red)
    // from "still typing" (waits). Built once, on first use.
    vocab() {
      if (vocabCache) return vocabCache;
      const set = new Set();
      const add = spec => kanaFor(spec).forEach(k => JP.kanaToRomaji(k).forEach(r => set.add(r)));
      for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) { add({ h, m }); if (h < 12) { add({ h, m, pm: false }); add({ h, m, pm: true }); } }
      for (let m = 1; m < 60; m++) minuteKana(m).forEach(k => JP.kanaToRomaji(k).forEach(r => set.add(r)));
      // plausible but wrong readings built the plain way (よんじ, きゅうじ, さんふん, ろくふん ...): the traps this mode teaches
      const addKana = k => JP.kanaToRomaji(k).forEach(r => set.add(r));
      for (let h = 0; h <= 24; h++) JP.number.kana(h).forEach(k => addKana(k + "じ"));
      for (let m = 1; m < 60; m++) JP.number.kana(m).forEach(k => { addKana(k + "ふん"); addKana(k + "ぷん"); });
      for (let h = 1; h <= 12; h++) JP.number.kana(h).forEach(hk => { for (let m = 1; m < 60; m++) JP.number.kana(m).forEach(mk => { addKana(hk + "じ" + mk + "ふん"); addKana(hk + "じ" + mk + "ぷん"); }); });
      return (vocabCache = set);
    },
    // exposed for tests and for the UI's reveal line
    kanaFor, makeItem, hourKana, minuteKana,
  };
})(globalThis.JP);
