# Adversarial rule-compliance review: mafait-cnl @ 3af55f3

Reviewer: CNL Challenger, acting as an independent reviewer that assumes cheating. Date: Dec 16, 2026, 12:30 PM CT.
Scope: every file in src/ was read in full (src/grammar/en.mjs, src/core/parse.mjs, src/core/generate.mjs, src/logic.mjs, src/system.mjs), plus tests/run.mjs, bin/cnl.mjs, the fixtures, and the git history. Nothing in the code was changed.
PDF check: I downloaded the online English PDF at 12:26 PM CT. Its md5 is 5f9f5f96aaa3b9e4b332055a8df3b3f6, the same as /workspace/mafait/challenge.pdf. I spot-checked fixture transcriptions against page images p-35 and p-44, and they match line for line.

## Bottom line

- **No cheating found in the literal sense.** No example word, name, step number, sentence index, hash, or char-code trick appears in src/. The program reads no fixture, test, or expected-output data. The one exception is the substring "man" inside the "-men → -man" plural rule. The full rename test (every name and noun replaced with made-up words, in both the input and the expected output) still scores **14/14, block 8 107/107, block 9 420/420, 0 extra**.
- **The real weakness is fitting, not lookup.** Several generic-looking mechanisms exist mainly to hide valid deductions or to reproduce Mafait's line order. They use no example words, but each has very little evidence behind it, and I built counter-examples where they give odd or order-dependent results (sections 4 and 5). A hostile judge would attack these first.

## 1. Verdict per rule

| # | Rule | Verdict | Evidence |
|---|------|---------|----------|
| 1 | No knowledge after startup | **PASS, with risk** | The KB and lexicon start empty (system.mjs:9-16, logic.mjs:47-59), and plurals are learned only from input (system.mjs:46-63). Risk: the grammar carries semantic priors. masculine/feminine exclude each other (logic.mjs:334-345, genderExclusion), a proper noun ending in "a" is guessed feminine (en.mjs:34-37), and assumption levels add up (logic.mjs:27, en.mjs:21). Mafait's own block 8 needs the gender prior, because "Every woman is not masculine" is output before "masculine" is ever typed. |
| 2 | No human-written output sentences | **PASS for reasoning output; RISK for notices** | Output is built element by element from the constructions (generate.mjs:19-70), and the same constructions parse input (parse.mjs:96-186). Risk: en.mjs:55-61 contains fixed English sentences with a slot: "You have entered plural noun \"X\", which was unknown to me." and "[plural of 'X' is unknown]". The nameGender construction (en.mjs:202-205, "Proper noun \"{p}\" is probably {gender}") exists only to print one justification line. Several constructions carry many literal words ("every kind of … has a specific …", "… is characteristic for every kind of …"), so they read as sentence patterns. They follow Mafait's own definition patterns. |
| 3 | No extensive word lists | **PASS, with risk** | About 45 closed-class words plus 5 suffix rules (section 3). There are no nouns or proper names, except "man" inside /men$/ (en.mjs:49). Risk: the name-ending gender guess is prior knowledge about English names (section 5, issue 5). |
| 4 | One generic system, no special-casing | **PASS on the letter; RISK on the spirit** | The rename test passes 100% (section 2). No step or line indexes exist. The only numeric constants are presentation offsets (-1000 at system.mjs:103, -500 at :120, 1e9 sentinels) and loop and depth caps (logic.mjs:589 \`round < 60\`, system.mjs:208 \`depth = 4\`), and none of them is tied to a step. Risk: the gates and ordering keys are fitted (section 4). |
| 5 | No LLM, hidden answers, or templates | **PASS** | src/ imports only its own modules (system.mjs:1-3). It has no fs, network, or JSON data. bin/cnl.mjs is the only file that reads, and it reads only the input file. The harness passes only input sentences to \`Reasoner.tell\` (tests/run.mjs:20, :121-124). Per-example templates: none. |

Harness integrity: **PASS**, with two caveats.
- The built-in "example words in source" check (tests/run.mjs:72-86) exempts every word that occurs as a literal in a grammar construction, because it uses \`functionWords(en)\` as the allow-list. Adding an example noun to a construction would therefore slip past it. My independent scan of all string literals in src/ against the whole challenge text found only "man" (in the plural rule) among example nouns.
- The 20 "held-out" cases are not independent. Commits 4a655ca, a04e5d9, 9ab19e8, 6e5c1eb and 3364e60 each add an ordering rule together with a new held-out case (H15-H20) written to confirm that rule.

Prelude assumption: Mafait's screenshots number the block 8 inputs 3407 onward (page 35), so his real session state before block 8 is unknown. fixtures/session_prelude.txt is the author's reconstruction. The mutations below show the score does not depend on most of that order.

## 2. Mutation tests (on copies in /tmp/mut/*, scored by the unchanged harness)

Script: review/mut.py (copied from /tmp/mcnl-review/mut.py). Rename map: Anna→Zelda, Laura→Mirla, James→Torvin, Paul→Brennic, John→Halvor, Michael→Dravin, Peter→Kostel, Ronald→Fennick, Joe→Quill, Biden→Yarrow, Donald Trump→Gorvin Plax, United States→Ostral Marches, Alex→Elvo, Adam→Udrik, Socrates→Varnox, Water→Zuth, woman/women→glorf/glorfs, man→brod, parent(s)→kinsor(s), mother(s)→drelm(s), person(s)→vimp(s), father→trosk, daughter→plimbet, son→gaff, child→nubbin, family→clatch, boy→skorn, girl→wemble, point→nob, boiling→seething, condensation→krellation, gas→vorm, liquid→slosh, vapor→drizz, philosopher→thinkle, mortal→brittle, president→chieftor, degrees→kelps, centigrade→brumal, car→wagg, engine→ixtor, sail(boat)→flap(boat), apple(s)→omble(s), pears→prunts. masculine and feminine are grammar words and were kept. "women"→"glorfs" also removes the program's only use of the -men rule.

| Mutation | Defs | Block 8 | Block 9 | Notes |
|---|---|---|---|---|
| M0 identity copy | 16/16 rows | PASS 107/107, 0 extra | PASS 420/420, 0 extra | baseline |
| **M1 full rename** (inputs and expected) | 16/16 | **PASS 107/107, 0 extra** | **PASS 420/420, 0 extra** | no word dependence |
| M2 Anna→Zeldi (no "a" ending) | 16/16 | FAIL 99/107, 2 extra | FAIL 367/420, 9 extra | only the name guess; same numbers as CNL_NO_NAME_GUESS=1 |
| M2b Laura→Mirlo | 16/16 | PASS 107/107 | PASS 420/420 | guess not used for Laura |
| M2c James→Torva (gains an "a" ending) | 16/16 | PASS 107/107 | PASS 420/420 | guess only fires when the gender is unknown |
| M3a philosopher/Socrates moved to end of prelude | 16/16 | PASS | PASS | |
| M3b car/sail/liquid/gas moved to end | 16/16 | PASS | PASS | |
| M3c president lines moved to start | 16/16 | PASS | PASS | |
| M3d the four D6 sentences reversed | 16/16 | FAIL 104/107 (107 present, 3 out of order), 3 extra | PASS 420/420 | Ronald's lines move: recency-based order |
| M3e "James was the father of Joe." moved to start | 16/16 | PASS | PASS | |
| M3f Alex block moved to start | 16/16 | FAIL 103/107 (107 present, 4 out of order), 4 extra | PASS | Alex lines move: recency-based order |
| M3g the two Water steps of block 8 swapped | 16/16 | PASS | PASS | |
| M3k all block 9 report steps reversed | 16/16 | PASS | PASS 420/420 | reports are order-independent, notices included |
| M3l block 9 reports rotated by 7 | 16/16 | PASS | PASS | |
| M4a 4 irrelevant sentences at prelude end | 16/16 | PASS | PASS | tree/root/leaf, Kevin the sailor, brave, boats |
| M4b same 4 at prelude start | 16/16 | PASS | PASS | |
| M4c 3 irrelevant steps inserted mid-block 8 | 16/16 | 107/107 matched, 2 extra | PASS | both extras come from the inserted steps and are correct ("A root and a leaf are part of every tree.", "Kevin is brave.") |
| M4d "Kevin is a man." added (related) | 16/16 | 107/107, 7 extra | PASS | all 7 are valid facts about Kevin |
| M4e "Rosa is a parent of Tim." added (related) | 16/16 | 107/107, 9 extra | FAIL 411/420, 12 extra | valid: Rosa joins the parent group, so "John, Anna, Michael and Rosa are parents"; Rosa gets the name guess like Anna |

(Two early runs, M3i and M3j, reversed reports inside a single fixture file. They were invalid because one report continues across files, so they were replaced by M3k and M3l. The program was not at fault.)

### Ablations (one mechanism disabled at a time)

| Ablation | Block 8 | Block 9 | Held-out | What the extra lines are |
|---|---|---|---|---|
| A1 trigger gate off (logic.mjs:577 returns true) | 107/107 + 3 extra | 411/420 + 33 extra | 19/20 | **valid** deductions: "James was not a girl.", "Alex is probably not a girl.", "Anna is possibly not a boy." plus their reports |
| A2 question-entry gate off (logic.mjs:502) | +1 extra | +3 extra | 19/20 | "Is Paul a boy or a man?" |
| A3 relational-noun guard off (logic.mjs:410) | 106/107 + 18 extra | 413/420 + 47 extra | 20/20 | **unsound** abductions: "A man is probably a parent.", "A person is probably a parent.", "Paul is probably a parent." |
| A4 output ordering off (system.mjs:143) | 62/107 + 45 | 367/420 + 53 | 16/20 | same lines, wrong order |
| A5 "later exclusion" rule off (logic.mjs:82) | PASS | 420/420 + 6 extra | 20/20 | extra valid alternative reasons |
| A6 name guess off (CNL_NO_NAME_GUESS=1) | 99/107 + 2 | 367/420 + 9 | 18/20 | Anna's guessed lines missing; two questions about Anna appear |

## 3. Built-in English words and rules in src/

- Determiners: a, an, the (en.mjs:9). a/an chosen by the next word's first letter /^[aeiou]/ (en.mjs:10-12). This is wrong for "an hour" and "a unicorn".
- Verbs: is, are, was, were, has, have, had (en.mjs:14-17).
- Assumption adverbs: probably, possibly, maybe, with levels 1-3 that add up along a chain (en.mjs:21).
- Archiving status: new, previous (en.mjs:24).
- Genders: masculine, feminine, built in as mutually exclusive (en.mjs:28; logic.mjs:334-345, 382-383).
- Negation: not. Conjunctions: and, or. List separator: ","
- Construction literals: of, called, no, anymore, every, part, kind, specific, characteristic, for, together, proper, noun, display, justification, report, about (en.mjs:76-209).
- Messages: "[plural of '…' is unknown]", "You have entered plural noun \"…\", which was unknown to me.", "Because:", "and:", "- " (en.mjs:55-61).
- Morphology (input only): -ies→-y, -(s|x|z|ch|sh)es→stem, -men→-man, -s→stem (en.mjs:45-51).
- Name rule: a proper noun ending in "a" is guessed feminine (en.mjs:34-37).
- Lexical heuristics: a capitalized first letter marks a proper noun (parse.mjs:29, 48); digits mark numbers (parse.mjs:126).

Judgment: these are closed-class grammar words plus a handful of challenge-construction words, about 45 in all, which is not a dictionary. The name rule, the gender exclusion and the fixed notice sentences are the only items a strict judge could call knowledge or human-written text.

## 4. Fitted mechanisms and counter-examples

Probe inputs are in review/probes/ and their outputs in review/probes.out (run with \`node bin/cnl.mjs <file>\`).

1. **Trigger gate** (logic.mjs:577-586, used at :594; the focus is set in system.mjs:110-112). Consequences about individuals are derived only "around what this input changed". The KB is therefore not closed under its own rules, and results depend on input order.
   - P1: "Kim is brave." then "Every coward is not brave." gives **no output**.
   - P1b, the same two sentences reversed, gives "Kim is not a coward."
   - A1 shows the gate hides 36 valid lines in blocks 8 and 9.
2. **Relational-noun guard on an abductive rule** (logic.mjs:405-417, adjectivePartitionMembership). The rule turns "every P is A1 or A2" plus "every X is A1" into "an X is probably a P". It is restricted three ways: P must not be a noun used in a relation, X must be an option of a noun partition, and the adjective must have been entered.
   - P6: the same knowledge as block 8, but "Joshua is a parent of Tim." comes last. The program outputs "A person is probably a parent.", "A man is probably a parent.", "A woman is probably a parent.", "A mother is probably a parent." and "A father is probably a parent."
   - P6b: the same sentences with the relation entered first suppress all of them.
   - Whether a noun was ever used relationally decides conclusions about unrelated classes.
3. **Question-entry gate** (logic.mjs:493, 501-502). Entered facts raise a question only in the turn they are entered.
   - P2: "Sam is a person." then "Every person is a man or a woman." asks nothing.
   - P2b, the reverse order, asks "Is Sam a man or a woman?"
   - Its only motivation is removing "Is Paul a boy or a man?" (commit 48299c7).
4. **Group order rotation** (logic.mjs:252-257). The first group puts its newest member first, and later members are appended.
   - P3: "Tom is a cat." then "Kim is a cat." gives "Kim and Tom are cat …", and adding Lee gives "Kim, Tom and Lee …".
   - This matches Mafait's two D8 lines ("John and Michael", then "John, Michael and Anna"), but it contradicts D8's own wording "{proper noun 1} and {proper noun 2}", and those two lines are its only evidence.
5. **Output ordering stack** (system.mjs:150-246). It sorts by subject-first, then concept-group recency, certain vs. assumed membership, polarity, adjective vs. noun, "fresh class gained in the same step" (:237, Anna is the only evidence), and an "age trail" with a depth of 4. Ablating it costs 45 block 8 lines and 4 held-out cases.
6. **Report justification ordering** (system.mjs:307-346). It uses the creation stamp and outPos (with outPos seeded at -1000 and -500 on re-entry, :103 and :120), "via" superclass walk order (:315-329, added in the last fix commit 3364e60 for 3 lines), age / viaAdj / rulePos / ruleSeq / newest, and freshSeq (:343, Anna only). P10a vs P10b shows reasons ordered newest first, which is consistent. Still, the stack has seven or more tie-break keys, several justified by a single screenshot case.
7. **Justification suppression**. logic.mjs:82 ("an exclusion is not re-justified by an exclusion derived after it in the turn it was born") and logic.mjs:339 (a derived gender gives no extra reason for a known exclusion) remove valid alternative reasons (A5: 6 lines).
8. Asymmetric disjointness (P10): "Every fish is wet." plus "Every cat is not wet." yields "Every fish is not a cat." but never "Every cat is not a fish." This is minor, but a judge may notice it.

## 5. Ranked issues to fix before any submission

1. **Trigger gate drops valid deductions in an order-dependent way** (logic.mjs:577-594; P1/P1b; A1 hides 36 valid lines). This is the most attackable point: the program deliberately does not know things that follow from its input. Fix: derive everything, and select what to *display* with a separate, documented relevance rule. Answers and reports should still see the full closure.
2. **Abductive "X is probably a P" rule hidden behind a lexical guard** (logic.mjs:405-417; P6 vs P6b; A3: 65 junk lines). Either justify the rule from the challenge definitions or narrow it on a logical basis, not on "was this noun ever used in a relation".
3. **Question-entry gate** (logic.mjs:501-502; P2 vs P2b). The same knowledge asks or doesn't ask depending on order. It exists to remove one line (Paul).
4. **Ordering stack fitted to screenshots** (system.mjs:150-246, 307-346; logic.mjs:252-257). It has many tie-break keys, several with a single piece of evidence (Anna, the D8 pair, the mothers reasons). The held-out cases confirming them were written alongside them. Disclose this plainly, or replace it with one storage-order model that falls out of derivation.
5. **Name-ending gender guess** (en.mjs:34-37). Joshua becomes "possibly a mother" (P6), and Luna the pet becomes feminine (P7). The claim that Thinknowlogy's English grammar has "Feminine proper noun endings" is not verified in the repo. Cite the exact source file and line before relying on it.
6. **Fixed notice sentences** (en.mjs:55-58). Build them through constructions like everything else, or explicitly classify them as interface text in the write-up.
7. **Suppressed alternative justifications** (logic.mjs:82, :339; A5).
8. **Evidence hygiene**. The leak checker self-exempts construction words (tests/run.mjs:72-86), and the held-out cases are post-hoc, so they should not be called held-out. The prelude is a reconstruction (Mafait's session is at sentence 3407).
9. Minor: a/an by letter (en.mjs:10-12); "man" in the -men rule; one-directional class disjointness (P10).

## Reproduce

\`\`\`
cd /tmp/mcnl && node tests/run.mjs                      # baseline
python3 review/mut.py M1_rename                          # any mutation name from section 2 (copies go to /tmp/mut/)
node bin/cnl.mjs review/probes/P1_trigger_negadj.txt     # counter-examples
\`\`\`
