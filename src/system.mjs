import { makeParser } from "./core/parse.mjs";
import { makeGenerator } from "./core/generate.mjs";
import { KnowledgeBase, saturate, archive, conflictOf, phraseKey, same, classifications } from "./logic.mjs";

const SILENT = new Set(["nameGender", "reportRequest", "isaAll"]);

// One session of the reasoner for one language grammar. Starts empty: all
// knowledge, including plural forms, comes from the sentences told to it.
export class Reasoner {
  constructor(grammar) {
    this.grammar = grammar;
    this.parse = makeParser(grammar);
    this.realiseWith = makeGenerator(grammar);
    this.kb = new KnowledgeBase(grammar);
    this.lexicon = { plural: new Map() };
  }

  realise(c, fields) { return this.realiseWith(c, fields, this.lexicon); }

  // [{construction, sentence}] for a fact; options: view, except, all.
  renderings(atom, fields, { view, except, all } = {}) {
    const out = [];
    for (const c of this.grammar.constructions) {
      if (c.atom !== atom || (view && c.view !== view) || c.view === except) continue;
      const s = this.realise(c, fields);
      if (s) { out.push({ c, s }); if (!all) break; }
    }
    return out;
  }
  sentence(fact, view) {
    const v = view || (fact.origin === "given" ? fact.view : undefined);
    const r = this.renderings(fact.atom, fact.fields, { view: v });
    return (r[0] || this.renderings(fact.atom, fact.fields)[0] || {}).s;
  }

  knownNouns() {
    const s = new Set();
    const visit = (v) => {
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && v.words && !v.proper && !v.candidates) s.add(phraseKey(v));
    };
    for (const f of this.kb.facts.values()) Object.values(f.fields).forEach(visit);
    return s;
  }

  learnPlural(singularWords, surface, notices) {
    const singular = singularWords.join(" ").toLowerCase();
    if (!this.lexicon.plural.has(singular)) {
      this.lexicon.plural.set(singular, surface);
      notices.push(this.grammar.messages.enteredUnknownPlural(surface.join(" ")));
    }
  }

  // Plural nouns typed by the user: pick the singular that is already known, learn the plural.
  resolvePlurals(fields, notices) {
    const known = this.knownNouns();
    for (const [k, v] of Object.entries(fields)) {
      if (!v || !v.candidates) continue;
      const pick = v.candidates.find((c) => known.has(c.join(" ").toLowerCase())) || v.candidates[0];
      this.learnPlural(pick, v.surface, notices);
      fields[k] = { words: pick, proper: false, number: "pl", cat: "noun" };
    }
  }

  tell(sentence) {
    const parsed = this.parse(sentence);
    if (!parsed) return [{ type: "not-understood", sentence: null }];
    const kb = this.kb;
    kb.turn++;
    kb.answered = [];
    if (parsed.atom === "reportRequest") return this.report(parsed.fields.topic.words);
    const text = sentence.trim();
    const sections = { confirmed: [], answered: [], concluded: [], conclusion: [], assumption: [], question: [], notice: [], conflict: [] };
    const seen = new Set([normalise(text)]);
    const emit = (type, s, force, fact) => {
      if (!s || (!force && seen.has(normalise(s)))) return;
      seen.add(normalise(s));
      sections[type].push({ s, fact });
    };

    const conflict = conflictOf(kb, parsed);
    if (conflict) {
      emit("conflict", this.sentence(conflict), true);
      return flatten(sections);
    }
    this.resolvePlurals(parsed.fields, sections.notice);

    let given = null, entered = null, existingBefore = null;
    if (parsed.atom === "isaAll") {
      for (const c of parsed.fields.classes)
        kb.add("isa", { subject: parsed.fields.subject, class: c, tense: parsed.fields.tense }, "given", [], { view: "plain" });
    } else {
      const existing = kb.get(parsed.atom, parsed.fields);
      existingBefore = existing ? { origin: existing.origin } : null;
      const wasDerived = existing && existing.origin === "derived";
      const r = kb.add(parsed.atom, parsed.fields, "given", [], { view: parsed.view });
      if (r && r.status === "new") given = r.fact;
      entered = r ? r.fact : null;
      if (wasDerived && existing.sentence) emit("confirmed", existing.sentence, true);
      if (existing && !wasDerived) {
        existing.view = existing.view || parsed.view;
        // Re-entering a known sentence refreshes what it directly justifies.
        let p = -1000;
        for (const f of kb.facts.values())
          if (f.justs.some((j) => j.some((it) => it.key === existing.key))) { f.turn = kb.turn; f.outPos = p++; kb.renew(f); }
      }
    }
    // Individuals the entered sentence is about, in sentence order.
    // The concept the entered generalization is about; individual consequences are drawn around it.
    kb.focus = ["subclass", "partition"].includes(parsed.atom) ? { sub: parsed.fields.sub,
      nounSpec: parsed.atom === "partition" ? parsed.fields.options.every((o) => o.cat === "noun") : !parsed.fields.negative && parsed.fields.super.cat === "noun",
      options: parsed.atom === "partition" ? parsed.fields.options : [] } : null;
    kb.assertedNow = [];
    for (const v of Object.values(parsed.fields)) for (const p of [].concat(v)) if (p && p.proper) kb.assertedNow.push(p);
    const archived = parsed.atom === "role" ? archive(kb, parsed.fields) : [];
    const changed = saturate(kb);

    // What the entered sentence (newly or again) justifies counts as discussed now.
    if (entered && !(existingBefore && existingBefore.origin === "given")) {
      let p = -500;
      for (const f of kb.facts.values())
        if (f.origin === "derived" && f.turn < kb.turn && f.justs.some((j) => j.some((it) => it.key === entered.key))) { f.turn = kb.turn; f.outPos = p++; kb.renew(f); }
    }
    for (const q of kb.answered) emit("answered", q.sentence || this.sentence(q), true);
    for (const a of archived) emit("conclusion", this.renderings(a.atom, a.fields, { view: "possessive" })[0].s);
    for (const { fact: f, status } of changed) {
      if (f.silent || SILENT.has(f.atom)) continue;
      const s = this.sentence(f);
      if (!s) continue;
      f.sentence = f.sentence || s;
      const type = status === "upgraded" ? "concluded" : f.atom === "openQuestion" ? "question" : (f.fields.level || 0) > 0 ? "assumption" : "conclusion";
      emit(type, s, false, f);
    }
    // Direct conversion: the entered fact in every other view the grammar has for it.
    // A grouped conclusion about the same holder and role replaces the single restatement.
    const subsumed = given && parsed.atom === "role" && changed.some(({ fact: d }) => d.atom === "roleGroup" &&
      same(d.fields.holder, parsed.fields.holder) && same(d.fields.role, parsed.fields.role));
    if (given && !archived.length && !subsumed)
      for (const { s } of this.renderings(given.atom, given.fields, { all: true, except: parsed.view })) {
        emit("conclusion", s);
        given.sentence = given.sentence || s;
      }
    const inputSubject = parsed.fields.sub || parsed.fields.subject || null;
    for (const t of ["concluded", "conclusion", "assumption", "question"]) sections[t] = this.orderOutputs(sections[t], inputSubject);
    let pos = 0;
    for (const t of ORDER) for (const x of sections[t]) if (x && x.fact && x.fact.outPos === undefined) { x.fact.outPos = pos++; x.fact.bornPos = x.fact.outPos; }
    return flatten(sections);
  }

  // Output order (presentation only): facts about the entered sentence's subject first; then,
  // most recently discussed concept first, each concept's facts followed by the facts of the
  // individuals that certainly belong to it; individuals of the entered subject last.
  orderOutputs(items, S) {
    const kb = this.kb;
    const recency = new Map();
    for (const f of kb.facts.values()) {
      if (f.origin !== "given") continue;
      for (const k of ["sub", "subject", "filler", "holder", "owner", "member"]) {
        const v = f.fields[k];
        if (v && v.words) recency.set(phraseKey(v), Math.max(recency.get(phraseKey(v)) || 0, f.turn));
      }
    }
    const rec = (p) => (p ? recency.get(phraseKey(p)) || 0 : 0);
    const isGeneral = (f) => f && (f.atom === "subclass" || f.atom === "partition");
    const subj = (f) => f.fields.sub || f.fields.subject || f.fields.member || f.fields.owner || f.fields.filler || f.fields.holder || null;
    const general = items.filter((x) => x.fact && isGeneral(x.fact));
    const groups = [...new Set(general.map((x) => phraseKey(subj(x.fact))))].filter((g) => !S || g !== phraseKey(S));
    const groupPhrase = new Map(general.map((x) => [phraseKey(subj(x.fact)), subj(x.fact)]));
    groups.sort((a, b) => rec(groupPhrase.get(b)) - rec(groupPhrase.get(a)));
    const classesOf = (who, certainOnly) => classifications(kb).filter((c) => same(c.subject, who) && (!certainOnly || c.level === 0)).map((c) => phraseKey(c.cls));
    const rank = (x) => {
      if (!x.fact) return [9e9, 0, 0];
      const s = subj(x.fact);
      if (isGeneral(x.fact)) {
        if (S && same(s, S)) return [0, 0, x.fact.seq];
        return [2 + 2 * groups.indexOf(phraseKey(s)), 0, x.fact.seq];
      }
      if (!s) return [9e9, 0, x.fact.seq];
      for (const certain of [true, false]) {
        const cls = classesOf(s, certain);
        if (S && cls.includes(phraseKey(S)) && certain) return [1e9, -rec(s), x.fact.seq];
        const gi = groups.findIndex((g) => cls.includes(g));
        if (gi >= 0) return [3 + 2 * gi, -rec(s), x.fact.seq];
      }
      // Individuals only assumed to be of the entered concept take their place among the concept
      // groups by how recently they were discussed.
      if (S && classesOf(s, false).includes(phraseKey(S))) {
        const k = groups.filter((g) => rec(groupPhrase.get(g)) > rec(s)).length;
        return [k < groups.length ? 1 + 2 * k : 1e9, -rec(s), x.fact.seq];
      }
      return [1, -rec(s), x.fact.seq];
    };
    // Within one subject: positive statements first; negative statements about recently
    // discussed nouns before older ones; for individuals, negated adjectives come last,
    // for concepts they come first; in assumptions about concepts, negatives come first.
    // Questions with adjective options come first.
    // Age trail of a concept's statement: when the newest outside knowledge it was first derived from
    // was born, then the same for that knowledge, and so on (newest first when compared).
    // For an individual: the age trail of the general rule its statement came from; a rule drawn
    // only from the concept's own knowledge counts as oldest.
    const ruleTrail = (f) => {
      const first = (f.justs[0] || []).map((it) => kb.facts.get(it.key)).filter(Boolean);
      const rule = first.find((p) => p.atom === "subclass");
      if (!rule) return [0];
      const t = ageTrail(rule);
      return [rule.born ?? rule.turn, ...(t.length === 1 && t[0] === 1e9 ? [0] : t)];
    };
    const ageTrail = (f, depth = 4) => {
      const first = (f.justs[0] || []).map((it) => kb.facts.get(it.key)).filter(Boolean);
      const outside = first.filter((p) => !same(subj(p), subj(f)));
      if (!outside.length || depth === 0) return [1e9];
      const p = outside.reduce((a, b) => ((b.born ?? b.turn) > (a.born ?? a.turn) ? b : a));
      return [p.born ?? p.turn, ...ageTrail(p, depth - 1)];
    };
    const cmpTrail = (a = [], b = []) => {
      for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (b[i] ?? -1) - (a[i] ?? -1); if (d) return d; }
      return 0;
    };
    const inner = (x) => {
      const f = x.fact;
      if (!f) return [0, 0];
      if (f.atom === "openQuestion") return [f.fields.options.every((o) => o.cat === "adjective") ? 0 : 1, 0];
      const pred = f.fields.super || f.fields.class;
      if (!pred) return [0, 0];
      const neg = !!f.fields.negative, adj = pred.cat === "adjective", assumed = (f.fields.level || 0) > 0;
      if (isGeneral(f)) {
        if (assumed) return [neg ? 0 : 1, 0];
        if (!neg) return [0, 0];
        // Exclusions of a concept follow the age of the outside knowledge they were first derived
        // from, newest first; one derived from the concept alone comes first.
        return [1, 0, ageTrail(f)];
      }
      if (!neg) {
        {
          // A positive statement that can be drawn from a class the individual got in the same step
          // comes after its negative statements.
          const fresh = f.justs.some((j) => j.map((it) => kb.facts.get(it.key)).some((p) => p && p.atom === "isa" && same(p.fields.subject, f.fields.subject) && p.origin === "derived" && p.born === f.born));
          if (fresh) return [4, 0];
        }
        return [0, 0];
      }
      // Negative statements about an individual: by the age trail of the rule they came from, newest first.
      return [2, 0, ruleTrail(f)];
    };
    return items.map((x) => ({ x, r: rank(x), i: inner(x) }))
      .sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1] || a.i[0] - b.i[0] || a.i[1] - b.i[1] || cmpTrail(a.i[2], b.i[2]) || a.r[2] - b.r[2]).map((y) => y.x);
  }

  // ---- justification reports ----
  itemSentence(j) {
    const f = this.kb.facts.get(j.key);
    return f ? this.sentence(f, j.view) : null;
  }

  report(topicWords) {
    const kb = this.kb;
    const out = [];
    let topic = topicWords.join(" ").toLowerCase();
    // Plural topics: map to the known singular; an unknown plural is learned and noticed.
    const phrases = new Set();
    const visit = (v) => { if (Array.isArray(v)) v.forEach(visit); else if (v && v.words) phrases.add(phraseKey(v).toLowerCase()); };
    for (const f of kb.facts.values()) Object.values(f.fields).forEach(visit);
    const tailMatch = (words) => {
      const w = words.join(" ").toLowerCase();
      return w === topic || w.endsWith(" " + topic);
    };
    if (!phrases.has(topic) && ![...phrases].some((p) => p.endsWith(" " + topic))) {
      const last = topicWords[topicWords.length - 1];
      for (const c of this.grammar.singularCandidates(last.toLowerCase())) {
        const sg = topicWords.slice(0, -1).map((w) => w.toLowerCase()).concat(c);
        if (phrases.has(sg.join(" "))) {
          const notices = [];
          this.learnPlural(sg, topicWords, notices);
          for (const n of notices) out.push({ type: "notice", sentence: n });
          topic = sg.join(" ");
          break;
        }
      }
    }
    const subsumedRole = (f) => f.atom === "role" && kb.all("roleGroup").some((g) => same(g.fields.holder, f.fields.holder) &&
      same(g.fields.role, f.fields.role) && g.fields.fillers.some((x) => same(x, f.fields.filler)));
    const subsumedMulti = (f) => f.atom === "role" && (f.fields.level || 0) > 0 && kb.all("roleMulti").some((g) => same(g.fields.filler, f.fields.filler) &&
      same(g.fields.role, f.fields.role) && g.fields.holders.some((x) => same(x, f.fields.holder)));

    const entries = [];
    for (const f of kb.facts.values()) {
      if (f.silent || SILENT.has(f.atom) || f.answered) continue;
      // Joint possession is told from the owner the report is about.
      let fields = f.fields;
      if (f.atom === "jointPossession") {
        const own = fields.owners, at = own.findIndex((o) => tailMatch(o.words));
        if (at > 0) fields = { ...fields, owners: [own[at], ...own.filter((_, i) => i !== at)] };
      }
      for (const { c, s } of this.renderings(f.atom, fields, { all: true })) {
        if (f.origin === "given" && c.view === f.view) continue;
        if (!this.subjectMatches(c, f.fields, topic, tailMatch)) continue;
        if (subsumedRole(f)) break;
        if (subsumedMulti(f) && c.view === "member") break;
        entries.push({ f, s });
        break;
      }
    }
    // Report order follows how specifications are stored: newest creation sentence first. A
    // specification stored again in a later sentence (new justification, or re-justified by the
    // entered sentence) counts as created in that sentence. Within one sentence, facts shown in
    // that sentence keep their output order; otherwise storage order.
    entries.sort((a, b) => b.f.created - a.f.created || (a.f.created === a.f.turn && b.f.created === b.f.turn ? (a.f.outPos ?? 1e9) - (b.f.outPos ?? 1e9) : 0) || a.f.stamp - b.f.stamp);
    const m = this.grammar.messages;
    const block = (e) => {
      const lines = [e.s.replace(/([.?])$/, "$1") + " " + m.because];
      let justs = e.f.origin === "given" ? [[{ key: e.f.key, view: e.f.view }]] : e.f.justs;
      // For individuals: the justification resting on the older general rule comes first.
      if (["subclass", "partition"].includes(e.f.atom) && justs.length > 1) {
        // For concepts: the justification built on the most recently derived knowledge comes first.
        const newestSeq = (j) => Math.max(0, ...j.map((it) => kb.facts.get(it.key)).filter(Boolean).map((f) => f.seq));
        {
          // A concept's derived exclusion gets its reasons in the order the concept's superclass
          // specifications are walked: newest stored first. A route through an adjective counts at
          // the position of the superclass specification that gave the concept that adjective.
          const fs = (j) => j.map((it) => kb.facts.get(it.key)).filter(Boolean);
          const via = (j) => {
            const ps = fs(j), subj = ps.find((p) => same(p.fields.sub, e.f.fields.sub)), rule = ps.find((p) => p !== subj);
            if (ps.length !== 2 || e.f.atom !== "subclass" || !subj || !rule) return null;
            if (subj.origin === "given") return rule;
            const k = (subj.justs[0] || []).map((it) => kb.facts.get(it.key)).filter(Boolean).find((p) => !same(p.fields.sub, e.f.fields.sub));
            return k || rule;
          };
          justs = justs.map((j, i) => ({ j, i, v: via(j), n: newestSeq(j) })).sort((x, y) => (x.v && y.v ? (y.v.created - x.v.created || y.v.stamp - x.v.stamp) : 0) || y.n - x.n || x.i - y.i).map((x) => x.j);
        }
      }
      if (!["subclass", "partition", "openQuestion"].includes(e.f.atom) && justs.length > 1) {
        const facts = (j) => j.map((it) => kb.facts.get(it.key)).filter(Boolean);
        const age = (j) => Math.max(0, ...facts(j).filter((f) => ["subclass", "partition"].includes(f.atom)).map((f) => f.born));
        const newest = (j) => Math.max(0, ...facts(j).map((f) => f.born));
        // Among equally old rules, a route through a class comes before a route through an adjective.
        const viaAdj = (j) => { const f = facts(j)[0]; return f && f.atom === "isa" && f.fields.class && f.fields.class.cat === "adjective" ? 1 : 0; };
        // Equally old rules: the one shown first in the step that produced it was derived first, so its
        // justification was attached first.
        const rulePos = (j) => Math.max(-1e9, ...facts(j).filter((f) => ["subclass", "partition"].includes(f.atom)).map((f) => f.bornPos ?? -1e9));
        const ruleSeq = (j) => Math.max(0, ...facts(j).filter((f) => ["subclass", "partition"].includes(f.atom)).map((f) => f.seq));
        // Routes through classes the individual got in the same step as this statement follow the
        // order in which it got those classes.
        const freshSeq = (j) => { const p = facts(j).find((g) => g.atom === "isa" && same(g.fields.subject, e.f.fields.subject) && g.origin === "derived" && g.born === e.f.born); return p ? p.seq : null; };
        justs = justs.map((j, i) => ({ j, i, a: age(j), v: viaAdj(j), s: ruleSeq(j), o: rulePos(j), n: newest(j), f: freshSeq(j) }))
          .sort((x, y) => (x.f !== null && y.f !== null ? x.f - y.f : 0) || x.a - y.a || x.v - y.v || x.o - y.o || x.s - y.s || x.n - y.n || x.i - y.i).map((x) => x.j);
      }
      // In a grouping, the statement about the report's subject is cited first.
      if (["groupIsa", "jointPossession"].includes(e.f.atom))
        justs = justs.map((j) => {
          const mentions = (it) => { const f = kb.facts.get(it.key); return f && Object.values(f.fields).some((v) => [].concat(v).some((p) => p && p.words && phraseKey(p).toLowerCase() === topic)); };
          return [...j.filter(mentions), ...j.filter((it) => !mentions(it))];
        });
      justs.forEach((j, i) => {
        if (i > 0) lines.push(m.alternative);
        for (const it of j) { const s = this.itemSentence(it); if (s) lines.push(m.item(s)); }
      });
      return lines;
    };
    const sec = (type, pred) => {
      for (const e of entries.filter(pred)) for (const l of block(e)) out.push({ type, sentence: l });
    };
    sec("conclusion", (e) => e.f.atom !== "openQuestion" && !(e.f.fields.level > 0));
    sec("assumption", (e) => e.f.atom !== "openQuestion" && e.f.fields.level > 0);
    sec("question", (e) => e.f.atom === "openQuestion");
    return out;
  }

  // The subject of a view: the phrases before the verb (or, for a question, the phrase after it).
  subjectMatches(c, fields, topic, tailMatch) {
    const vi = c.elems.findIndex((e) => e.verb);
    const region = vi === 0 ? c.elems.slice(1, 2) : c.elems.slice(0, vi);
    const words = [];
    for (const e of region) {
      if (e.w) words.push(e.w);
      const v = e.slot ? fields[e.slot] : e.list ? fields[e.list] : e.quoted ? fields[e.quoted] : null;
      if (!v) continue;
      const items = Array.isArray(v) ? v : [v];
      if (items.some((p) => phraseKey(p).toLowerCase() === topic)) return true;
      if (!Array.isArray(v)) words.push(...v.words);
    }
    return words.length > 1 && tailMatch(words);
  }
}

const ORDER = ["confirmed", "answered", "conflict", "concluded", "conclusion", "assumption", "question", "notice"];
function flatten(sections) {
  const out = [];
  for (const t of ORDER) for (const x of sections[t]) out.push({ type: t, sentence: typeof x === "string" ? x : x.s });
  return out;
}
const normalise = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
