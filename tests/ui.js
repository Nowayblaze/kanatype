// Browser smoke test (optional: needs Playwright, e.g. `npm i -D playwright`). Run: node tests/ui.js
// Checks how counting modes mark answers: green pause then auto-advance, red only for a full wrong answer.
const { chromium } = require("playwright");
const path = require("path");
const assert = require("node:assert/strict");

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const errs = [];
  p.on("pageerror", e => errs.push(String(e)));
  await p.goto("file://" + path.join(__dirname, "..", "index.html"));
  await p.click('button[data-mode="numbers"]');
  await p.click("#toggle");
  const cls = () => p.getAttribute("#answer", "class");
  const key = () => p.evaluate(() => current.key || current.n);
  const type = async s => { for (const c of s) { await p.keyboard.type(c); await p.waitForTimeout(15); } };

  // 1. typing the start of the right answer never turns red
  let a = await p.evaluate(() => current.answers[0]);
  await type(a.slice(0, a.length - 1));
  assert.ok(!(await cls() || "").includes("wrong"), "partial answer must not be red");
  // 2. the complete answer turns green, stays, then moves on by itself
  const before = await key();
  await type(a.slice(-1));
  assert.ok((await cls()).includes("ok"), "green after correct");
  assert.equal(await key(), before, "still the same question during the green pause");
  await p.waitForTimeout(700);
  assert.notEqual(await key(), before, "moved on after the pause");
  assert.equal(await p.inputValue("#answer"), "", "box cleared for next question");

  // 3. a complete but wrong reading is red at once
  const wrongFull = await p.evaluate(() => { const cur = current.answers; return ["ichi", "ni", "san", "go", "roku", "hachi"].find(x => !cur.some(c => c.startsWith(x))); });
  await type(wrongFull);
  assert.ok((await cls()).includes("wrong"), wrongFull + " should be red");

  // 4. not a real reading: no red until Enter
  await p.waitForTimeout(600);
  await p.fill("#answer", "");
  await p.click("#toggle"); await p.click("#toggle");   // fresh question
  await type("qxz");
  assert.ok(!(await cls() || "").includes("wrong"), "gibberish waits");
  await p.keyboard.press("Enter");
  assert.ok((await cls()).includes("wrong"), "Enter judges it wrong");
  assert.deepEqual(errs, []);
  console.log("ui ok");
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
