// Order-independence tests. Written BEFORE the fixes for review issues 1-3 (REVIEW.md), so they
// started red. The final knowledge (every stored conclusion, assumption and open question, as
// generated sentences) must not depend on the order of independent input sentences.
// Usage: node tests/order.mjs   (exit code 1 on any failure)
import { readFileSync } from "node:fs";
import * as en from "../src/grammar/en.mjs";
import { Reasoner } from "../src/system.mjs";

const closure = (sentences) => {
  const r = new Reasoner(en);
  for (const s of sentences) r.tell(s);
  const out = new Set();
  for (const f of r.kb.facts.values()) {
    if (f.silent || f.answered || f.archived) continue;
    try { out.add(r.sentence(f)); } catch { out.add(f.key); }
  }
  return out;
};
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const lines = (f) => readFileSync(new URL(f, import.meta.url), "utf8").split("\n").map((l) => l.trim());
const probe = (n) => lines("../review/probes/" + n + ".txt").filter((l) => l && !l.startsWith("#") && !l.startsWith("Display"));
// The challenge sentences that do not depend on order by design (archiving "no ... anymore" does).
const prelude = lines("../fixtures/session_prelude.txt").filter((l) => l && !l.startsWith("#") && !/anymore/.test(l));
const block8 = lines("../fixtures/block8_p34-37.txt").filter((l) => l.startsWith("> ")).map((l) => l.slice(2));

const sets = {
  P1_trigger: probe("P1_trigger_negadj"), P2_question: probe("P2_question_after"), P4_chain: probe("P4_chain_late"),
  P5_chain: probe("P5_chain_derived_route"), P6_guess: probe("P6_name_guess_wrong"), P9_partition: probe("P9_two_partitions_unrelated"),
  P10_disjoint: probe("P10a"), challenge_blocks_1to8: [...prelude, ...block8],
};
const expect = [
  ["P1: Kim is not a coward", probe("P1_trigger_negadj"), "Kim is not a coward.", true],
  ["P6: no unsound 'A person is probably a parent'", probe("P6_name_guess_wrong"), "A person is probably a parent.", false],
  ["P6: no unsound 'A man is probably a parent'", probe("P6_name_guess_wrong"), "A man is probably a parent.", false],
  ["P10: Every cat is not a fish", probe("P10a"), "Every cat is not a fish.", true],
  ["P2: Is Sam a man or a woman?", probe("P2_question_after"), "Is Sam a man or a woman?", true],
];
let fails = 0, perms = 0, invariantSets = 0;
for (const [name, base] of Object.entries(sets)) {
  const ref = closure(base);
  let ok = true;
  const tries = [[...base].reverse(), ...Array.from({ length: name.startsWith("challenge") ? 4 : 6 }, () => shuffle(base))];
  for (const t of tries) {
    perms++;
    const got = closure(t);
    const miss = [...ref].filter((x) => !got.has(x)), extra = [...got].filter((x) => !ref.has(x));
    if (miss.length || extra.length) {
      if (ok) console.log("ORDER-DEPENDENT " + name + ": missing " + JSON.stringify(miss.slice(0, 4)) + (miss.length > 4 ? " +" + (miss.length - 4) : "") + "; extra " + JSON.stringify(extra.slice(0, 4)) + (extra.length > 4 ? " +" + (extra.length - 4) : ""));
      ok = false;
    }
  }
  if (ok) invariantSets++; else fails++;
}
console.log("Order invariance: " + invariantSets + "/" + Object.keys(sets).length + " sentence sets give the same knowledge under " + perms + " reorderings");
let ex = 0;
for (const [name, ss, s, want] of expect) {
  const all = [ss, [...ss].reverse()];
  const pass = all.every((o) => closure(o).has(s) === want);
  if (pass) ex++; else { fails++; console.log("FAIL " + name); }
}
console.log("Review counter-examples: " + ex + "/" + expect.length + " pass (both input orders)");
process.exitCode = fails ? 1 : 0;
