// Nawis - Copyright (C) 2026 Nawis contributors. SPDX-License-Identifier: GPL-3.0-or-later
// Marks a release: every script and stylesheet gets its own address (js/map.js?v=1a2b3c4d), and sw.js gets the checksum of every file.
// Without this Safari may keep an old script in memory and run it with new ones. Usage: node scripts/stamp.mjs <site folder> <release>
import { createHash } from "node:crypto";
import { readFileSync as read, writeFileSync as write, readdirSync } from "node:fs";
const [dir, rel] = process.argv.slice(2), tag = `?v=${rel}`; if (!/^[0-9a-z]+$/.test(rel || "")) throw new Error("release?");
const edit = (f, fn) => { const s = read(`${dir}/${f}`, "utf8"); if (/\.(js|css)\?v=/.test(s)) throw new Error(`${f} is stamped already`); write(`${dir}/${f}`, fn(s)); };
let n = 0; const own = readdirSync(`${dir}/js`).filter((f) => f.endsWith(".js"));
for (const f of own) edit(`js/${f}`, (s) => { const out = s.replace(/((?:from |import |import\(|new URL\()"(?:\.\/)?[\w-]+\.js)"/g, (m, a) => (n++, `${a}${tag}"`)); const left = own.find((o) => out.includes(`/${o}"`) || out.includes(`"${o}"`)); if (left) throw new Error(`js/${f} still names ${left}`); return out; });
edit("index.html", (s) => s.replace(/((?:href|src)="(?:style\.css|js\/[\w-]+\.js))"/g, (m, a) => (n++, `${a}${tag}"`)));
const files = JSON.parse(read(`${dir}/sw.js`, "utf8").match(/const FILES = (\[.*?\]);/)[1]), hash = Object.fromEntries(files.map((f) => [f, "sha256-" + createHash("sha256").update(read(`${dir}/${f === "./" ? "index.html" : f}`)).digest("base64")]));
const missing = own.filter((f) => !files.includes(`js/${f}`)); if (missing.length) throw new Error(`sw.js doesn't list ${missing}`);
write(`${dir}/sw.js`, read(`${dir}/sw.js`, "utf8").replace('const V = "sc-shell-dev", TAG = "", HASH = {};', () => `const V = "sc-shell-${rel}", TAG = "${tag}", HASH = ${JSON.stringify(hash)};`));
if (!read(`${dir}/sw.js`, "utf8").includes(`sc-shell-${rel}`)) throw new Error("sw.js not stamped");
console.log(`release ${rel}: ${n} addresses, ${files.length} checksums`);
