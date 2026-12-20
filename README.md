# kanatype

A typing practice app for Japanese kana.

Modes: **Kana**, **Words**, **Numbers** (0 to 999), **Time** and **Money**.

Open `index.html` in a browser to run it; there is no build step.

Fonts, colours and layout rules are documented in [docs/DESIGN.md](docs/DESIGN.md).

Tests: `node tests/run.js` (Node 20+, no install). After editing any script or stylesheet run `node scripts/stamp.js`
to refresh the cache-busting hashes in `index.html`.
Browser check of answer marking (optional, needs Playwright): `node tests/ui.js`.
How topics (Numbers, Time, Money) are built: [docs/TOPICS.md](docs/TOPICS.md).
