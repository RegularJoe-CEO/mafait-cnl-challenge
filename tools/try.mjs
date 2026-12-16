// Runs sentences given as arguments in a fresh reasoner and prints all outputs.
import * as en from "../src/grammar/en.mjs";
import { Reasoner } from "../src/system.mjs";
const r = new Reasoner(en);
for (const s of process.argv.slice(2)) { console.log("> " + s); for (const o of r.tell(s)) console.log("   [" + o.type + "] " + o.sentence); }
