# Topics: how Numbers, Time and Money (and later counters) fit together

Status: Numbers, Time, Money and Counters are on screen.
Tests: `node tests/run.js` (no install) and, with Playwright, `node tests/ui.js`.

## The pieces

| File | Job |
|---|---|
| `reading.js` | Shared reader. Number -> hiragana readings -> romaji. Typed-input clean-up. No DOM. |
| `scheduler.js` | Rounds, weak items coming back sooner, progress stored per *atom*. No DOM. |
| `topics/time.js` | Time: what to show, which readings count. |
| `topics/money.js` | Money: same, for yen. |
| `topics/counters.js` | Counters: つ, 人, 本, 枚, 匹 for 1-10. |
| `prompts.js` | Draws a question's `prompt` (clock face, digital time, text, ...) as HTML. |
| `numbers.js` | Numbers mode (0-100). Uses the shared reader; has its own scheduler for now. |

A **topic** is an object on `JP.topics.<id>`:

```js
{ id, name, glyph, desc,
  formats: [{ id, label }],            // ways of showing it (clock face / digital); [] if only one
  levels:  [{ id, label, desc, formats }],
  source(sel) -> { pool: [item], gens: [() => item] } }   // sel = { levels: [ids], formats: [ids] }
```

An **item** is what the practice card needs for one question:

```js
{ topic, key,                 // key is unique per question
  prompt: { kind, ... },      // what to draw: analog | digital | text | tag | coin | note | pile
  answers: ["sanjihan", ...], // romaji that count, canonical first, already pruned
  romaji, kana, kj,           // the answer as shown after it is typed or revealed
  note,                       // a one-line reminder of the sound change, shown after a miss
  atoms: ["h:3", "m:30"] }    // what this question trains
```

`pool` is a fixed list; `gens` are item makers for things that cannot be listed (any minute, any price). The app runs
topics with `endless: true` (no rounds; see DESIGN.md). Without it the scheduler deals rounds, as Numbers does.

Progress is kept per atom: `h:4` is the reading of 4時 wherever it appears, `p2:3` is a 3 in the hundreds place.
Colours use the same `s-low / s-mid / s-high` classes as the kana table.

A topic can also provide `vocab()`: every complete reading someone might plausibly type, including the common wrong ones
(よんじ, きゅうじ). Counting modes turn red as soon as the typed text is in that set but is not a way to read the question;
text that is not in it just waits (until Enter). See "Marking answers" in DESIGN.md.

### Adding a topic (counters, dates, ...)

1. `topics/<id>.js`: write the reading rules (use `JP.number.kana(n, { ones })` for the number part), the items and levels.
2. Add the script tag to `index.html` and run `node scripts/stamp.js`.
3. Tests in `tests/run.js`: the sound changes you care about, plus the "no answer is a prefix of another" loop.
4. Add it to `TOPIC_MODES` and `MODE_INFO` in `app.js`, a button under Counting in `index.html`, and any new prompt kinds to `prompts.js`. The levels, formats, scheduler, reset and marking are shared.

## Reading rules

Answers are judged as you type, so an accepted answer that is a prefix of another accepted answer would end the turn
early. `JP.prune` removes those, and the tests check every time and money item.

Typed input goes through `JP.normalizeInput`: `si ti tu hu zi zya jyu` are read as `shi chi tsu fu ji ja ju`, `sampun` as
`sanpun`, and spaces, `'` and `-` are ignored (so `san'en` works). ん before a vowel can be `n` or `nn` (`sanen`, `sannen`).

### Numbers (any size, up to 9999兆)

- 百 and 千 take no いち (`hyaku`, `sen`); 万, 億 and 兆 always do (`ichiman`). `issen` is accepted for 1000.
- 300 さんびゃく, 600 ろっぴゃく, 800 はっぴゃく; 3000 さんぜん, 8000 はっせん.
- 4, 7, 9 as the last digit: plain counting accepts よん/し, なな/しち, きゅう/く. Before 万/億/兆 and in 百/千 positions: よん, なな/しち, きゅう.
- 兆: いっちょう, はっちょう, じゅっちょう/じっちょう.
- 0 is ぜろ or れい.

### Time

- 時: 4時 よじ (not よんじ), 7時 しちじ (ななじ also accepted), 9時 くじ (not きゅうじ), 0時 れいじ (ぜろじ also), 10-24時 follow the same rule on the last digit (14時 じゅうよじ, 19時 じゅうくじ).
- 分: ぷん after 1 3 4 6 8 and 10 (いっぷん さんぷん よんぷん ろっぷん はっぷん じゅっぷん/じっぷん), ふん after 2 5 7 9. 7分 なな/しち, 8分 はっぷん or はちふん. Tens: 20分 にじゅっぷん/にじっぷん, 45分 よんじゅうごふん.
- :30 is はん (さんじはん); さんじさんじゅっぷん is accepted too. On the hour is just the hour, no ちょうど.
- 午前/午後 levels use hours 0-11, the official Japanese way (午後0時 is noon). 午後12時 is accepted for 午後0時.
- The 24-hour level has no 午前/午後 and reads hours up to 23 (15時20分 じゅうごじにじゅっぷん). Digital only, since a clock face is 12-hour.
- Not accepted on purpose: よんじ, きゅうじ, しじ (for 4時), し/よん confusion in 分 tens, ちょうど as an extra suffix.

### Counters (1-10)

One level per counter; two formats (Number + counter like 3本, or with a row of pictures and the thing's name).
- つ: own words ひとつ ふたつ みっつ よっつ いつつ むっつ ななつ やっつ ここのつ とお (10 has no つ).
- 人: ひとり, ふたり, then にん: よにん (not よんにん), ななにん or しちにん.
- 本 and 匹: ぽん/ぴき after 1, 6, 8, 10 (いっ ろっ はっ じゅっ; 8 also はちほん, 10 also じっぽん), ぼん/びき after 3, ほん/ひき otherwise (よんほん, ななほん, きゅうほん).
- 枚: まい, never changes (ななまい or しちまい).
- Red at once (known traps): さんほん, よんにん, いちつ, ひとにん, いちほん, よほん. Progress atoms are `<counter>:<n>`, e.g. `hon:3`.
- Later: 個, 冊, 杯, 台, 何 forms (なんぼん), and numbers above 10 (last digit decides: じゅういっぽん).

### Money

- 円 follows the number reader: 300円 さんびゃくえん, 8000円 はっせんえん, 10,000円 いちまんえん.
- 4円 is よえん (not よんえん), 14円 じゅうよえん; 7円 しちえん or ななえん; 9円 きゅうえん (not くえん).
- Levels: coins and notes, under 100, hundreds, thousands, ten thousands, big money (万/億), add the coins.
- Prices are generated with a bias toward round numbers; the digit-place atoms keep practice on the hard spots (3, 6, 8 in the hundreds, 3 and 8 in the thousands).

## Cache-busting

`index.html` links every script and stylesheet with `?v=<hash of the file>`. After changing any asset run
`node scripts/stamp.js`; `node tests/run.js` fails if a version is stale. A browser that cached an old `style.css`
will fetch the new one because the URL changed.
