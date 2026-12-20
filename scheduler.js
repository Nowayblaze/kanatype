// Shared practice scheduler for topic modes (Time, Money, ...). Numbers mode still has its own copy in
// numbers.js; moving it onto this is a later, separate change.
//
// A topic hands the scheduler a *source*: { pool: [items], gens: [() => item] }.
//   pool  a fixed list of items (every one appears once per round when the list is short)
//   gens  makers of random items, for topics with too many possibilities to list (any minute, any price)
// An item is { key, atoms: [string], ... }. Progress is kept per atom, not per item, so "4:37" and "9:37"
// both train the reading of 37 minutes, and 3,400 円 and 8,400 円 both train 400.
//
// Stats shape matches Numbers mode: { atom: { box, seen, miss } }, box 0 = weak ... 4 = solid.

(function (root) {
  "use strict";

  const SHORT_POOL = 40;     // up to this many items (and no generators): every item once per round
  const ROUND_SIZE = 20;     // otherwise a round is this many items, each the weakest of a few random candidates
  const CANDIDATES = 3;

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function makeScheduler(options) {
    const storage = options.storage !== undefined ? options.storage : (typeof localStorage !== "undefined" ? localStorage : null);
    const key = options.storageKey;
    let stats = {};
    try { const raw = storage && storage.getItem(key); if (raw) stats = JSON.parse(raw) || {}; } catch (e) {}
    const save = () => { try { storage && storage.setItem(key, JSON.stringify(stats)); } catch (e) {} };

    let deck = [], round = 0, roundSize = 0, last = null;
    // Endless mode (options.endless): no rounds. Each question is the weakest of a few random candidates, nothing
    // repeats within the last few questions, and a miss comes back 3 to 5 questions later.
    const endless = !!options.endless;
    let served = 0, pending = [], recent = [];
    const RECENT = 6;
    function drawEndless() {
      const { pool, gens } = options.source();
      const fixed = [...new Map(pool.map(i => [i.key, i])).values()];
      const cooldown = Math.min(RECENT, Math.max(0, fixed.length - 1));
      const skip = new Set(recent.slice(-cooldown));
      let best = null, bestScore = Infinity;
      for (let c = 0; c < CANDIDATES + 1; c++) {
        const useGen = gens.length && (!fixed.length || Math.random() < 0.5);
        const it = useGen ? gens[Math.floor(Math.random() * gens.length)]() : fixed[Math.floor(Math.random() * fixed.length)];
        if (!it || skip.has(it.key)) continue;
        const sc = score(it) + Math.random() * 0.5;     // weakest first, with a little shuffle
        if (sc < bestScore) { best = it; bestScore = sc; }
      }
      return best || fixed.find(i => !skip.has(i.key)) || fixed[0] || (gens.length && gens[0]());
    }

    const stat = atom => stats[atom] || { box: 0, seen: 0, miss: 0 };
    const isFresh = item => item.atoms.some(a => !stat(a).seen);
    // lowest box across the item's atoms; unseen atoms count as -1 so new material is preferred
    const score = item => Math.min(...item.atoms.map(a => (stat(a).seen ? stat(a).box : -1)));

    function build() {
      const { pool, gens } = options.source();
      const fixed = [...new Map(pool.map(i => [i.key, i])).values()];
      let d;
      if (!gens.length && fixed.length <= SHORT_POOL) {
        // like Numbers: never-seen first, everything once, weak items get a second copy later in the round
        const fresh = shuffle(fixed.filter(isFresh));
        const rest = shuffle(fixed.filter(i => !isFresh(i)));
        d = fresh.concat(rest);
        roundSize = d.length;
        shuffle(rest.filter(i => score(i) <= 1)).forEach(i => {
          const from = Math.min(d.length, d.indexOf(i) + 6);
          d.splice(from + Math.floor(Math.random() * (d.length - from + 1)), 0, i);
        });
      } else {
        d = [];
        const seenKeys = new Set();
        let guard = 0;
        while (d.length < ROUND_SIZE && guard++ < ROUND_SIZE * 20) {
          const cands = [];
          for (let c = 0; c < CANDIDATES; c++) {
            const useGen = gens.length && (!fixed.length || Math.random() < 0.5);
            cands.push(useGen ? gens[Math.floor(Math.random() * gens.length)]() : fixed[Math.floor(Math.random() * fixed.length)]);
          }
          const best = cands.sort((a, b) => score(a) - score(b))[0];
          if (!best || seenKeys.has(best.key)) continue;
          seenKeys.add(best.key);
          d.push(best);
        }
        roundSize = d.length;
      }
      deck = d;
      round++;
    }

    return {
      next() {
        if (endless) {
          served++;
          const d = pending.findIndex(p => p.due <= served);
          const item = d >= 0 ? pending.splice(d, 1)[0].item : drawEndless();
          recent.push(item.key);
          if (recent.length > 30) recent.shift();
          last = item;
          return item;
        }
        if (!deck.length) build();
        if (deck.length > 1 && last && deck[0].key === last.key) {
          const k = deck.findIndex(x => x.key !== last.key);
          if (k > 0) [deck[0], deck[k]] = [deck[k], deck[0]];
        }
        const item = deck.shift();
        last = item;
        return item;
      },
      // call once per item shown; ok = answered without peeking
      record(item, ok) {
        item.atoms.forEach(a => {
          const s = stat(a);
          if (ok) s.box = Math.min(4, s.box + 1); else { s.box = 0; s.miss++; }
          stats[a] = s;
        });
        save();
      },
      noteSeen(item) {
        item.atoms.forEach(a => { const s = stat(a); s.seen++; stats[a] = s; });
        save();
      },
      requeue(item) {
        if (endless) { if (!pending.some(p => p.item.key === item.key)) pending.push({ item, due: served + 3 + Math.floor(Math.random() * 3) }); return; }
        deck.splice(Math.min(deck.length, 3 + Math.floor(Math.random() * 3)), 0, item);
      },
      resetSession() { deck = []; round = 0; last = null; served = 0; pending = []; recent = []; },
      reset() { stats = {}; save(); deck = []; round = 0; last = null; served = 0; pending = []; recent = []; },
      left() { return Math.min(deck.length, roundSize); },
      roundSize() { return roundSize; },
      round() { return round; },
      stat,
      score,
      // same colour classes as the kana table
      cls(atom) {
        const s = stats[atom];
        if (!s || (!s.seen && !s.miss)) return "";
        return s.box <= 0 ? " s-low" : s.box <= 2 ? " s-mid" : " s-high";
      },
    };
  }

  root.JP = Object.assign(root.JP || {}, { makeScheduler, shuffle });
})(typeof globalThis !== "undefined" ? globalThis : window);
