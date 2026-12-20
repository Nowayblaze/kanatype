// Shared reading engine: turns numbers into Japanese readings, and kana into the romaji people type.
// Everything is attached to one global, JP, so the topic files (time, money, ...) can reuse it.
// No DOM and no storage in here, so it also runs in node (see tests/).
//
//   JP.number.kana(n, opts)    every accepted reading of n as hiragana, canonical first
//   JP.number.romaji(n, opts)  the same, as the romaji to type
//   JP.number.kanji(n)         "三千二百円" style numerals (no unit)
//   JP.kanaToRomaji(kana)      all accepted spellings of one hiragana string
//   JP.normalizeInput(text)    typed text -> the spelling the answer lists use (si -> shi, etc.)
//   JP.prune(list)             drops answers that an earlier, shorter answer would shadow
//
// Reading rules and which alternates are accepted are written up in docs/TOPICS.md.

(function (root) {
  "use strict";

  /* ---------- kana -> romaji ---------- */
  // Hepburn, with the spelling a learner would type. Only hiragana: readings are generated in hiragana.
  const BASE = {
    あ: "a", い: "i", う: "u", え: "e", お: "o",
    か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
    さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
    た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
    な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
    は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
    ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
    や: "ya", ゆ: "yu", よ: "yo",
    ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
    わ: "wa", を: "wo", ん: "n",
    が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
    ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
    だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
    ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
    ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  };
  const SMALL = { ゃ: "ya", ゅ: "yu", ょ: "yo" };
  // i-row consonant + small ya/yu/yo. "shi"+"ya" is "sha", not "shiya", so these are looked up whole.
  const COMBO = {
    き: "ky", し: "sh", ち: "ch", に: "ny", ひ: "hy", み: "my", り: "ry", ぎ: "gy", じ: "j", び: "by", ぴ: "py",
  };

  // Splits hiragana into syllables: [{ k: "じゅ", r: "ju" }, { k: "っ" }, { k: "ん" }, ...]
  function syllables(kana) {
    const out = [];
    const chars = [...kana];
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i], nx = chars[i + 1];
      if (c === "っ") { out.push({ k: c, sokuon: true }); continue; }
      if (c === "ん") { out.push({ k: c, n: true, r: "n" }); continue; }
      if (nx && SMALL[nx] && COMBO[c]) {
        const v = SMALL[nx];
        out.push({ k: c + nx, r: COMBO[c] + v.slice(1) });
        i++;
        continue;
      }
      if (!BASE[c]) throw new Error("kanaToRomaji: unsupported character " + c);
      out.push({ k: c, r: BASE[c] });
    }
    return out;
  }

  const VOWEL_START = /^[aiueoy]/;

  // All accepted spellings of a hiragana string. Canonical (what is shown) first.
  // ん before a vowel or y can be typed "n" (after the apostrophe is dropped from "san'en") or "nn".
  function kanaToRomaji(kana) {
    const syl = syllables(kana);
    let outs = [""];
    for (let i = 0; i < syl.length; i++) {
      const s = syl[i];
      let opts;
      if (s.sokuon) {
        const nx = syl[i + 1];
        if (!nx || !nx.r) throw new Error("kanaToRomaji: っ must be followed by a syllable: " + kana);
        // っ doubles the next consonant (っぷ -> "ppu"); before "ch" Hepburn writes "tch" and many type "cch"
        syl[i + 1] = Object.assign({}, nx, nx.r.startsWith("ch") ? { r: "t" + nx.r, alt: "c" + nx.r } : { r: nx.r[0] + nx.r });
        continue;
      }
      if (s.n) {
        const nx = syl[i + 1];
        opts = nx && nx.r && VOWEL_START.test(nx.r) ? ["n", "nn"] : ["n"];
      } else {
        opts = s.alt ? [s.r, s.alt] : [s.r];
      }
      const next = [];
      for (const o of outs) for (const p of opts) next.push(o + p);
      outs = next;
    }
    return outs;
  }

  /* ---------- typed input -> canonical spelling ---------- */
  // Accepts the other spellings people type (Nihon-shiki / Kunrei: si, ti, tu, hu, zi, zya...) and the
  // apostrophe / space / hyphen in "san'en". Applies cleanly to half-typed text too: "t" stays "t", and
  // once the "i" arrives "ti" becomes "chi", so the answer is judged as the user types.
  function normalizeInput(text) {
    let s = String(text).toLowerCase().replace(/[\s'\u2019\-]/g, "");
    s = s.replace(/([sc]?)hu/g, (m, p) => (p ? m : "fu"));
    s = s
      .replace(/sy([auo])/g, "sh$1")
      .replace(/ty([auo])/g, "ch$1")
      .replace(/[zj]y([auo])/g, "j$1")
      .replace(/si/g, "shi")
      .replace(/ti/g, "chi")
      .replace(/tu/g, "tsu")
      .replace(/zi/g, "ji")
      .replace(/m(?=[bmp])/g, "n");   // sampun -> sanpun
    return s;
  }

  // A shorter accepted answer ends the turn as soon as it is typed, so a longer answer that starts with it
  // could never be reached. Drop those, and duplicates, keeping order.
  function prune(list) {
    const uniq = [...new Set(list)];
    return uniq.filter(a => !uniq.some(b => b !== a && a.startsWith(b)));
  }

  /* ---------- numbers ---------- */
  const D = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
  const KJ = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  const MAX_COMBOS = 48;          // the longest numbers have several alternates per digit; keep the lists bounded

  // How the digits 4, 7 and 9 may be read when they are the last digit of the number. Counting plain numbers
  // allows し / く; units like 円 and 時 pick their own set (4円 よえん, 4時 よじ, 9時 くじ).
  const ONES_PLAIN = { 4: ["よん", "し"], 7: ["なな", "しち"], 9: ["きゅう", "く"] };
  const ONES_BEFORE_UNIT = { 4: ["よん"], 7: ["なな", "しち"], 9: ["きゅう"] };  // 4万, 7万, 9万 ...

  // product of alternatives, in order (first alternatives first), capped
  function combine(parts) {
    let outs = [""];
    for (const alts of parts) {
      const next = [];
      for (const o of outs) for (const a of alts) { next.push(o + a); if (next.length >= MAX_COMBOS * 4) break; }
      outs = next;
    }
    return outs.slice(0, MAX_COMBOS);
  }

  // one block of up to four digits (1-9999), without its 万/億/兆 unit
  function group(g, ones, atEnd) {
    const th = Math.floor(g / 1000), h = Math.floor(g / 100) % 10, t = Math.floor(g / 10) % 10, o = g % 10;
    const parts = [];
    if (th) {
      parts.push(
        th === 1 ? ["せん", "いっせん"] :
        th === 3 ? ["さんぜん"] :
        th === 8 ? ["はっせん"] :
        (th === 4 || th === 7 || th === 9 ? ONES_BEFORE_UNIT[th] : [D[th]]).map(x => x + "せん"));
    }
    if (h) {
      parts.push(
        h === 1 ? ["ひゃく"] :
        h === 3 ? ["さんびゃく"] :
        h === 6 ? ["ろっぴゃく"] :
        h === 8 ? ["はっぴゃく"] :
        (h === 4 || h === 7 || h === 9 ? ONES_BEFORE_UNIT[h] : [D[h]]).map(x => x + "ひゃく"));
    }
    if (t) {
      if (t === 1) parts.push(["じゅう"]);
      else {
        const base = t === 4 ? ["よん", "し"] : t === 7 ? ["なな", "しち"] : t === 9 ? ["きゅう"] : [D[t]];
        parts.push(base.map(x => x + "じゅう"));
      }
    }
    if (o) parts.push(atEnd ? (ones[o] || [D[o]]) : (ONES_BEFORE_UNIT[o] || [D[o]]));
    return combine(parts);
  }

  const BIG_UNITS = [["", 0], ["まん", 1], ["おく", 2], ["ちょう", 3]];
  const BIG_KJ = ["", "万", "億", "兆"];
  const MAX_N = 1e16 - 1;

  // Every accepted reading of the integer n as hiragana (canonical first).
  //   opts.ones  readings for a final digit 4, 7, 9, e.g. { 4: ["よ"], 7: ["しち", "なな"], 9: ["く"] }
  function numberKana(n, opts) {
    if (!Number.isInteger(n) || n < 0 || n > MAX_N) throw new RangeError("number out of range: " + n);
    const ones = Object.assign({}, ONES_PLAIN, (opts && opts.ones) || {});
    if (n === 0) return ["ぜろ", "れい"];
    const groups = [];
    for (let v = n, i = 0; v > 0; v = Math.floor(v / 10000), i++) groups.push(v % 10000);
    const parts = [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (!g) continue;
      const atEnd = i === 0;
      if (atEnd) { parts.push(group(g, ones, true)); continue; }
      let alts = g === 1 ? ["いち"] : group(g, ones, false);
      if (i === 3) {   // 兆: いっちょう, はっちょう, じゅっちょう / じっちょう
        const sokuon = [];
        for (const a of alts) {
          if (a.endsWith("いち")) sokuon.push(a.slice(0, -2) + "いっ");
          else if (a.endsWith("はち")) sokuon.push(a.slice(0, -2) + "はっ");
          else if (a.endsWith("じゅう")) { sokuon.push(a.slice(0, -3) + "じゅっ"); sokuon.push(a.slice(0, -3) + "じっ"); }
          else sokuon.push(a);
        }
        alts = sokuon;
      }
      parts.push(alts.map(a => a + BIG_UNITS[i][0]));
    }
    return combine(parts);
  }

  function numberRomaji(n, opts) {
    const out = [];
    for (const k of numberKana(n, opts)) out.push(...kanaToRomaji(k));
    return [...new Set(out)];
  }

  // 一万三千二百, 百, 千 (a lone 1 is written before 万/億/兆 but not before 千/百/十)
  function numberKanji(n) {
    if (n === 0) return "零";
    const groups = [];
    for (let v = n, i = 0; v > 0; v = Math.floor(v / 10000), i++) groups.push(v % 10000);
    let out = "";
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (!g) continue;
      const th = Math.floor(g / 1000), h = Math.floor(g / 100) % 10, t = Math.floor(g / 10) % 10, o = g % 10;
      let s = "";
      if (th) s += (th > 1 ? KJ[th] : "") + "千";
      if (h) s += (h > 1 ? KJ[h] : "") + "百";
      if (t) s += (t > 1 ? KJ[t] : "") + "十";
      s += KJ[o];
      if (i > 0 && g === 1) s = "一";
      out += s + BIG_KJ[i];
    }
    return out;
  }

  /* ---------- comma grouping for display ---------- */
  function withCommas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  root.JP = Object.assign(root.JP || {}, {
    kanaToRomaji,
    normalizeInput,
    prune,
    withCommas,
    number: { kana: numberKana, romaji: numberRomaji, kanji: numberKanji, MAX: MAX_N },
    topics: (root.JP && root.JP.topics) || {},
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
