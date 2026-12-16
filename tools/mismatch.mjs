// Prints block 8/9 mismatches from tests/results.json.
import { readFileSync } from "node:fs";
const r = JSON.parse(readFileSync(new URL("../tests/results.json", import.meta.url), "utf8"));
for (const b of ["8", "9"]) for (const d of r.blockDetail[b]) {
  if (!d.extra.length && d.matched === d.expected) continue;
  console.log(b + " " + d.input.replace("Display the justification report about ", "") + " | " + d.section + " " + d.matched + "/" + d.expected);
  if (d.missing.length) console.log("   MISSING: " + d.missing.join(" | "));
  if (d.extra.length) console.log("   EXTRA: " + d.extra.join(" | "));
  const oo = d.outOfOrder.filter((l) => !/^(and:|- )/.test(l));
  if (oo.length) console.log("   OO: " + oo.join(" | "));
}
