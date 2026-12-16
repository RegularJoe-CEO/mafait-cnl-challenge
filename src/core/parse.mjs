// Generic construction-driven parser. Knows nothing about any language: every
// word it recognises comes from the grammar module passed in.

export function functionWords(grammar) {
  const set = new Set();
  for (const ws of Object.values(grammar.determiners)) ws.forEach((w) => set.add(w));
  for (const v of Object.values(grammar.verbs))
    for (const t of Object.values(v)) for (const f of Object.values(t)) set.add(f);
  for (const c of Object.values(grammar.conjunctions)) set.add(c);
  for (const m of Object.values(grammar.modality || {})) set.add(m);
  for (const m of Object.values(grammar.status || {})) set.add(m);
  if (grammar.negation) set.add(grammar.negation);
  for (const k of grammar.constructions) for (const e of k.elems) if (e.w) set.add(e.w);
  return set;
}

export function tokenize(sentence) {
  const out = [];
  for (const raw0 of sentence.trim().split(/\s+/)) {
    let raw = raw0;
    while (raw.startsWith('"')) { out.push('"'); raw = raw.slice(1); }
    const m = raw.match(/^(.*?)("*)([.,?!]*)$/);
    if (m[1]) out.push(m[1]);
    for (const p of m[2] + m[3]) out.push(p);
  }
  return out;
}

const isCap = (t) => /^\p{Lu}/u.test(t);
const lower = (t) => t.toLowerCase();

export function makeParser(grammar) {
  const fw = functionWords(grammar);
  const verbForms = {};
  for (const [lemma, tenses] of Object.entries(grammar.verbs))
    for (const [tense, nums] of Object.entries(tenses))
      for (const [num, form] of Object.entries(nums))
        (verbForms[form] ||= []).push({ lemma, tense, num });
  const isOpen = (t) => !fw.has(lower(t)) && /^[\p{L}\p{N}'-]+$/u.test(t);

  // Open-class phrase of a category. Returns {words, proper, number} or null.
  function phrase(tokens, cat, form) {
    if (!tokens.length) return null;
    if (cat === "proper") {
      let ws = tokens;
      const hasDef = grammar.determiners.def.includes(lower(ws[0])) && ws.length > 1;
      if (hasDef) ws = ws.slice(1);
      if (!isCap(ws[0]) || !ws.every((t) => isOpen(t))) return null;
      const words = tokens.map((t, i) => (i === 0 && hasDef ? lower(t) : t));
      return { words, proper: true, number: "sg", cat: "proper" };
    }
    if (cat === "noun") {
      if (!tokens.every((t) => isOpen(t) && !isCap(t))) return null;
      if (form === "plural") {
        const last = tokens[tokens.length - 1];
        const cands = grammar.singularCandidates(last);
        if (!cands.length) return null;
        return { words: tokens.slice(0, -1).concat(cands[0]), proper: false, number: "pl", cat: "noun",
                 surface: tokens.slice(), candidates: cands.map((c) => tokens.slice(0, -1).concat(c)) };
      }
      return { words: tokens.slice(), proper: false, number: "sg", cat: "noun" };
    }
    if (cat === "any") {
      if (!tokens.every((t) => isOpen(t) || fw.has(lower(t)))) return null;
      return { words: tokens.slice(), proper: false, number: "sg", cat: "any" };
    }
    if (cat === "adjective") {
      if (tokens.length !== 1 || !isOpen(tokens[0]) || isCap(tokens[0])) return null;
      return { words: tokens.slice(), proper: false, number: "sg", cat: "adjective" };
    }
    return null;
  }

  function listMatches(elem, tokens, i) {
    const results = [];
    function item(j, items) {
      if (j >= tokens.length) return;
      const skip = elem.det ? 1 : 0;
      if (elem.det && !grammar.determiners[elem.det].includes(lower(tokens[j]))) return;
      for (let end = j + skip + 1; end <= tokens.length; end++) {
        const p = phrase(tokens.slice(j + skip, end), elem.cat || "noun");
        if (!p) continue;
        const next = items.concat([p]);
        const sep = tokens[end];
        const isLastSep = sep && lower(sep) === grammar.conjunctions[elem.conj];
        // ", X" continues the list; "conj X" ends it.
        if (items.length === 0 || items.lastSep === "conj") results.push({ end, items: next });
        if (sep === grammar.listSeparator) { const n = next.slice(); n.lastSep = "sep"; item(end + 1, n); }
        if (isLastSep) { const n = next.slice(); n.lastSep = "conj"; item(end + 1, n); }
      }
    }
    item(i, Object.assign([], { lastSep: null }));
    return results;
  }

  function match(elems, k, tokens, i, b) {
    if (k === elems.length) return i === tokens.length ? b : null;
    const e = elems[k];
    const t = tokens[i];
    const next = (j, nb) => match(elems, k + 1, tokens, j, nb);
    if (e.w) return t && lower(t) === e.w ? next(i + 1, b) : null;
    if (e.list) {
      for (const { end, items } of listMatches(e, tokens, i)) {
        const r = next(end, { ...b, [e.list]: items.slice() });
        if (r) return r;
      }
      return null;
    }
    if (e.det) {
      if (!t) return null;
      for (const kind of e.det.split("|"))
        if (grammar.determiners[kind].includes(lower(t))) {
          const r = next(i + 1, e.bind && kind === "def" ? { ...b, [e.bind]: true } : b);
          if (r) return r;
        }
      return null;
    }
    if (e.verb) {
      for (const f of verbForms[t ? lower(t) : ""] || [])
        if (f.lemma === e.verb) {
          const r = next(i + 1, { ...b, tense: f.tense, ["#" + e.number]: f.num });
          if (r) return r;
        }
      return null;
    }
    if (e.num) return t && /^[1-9][0-9]*$/.test(t) ? next(i + 1, { ...b, [e.num]: Number(t) }) : null;
    if (e.adv) {
      for (const [lvl, word] of Object.entries(grammar.modality || {}))
        if (t && lower(t) === word) { const r = next(i + 1, { ...b, [e.adv]: Number(lvl) }); if (r) return r; }
      return e.required ? null : next(i, b);
    }
    if (e.quoted) {
      if (t !== '"') return null;
      for (let end = i + 2; end < tokens.length; end++) {
        if (tokens[end] !== '"') continue;
        const p = phrase(tokens.slice(i + 1, end), "proper");
        if (p) { const r = next(end + 1, { ...b, [e.quoted]: p }); if (r) return r; }
      }
      return null;
    }
    if (e.status) {
      for (const [key, word] of Object.entries(grammar.status || {}))
        if (t && lower(t) === word) { const r = next(i + 1, { ...b, [e.status]: key }); if (r) return r; }
      return next(i, b);
    }
    if (e.neg) return t && lower(t) === grammar.negation ? next(i + 1, { ...b, [e.neg]: true }) : null;
    if (e.slot) {
      for (let end = i + 1; end <= tokens.length; end++) {
        const form = e.form === "count" ? (b.count > 1 ? "plural" : undefined) : e.form;
        const p = phrase(tokens.slice(i, end), e.cat, form);
        if (!p) continue;
        const r = next(end, { ...b, [e.slot]: p });
        if (r) return r;
      }
      return null;
    }
    throw new Error("unknown grammar element " + JSON.stringify(e));
  }

  // The verb's number must equal the number of the slot it names.
  function agrees(b) {
    for (const key of Object.keys(b)) {
      if (!key.startsWith("#")) continue;
      const v = b[key.slice(1)];
      const have = Array.isArray(v) ? (v.length > 1 ? "pl" : "sg") : (v && v.number) || "sg";
      if (have !== b[key]) return false;
    }
    return true;
  }

  return function parseSentence(sentence) {
    const tokens = tokenize(sentence);
    const end = tokens[tokens.length - 1];
    const mood = end === "?" ? "question" : "statement";
    const body = /^[.?!]$/.test(end) ? tokens.slice(0, -1) : tokens;
    for (const c of grammar.constructions) {
      if ((c.mood || "statement") !== mood) continue;
      const b = match(c.elems, 0, body, 0, {});
      if (b && agrees(b)) {
        const fields = {};
        for (const [k, v] of Object.entries(b)) if (!k.startsWith("#")) fields[k] = v;
        return { atom: c.atom, view: c.view, fields, mood };
      }
    }
    return null;
  };
}
