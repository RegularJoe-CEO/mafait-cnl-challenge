// Prints the reasoner's output for each input of a transcript after the prelude.
// Usage: node tools/trace.mjs fixtures/block8_p34-37.txt [warm-up transcript...]
import { readFileSync } from "node:fs";
import * as en from "../src/grammar/en.mjs";
import { Reasoner } from "../src/system.mjs";
const r = new Reasoner(en);
const lines = (f) => readFileSync(f, "utf8").split("\n");
for (const s of lines(new URL("../fixtures/session_prelude.txt", import.meta.url)).filter((l) => l.trim() && !l.startsWith("#"))) r.tell(s);
for (const f of process.argv.slice(3)) for (const l of lines(f)) if (l.startsWith("> ")) r.tell(l.slice(2));
for (const l of lines(process.argv[2])) if (l.startsWith("> ")) {
  console.log(l);
  for (const o of r.tell(l.slice(2))) console.log("   [" + o.type + "] " + o.sentence);
}
