// Loads the app's scripts into one shared global scope, in the order index.html lists them, the way a
// browser does. Stops before app.js (it needs the DOM). Returns the scope's globalThis.
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

function loadApp() {
  globalThis.localStorage = memoryStorage();
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const srcs = [...html.matchAll(/<script[^>]*\ssrc="([^"?]+)/g)].map(m => m[1]).filter(s => s !== "app.js");
  for (const s of srcs) vm.runInThisContext(fs.readFileSync(path.join(root, s), "utf8"), { filename: s });
  return { srcs };
}
module.exports = { loadApp, memoryStorage, root };
