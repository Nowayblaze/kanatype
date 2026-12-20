#!/usr/bin/env node
// Cache-busting: gives every local script and stylesheet in index.html a ?v=<hash of its contents>, so a
// browser never keeps serving an old copy after a change. Run it before committing:  node scripts/stamp.js
// `node scripts/stamp.js --check` only reports (the tests use this to fail on stale versions).
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, "..");
const file = path.join(root, "index.html");
const html = fs.readFileSync(file, "utf8");

const re = /(<script[^>]*\ssrc="|<link[^>]*\shref=")([^"?:]+\.(?:js|css))(?:\?v=[0-9a-f]+)?(")/g;
const stale = [];
const out = html.replace(re, (m, pre, ref, post) => {
  const hash = crypto.createHash("sha1").update(fs.readFileSync(path.join(root, ref))).digest("hex").slice(0, 8);
  const next = pre + ref + "?v=" + hash + post;
  if (next !== m) stale.push(ref);
  return next;
});

if (process.argv.includes("--check")) {
  if (stale.length) { console.error("Stale asset versions in index.html: " + stale.join(", ") + "\nRun: node scripts/stamp.js"); process.exit(1); }
  console.log("asset versions are current");
} else if (stale.length) {
  fs.writeFileSync(file, out);
  console.log("updated: " + stale.join(", "));
} else console.log("already current");
