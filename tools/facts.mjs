// Debug: replay prelude + transcripts, then print facts matching a pattern with turn/seq and justifications.
// Usage: node tools/facts.mjs <regex> [transcripts...]
import { readFileSync } from "node:fs";
import * as en from "../src/grammar/en.mjs";
import { Reasoner } from "../src/system.mjs";
const r = new Reasoner(en);
const lines = (f) => readFileSync(f, "utf8").split("\n");
for (const s of lines(new URL("../fixtures/session_prelude.txt", import.meta.url)).filter((l) => l.trim() && !l.startsWith("#"))) r.tell(s);
for (const f of process.argv.slice(3)) for (const l of lines(f)) if (l.startsWith("> ")) r.tell(l.slice(2));
const re = new RegExp(process.argv[2]);
const kb = r.kb;
const say = (f) => { try { return r.sentence(f); } catch { return f.key; } };
for (const f of [...kb.facts.values()].sort((a, b) => a.seq - b.seq)) {
  const s = say(f);
  if (!re.test(s) && !re.test(f.atom)) continue;
  console.log("#" + f.seq + " t" + f.turn + " born" + f.born + " cr" + f.created + "/" + f.stamp + " pos" + f.outPos + " " + f.atom + (f.silent ? " silent" : "") + " " + f.origin + " " + s);
  for (const j of f.justs) console.log("     <- " + j.map((it) => { const g = kb.facts.get(it.key); return g ? "#" + g.seq + " " + say(g) : it.key; }).join(" ; "));
}
