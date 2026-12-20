// Draws the question for a topic item: JP.renderPrompt(prompt) -> an HTML string for the big practice area.
// Everything in it comes from our own item generators (numbers and fixed labels), never from user text.
// Counters: the number and counter, with an optional row of pictures.
// Time: analog clock face, digital time, plain text. Money: price tag, coin, note, pile of coins and notes.

(function (JP) {
  "use strict";

  function analogClock(hour, minute, size) {
    const c = size / 2, r = c - 5;
    const pt = (a, rr) => (c + rr * Math.sin(a)).toFixed(1) + '" y2="' + (c - rr * Math.cos(a)).toFixed(1);
    let s = '<svg class="clock" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + " " + size + '" role="img" aria-label="Clock face">';
    s += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="#1b1d22" stroke="#4a8fe0" stroke-width="3"/>';
    for (let i = 0; i < 60; i++) {
      const a = i * Math.PI / 30, big = i % 5 === 0, r1 = r - (big ? 13 : 7);
      s += '<line x1="' + (c + r1 * Math.sin(a)).toFixed(1) + '" y1="' + (c - r1 * Math.cos(a)).toFixed(1) + '" x2="' + pt(a, r - 2) +
        '" stroke="' + (big ? "#e6e6e6" : "#5a606a") + '" stroke-width="' + (big ? 2.4 : 1.1) + '"/>';
    }
    for (let n = 1; n <= 12; n++) {
      const a = n * Math.PI / 6, rr = r - 29;
      s += '<text x="' + (c + rr * Math.sin(a)).toFixed(1) + '" y="' + (c - rr * Math.cos(a) + 6).toFixed(1) +
        '" text-anchor="middle" font-size="18" font-weight="600" fill="#e6e6e6" font-family="Space Grotesk, sans-serif">' + n + "</text>";
    }
    const ha = ((hour % 12) + minute / 60) * Math.PI / 6, ma = minute * Math.PI / 30;
    s += '<line x1="' + c + '" y1="' + c + '" x2="' + pt(ha, r * 0.5) + '" stroke="#f2dc9b" stroke-width="7" stroke-linecap="round"/>';
    s += '<line x1="' + c + '" y1="' + c + '" x2="' + pt(ma, r * 0.78) + '" stroke="#a6dbb2" stroke-width="4.5" stroke-linecap="round"/>';
    return s + '<circle cx="' + c + '" cy="' + c + '" r="6" fill="#e6e6e6"/></svg>';
  }

  const period = p => (p ? '<div class="period">' + p + "</div>" : "");

  // Money: real Japanese coins (1, 5, 10, 50, 100, 500) and notes (1000, 2000, 5000, 10000), drawn simply.
  const COIN_LOOK = {
    1: { r: 15, fill: "#d8dbe0", hole: false }, 5: { r: 17, fill: "#d9b44a", hole: true }, 10: { r: 19, fill: "#c98a5a", hole: false },
    50: { r: 18, fill: "#cfd2d8", hole: true }, 100: { r: 20, fill: "#d8dbe0", hole: false }, 500: { r: 23, fill: "#d9c46a", hole: false },
  };
  const NOTE_LOOK = { 1000: "#8fb4d9", 2000: "#8fd9a6", 5000: "#c3a0e0", 10000: "#e0c28a" };
  function coinSvg(v, scale) {
    const k = COIN_LOOK[v], size = (k.r * 2 + 6) * scale;
    const c = k.r + 3;
    return '<svg class="coin" width="' + size + '" height="' + size + '" viewBox="0 0 ' + (k.r * 2 + 6) + " " + (k.r * 2 + 6) + '" role="img" aria-label="' + v + ' yen coin">' +
      '<circle cx="' + c + '" cy="' + c + '" r="' + k.r + '" fill="' + k.fill + '" stroke="#7d828b" stroke-width="2"/>' +
      (k.hole ? '<circle cx="' + c + '" cy="' + c + '" r="4" fill="#24272e" stroke="#7d828b" stroke-width="1.5"/>' : "") +
      '<text x="' + c + '" y="' + (k.hole ? c + 14 : c + 5) + '" text-anchor="middle" font-size="' + (k.hole ? 9 : 14) + '" font-weight="700" fill="#1b1d22" font-family="Space Grotesk, sans-serif">' + v + "</text></svg>";
  }
  function noteHtml(v, small) {
    return '<div class="yen-note' + (small ? " small" : "") + '" style="background:' + NOTE_LOOK[v] + '"><span>' + JP.withCommas(v) + "<small>円</small></span></div>";
  }

  // Counters: simple drawn icons (inline SVG), so they look the same on every system. Emoji did not.
  const ICONS = {
    apple: '<circle cx="14" cy="24" r="9" fill="#f2a0a5"/><circle cx="26" cy="24" r="9" fill="#f2a0a5"/><path d="M20 15 Q20 8 24 5" stroke="#7d828b" stroke-width="2.5" fill="none" stroke-linecap="round"/><ellipse cx="26" cy="8" rx="5" ry="3" fill="#a6dbb2" transform="rotate(-25 26 8)"/>',
    person: '<circle cx="20" cy="11" r="6.5" fill="#8fb4d9"/><path d="M8 35 Q8 20 20 20 Q32 20 32 35 Z" fill="#8fb4d9"/>',
    pencil: '<path d="M30 4 L36 10 L14 32 L6 34 L8 26 Z" fill="#f2dc9b"/><path d="M8 26 L14 32 L6 34 Z" fill="#e6e6e6"/><path d="M6 34 L7.2 30 L10 32.8 Z" fill="#1b1d22"/><path d="M30 4 L36 10 L33 13 L27 7 Z" fill="#f2a0a5"/>',
    sheet: '<path d="M9 4 H25 L33 12 V36 H9 Z" fill="#e6e6e6"/><path d="M25 4 V12 H33 Z" fill="#8a8f98"/><path d="M14 20 H28 M14 26 H28 M14 31 H23" stroke="#8a8f98" stroke-width="2" stroke-linecap="round"/>',
    fish: '<ellipse cx="17" cy="20" rx="13" ry="9" fill="#8fb4d9"/><path d="M28 20 L38 11 L38 29 Z" fill="#8fb4d9"/><circle cx="11" cy="18" r="2" fill="#1b1d22"/>',
  };
  const icon = name => '<svg class="cicon" width="44" height="44" viewBox="0 0 40 40" aria-hidden="true">' + ICONS[name] + "</svg>";

  const KINDS = {
    tag: p => '<div class="price-tag"><span class="tag-label">価格</span><span class="tag-price">' + JP.withCommas(p.amount) + "<small>円</small></span></div>",
    coin: p => '<div class="coin-big">' + coinSvg(p.value, 3.4) + "</div>",
    note: p => noteHtml(p.value, false),
    pile: p => '<div class="pile">' + p.parts.map(x => '<span class="pile-part">' + (COIN_LOOK[x.value] ? coinSvg(x.value, 1.5) : noteHtml(x.value, true)) +
      '<span class="count">\u00d7' + x.count + "</span></span>").join("") + "</div>",
    analog: p => period(p.period) + analogClock(p.hour, p.minute, 230),
    digital: p => period(p.period) + '<div class="digital">' + p.text + "</div>",
    text: p => '<div class="plain">' + p.text + "</div>",
    counter: p => '<div class="plain">' + p.text + "</div>" + (p.icon ? '<div class="pics" aria-hidden="true">' + icon(p.icon).repeat(p.count) + '</div><div class="pics-cap">' + p.caption + "</div>" : ""),
  };

  JP.promptIcons = Object.keys(ICONS);
  JP.promptKinds = KINDS;
  JP.renderPrompt = prompt => {
    const f = KINDS[prompt.kind];
    if (!f) throw new Error("unknown prompt kind: " + prompt.kind);
    return f(prompt);
  };
})(globalThis.JP);
