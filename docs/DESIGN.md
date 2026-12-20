# kanatype design notes

The single source of truth for fonts, colours and layout. The values live in `:root` in
[`style.css`](../style.css) as CSS variables; change them there and update this file in the same commit.

## Typography

| Role | Font | Weights | Variable |
|---|---|---|---|
| Interface and headings | [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) | 400, 500, 600, 700 | `--font-ui` |
| Japanese text (kana, kanji) | [Noto Sans JP](https://fonts.google.com/noto/specimen/Noto+Sans+JP) | 400, 500, 700 | second in `--font-ui` |
| Answer box, answer tooltip, romaji labels | [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) | 500 | `--font-mono` |

- Space Grotesk has no Japanese glyphs, so Noto Sans JP is listed right after it in `--font-ui`. The browser uses
  Space Grotesk for Latin text and falls back to Noto Sans JP for kana and kanji.
- Fallback stack (system fonts, used while the web fonts load or if they fail): `system-ui`, Hiragino Sans, Yu Gothic, Meiryo.
- Fonts are loaded from Google Fonts in `index.html` with `display=swap`. All three are licensed under the SIL Open Font License.
- Only the 500 weight of JetBrains Mono is loaded, so don't set a different weight on monospace text (it would be faux bold).
- Adding a weight or family: add it to the Google Fonts URL in `index.html`, then update the table above.
- Option if offline use ever matters: self-host the files (woff2) in a `fonts/` folder and use `@font-face` instead of the Google link.

## Colour

Dark theme with blue-tinted surfaces.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#1b1d22` | page background, inputs |
| `--panel` | `#24272e` | cards |
| `--rail` | `#16181c` | mode list (left rail) |
| `--line` | `#2c3038` | borders, inactive glyph chips |
| `--text` / `--muted` | `#e6e6e6` / `#8a8f98` | text |
| `--accent` | `#4a8fe0` | primary buttons, selection, progress |
| `--new` | `#3a3d44` | not enough data yet |
| `--low` | `#f2a0a5` | weak (pastel red) |
| `--mid` | `#f2dc9b` | getting there (pastel yellow) |
| `--high` | `#a6dbb2` | strong (pastel green) |
| `--ink` | `#1b1d22` | dark text used on the pastel status colours |

Rule: status colours are pastels, so text on them must use `--ink`, never white.

## Layout

- App shell: a mode list on the left (a bottom sheet under 800px wide), and a main area with a title, a short description,
  a **Practice** card and a **Setup** card.
- Every mode fills the same Practice + Setup slots and keeps its own settings, progress and reset button.

### Adding a mode

1. Add a button for it in the `#mode` list in `index.html`, under its group heading (Reading or Counting): `data-mode`, glyph, name, one-line description.
2. Add its title and description to `MODE_INFO` in `app.js`, and handle it in `setMode`, `updateModeUI` and `showNext`.
3. Give it its own storage key and reset, and its own Setup content in the picker panel.
4. Add a line to this file if it introduces new colours or fonts.

Topic modes (Time, Money, later counters) are described in [TOPICS.md](TOPICS.md). They add one more step:
define the topic in `topics/<id>.js` first, then wire its screens into the shell.

## Assets and caching

Every script and stylesheet in `index.html` has a `?v=` hash. After editing any of them run `node scripts/stamp.js`
(the tests fail on stale hashes), so a browser never keeps an old `style.css` or script after a merge.

## Marking answers (counting modes)

- Correct: the box turns green and stays for about half a second, then the next question appears. Enter skips the wait.
- While typing, nothing turns red unless the typed text is a complete reading that is wrong (typing "ichi" when the answer is "yon").
  A half-typed answer, or letters that are not a real reading yet, just wait.
- Enter judges whatever is in the box: wrong means red, the answer is shown, and the item comes back sooner.
- Kana and Words modes are unchanged (kana turn red on the first wrong letter; words are judged on Enter).

## Practice flow in Time and Money

No rounds. Questions keep coming until you press Stop. Each one is the weakest of a few random picks from your levels,
nothing repeats within the last few questions, and a miss comes back 3 to 5 questions later. The score under the answer box
is `right first time / answered` and the longest streak of first-time-right answers this session. Numbers mode still uses rounds.

## Select all / Deselect all

Every picker has the pair of buttons: the kana table (acts on the script tab you are looking at), Numbers ranges, and Time and Money levels.
Deselect all can leave nothing ticked; Start is then disabled with "Tick at least one option to start". Ticking or unticking a single
item still always keeps at least one.
