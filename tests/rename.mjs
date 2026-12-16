// Rename-mutation test (from REVIEW.md section 2, M1): every name and noun of the challenge is
// replaced by a made-up word in the inputs AND the expected outputs, the harness is run on that
// copy, and its score must equal the score of the unchanged run. Proves no example word matters.
// Usage: node tests/rename.mjs   (exit code 1 when the scores differ)
import { cpSync, readFileSync, writeFileSync, readdirSync, rmSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
const MAP = {  "Anna":"Zelda","Laura":"Mirla","James":"Torvin","Paul":"Brennic","John":"Halvor","Michael":"Dravin","Peter":"Kostel",  "Ronald":"Fennick","Joe":"Quill","Biden":"Yarrow","Donald":"Gorvin","Trump":"Plax","United":"Ostral","States":"Marches",  "Alex":"Elvo","Adam":"Udrik","Socrates":"Varnox","Water":"Zuth","water":"zuth",  "woman":"glorf","women":"glorfs","man":"brod","men":"brods","parent":"kinsor","parents":"kinsors","mother":"drelm","mothers":"drelms",  "person":"vimp","persons":"vimps","father":"trosk","fathers":"trosks","daughter":"plimbet","son":"gaff","child":"nubbin","children":"nubbins",  "family":"clatch","boy":"skorn","girl":"wemble","point":"nob","boiling":"seething","condensation":"krellation","gas":"vorm",  "liquid":"slosh","vapor":"drizz","philosopher":"thinkle","mortal":"brittle","president":"chieftor","degrees":"kelps",  "centigrade":"brumal","car":"wagg","engine":"ixtor","sail":"flap","sailboat":"flapboat","apples":"ombles","apple":"omble","pears":"prunts",  "daughters":"plimbets","sons":"gaffs","boys":"skorns","girls":"wembles"};
const root = new URL("..", import.meta.url).pathname;
const ren = (t) => t.replace(/[A-Za-z]+/g, (w) => {
  if (w in MAP) return MAP[w];
  const l = w.toLowerCase();
  if (w[0] !== w[0].toLowerCase() && l in MAP && l !== "water") { const r = MAP[l]; return r[0].toUpperCase() + r.slice(1); }
  return w;
});
const run = (dir) => { try { return execFileSync("node", ["tests/run.mjs"], { cwd: dir, encoding: "utf8", env: { ...process.env, CNL_INNER: "1" } }); } catch (e) { return e.stdout || ""; } };
const score = (dir) => run(dir).split("\n")
  .filter((l) => /^(Definitions passing|Block 8|Block 9)/.test(l)).join("\n");
const dir = mkdtempSync(join(tmpdir(), "cnl-rename-"));
cpSync(root, dir, { recursive: true, filter: (p) => !p.includes("/.git") });
for (const f of readdirSync(join(dir, "fixtures"))) { const p = join(dir, "fixtures", f); writeFileSync(p, ren(readFileSync(p, "utf8"))); }
{ const p = join(dir, "tests/cases.json"); writeFileSync(p, ren(readFileSync(p, "utf8"))); }
const base = score(root), renamed = score(dir);
rmSync(dir, { recursive: true, force: true });
console.log("Unchanged:\n" + base + "\nRenamed (all names and nouns made up):\n" + renamed);
const same = base === renamed;
console.log("Rename test: " + (same ? "PASS (identical scores)" : "FAIL (scores differ)"));
process.exitCode = same ? 0 : 1;
