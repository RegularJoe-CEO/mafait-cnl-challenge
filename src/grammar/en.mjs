// English grammar definition. Only closed-class (function) words, verb
// inflection, regular plural suffix rules, a few basic words (the two
// grammatical genders), interface messages and construction shapes live here.
// No nouns, no proper names, no example sentences.
// The logic layer never sees these words; it sees atoms (see src/logic.mjs).

export const language = "en";

export const determiners = { indef: ["a", "an"], def: ["the"] };
export function indefiniteArticle(nextWord) {
  return /^[aeiou]/i.test(nextWord) ? "an" : "a";
}

export const verbs = {
  be:   { present: { sg: "is",  pl: "are" },  past: { sg: "was", pl: "were" } },
  have: { present: { sg: "has", pl: "have" }, past: { sg: "had", pl: "had" } },
};

// Assumption-level adverbs, by level (0 = certain, not expressed).
// Levels add up along a reasoning chain: probably + probably = possibly.
export const modality = { 1: "probably", 2: "possibly", 3: "maybe" };

// Archiving status adjectives for exclusive (definite) roles.
export const status = { new: "new", previous: "previous" };

// Basic words: the grammatical genders. They exclude each other.
// (Thinknowlogy's grammar files define these too; Spanish, French and Dutch need them for agreement.)
export const genders = { masculine: "masculine", feminine: "feminine" };

// Grammar-level guess of a proper noun's gender from its ending (no name list).
// Mafait's own English grammar (Thinknowlogy data/grammar/English.txt, "Feminine proper noun
// endings", lines 284-296) defines such endings; this grammar defines one of them: "a".
// Verified copy of that section: docs/sources/thinknowlogy_english_grammar_name_endings.txt.
// It is a guess: its justification line says "Proper noun ... is probably feminine".
// Returns a key of "genders" or null. Set to () => null to disable.
export function properNounGender(words) {
  const last = words[words.length - 1];
  return /a$/i.test(last) ? "feminine" : null;
}

export const negation = "not";
export const conjunctions = { and: "and", or: "or" };
export const listSeparator = ",";

// Regular plural recognition (input only). The reasoner never invents a plural
// for output; it only uses plurals the user has typed.
export function singularCandidates(word) {
  const c = [];
  if (/ies$/.test(word)) c.push(word.slice(0, -3) + "y");
  if (/(s|x|z|ch|sh)es$/.test(word)) c.push(word.slice(0, -2));
  if (/men$/.test(word)) c.push(word.slice(0, -3) + "man");
  if (/[^s]s$/.test(word)) c.push(word.slice(0, -1));
  return c;
}

// Interface messages (system notices and report layout, not reasoning output).
export const messages = {
  unknownPlural: (singular) => "[plural of '" + singular + "' is unknown]",
  enteredUnknownPlural: (plural) => "You have entered plural noun \"" + plural + "\", which was unknown to me.",
  because: "Because:",
  alternative: "and:",
  item: (s) => "- " + s,
};

// Constructions: word-order patterns, each mapped to one logic atom.
// Element kinds:
//   { w: "of" }                        literal function word
//   { verb: "be", number: slot }       any inflection; binds tense; agrees with the slot's number
//   { det: "indef" | "indef|def" }     determiner; "bind" stores whether it was definite
//   { slot, cat: "proper"|"noun"|"adjective"|"any", form?: "plural"|"count" }  open-class phrase
//   { list, cat?, det?, conj }         "a X and a Y" / "X, Y and Z"
//   { num }                            a positive number written in digits
//   { adv: "level", required? }        assumption adverb (optional unless required)
//   { status: "status" }               optional archiving adjective
//   { neg: "negative" }                the negation word
//   { quoted: slot }                   a proper noun between double quotes
// A construction without an adv element cannot express an assumption.
export const constructions = [
  // Def 1 / 10 / 14: "{p1} is a/an/the {n} of {p2}"  <->  "{p2} has a/an {n} called {p1}"
  { atom: "role", view: "member",
    elems: [ { slot: "filler", cat: "proper" }, { verb: "be", number: "filler" }, { adv: "level" },
             { det: "indef|def", bind: "definite" }, { status: "status" }, { slot: "role", cat: "noun" },
             { w: "of" }, { slot: "holder", cat: "proper" } ] },
  { atom: "role", view: "possessive",
    elems: [ { slot: "holder", cat: "proper" }, { verb: "have", number: "holder" }, { adv: "level" },
             { det: "indef" }, { status: "status" }, { slot: "role", cat: "noun" },
             { w: "called" }, { slot: "filler", cat: "proper" } ] },
  // "{p1} is (probably) a/an {n} of {p2} and {p3}"
  { atom: "roleMulti", view: "member",
    elems: [ { slot: "filler", cat: "proper" }, { verb: "be", number: "filler" }, { adv: "level" },
             { det: "indef" }, { slot: "role", cat: "noun" }, { w: "of" },
             { list: "holders", cat: "proper", conj: "and" } ] },
  // Def 9: "{p1} has {2} {plural noun}, called {p2} and {p3}"
  { atom: "roleGroup", view: "possessive",
    elems: [ { slot: "holder", cat: "proper" }, { verb: "have", number: "holder" }, { num: "count" },
             { slot: "role", cat: "noun", form: "plural" }, { w: "," }, { w: "called" },
             { list: "fillers", cat: "proper", conj: "and" } ] },
  // Def 10: "{p} has no {n} anymore"
  { atom: "roleVacancy", view: "plain",
    elems: [ { slot: "holder", cat: "proper" }, { verb: "have", number: "holder" }, { w: "no" },
             { slot: "role", cat: "noun" }, { w: "anymore" } ] },

  // Def 2 / 4
  { atom: "part", view: "possessive",
    elems: [ { w: "every" }, { slot: "whole", cat: "noun" }, { verb: "have", number: "whole" },
             { list: "parts", det: "indef", conj: "and" } ] },
  { atom: "part", view: "part",
    elems: [ { list: "parts", det: "indef", conj: "and" }, { verb: "be", number: "parts" },
             { w: "part" }, { w: "of" }, { w: "every" }, { slot: "whole", cat: "noun" } ] },

  // Def 3
  { atom: "characteristic", view: "possessive",
    elems: [ { w: "every" }, { w: "kind" }, { w: "of" }, { slot: "kind", cat: "noun" },
             { verb: "have", number: "kind" }, { det: "indef" }, { w: "specific" },
             { slot: "property", cat: "noun" } ] },
  { atom: "characteristic", view: "characteristic",
    elems: [ { det: "indef" }, { slot: "property", cat: "noun" }, { verb: "be", number: "property" },
             { w: "characteristic" }, { w: "for" }, { w: "every" }, { w: "kind" }, { w: "of" },
             { slot: "kind", cat: "noun" } ] },
  // "{p} has a/an {n} of {number} {unit}"
  { atom: "hasValue", view: "plain",
    elems: [ { slot: "owner", cat: "proper" }, { verb: "have", number: "owner" }, { det: "indef" },
             { slot: "property", cat: "noun" }, { w: "of" }, { num: "value" }, { slot: "unit", cat: "noun" } ] },
  // "{p} is (probably) a kind of {n}"
  { atom: "kindOf", view: "plain",
    elems: [ { slot: "subject", cat: "proper" }, { verb: "be", number: "subject" }, { adv: "level" },
             { det: "indef" }, { w: "kind" }, { w: "of" }, { slot: "kind", cat: "noun" } ] },

  // Def 11 and generalizations: "Every {n1} is (not) a/an {n2}", "Every {n} is (not) {adj}",
  // and their assumption form "A/An {n1} is probably (not) a/an {n2}".
  { atom: "subclass", view: "plain",
    elems: [ { w: "every" }, { slot: "sub", cat: "noun" }, { verb: "be", number: "sub" },
             { det: "indef" }, { slot: "super", cat: "noun" } ] },
  { atom: "subclass", view: "negative",
    elems: [ { w: "every" }, { slot: "sub", cat: "noun" }, { verb: "be", number: "sub" },
             { neg: "negative" }, { det: "indef" }, { slot: "super", cat: "noun" } ] },
  { atom: "subclass", view: "adjective",
    elems: [ { w: "every" }, { slot: "sub", cat: "noun" }, { verb: "be", number: "sub" },
             { slot: "super", cat: "adjective" } ] },
  { atom: "subclass", view: "negative-adjective",
    elems: [ { w: "every" }, { slot: "sub", cat: "noun" }, { verb: "be", number: "sub" },
             { neg: "negative" }, { slot: "super", cat: "adjective" } ] },
  { atom: "subclass", view: "assumed",
    elems: [ { det: "indef" }, { slot: "sub", cat: "noun" }, { verb: "be", number: "sub" }, { adv: "level", required: true },
             { det: "indef" }, { slot: "super", cat: "noun" } ] },
  { atom: "subclass", view: "assumed-negative",
    elems: [ { det: "indef" }, { slot: "sub", cat: "noun" }, { verb: "be", number: "sub" }, { adv: "level", required: true },
             { neg: "negative" }, { det: "indef" }, { slot: "super", cat: "noun" } ] },
  { atom: "subclass", view: "assumed-adjective",
    elems: [ { det: "indef" }, { slot: "sub", cat: "noun" }, { verb: "be", number: "sub" }, { adv: "level", required: true },
             { slot: "super", cat: "adjective" } ] },
  // Def 12: "Every {n1} is a/an {n2} or a/an {n3}" / "Every {n} is {adj1} or {adj2}"
  { atom: "partition", view: "plain",
    elems: [ { w: "every" }, { slot: "sub", cat: "noun" }, { verb: "be", number: "sub" },
             { list: "options", det: "indef", conj: "or" } ] },
  { atom: "partition", view: "adjective",
    elems: [ { w: "every" }, { slot: "sub", cat: "noun" }, { verb: "be", number: "sub" },
             { list: "options", cat: "adjective", conj: "or" } ] },

  // Instance classification
  { atom: "isa", view: "plain",
    elems: [ { slot: "subject", cat: "proper" }, { verb: "be", number: "subject" }, { adv: "level" },
             { det: "indef" }, { slot: "class", cat: "noun" } ] },
  { atom: "isa", view: "negative",
    elems: [ { slot: "subject", cat: "proper" }, { verb: "be", number: "subject" }, { adv: "level" },
             { neg: "negative" }, { det: "indef" }, { slot: "class", cat: "noun" } ] },
  { atom: "isa", view: "adjective",
    elems: [ { slot: "subject", cat: "proper" }, { verb: "be", number: "subject" }, { adv: "level" },
             { slot: "class", cat: "adjective" } ] },
  { atom: "isa", view: "negative-adjective",
    elems: [ { slot: "subject", cat: "proper" }, { verb: "be", number: "subject" }, { adv: "level" },
             { neg: "negative" }, { slot: "class", cat: "adjective" } ] },
  { atom: "isaAll", view: "plain",
    elems: [ { slot: "subject", cat: "proper" }, { verb: "be", number: "subject" },
             { list: "classes", det: "indef", conj: "and" } ] },
  // Def 8
  { atom: "groupIsa", view: "plain",
    elems: [ { list: "members", cat: "proper", conj: "and" }, { verb: "be", number: "members" },
             { slot: "class", cat: "noun", form: "plural" } ] },
  // Def 12 questions
  { atom: "openQuestion", view: "question", mood: "question",
    elems: [ { verb: "be", number: "subject" }, { slot: "subject", cat: "proper" },
             { list: "options", det: "indef", conj: "or" } ] },
  { atom: "openQuestion", view: "question-adjective", mood: "question",
    elems: [ { verb: "be", number: "subject" }, { slot: "subject", cat: "proper" },
             { list: "options", cat: "adjective", conj: "or" } ] },

  // Instance possession
  { atom: "possesses", view: "plain",
    elems: [ { slot: "owner", cat: "proper" }, { verb: "have", number: "owner" }, { adv: "level" },
             { det: "indef" }, { slot: "object", cat: "noun" } ] },
  // Def 7
  { atom: "possesses", view: "counted",
    elems: [ { slot: "owner", cat: "proper" }, { verb: "have", number: "owner" },
             { num: "count" }, { slot: "object", cat: "noun", form: "count" } ] },
  { atom: "jointPossession", view: "plain",
    elems: [ { list: "owners", cat: "proper", conj: "and" }, { verb: "have", number: "owners" },
             { num: "count" }, { slot: "object", cat: "noun", form: "count" }, { w: "together" } ] },
  // Def 5a
  { atom: "memberOf", view: "plain",
    elems: [ { slot: "member", cat: "proper" }, { verb: "be", number: "member" }, { adv: "level" },
             { w: "part" }, { w: "of" }, { det: "indef" }, { slot: "whole", cat: "noun" } ] },

  // Justification item for a proper-noun gender guess: Proper noun "{p}" is probably {gender}
  { atom: "nameGender", view: "plain",
    elems: [ { w: "proper" }, { w: "noun" }, { quoted: "name" }, { verb: "be", number: "name" },
             { adv: "level", required: true }, { slot: "gender", cat: "adjective" } ] },
  // Command: Display the justification report about {topic}
  { atom: "reportRequest", view: "command",
    elems: [ { w: "display" }, { det: "def" }, { w: "justification" }, { w: "report" }, { w: "about" },
             { slot: "topic", cat: "any" } ] },
];
