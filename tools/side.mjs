// Side-by-side expected vs produced for one block step. Usage: node tools/side.mjs <block> <input substring>
import { readFileSync } from "node:fs";
const r = JSON.parse(readFileSync(new URL("../tests/results.json", import.meta.url), "utf8"));
for (const d of r.blockDetail[process.argv[2]]) {
  if (!d.input.includes(process.argv[3])) continue;
  if (!d.expectedLines) { console.log("(no line arrays stored)"); continue; }
  console.log("== " + d.section);
  const n = Math.max(d.expectedLines.length, d.producedLines.length);
  for (let i = 0; i < n; i++) { const e = d.expectedLines[i] || "", p = d.producedLines[i] || ""; console.log((e === p ? "  " : "! ") + e.padEnd(55) + " | " + p); }
}
