#!/usr/bin/env node
// Usage: node bin/cnl.mjs [file]   (one sentence per line; reads stdin if no file)
import { readFileSync } from "node:fs";
import * as en from "../src/grammar/en.mjs";
import { Reasoner } from "../src/system.mjs";

const text = readFileSync(process.argv[2] || 0, "utf8");
const r = new Reasoner(en);
for (const line of text.split("\n")) {
  const s = line.trim();
  if (!s || s.startsWith("#")) continue;
  console.log("> " + s);
  for (const o of r.tell(s)) console.log("  [" + o.type + "] " + (o.sentence ?? ""));
}
