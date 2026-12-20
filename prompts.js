// Draws the question for a topic item: JP.renderPrompt(prompt) -> an HTML string for the big practice area.
// Everything in it comes from our own item generators (numbers and fixed labels), never from user text.
// Time: analog clock face, digital time, plain text.  (Money adds price tags, coins, notes and piles.)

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

  const KINDS = {
    analog: p => period(p.period) + analogClock(p.hour, p.minute, 230),
    digital: p => period(p.period) + '<div class="digital">' + p.text + "</div>",
    text: p => '<div class="plain">' + p.text + "</div>",
  };

  JP.promptKinds = KINDS;
  JP.renderPrompt = prompt => {
    const f = KINDS[prompt.kind];
    if (!f) throw new Error("unknown prompt kind: " + prompt.kind);
    return f(prompt);
  };
})(globalThis.JP);
