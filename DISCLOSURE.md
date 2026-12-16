# Disclosure: this release is fitted to the challenge's screenshots

Branch `release-disclosed`, based on commit 3af55f3. Prepared December 16, 2026, as a local release only. Nothing has been published or submitted.

## Summary

This version matches Menno Mafait's challenge document exactly: all 14 definitions pass, block 8 matches 107 of 107 screenshot lines in order with no extra lines, and block 9 matches 420 of 420 in order with no extra lines. The program produced every one of those lines itself.

The method is not fully clean. An adversarial review (REVIEW.md, commit 1bb7a4c, in this archive) found no stored answers, no example words in the code, and no per-example templates. Renaming every name and noun in the challenge to made-up words gives the same scores. But the review did find several rules that look general and were chosen because they made the output match his screenshots. Some of them change what the program concludes on new inputs, and some make results depend on the order of the input sentences.

Eric decided (December 16, 2026) to release this all-pass version and say this openly, rather than the untuned version that scores lower.

## What passes (measured with `node tests/run.mjs` on this branch)

- Definitions: 16 of 16 rows, which is 14 of 14 definitions (5a/5b and 6a/6b are halves).
- Block 8: PASS (107/107 screenshot lines matched in order; 107 present in the right step and section in any order; 0 extra lines).
- Block 9: PASS (420/420 screenshot lines matched in order; 420 present in the right step and section in any order; 0 extra lines).
- Held-out cases: 20/20. These were written alongside the rules they test, so they are not independent evidence.
- Rename test (the review's M1, run from tests/rename.mjs on master, applied to this branch): the scores are the same when every name and noun is replaced.
- Order-independence and counter-example tests (tests/order.mjs on master, applied to this branch): only 3 of 8 sentence sets give the same knowledge when the input sentences are reordered, and 0 of 5 of the review's counter-examples pass in both input orders. See the rules below for why.

## Rules the review called fitted

Line numbers refer to this branch.

1. **Conclusion filter that depends on input order.** src/logic.mjs:577-594 (`triggered()`, used at line 594).
   - What it does: an individual gets a new consequence only "around what this input changed".
   - Why it is there: without it, block 8 and block 9 contain 36 valid lines that his screenshots do not show, for example "James was not a girl.", "Alex is probably not a girl." and "Anna is possibly not a boy.".
   - What it affects: valid conclusions are hidden, and results depend on order. "Kim is brave." then "Every coward is not brave." gives nothing, but the reverse order gives "Kim is not a coward." (review probes P1 and P1b).

2. **Guessing rule held back by a check on word use.** src/logic.mjs:406-417 (`adjectivePartitionMembership`; the check is at line 410).
   - What it does: from "every P is A1 or A2" and "every X is A1" it guesses "an X is probably a P". It skips the guess when P is a noun that has ever been used in a relation.
   - Why it is there: without the check, the program produces unsound guesses such as "A person is probably a parent." and "A man is probably a parent." (review ablation A3: 65 junk lines).
   - What it affects: whether a noun was ever used in a relation decides guesses about unrelated classes. The same sentences in a different order produce those unsound guesses (P6 and P6b).

3. **Questions that depend on input order, including the Paul question.** src/logic.mjs:497-502 (`askPartition` question rule).
   - What it does: a fact the user entered raises a question only in the sentence where it was entered.
   - Why it is there: it removes "Is Paul a boy or a man?", which his screenshots do not ask.
   - What it affects: the same knowledge asks or does not ask depending on order. "Sam is a person." then "Every person is a man or a woman." asks nothing; the reverse order asks "Is Sam a man or a woman?" (P2 and P2b).

4. **Stacked ordering tie-breakers.**
   - src/system.mjs:201-243: step output order, including `ruleTrail`, `ageTrail` (depth 4), and the rule at line 238 that puts positive statements after negative ones when they come from a class the individual got in the same step. That rule's only evidence in the document is Anna.
   - src/system.mjs:304-345: report order, including the storage and renewal model, `via` (line 321, the superclass-walk reason order, whose only evidence is the mothers report), `viaAdj`, `rulePos`, `ruleSeq`, `newest`, and `freshSeq` (line 343, the order in which classes were gained in the same step, whose only evidence is Anna).
   - src/logic.mjs:251-258: group order. The first group names the newest member first. Later, if several members are re-stated at once, they move to the front.
   - Why they are there: to reproduce the line order of his screenshots. Turning the output ordering off costs 45 block 8 lines (review ablation A4).
   - What it affects: presentation only, not which conclusions exist. The rules use general properties (age, recency, route kind), not example words, but several rest on a single screenshot case.

5. **Name-ending gender guess.** src/grammar/en.mjs:34-37 (`properNounGender`).
   - What it does: a proper noun ending in "a" is guessed feminine.
   - Why it is there: his screenshots need it to pick "mother" over "father" for Anna. Mafait's own English grammar has the same kind of rule: data/grammar/English.txt in github.com/mafait/Thinknowlogy, section "Feminine proper noun endings", lines 284-296, lists a, ee, ée, ell, ine, lie, lle, lyn, nn, nne, oan, tte. This version uses only "a".
   - What it affects: it is prior knowledge about English names, not something derived from the input. It misfires: "Joshua is a parent of Tim." makes Joshua "possibly a mother" (P6), and a pet named Luna becomes feminine (P7). With the guess turned off (CNL_NO_NAME_GUESS=1), block 8 drops to 99/107 and block 9 to 367/420.

6. **Fixed notice sentences.** src/grammar/en.mjs:56-57.
   - What they are: whole English sentences with a slot, such as "You have entered plural noun \"X\", which was unknown to me." and "[plural of 'X' is unknown]".
   - Why they are there: they are the interface text his output uses.
   - What they affect: these notices are not built from grammar constructions the way the reasoning output is.

7. **Dropped valid reasons.** src/logic.mjs:82 (an exclusion is not given an extra reason by an exclusion derived after it in the turn it was born) and src/logic.mjs:382 (a derived gender gives no extra reason for a known exclusion).
   - Why they are there: without them, the reports contain 6 extra valid alternative reasons (review ablation A5).
   - What they affect: valid justifications are left out.

8. **Minor.**
   - a/an is chosen by the next word's first letter (src/grammar/en.mjs:10-12). This is wrong for "an hour" and "a unicorn".
   - "man" appears inside the "-men → -man" plural rule (src/grammar/en.mjs:49).
   - Class exclusion is one-directional in this version: "Every fish is wet." plus "Every cat is not wet." gives "Every fish is not a cat." but not "Every cat is not a fish." (P10).

Also on evidence: the built-in check for example words in the source exempts words that appear as literals in grammar constructions (tests/run.mjs). The review's independent scan found only "man", inside the plural rule. The block 8 starting state (fixtures/session_prelude.txt) is a reconstruction, because his screenshots show the session at sentence 3407 before block 8.

## The version without these rules

Branch `master` (b2d242a) removes the conclusion filter, the word-use check on the guess rule and the question gate, narrows the guess rule on given facts, removes the single-evidence ordering keys (items 4's Anna-only and mothers-only rules, and the group re-statement reorder), and adds the reverse exclusion. It keeps the definition-8 group order, because definition 8's own example needs it.

Measured on master with `node tests/run.mjs`:
- Definitions: 14/14.
- Held-out: 15/16.
- Block 8: FAIL (105/107 in order; 107 present; 6 extra lines).
- Block 9: FAIL (383/420 in order; 417 present; 76 extra lines).
- Order invariance: 7/8 sets. The remaining difference is name order inside the same group fact.
- Review counter-examples: 5/5.
- Rename test: PASS.

Its extra lines are valid conclusions and valid alternative reasons that his screenshots do not show. Its remaining ordering mismatches are real differences.

## The derivation-order finding

We tried to rebuild the reasoner so it derives conclusions in the same depth-first order as Thinknowlogy, so that his line order would come from the procedure itself. His source does draw a new fact's conclusions at once, and it prints output word by word in the order words were touched during the sentence. But many of those calls are guarded by conditions whose comments name his own test files, for example "Test file: reasoning\family\Complex (13)" in AdminSpecification.java. His control flow is itself fitted to his examples, so it cannot be ported as a general procedure.

Measured on master behind switches that are off by default: depth-first derivation gave block 8 101/107 and block 9 362/420. The best order that came only from the derivation procedure was 75/107 on block 8. None beat the default.

## Scope

English only, by Eric's choice. Spanish, French, Dutch and Chinese are out of scope.
