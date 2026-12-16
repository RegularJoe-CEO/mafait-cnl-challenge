// Language-independent knowledge base and reasoning. Facts are atoms: a type
// name plus role-labelled fields (phrases, lists of phrases, tense, level).
// The only words stored are the ones the user typed into slots, plus the
// gender keys the grammar exposes (grammar.genders).
//
// Atom types (the logic schema shared by every language grammar):
//   role            {filler, role, holder, definite?, status?}  filler fills a role of holder
//   roleMulti       {filler, role, holders[]}   one filler, same role, several holders
//   roleGroup       {holder, role, count, fillers[]}
//   roleVacancy     {holder, role}
//   part            {whole, parts[]}            every whole has each part
//   characteristic  {kind, property}            every kind of kind has a property
//   hasValue        {owner, property, value, unit}
//   kindOf          {subject, kind}
//   subclass        {sub, super, negative?}     every sub is (not) a super (level > 0: "a sub is probably ...")
//   partition       {sub, options[]}            every sub is one of the options
//   isa             {subject, class, negative?} instance is (not) of a class (noun or adjective)
//   isaAll          {subject, classes[]}        checked against partitions, then split
//   groupIsa        {members[], class}
//   openQuestion    {subject, options[]}
//   possesses       {owner, object, count?}
//   jointPossession {owners[], object, count}
//   memberOf        {member, whole}
//   nameGender      {name, gender}              grammar-level guess, used only as a justification
// "level" is the assumption level: 0 certain, 1 probably, 2 possibly, 3 maybe.

export const MAX_LEVEL = 3;
export const phraseKey = (p) => (p.proper ? p.words.join(" ") : p.words.join(" ").toLowerCase());
export const same = (a, b) => !!a && !!b && phraseKey(a) === phraseKey(b);
const tenseOf = (f) => f.fields.tense || "present";
const levelOf = (f) => f.fields.level || 0;
const isAdj = (p) => p && p.cat === "adjective";
const isNoun = (p) => p && p.cat === "noun";
const U = (fact, view) => ({ fact, view });

export function atomKey(atom, fields) {
  const parts = [atom, fields.tense || "present", fields.negative ? "neg" : "pos"];
  for (const k of Object.keys(fields).sort()) {
    const v = fields[k];
    if (Array.isArray(v)) parts.push(k + "=" + (atom === "groupIsa" ? v.map(phraseKey).sort() : v.map(phraseKey)).join("+"));
    else if (v && v.words) parts.push(k + "=" + phraseKey(v));
    else if (typeof v === "number" && k !== "level") parts.push(k + "=" + v);
  }
  return parts.join("|");
}

export class KnowledgeBase {
  constructor(grammar) {
    this.grammar = grammar;
    this.facts = new Map();
    this.seq = 0;
    this.turn = 0;
    // Creation stamp: a specification that gets a new justification in a later sentence is stored
    // again (Thinknowlogy copies it), so its creation sentence and position become the current ones.
    this.stamp = 0;
    this.groupOrder = new Map();
    this.history = new Map();
    this.answered = [];
  }
  renew(f) { if (f.created !== this.turn) { f.created = this.turn; f.stamp = this.stamp++; } }
  get(atom, fields) { return this.facts.get(atomKey(atom, fields)); }
  all(atom) { return [...this.facts.values()].filter((f) => f.atom === atom); }
  // Adds a fact or a justification. uses = [{fact, view}].
  // Returns {fact, status: "new" | "upgraded" | "same"} or null when too uncertain.
  add(atom, fields, origin, uses, extra = {}) {
    const key = atomKey(atom, fields);
    const level = fields.level || 0;
    if (level > MAX_LEVEL) return null;
    const just = (uses || []).map((u) => ({ key: u.fact.key, view: u.view }));
    const sig = just.map((j) => j.key + "@" + (j.view || "")).join(",");
    const existing = this.facts.get(key);
    if (existing) {
      if (level < levelOf(existing)) {
        const was = levelOf(existing);
        existing.fields = { ...fields };
        existing.justs = just.length ? [just] : [];
        existing.sigs = new Set([sig]);
        if (origin === "given") existing.origin = "given";
        return { fact: existing, status: was > 0 && level === 0 ? "upgraded" : "same" };
      }
      // An exclusion is not re-justified by an exclusion derived after it in the turn it was born.
      const later = atom === "subclass" && fields.negative && (uses || []).some((u) => u.fact.origin === "derived" && u.fact.atom === "subclass" && u.fact.fields.negative && u.fact.born === existing.born && u.fact.seq > existing.seq);
      if (level === levelOf(existing) && just.length && !existing.sigs.has(sig) && !later) {
        existing.sigs.add(sig);
        // A justification that extends an existing one (more citations of the same kind) replaces it in place.
        const keys = new Set(just.map((j) => j.key));
        const i = existing.justs.findIndex((o) => o.length < just.length && o.every((it) => keys.has(it.key)));
        if (i >= 0) existing.justs[i] = just; else {
          // Only a justification with other premises stores the specification again.
          const dup = existing.justs.some((o) => o.length === just.length && o.every((it) => keys.has(it.key)));
          existing.justs.push(just);
          if (!dup) this.renew(existing);
        }
      }
      if (origin === "given" && existing.origin !== "given") { existing.origin = "given"; existing.view = extra.view; }
      return { fact: existing, status: "same" };
    }
    const fact = { key, atom, fields: { ...fields }, origin, turn: this.turn, born: this.turn, seq: this.seq++,
                   justs: just.length ? [just] : [], sigs: new Set([sig]), created: this.turn, stamp: this.stamp++, ...extra };
    this.facts.set(key, fact);
    return { fact, status: "new" };
  }
}

// All ways an instance is known to belong to a class: plain classifications and
// the classes implied by roles (a filler of role R is an R).
export function classifications(kb) {
  const out = [];
  for (const f of kb.all("isa"))
    if (!f.fields.negative) out.push({ subject: f.fields.subject, cls: f.fields.class, tense: tenseOf(f), level: levelOf(f), fact: f, view: f.origin === "given" ? f.view : undefined });
  for (const f of kb.all("role"))
    if (!f.archived) out.push({ subject: f.fields.filler, cls: f.fields.role, tense: tenseOf(f), level: levelOf(f), fact: f, view: levelOf(f) > 0 ? "possessive" : "member", relational: true });
  for (const f of kb.all("roleMulti"))
    out.push({ subject: f.fields.filler, cls: f.fields.role, tense: tenseOf(f), level: levelOf(f), fact: f, view: "member", relational: true, multi: true });
  return out.sort((a, b) => a.fact.seq - b.fact.seq);
}
const negations = (kb) => kb.all("isa").filter((f) => f.fields.negative);
const roleNouns = (kb) => new Set(kb.all("role").map((f) => phraseKey(f.fields.role)));
const subs = (kb, pred) => kb.all("subclass").filter(pred);

// Forward-chaining rules. Each returns candidates {atom, fields, uses:[{fact, view}]}.
export const rules = [
  // Def 2/4 helper: every W has P and Q  =>  (silently) a P is part of every W, a Q is part of every W.
  function splitParts(kb) {
    const out = [];
    for (const p of kb.all("part"))
      if (p.fields.parts.length > 1)
        for (const x of p.fields.parts) out.push({ atom: "part", fields: { whole: p.fields.whole, parts: [x] }, uses: [U(p)], silent: true });
    return out;
  },
  // Def 5a: a P is part of every W; X is a P  =>  X is part of a W.
  function memberOfWhole(kb) {
    const out = [];
    for (const p of kb.all("part")) {
      if (p.fields.parts.length !== 1) continue;
      // Assumed relations of one individual with the same role are cited together.
      const grouped = new Map();
      for (const c of classifications(kb)) {
        if (!same(p.fields.parts[0], c.cls)) continue;
        if (c.relational && !c.multi && c.level > 0) {
          const k = phraseKey(c.subject) + "|" + c.tense + "|" + c.level;
          if (!grouped.has(k)) grouped.set(k, { c, uses: [] });
          grouped.get(k).uses.push(U(c.fact, c.view));
          continue;
        }
        out.push({ atom: "memberOf", fields: { member: c.subject, whole: p.fields.whole, tense: c.tense, level: c.level + levelOf(p) }, uses: [U(c.fact, c.view), U(p, "part")] });
      }
      for (const g of kb.all("roleGroup"))
        if (same(p.fields.parts[0], g.fields.role))
          for (const x of g.fields.fillers)
            out.push({ atom: "memberOf", fields: { member: x, whole: p.fields.whole, tense: g.fields.tense, level: levelOf(p) }, uses: [U(g), U(p, "part")] });
      for (const { c, uses } of grouped.values())
        out.push({ atom: "memberOf", fields: { member: c.subject, whole: p.fields.whole, tense: c.tense, level: c.level + levelOf(p) }, uses: [...uses, U(p, "part")] });
    }
    return out;
  },
  // Def 5b: every W has P and Q; X is a P (no relation known)  =>  X has probably a Q.
  function complementPossession(kb) {
    const out = [];
    for (const p of kb.all("part"))
      for (const c of classifications(kb)) {
        if (c.relational || !p.fields.parts.some((x) => same(x, c.cls))) continue;
        for (const q of p.fields.parts)
          if (!same(q, c.cls))
            out.push({ atom: "possesses", fields: { owner: c.subject, object: q, tense: c.tense, level: c.level + levelOf(p) + 1 }, uses: [U(p), U(c.fact, c.view)] });
      }
    return out;
  },
  // Def 5b with a relation: every W has P and Q; X is a P of Y  =>  Y is probably a Q of X.
  function relationalComplement(kb) {
    const out = [];
    for (const p of kb.all("part")) {
      if (p.fields.parts.length < 2) continue;
      for (const r of kb.all("role")) {
        if (r.archived || !p.fields.parts.some((x) => same(x, r.fields.role))) continue;
        for (const q of p.fields.parts)
          if (!same(q, r.fields.role))
            out.push({ atom: "role", fields: { filler: r.fields.holder, role: q, holder: r.fields.filler, tense: r.fields.tense, level: levelOf(r) + levelOf(p) + 1 },
                       uses: [U(p), U(r, r.origin === "given" ? r.view : "member")] });
      }
      // Several individuals fill the same role of one holder  =>  the holder probably has the complementary role of all of them.
      const byHolder = new Map();
      for (const r of kb.all("role")) {
        if (r.archived || levelOf(r) !== 0 || !p.fields.parts.some((x) => same(x, r.fields.role))) continue;
        const k = phraseKey(r.fields.holder) + "|" + phraseKey(r.fields.role);
        if (!byHolder.has(k)) byHolder.set(k, []);
        byHolder.get(k).push(r);
      }
      for (const rs of byHolder.values()) {
        if (rs.length < 2) continue;
        for (const q of p.fields.parts)
          if (!same(q, rs[0].fields.role))
            out.push({ atom: "roleMulti", fields: { filler: rs[0].fields.holder, role: q, holders: rs.map((r) => r.fields.filler), tense: rs[0].fields.tense, level: levelOf(p) + 1 },
                       uses: [U(p), ...rs.map((r) => U(r, r.origin === "given" ? r.view : "member"))] });
      }
      for (const g of kb.all("roleGroup")) {
        if (!p.fields.parts.some((x) => same(x, g.fields.role))) continue;
        for (const q of p.fields.parts)
          if (!same(q, g.fields.role))
            out.push({ atom: "roleMulti", fields: { filler: g.fields.holder, role: q, holders: g.fields.fillers, tense: g.fields.tense, level: levelOf(g) + levelOf(p) + 1 }, uses: [U(p), U(g)] });
      }
      for (const g of kb.all("roleGroup")) {
        if (!p.fields.parts.some((x) => same(x, g.fields.role))) continue;
        for (const q of p.fields.parts)
          if (!same(q, g.fields.role))
            for (const f of g.fields.fillers)
              out.push({ atom: "role", fields: { filler: g.fields.holder, role: q, holder: f, tense: g.fields.tense, level: levelOf(g) + levelOf(p) + 1 }, uses: [U(p), U(g)] });
      }
    }
    return out;
  },
  // Def 6b: every W has P and Q; X has a P  =>  X is probably a Q.
  function complementClass(kb) {
    const out = [];
    for (const p of kb.all("part"))
      for (const h of kb.all("possesses")) {
        if (h.fields.count !== undefined || !p.fields.parts.some((x) => same(x, h.fields.object))) continue;
        for (const q of p.fields.parts)
          if (!same(q, h.fields.object))
            out.push({ atom: "isa", fields: { subject: h.fields.owner, class: q, tense: h.fields.tense, level: levelOf(h) + levelOf(p) + 1 }, uses: [U(p), U(h)] });
      }
    return out;
  },
  // Def 7: X has n O; Y has m O  =>  X and Y have n+m O together (same noun, singular or plural).
  function groupCountedPossession(kb) {
    const counted = kb.all("possesses").filter((f) => f.fields.count !== undefined && levelOf(f) === 0);
    const out = [];
    for (let a = 0; a < counted.length; a++)
      for (let b = a + 1; b < counted.length; b++) {
        const x = counted[a], y = counted[b];
        if (!same(x.fields.object, y.fields.object) || same(x.fields.owner, y.fields.owner) || tenseOf(x) !== tenseOf(y)) continue;
        const n = x.fields.count + y.fields.count;
        out.push({ atom: "jointPossession", fields: { owners: [x.fields.owner, y.fields.owner], object: { ...x.fields.object, number: n > 1 ? "pl" : "sg" },
                   count: n, tense: x.fields.tense }, uses: [U(x), U(y)] });
      }
    return out;
  },
  // Def 8: X is a C; Y is a C (certain, present, noun class)  =>  X and Y are Cs.
  function groupClassifications(kb) {
    const byClass = new Map();
    for (const c of classifications(kb)) {
      if (c.level !== 0 || c.tense !== "present" || !isNoun(c.cls)) continue;
      const k = phraseKey(c.cls);
      if (!byClass.has(k)) byClass.set(k, { cls: c.cls, members: [], uses: [] });
      const g = byClass.get(k);
      if (!g.members.some((m) => same(m, c.subject))) { g.members.push(c.subject); g.uses.push(U(c.fact, c.view)); }
    }
    const out = [];
    for (const [k, g] of byClass) {
      if (g.members.length < 2) continue;
      let order = kb.groupOrder.get(k);
      if (!order) order = [g.members[g.members.length - 1], ...g.members.slice(0, -1)];
      else {
        const fresh = g.members.filter((m) => !order.some((o) => same(o, m)));
        const reasserted = (kb.assertedNow || []).filter((a) => order.some((o) => same(o, a)));
        if (!fresh.length && reasserted.length > 1)
          order = [...reasserted, ...order.filter((o) => !reasserted.some((a) => same(a, o)))];
        order = [...order, ...fresh];
      }
      kb.groupOrder.set(k, order);
      const uses = order.map((m) => g.uses[g.members.findIndex((x) => same(x, m))]);
      out.push({ atom: "groupIsa", fields: { members: order, class: { ...g.cls, number: "pl" } }, uses });
      const existing = kb.get("groupIsa", { members: order, class: g.cls });
      if (existing) { existing.fields.members = order; existing.justs = [uses.map((u) => ({ key: u.fact.key, view: u.view }))]; }
      // A larger group replaces the smaller ones of the same class.
      for (const old of kb.all("groupIsa"))
        if (same(old.fields.class, g.cls) && old.fields.members.length < order.length) old.silent = true;
    }
    return out;
  },
  // Def 9: H has a R called X; H has a R called Y (indefinite roles)  =>  H has 2 Rs, called X and Y.
  function groupRoles(kb) {
    const groups = new Map();
    for (const f of kb.all("role")) {
      if (f.fields.definite || levelOf(f) !== 0 || tenseOf(f) !== "present" || f.archived) continue;
      const k = phraseKey(f.fields.holder) + "|" + phraseKey(f.fields.role);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(f);
    }
    const out = [];
    for (const fs of groups.values())
      if (fs.length > 1)
        out.push({ atom: "roleGroup", fields: { holder: fs[0].fields.holder, role: { ...fs[0].fields.role, number: "pl" }, count: fs.length,
                   fillers: fs.map((f) => f.fields.filler) }, uses: fs.map((f) => U(f, f.origin === "given" ? f.view : "member")) });
    return out;
  },
  // One filler, same role and level, several holders  =>  "X is probably a R of Y and Z".
  function groupHolders(kb) {
    const groups = new Map();
    for (const f of kb.all("role")) {
      if (f.archived || f.fields.definite) continue;
      const k = phraseKey(f.fields.filler) + "|" + phraseKey(f.fields.role) + "|" + tenseOf(f) + "|" + levelOf(f);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(f);
    }
    const out = [];
    for (const fs of groups.values())
      if (fs.length > 1 && levelOf(fs[0]) > 0)
        out.push({ atom: "roleMulti", fields: { filler: fs[0].fields.filler, role: fs[0].fields.role, holders: fs.map((f) => f.fields.holder),
                   tense: fs[0].fields.tense, level: levelOf(fs[0]) }, uses: fs.map((f) => U(f, "possessive")) });
    return out;
  },
  // X is probably a R of Y and Z  =>  Y has probably a R called X, Z has probably a R called X.
  function expandRoleMulti(kb) {
    const out = [];
    for (const g of kb.all("roleMulti"))
      for (const h of g.fields.holders)
        out.push({ atom: "role", fields: { filler: g.fields.filler, role: g.fields.role, holder: h, tense: g.fields.tense, level: levelOf(g) }, uses: [U(g)] });
    return out;
  },
  // Def 9 (reverse): H has n Rs, called X and Y  =>  X is a R of H, Y is a R of H.
  function expandRoleGroup(kb) {
    const out = [];
    for (const g of kb.all("roleGroup"))
      for (const x of g.fields.fillers)
        out.push({ atom: "role", fields: { filler: x, role: { ...g.fields.role, number: "sg" }, holder: g.fields.holder, tense: g.fields.tense }, uses: [U(g)] });
    return out;
  },
  // Def 10: X was a/the R of H, and no current R of H is known  =>  H has no R anymore.
  function vacancy(kb) {
    const out = [];
    const roles = kb.all("role");
    for (const f of roles) {
      if (tenseOf(f) !== "past" || levelOf(f) !== 0) continue;
      const current = roles.some((g) => tenseOf(g) === "present" && same(g.fields.holder, f.fields.holder) && same(g.fields.role, f.fields.role));
      if (!current) out.push({ atom: "roleVacancy", fields: { holder: f.fields.holder, role: f.fields.role }, uses: [U(f, "possessive")] });
    }
    return out;
  },

  // ---- generalizations ----
  // Genders exclude each other: every X is G1  =>  every X is not G2.
  function genderExclusion(kb) {
    const gs = Object.values(kb.grammar.genders || {});
    const out = [];
    for (const s of subs(kb, (f) => !f.fields.negative && levelOf(f) === 0 && isAdj(f.fields.super) && gs.includes(phraseKey(f.fields.super))))
      for (const g of gs)
        if (g !== phraseKey(s.fields.super))
          // From a derived gender, only a new exclusion is drawn (no extra reason for a known one).
          if (s.origin === "given" || !kb.get("subclass", { sub: s.fields.sub, super: { words: [g], proper: false, number: "sg", cat: "adjective" }, negative: true }))
          out.push({ atom: "subclass", fields: { sub: s.fields.sub, super: { words: [g], proper: false, number: "sg", cat: "adjective" }, negative: true }, uses: [U(s)] });
    return out;
  },
  // Chain: every X is a Y; every Y is (not) Z  =>  every X is (not) Z. Negative assumptions are not chained.
  function chainSubclass(kb) {
    const out = [];
    const all = kb.all("subclass");
    for (const a of all) {
      if (a.fields.negative || !isNoun(a.fields.super)) continue;
      for (const b of all) {
        if (!same(a.fields.super, b.fields.sub) || same(a.fields.sub, b.fields.super)) continue;
        if (b.fields.negative && levelOf(b) > 0) continue;
        out.push({ atom: "subclass", fields: { sub: a.fields.sub, super: b.fields.super, negative: b.fields.negative || undefined, level: levelOf(a) + levelOf(b) }, uses: [U(a), U(b)] });
      }
    }
    return out;
  },
  // Disjoint: every X is A; every Y is not A (A an adjective)  =>  every X is not a Y.
  function disjointSubclass(kb) {
    const out = [];
    const all = kb.all("subclass").filter((f) => levelOf(f) === 0);
    // Newest specifications first.
    for (const a of [...all].reverse()) {
      if (a.fields.negative || !isAdj(a.fields.super)) continue;
      for (const b of all)
        if (b.fields.negative && same(a.fields.super, b.fields.super) && !same(a.fields.sub, b.fields.sub))
          out.push({ atom: "subclass", fields: { sub: a.fields.sub, super: b.fields.sub, negative: true }, uses: [U(a), U(b)] });
    }
    return out;
  },
  // Common property: every P is O1 or O2; every option is (probably) (not) C  =>  every P is (probably) (not) C.
  function commonOfOptions(kb) {
    const out = [];
    for (const p of kb.all("partition")) {
      const per = p.fields.options.map((o) => subs(kb, (f) => same(f.fields.sub, o)));
      for (const first of per[0]) {
        if (same(first.fields.super, p.fields.sub) || p.fields.options.some((o) => same(o, first.fields.super))) continue;
        const match = per.map((list) => list.find((f) => same(f.fields.super, first.fields.super) && !!f.fields.negative === !!first.fields.negative));
        if (match.some((m) => !m)) continue;
        const level = Math.max(...match.map(levelOf));
        if (first.fields.negative && level > 0) continue;
        // The opposite of a common gender follows from that gender itself.
        const gs = Object.values(kb.grammar.genders || {});
        if (first.fields.negative && gs.includes(phraseKey(first.fields.super)) && level === 0) continue;
        out.push({ atom: "subclass", fields: { sub: p.fields.sub, super: first.fields.super, negative: first.fields.negative || undefined, level }, uses: [U(p), ...match.map((m) => U(m))] });
      }
    }
    return out;
  },
  // Lift: every P is O1 or O2; every O1 is C1; every O2 is C2 (same category)  =>  every P is C1 or C2.
  function liftPartition(kb) {
    const out = [];
    for (const p of kb.all("partition")) {
      if (p.fields.options.length !== 2) continue;
      const [o1, o2] = p.fields.options;
      for (const a of subs(kb, (f) => same(f.fields.sub, o1) && !f.fields.negative && levelOf(f) === 0))
        for (const b of subs(kb, (f) => same(f.fields.sub, o2) && !f.fields.negative && levelOf(f) === 0)) {
          if (same(a.fields.super, b.fields.super) || a.fields.super.cat !== b.fields.super.cat) continue;
          if (same(a.fields.super, p.fields.sub) || same(b.fields.super, p.fields.sub)) continue;
          out.push({ atom: "partition", fields: { sub: p.fields.sub, options: [a.fields.super, b.fields.super] }, uses: [U(p), U(b), U(a)] });
        }
    }
    return out;
  },
  // Every P is A1 or A2 (adjectives, P not a relational noun); every X is A1  =>  a X is probably a P.
  function adjectivePartitionMembership(kb) {
    const out = [];
    const rn = roleNouns(kb);
    for (const p of kb.all("partition")) {
      if (!p.fields.options.every(isAdj) || rn.has(phraseKey(p.fields.sub))) continue;
      // only for nouns that are themselves options of a noun partition
      const optionNouns = kb.all("partition").filter((q) => q.fields.options.every(isNoun)).flatMap((q) => q.fields.options);
      // Only an entered adjective specification makes its noun a probable member.
      for (const s of subs(kb, (f) => f.origin === "given" && !f.fields.negative && levelOf(f) === 0 && p.fields.options.some((o) => same(o, f.fields.super))))
        if (!same(s.fields.sub, p.fields.sub) && optionNouns.some((o) => same(o, s.fields.sub)))
          out.push({ atom: "subclass", fields: { sub: s.fields.sub, super: p.fields.sub, level: 1 }, uses: [U(p), U(s)] });
    }
    return out;
  },
  // Every P is O1 or O2 (nouns)  =>  a O1 is probably not a O2, and vice versa.
  function optionsExclusion(kb) {
    const out = [];
    for (const p of kb.all("partition")) {
      if (!p.fields.options.every(isNoun)) continue;
      for (const a of p.fields.options)
        for (const b of p.fields.options)
          if (!same(a, b)) out.push({ atom: "subclass", fields: { sub: a, super: b, negative: true, level: 1 }, uses: [U(p)] });
    }
    return out;
  },

  // ---- instances ----
  // Def 11 and chains: X is/was a C; every C is (not) D  =>  X is/was (not) D.
  function inheritClass(kb) {
    const out = [];
    for (const c of classifications(kb)) {
      if (!isNoun(c.cls)) continue;
      for (const s of subs(kb, (f) => same(f.fields.sub, c.cls)))
        out.push({ atom: "isa", instance: "inherit", fields: { subject: c.subject, class: s.fields.super, negative: s.fields.negative || undefined, tense: c.tense, level: c.level + levelOf(s) }, uses: [U(c.fact, c.view), U(s)] });
    }
    return out;
  },
  // X is A (adjective); every Y is not A  =>  X is not a Y.
  function disjointInstance(kb) {
    const out = [];
    for (const c of classifications(kb)) {
      if (!isAdj(c.cls)) continue;
      for (const s of subs(kb, (f) => f.fields.negative && levelOf(f) === 0 && same(f.fields.super, c.cls)))
        out.push({ atom: "isa", instance: "adjective", fields: { subject: c.subject, class: s.fields.sub, negative: true, tense: c.tense, level: c.level }, uses: [U(c.fact, c.view), U(s)] });
    }
    return out;
  },
  // X is a P; every P is O1 or O2 (nouns); exactly one option has the gender the grammar guesses
  // from X's proper-noun ending  =>  X is possibly that option.
  function genderGuess(kb) {
    const out = [];
    const guessOf = kb.grammar.properNounGender;
    if (!guessOf) return out;
    for (const c of classifications(kb)) {
      const g = c.subject.proper && c.level === 0 ? guessOf(c.subject.words) : null;
      if (!g) continue;
      const gword = kb.grammar.genders[g];
      for (const p of kb.all("partition")) {
        if (!same(p.fields.sub, c.cls) || !p.fields.options.every(isNoun)) continue;
        const fits = p.fields.options.filter((o) => subs(kb, (f) => same(f.fields.sub, o) && !f.fields.negative && levelOf(f) === 0 && phraseKey(f.fields.super) === gword).length);
        if (fits.length !== 1) continue;
        const ng = kb.add("nameGender", { name: c.subject, gender: { words: [gword], proper: false, number: "sg", cat: "adjective" }, level: 1 }, "derived", []);
        ng.fact.silent = true;
        out.push({ atom: "isa", fields: { subject: c.subject, class: fits[0], tense: c.tense, level: c.level + 2 }, uses: [U(c.fact, c.view), U(p), U(ng.fact)] });
      }
    }
    return out;
  },
  // Every kind of K has a specific P; X has a P of n U  =>  X is probably a kind of K.
  function kindByCharacteristic(kb) {
    const out = [];
    for (const c of kb.all("characteristic"))
      for (const h of kb.all("hasValue"))
        if (same(c.fields.property, h.fields.property))
          out.push({ atom: "kindOf", fields: { subject: h.fields.owner, kind: c.fields.kind, level: 1 }, uses: [U(c, "possessive"), U(h)] });
    return out;
  },
  // Def 12: X is a P; every P is O1 or O2; nothing known about the options  =>  "Is X O1 or O2?"
  function askPartition(kb) {
    const out = [];
    const rn = roleNouns(kb);
    const cls = classifications(kb);
    const negs = negations(kb);
    for (const c of cls) {
      if (c.tense !== "present") continue;
      for (const p of kb.all("partition")) {
        if (!same(c.cls, p.fields.sub) || p.fields.options.some((o) => rn.has(phraseKey(o)))) continue;
        if (p.origin !== "given" && p.fields.options.every(isNoun)) continue;
        const known = p.fields.options.some((o) => cls.some((k) => same(k.subject, c.subject) && same(k.cls, o)) ||
                                                 negs.some((n) => same(n.fields.subject, c.subject) && same(n.fields.class, o)));
        if (known) continue;
        // The user is asked about what they entered only when they enter it; later questions
        // come from knowledge the system derived itself.
        const fields = { subject: c.subject, options: p.fields.options };
        // (A relation entered from the other side was converted by the system: that view is its own conclusion.)
        const enteredAsSuch = c.fact.origin === "given" && (!c.relational || c.view === c.fact.view);
        if (enteredAsSuch && p.origin === "given" && c.fact.born !== kb.turn && !kb.get("openQuestion", fields)) continue;
        out.push({ atom: "openQuestion", fields: { subject: c.subject, options: p.fields.options }, uses: [U(c.fact, c.view), U(p)] });
      }
    }
    return out;
  },
  // Def 13: open question "Is X O1 or O2?" and X is not one option  =>  the other option.
  // As defined: excluding the first option concludes the second; excluding the second
  // only assumes (probably) the first.
  function answerQuestion(kb) {
    const out = [];
    for (const q of kb.all("openQuestion")) {
      if (q.answered) continue;
      const opts = q.fields.options;
      const negFacts = opts.map((o) => negations(kb).find((f) => levelOf(f) === 0 && same(f.fields.subject, q.fields.subject) && same(f.fields.class, o)));
      if (opts.length !== 2 || negFacts.filter(Boolean).length !== 1) continue;
      const neg = negFacts[0] || negFacts[1];
      const remaining = negFacts[0] ? opts[1] : opts[0];
      q.answered = true;
      kb.answered.push(q);
      const base = q.justs[0] ? q.justs[0].map((j) => ({ fact: kb.facts.get(j.key), view: j.view })) : [];
      out.push({ atom: "isa", fields: { subject: q.fields.subject, class: remaining, level: negFacts[0] ? 0 : 1 }, uses: [...base, U(neg)] });
    }
    return out;
  },
];

// Def 12 conflict: "X is a O1 and a O2" while every C is O1 or O2. Returns the conflicting fact.
export function conflictOf(kb, parsed) {
  if (parsed.atom !== "isaAll") return null;
  for (const p of kb.all("partition")) {
    const hits = parsed.fields.classes.filter((c) => p.fields.options.some((o) => same(o, c)));
    if (hits.length > 1) return p;
  }
  return null;
}

// Def 14: archiving of exclusive (definite) roles.
export function archive(kb, fields) {
  if (!fields.definite || (fields.tense || "present") !== "present" || (fields.level || 0) !== 0) return [];
  const k = phraseKey(fields.holder) + "|" + phraseKey(fields.role);
  const hist = kb.history.get(k) || [];
  const last = hist[hist.length - 1];
  if (last && same(last, fields.filler)) return [];
  hist.push(fields.filler);
  kb.history.set(k, hist);
  if (hist.length < 2) return [];
  const base = { holder: fields.holder, role: fields.role };
  for (const f of kb.all("role"))
    if (same(f.fields.holder, fields.holder) && same(f.fields.role, fields.role)) f.archived = !same(f.fields.filler, fields.filler) || tenseOf(f) !== "present";
  const result = [
    { atom: "role", fields: { ...base, filler: fields.filler, status: "new" } },
    { atom: "role", fields: { ...base, filler: hist[hist.length - 2], status: "previous" } },
  ];
  if (hist.slice(0, -2).some((h) => same(h, fields.filler))) {
    const past = { ...base, filler: fields.filler, tense: "past" };
    const r = kb.add("role", past, "derived", []);
    if (r) r.fact.archived = true;
    result.push({ atom: "role", fields: past });
  }
  return result;
}

// A derived classification is redundant when the same classification from a role
// is already known at the same or a more certain level.
function redundant(kb, c) {
  if (c.atom !== "isa" || c.fields.negative) return false;
  return classifications(kb).some((k) => k.relational && same(k.subject, c.fields.subject) && same(k.cls, c.fields.class) &&
    k.tense === (c.fields.tense || "present") && k.level <= (c.fields.level || 0));
}

// Runs all rules to a fixpoint. Returns [{fact, status}] in derivation order.
// An individual gets a new consequence only around what this input changed: the individual's
// classification is new, the class fact is about the entered concept (or is new and about one of
// its options), or the excluded class is the entered concept and it was specified by a noun.
function triggered(kb, c) {
  const f = kb.focus;
  const [cu, su] = c.uses.map((u) => u.fact);
  if (cu.turn === kb.turn) return true;
  if (!f) return su.turn === kb.turn;
  if (c.instance === "inherit" && same(su.fields.sub, f.sub)) return true;
  if (c.instance === "inherit" && su.turn === kb.turn && f.options.some((o) => same(o, su.fields.sub))) return true;
  if (c.fields.negative && same(c.fields.class, f.sub) && f.nounSpec) return true;
  return false;
}
export function saturate(kb) {
  const changed = [];
  for (let round = 0; round < 60; round++) {
    let any = false;
    for (const rule of rules)
      for (const c of rule(kb)) {
        if (redundant(kb, c)) continue;
        if (c.instance && !kb.facts.has(atomKey(c.atom, c.fields)) && !triggered(kb, c)) continue;
        const r = kb.add(c.atom, c.fields, "derived", c.uses);
        if (!r) continue;
        if (c.silent && r.status === "new") r.fact.silent = true;
        if (r.status !== "same") { changed.push(r); any = true; }
      }
    if (!any) break;
  }
  // A question is moot once something is known about one of its options.
  const cls = classifications(kb), negs = negations(kb);
  for (const q of kb.all("openQuestion")) {
    if (q.answered) continue;
    const known = q.fields.options.some((o) => cls.some((k) => same(k.subject, q.fields.subject) && same(k.cls, o)) ||
      negs.some((n) => same(n.fields.subject, q.fields.subject) && same(n.fields.class, o)));
    if (known) q.answered = true;
  }
  return changed.filter((r) => !(r.fact.atom === "openQuestion" && r.fact.answered && !kb.answered.includes(r.fact)));
}
