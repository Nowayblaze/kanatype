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

  // ---- Time mode ----
  await p.click("#toggle");   // stop numbers
  await p.click('button[data-mode="time"]');
  assert.equal(await p.textContent("#mode-title"), "Time");
  await p.click("#toggle");
  assert.ok(await p.$("#kana .clock, #kana .digital"), "clock or digital time is drawn");
  for (let i = 0; i < 3; i++) {
    const t0 = await p.evaluate(() => current.key);
    const ans = await p.evaluate(() => current.answers[0]);
    await type(ans.slice(0, -1));
    assert.ok(!(await cls() || "").includes("wrong"), "partial time not red");
    await type(ans.slice(-1));
    assert.ok((await cls()).includes("ok"), "time answer green");
    await p.waitForTimeout(700);
    assert.notEqual(await p.evaluate(() => current.key), t0, "time moved on");
  }
  assert.match(await p.textContent("#score"), /^3 \/ 3 · longest streak 3$/, "score and longest streak, no rounds");
  // the odd readings are what this mode is about: 4時 is よじ, so "yonji" is a complete wrong answer
  await p.click('.level input >> nth=0');          // add the Hours level
  await p.click('.level:has-text("On the hour") input');   // and drop On the hour
  await p.click("#practice", { position: { x: 6, y: 6 } });   // clicking the levels (outside the practice card) pauses; click back in to resume
  await p.waitForTimeout(100);
  for (let i = 0; i < 14; i++) {
    if ((await p.evaluate(() => current.prompt.text)) === "4時") break;
    await p.keyboard.press("Enter"); await p.waitForTimeout(500);
    await p.evaluate(() => finishConfirm());
    await type(await p.evaluate(() => current.answers[0]));
    await p.waitForTimeout(600);
  }
  if ((await p.evaluate(() => current.prompt.text)) === "4時") {
    await p.waitForTimeout(700);   // let any green pause or red lock from the previous question finish
    await p.fill("#answer", "");
    await type("yonji");
    assert.ok((await cls()).includes("wrong"), "yonji is wrong for 4時: " + JSON.stringify(await p.evaluate(() => ({ cls: answerEl.className, val: answerEl.value, key: current.key, held: okHold, paused, running, answers: current.answers }))));
  }

  // ---- Money mode ----
  await p.click("#toggle");
  await p.click('button[data-mode="money"]');
  assert.equal(await p.textContent("#mode-title"), "Money");
  await p.click("#toggle");
  assert.ok(await p.$("#kana .coin-big, #kana .yen-note"), "a coin or note is drawn");
  await p.click("#toggle");
  await p.click('.level:has-text("Add the coins") input');
  await p.click('.level:has-text("Coins and notes") input');
  await p.click('.level:has-text("Hundreds") input');
  await p.click("#toggle");
  for (let i = 0; i < 4; i++) {
    const t0 = await p.evaluate(() => current.key);
    const ans = await p.evaluate(() => current.answers[0]);
    await type(ans.slice(0, -1));
    assert.ok(!(await cls() || "").includes("wrong"), "partial amount not red");
    await type(ans.slice(-1));
    assert.ok((await cls()).includes("ok"), "amount green");
    await p.waitForTimeout(700);
    assert.notEqual(await p.evaluate(() => current.key), t0, "money moved on");
  }
  await p.fill("#answer", "");
  const full = await p.evaluate(() => current.amount === 300 ? "sanhyakuen" : "ichien");
  await type(full);
  assert.ok((await cls()).includes("wrong"), full + " is a complete wrong answer");
  // ---- Counters mode ----
  await p.click("#toggle");
  await p.click('button[data-mode="counters"]');
  assert.equal(await p.textContent("#mode-title"), "Counters");
  await p.click('.level:has-text("People") input');
  await p.click("#toggle");
  assert.ok(await p.$("#kana .plain"), "counter question drawn");
  for (let i = 0; i < 3; i++) {
    const t0 = await p.evaluate(() => current.key);
    const ans = await p.evaluate(() => current.answers[0]);
    await type(ans);
    assert.ok((await cls()).includes("ok"), "counter green");
    await p.waitForTimeout(700);
    assert.notEqual(await p.evaluate(() => current.key), t0, "counters moved on");
  }
  // ---- Select all / Deselect all ----
  await p.click("#toggle");   // stop
  await p.click('button[data-mode="numbers"]');
  await p.click('.sel-actions button:visible:has-text("Select all")');
  assert.equal(await p.locator('.num-ranges input:checked').count(), 20, "all number ranges ticked");
  await p.click('.sel-actions button:visible:has-text("Deselect all")');
  assert.equal(await p.locator('.num-ranges input:checked').count(), 0, "none ticked");
  assert.ok(await p.isDisabled("#toggle"), "Start disabled with nothing selected");
  assert.match(await p.textContent("#feedback"), /Tick at least one/);
  await p.click('.num-ranges label >> nth=0');
  assert.ok(!(await p.isDisabled("#toggle")), "Start works again after ticking one");
  for (const m of ["time", "money", "counters"]) {
    await p.click('button[data-mode="' + m + '"]');
    await p.click('.sel-actions button:visible:has-text("Select all")');
    const total = await p.locator(".level input").count();
    assert.equal(await p.locator(".level input:checked").count(), total);
    await p.click('.sel-actions button:visible:has-text("Deselect all")');
    assert.equal(await p.locator(".level input:checked").count(), 0);
    assert.ok(await p.isDisabled("#toggle"));
    await p.click('.level >> nth=0');
  }
  await p.click('button[data-mode="kana"]');
  await p.click('#kana-sel button:has-text("Select all")');
  assert.equal(await p.locator(".table input:checked").count(), 16);
  await p.click('#kana-sel button:has-text("Deselect all")');
  assert.equal(await p.locator(".table input:checked").count(), 0);
  assert.ok(await p.isDisabled("#toggle"));
  assert.deepEqual(errs, []);
  console.log("ui ok");
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
