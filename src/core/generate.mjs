// Generic construction-driven realiser. Builds a sentence word by word from an
// atom's fields and a construction of the grammar. Contains no words of its own.

// Fields that describe manner rather than content; all others must be expressed
// by the construction, otherwise the construction cannot realise the fact.
const META = new Set(["tense", "level", "definite"]);

function consumed(construction) {
  const s = new Set();
  for (const e of construction.elems)
    for (const k of ["slot", "list", "num", "adv", "bind", "status", "neg", "quoted"]) if (e[k]) s.add(e[k]);
  return s;
}

export function makeGenerator(grammar) {
  const number = (v) => (Array.isArray(v) ? (v.length > 1 ? "pl" : "sg") : (v && v.number) || "sg");

  // lexicon.plural: Map singular -> plural words, learned from the user's input.
  return function realise(construction, fields, lexicon = { plural: new Map() }) {
    const used = consumed(construction);
    for (const k of Object.keys(fields))
      if (!META.has(k) && fields[k] !== undefined && fields[k] !== false && !used.has(k)) return null;
    const advEl = construction.elems.find((e) => e.adv);
    const level = fields.level || 0;
    if (level > 0 && !advEl) return null;
    if (level === 0 && advEl && advEl.required) return null;
    const out = []; // string | {det}
    for (const e of construction.elems) {
      if (e.w) out.push(e.w);
      else if (e.verb) out.push(grammar.verbs[e.verb][fields.tense || "present"][number(fields[e.number])]);
      else if (e.num) { if (fields[e.num] === undefined) return null; out.push(String(fields[e.num])); }
      else if (e.adv) { const l = fields[e.adv] || 0; if (l > 0) out.push(grammar.modality[Math.min(l, 3)]); }
      else if (e.quoted) { const v = fields[e.quoted]; if (!v) return null; out.push('"' + v.words.join(" ") + '"'); }
      else if (e.status) { if (fields[e.status]) out.push(grammar.status[fields[e.status]]); }
      else if (e.neg) { if (!fields[e.neg]) return null; out.push(grammar.negation); }
      else if (e.list) {
        const items = fields[e.list];
        if (!Array.isArray(items) || !items.length) return null;
        if (items.some((it) => it.cat && it.cat !== (e.cat || "noun"))) return null;
        items.forEach((it, i) => {
          if (i > 0) out.push(i === items.length - 1 ? grammar.conjunctions[e.conj] : grammar.listSeparator);
          if (e.det) out.push({ det: e.det });
          out.push(...it.words);
        });
      } else if (e.det) {
        const kinds = e.det.split("|");
        out.push({ det: e.bind && fields[e.bind] && kinds.includes("def") ? "def" : kinds[0] });
      } else if (e.slot) {
        const v = fields[e.slot];
        if (!v || !v.words || (v.cat && e.cat && v.cat !== e.cat)) return null;
        const plural = e.form === "plural" || (e.form === "count" && fields.count > 1);
        if (plural) {
          const key = v.words.join(" ").toLowerCase();
          const pl = lexicon.plural.get(key);
          if (pl) out.push(...pl);
          else out.push(...v.words, grammar.messages.unknownPlural(key));
        } else out.push(...v.words);
      }
    }
    const words = out.map((x, i) => {
      if (typeof x === "string") return x;
      if (x.det === "indef") return grammar.indefiniteArticle(String(out[i + 1]));
      return grammar.determiners[x.det][0];
    });
    let s = "";
    for (const w of words) s += (s && w !== grammar.listSeparator ? " " : "") + w;
    const end = construction.mood === "question" ? "?" : ".";
    return s.charAt(0).toUpperCase() + s.slice(1) + end;
  };
}
