#!/usr/bin/env node
// Test harness: every given/conclusion pair of challenge blocks 1-7, plus the
// Block 8 and Block 9 screenshot transcriptions. Writes tests/results.json.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import * as en from "../src/grammar/en.mjs";
// CNL_NO_NAME_GUESS=1 switches off the grammar's proper-noun ending guess, to measure what it is used for.
const G = process.env.CNL_NO_NAME_GUESS ? { ...en, properNounGender: null } : en;
import { Reasoner } from "../src/system.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const { cases } = JSON.parse(readFileSync(join(here, "cases.json"), "utf8"));
const results = { ranAt: new Date().toISOString(), command: "node tests/run.mjs", cases: [], blocks: {} };

for (const c of cases) {
  const r = new Reasoner(G);
  const outs = c.given.map((g) => r.tell(g));
  const checks = c.expect.map((e) => {
    const got = outs[e.after] || [];
    const hit = got.find((o) => o.type === e.type && o.sentence === e.sentence);
    const sameType = got.filter((o) => o.type === e.type).map((o) => o.sentence);
    return { ...e, pass: !!hit, generated: hit ? hit.sentence : sameType.length ? sameType : null };
  });
  for (const f of c.forbid || []) {
    const got = outs[f.after] || [];
    const bad = got.filter((o) => o.sentence && new RegExp(f.pattern).test(o.sentence));
    checks.push({ forbid: f.pattern, after: f.after, pass: bad.length === 0, generated: bad.map((o) => o.sentence) });
  }
  if (c.inOrder) {
    // Expected sentences of one step must appear in the document's order.
    const byStep = {};
    c.expect.forEach((e) => (byStep[e.after] ||= []).push(e.sentence));
    for (const [after, sents] of Object.entries(byStep)) {
      const got = (outs[after] || []).map((o) => o.sentence);
      const idx = sents.map((s) => got.indexOf(s));
      checks.push({ order: sents, after: Number(after), pass: idx.every((v, i) => v >= 0 && (i === 0 || v > idx[i - 1])), generated: got });
    }
  }
  const pass = checks.length > 0 && checks.every((x) => x.pass);
  results.cases.push({ id: c.id, def: c.def, given: c.given, pass, checks, outputs: outs });
}

// Held-out generalization cases (unscored).
const heldout = JSON.parse(readFileSync(join(here, "heldout.json"), "utf8")).cases.map((c) => {
  const r = new Reasoner(G);
  const outs = c.given.map((g) => r.tell(g));
  const checks = c.expect.map((e) => ({ ...e, pass: (outs[e.after] || []).some((o) => o.type === e.type && o.sentence === e.sentence) }));
  for (const f of c.forbid || []) {
    const bad = (outs[f.after] || []).filter((o) => o.sentence && new RegExp(f.pattern).test(o.sentence));
    checks.push({ forbid: f.pattern, after: f.after, pass: bad.length === 0, generated: bad.map((o) => o.sentence) });
  }
  if (c.inOrder) {
    const byStep = {};
    c.expect.forEach((e) => (byStep[e.after] ||= []).push(e.sentence));
    for (const [after, sents] of Object.entries(byStep)) {
      const got = (outs[after] || []).map((o) => o.sentence);
      const idx = sents.map((s) => got.indexOf(s));
      checks.push({ order: sents, after: Number(after), pass: idx.every((v, i) => v >= 0 && (i === 0 || v > idx[i - 1])), generated: got });
    }
  }
  return { id: c.id, pass: checks.every((x) => x.pass), checks, outputs: outs };
});
results.heldout = heldout;

// Rule check: no open-class word from the challenge examples may appear in the program source.
import { functionWords } from "../src/core/parse.mjs";
const fwords = functionWords(en);
const exampleWords = new Set();
const harvest = (s) => { for (const w of s.match(/[A-Za-z]+/g) || []) if (!fwords.has(w.toLowerCase())) exampleWords.add(w.toLowerCase()); };
cases.forEach((c) => { c.given.forEach(harvest); c.expect.filter((e) => e.type !== "notice").forEach((e) => harvest(e.sentence.replace(/\[[^\]]*\]/g, ""))); });
// Allowed: "man" occurs only inside the regular suffix rule -men -> -man in the grammar.
const allowed = new Set(["src/grammar/en.mjs: man"]);
const srcFiles = ["src/system.mjs", "src/logic.mjs", "src/core/parse.mjs", "src/core/generate.mjs", "src/grammar/en.mjs"];
const leaks = [];
for (const f of srcFiles) {
  const words = new Set((readFileSync(join(root, f), "utf8").match(/[A-Za-z]+/g) || []).map((w) => w.toLowerCase()));
  for (const w of exampleWords) if (words.has(w) && !allowed.has(f + ": " + w)) leaks.push(f + ": " + w);
}
results.wordLeaks = leaks;

// Blocks 8 and 9: one continuous session. Prelude = earlier blocks' inputs.
// Scoring: per input step and per section, the produced lines are compared with the
// screenshot lines as exact strings; matched = longest common subsequence (so order counts).
function loadTranscript(fileOrFiles) {
  const steps = [];
  let cur = null, section = null;
  const text = [].concat(fileOrFiles).map((f) => readFileSync(f, "utf8")).join("\n");
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (line.startsWith("> ")) { cur = { input: line.slice(2), expected: [] }; steps.push(cur); section = null; }
    else if (line.startsWith("## ")) section = line.slice(3);
    else if (line.startsWith("< ")) cur.expected.push({ section, line: line.slice(2).trim() });
  }
  return steps;
}
const SECTION = { concluded: "My assumptions that have been concluded:", conclusion: "My conclusions:", assumption: "My assumptions:",
                  question: "My questions:", notice: "Notice:" };
function lcs(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const common = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { common.push(a[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return common;
}
const fx = join(root, "fixtures");
const prelude = readFileSync(join(fx, "session_prelude.txt"), "utf8").split("\n").map((s) => s.trim()).filter((s) => s && !s.startsWith("#"));
results.blockDetail = {};
for (const [block, prefix] of [["8", "block8_"], ["9", "block9_"]]) {
  const files = readdirSync(fx).filter((f) => f.startsWith(prefix)).sort();
  const steps = loadTranscript(files.map((f) => join(fx, f)));
  const r = new Reasoner(G);
  const warm = block === "9" ? [...prelude, ...loadTranscript(join(fx, "block8_p34-37.txt")).map((x) => x.input)] : prelude;
  for (const s of warm) r.tell(s);
  let total = 0, matched = 0, extra = 0, inSet = 0;
  const detail = [];
  for (const st of steps) {
    const produced = r.tell(st.input).filter((o) => o.sentence);
    const sections = [...new Set([...st.expected.map((e) => e.section), ...produced.map((o) => SECTION[o.type] || o.type)])];
    for (const sec of sections) {
      const exp = st.expected.filter((e) => e.section === sec).map((e) => e.line);
      const got = produced.filter((o) => (SECTION[o.type] || o.type) === sec).map((o) => o.sentence);
      const common = lcs(exp, got);
      total += exp.length; matched += common.length; extra += got.length - common.length;
      inSet += exp.filter((l) => got.includes(l)).length;
      const cs = new Set(common);
      detail.push({ input: st.input, section: sec, expected: exp.length, matched: common.length,
                    missing: exp.filter((l) => !got.includes(l)), outOfOrder: exp.filter((l) => got.includes(l) && !cs.has(l)),
                    extra: got.filter((l) => !exp.includes(l)), expectedLines: exp, producedLines: got });
    }
  }
  results.blocks[block] = { expectedLines: total, matchedLines: matched, presentAnyOrder: inSet, extraLines: extra, pass: total > 0 && matched === total && extra === 0 };
  results.blockDetail[block] = detail;
}

writeFileSync(join(here, "results.json"), JSON.stringify(results, null, 1));

// Console report
const defs = ["1", "2", "3", "4", "5a", "5b", "6a", "6b", "7", "8", "9", "10", "11", "12", "13", "14"];
let defPass = 0;
for (const d of defs) {
  const cs = results.cases.filter((c) => c.def === d);
  const ok = cs.length > 0 && cs.every((c) => c.pass);
  if (ok) defPass++;
  console.log((ok ? "PASS" : "FAIL") + "  definition " + d);
  for (const c of cs)
    for (const k of c.checks) {
      if (k.forbid) { console.log("      " + (k.pass ? "ok  " : "BAD ") + c.id + " must not generate /" + k.forbid + "/" + (k.pass ? "" : " got " + JSON.stringify(k.generated))); continue; }
      console.log("      " + (k.pass ? "ok  " : "miss") + " " + c.id + " [" + k.type + "] expected: " + k.sentence);
      if (!k.pass) console.log("           generated: " + JSON.stringify(k.generated));
    }
}
const units = defs.length; // 16 rows; 5 and 6 are split into halves
console.log("");
console.log("Definitions passing: " + defPass + " of " + units + " rows (5a/5b/6a/6b are halves; 14 definitions total)");
console.log("Held-out generalization cases: " + heldout.filter((h) => h.pass).length + "/" + heldout.length + " pass" +
  heldout.filter((h) => !h.pass).map((h) => "  FAIL " + h.id + " " + JSON.stringify(h.checks.filter((k) => !k.pass).map((k) => k.sentence))).join(""));
console.log("Example open-class words found in program source: " + (leaks.length ? leaks.join(", ") : "none"));
if (defPass < units || !results.blocks["8"].pass || !results.blocks["9"].pass) process.exitCode = 1;
for (const b of ["8", "9"]) {
  const x = results.blocks[b];
  console.log("Block " + b + ": " + (x.pass ? "PASS" : "FAIL") + " (" + x.matchedLines + "/" + x.expectedLines + " screenshot lines matched in order; " + x.presentAnyOrder + " present in the right step and section in any order; " + x.extraLines + " extra lines)");
}

// Order-independence and rename-mutation tests (REVIEW.md), run as part of the harness.
if (!process.env.CNL_INNER) {
  const { execFileSync } = await import("node:child_process");
  for (const t of ["tests/order.mjs", "tests/rename.mjs"]) {
    let out;
    try { out = execFileSync("node", [t], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8", env: { ...process.env, CNL_INNER: "1" } }); }
    catch (e) { out = e.stdout || String(e); }
    for (const l of out.split("\n")) if (/^(Order invariance|Review counter-examples|Rename test|ORDER-DEPENDENT|FAIL)/.test(l)) console.log(l);
  }
}
