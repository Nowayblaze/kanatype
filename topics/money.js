// Topic: money, amounts in yen. Needs reading.js (JP).
// The big-number rules (さんびゃく ろっぴゃく はっぴゃく さんぜん はっせん いちまん ...) come from the shared reader.
// What is specific to money: the 円 ending (4円 is よえん) and the items shown (price tags, coins, notes, piles).
// See docs/TOPICS.md.

(function (JP) {
  "use strict";

  const YEN_ONES = { 4: ["よ"], 7: ["しち", "なな"], 9: ["きゅう"] };
  const COINS = [1, 5, 10, 50, 100, 500];
  const NOTES = [1000, 2000, 5000, 10000];

  const rand = n => Math.floor(Math.random() * n);
  const randInt = (a, b) => a + rand(b - a + 1);
  const pick = list => list[rand(list.length)];

  function yenKana(amount) { return JP.number.kana(amount, { ones: YEN_ONES }).map(k => k + "えん"); }

  // one short reminder for each sound change that is in the amount
  function noteFor(amount) {
    const out = [];
    const h = Math.floor(amount / 100) % 10, th = Math.floor(amount / 1000) % 10;
    if (amount % 10 === 4) out.push("4円 is よえん, not よんえん");
    if (h === 3) out.push("300 is さんびゃく");
    else if (h === 6) out.push("600 is ろっぴゃく");
    else if (h === 8) out.push("800 is はっぴゃく");
    if (th === 3) out.push("3000 is さんぜん");
    else if (th === 8) out.push("8000 is はっせん");
    if (amount >= 10000 && Math.floor(amount / 10000) % 10000 === 1) out.push("10,000 needs the いち: いちまん");
    return out.slice(0, 2).join(" · ");
  }

  // atoms = (place, digit) pairs, so every 3 in the hundreds place trains the same thing
  function atomsFor(amount) {
    const s = String(amount), out = [];
    for (let i = 0; i < s.length; i++) if (s[i] !== "0") out.push("p" + (s.length - 1 - i) + ":" + s[i]);
    return out;
  }

  function makeItem(amount, prompt) {
    const kanas = yenKana(amount);
    const answers = JP.prune(kanas.flatMap(k => JP.kanaToRomaji(k)));
    return {
      topic: "money",
      key: "money:" + prompt.kind + ":" + (prompt.parts ? prompt.parts.map(p => p.value + "x" + p.count).join("+") : amount),
      amount,
      prompt,
      answers,
      romaji: answers[0],
      kana: kanas[0],
      kj: JP.number.kanji(amount) + "円",
      note: noteFor(amount),
      atoms: atomsFor(amount),
    };
  }

  const tag = amount => makeItem(amount, { kind: "tag", amount, text: JP.withCommas(amount) + "円" });
  const single = v => makeItem(v, { kind: v >= 1000 ? "note" : "coin", value: v, text: JP.withCommas(v) + "円" });

  // a random price with some round-number bias, the way real prices look
  function price(lo, hi) {
    const step = pick([10, 10, 100]);
    const a = Math.ceil(lo / step), b = Math.floor(hi / step);
    return randInt(a, b) * step;
  }
  function bigAmount() {      // 1万 .. 9億9千万-ish
    return randInt(1, 999) * Math.pow(10, randInt(2, 6));
  }
  function pile() {
    const kinds = JP.shuffle(COINS.slice()).slice(0, randInt(2, 4)).sort((a, b) => b - a);
    const parts = kinds.map(value => ({ value, count: randInt(1, value === 500 || value === 100 ? 4 : 5) }));
    if (Math.random() < 0.3) parts.unshift({ value: pick(NOTES.slice(0, 3)), count: 1 });
    const total = parts.reduce((s, p) => s + p.value * p.count, 0);
    return makeItem(total, { kind: "pile", parts, total });
  }

  const range = (a, b, step) => { const r = []; for (let i = a; i <= b; i += step || 1) r.push(i); return r; };

  const LEVELS = [
    { id: "coins", label: "Coins and notes", desc: "1円 to 10,000円: the amounts you actually hold",
      build: () => ({ pool: COINS.concat(NOTES).map(single), gens: [] }) },
    { id: "small", label: "Under 100円", desc: "1円 to 99円, including よえん", build: () => ({ pool: range(1, 99).map(tag), gens: [] }) },
    { id: "hundreds", label: "Hundreds", desc: "100円 to 990円: ひゃく, さんびゃく, ろっぴゃく, はっぴゃく", build: () => ({ pool: range(100, 990, 10).map(tag), gens: [] }) },
    { id: "thousands", label: "Thousands", desc: "1,000円 to 9,990円: せん, さんぜん, はっせん", build: () => ({ pool: [], gens: [() => tag(price(1000, 9990))] }) },
    { id: "tenthousands", label: "Ten thousands", desc: "1万円 to 99万円: the first 万", build: () => ({ pool: [], gens: [() => tag(price(10000, 999900))] }) },
    { id: "big", label: "Big money", desc: "Up to hundreds of millions: 万 and 億", build: () => ({ pool: [], gens: [() => tag(bigAmount())] }) },
    { id: "pile", label: "Add the coins", desc: "A handful of coins and notes: work out the total, then read it", build: () => ({ pool: [], gens: [pile] }) },
  ];

  let vocabCache = null;
  // Complete readings of the amounts that can come up, plus the plain-but-wrong ones (さんひゃく, よんえん, まんえん ...),
  // so the app can tell "typed another real or classic-mistake reading" (red) from "still typing" (waits).
  function vocab() {
    if (vocabCache) return vocabCache;
    const set = new Set();
    const addKana = k => JP.kanaToRomaji(k).forEach(r => set.add(r));
    const amounts = [];
    for (let a = 1; a <= 999; a++) amounts.push(a);
    for (let a = 1000; a <= 9990; a += 10) amounts.push(a);
    for (let a = 10000; a <= 990000; a += 1000) amounts.push(a);
    const naive = k => k.replace(/ろっぴゃく/g, "ろくひゃく").replace(/はっぴゃく/g, "はちひゃく").replace(/さんびゃく/g, "さんひゃく")
      .replace(/はっせん/g, "はちせん").replace(/さんぜん/g, "さんせん").replace(/^ひゃく/, "いちひゃく").replace(/^せん/, "いちせん");
    for (const a of amounts) {
      yenKana(a).forEach(addKana);
      JP.number.kana(a).forEach(k => { addKana(k + "えん"); addKana(naive(k) + "えん"); });
    }
    for (const k of ["まんえん", "ひゃくまんえん"]) addKana(k);
    return (vocabCache = set);
  }

  JP.topics.money = {
    id: "money",
    name: "Money",
    glyph: "円",
    defaultLevel: "coins",
    example: "sen, gohyaku\u2026",
    vocab,
    desc: "Read prices and amounts of yen. Type them in romaji.",
    formats: [],
    levels: LEVELS.map(l => ({ id: l.id, label: l.label, desc: l.desc, formats: null })),
    source(sel) {
      const pool = [], gens = [];
      LEVELS.filter(l => sel.levels.includes(l.id)).forEach(l => {
        const s = l.build();
        pool.push(...s.pool);
        gens.push(...s.gens);
      });
      return { pool, gens };
    },
    makeItem: tag, yenKana,
  };
})(globalThis.JP);
