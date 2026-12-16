# mafait-cnl-challenge (untuned branch)

An open-source, symbolic Controlled Natural Language reasoner built against Menno Mafait's Scientific Challenge: https://www.mafait.org/challenge

**This is the `untuned` branch.** It removes the rules that an adversarial review ([REVIEW.md](REVIEW.md)) found fitted to the screenshots. Measured: 14 of 14 definitions pass; block 8 matches 105 of 107 screenshot lines in order with 6 extra lines; block 9 matches 383 of 420 with 76 extra lines. The extra lines are valid conclusions and valid reasons that his screenshots do not show. The default branch [`main`](../../tree/main) matches his document exactly (14 of 14, block 8 107/107, block 9 420/420) but keeps the fitted rules, which are disclosed there in DISCLOSURE.md.

**The challenge document is not included**, because it is Mafait's copyrighted work. Download the PDF from https://www.mafait.org/challenge. The tests do not need it: the expected outputs they check against are short quoted lines in `tests/cases.json` and `fixtures/`.

A symbolic Controlled Natural Language reasoner built against Menno Mafait's Scientific Challenge
(https://www.mafait.org/challenge). No language model, no dictionaries, no stored example sentences.
Plain Node.js (v18+), no dependencies.

## Run

    node tests/run.mjs          # harness: every given/conclusion pair of blocks 1-7, plus block 8/9 transcriptions
    node scripts/status.mjs     # rewrites STATUS.md from tests/results.json
    node bin/cnl.mjs file.txt   # interactive use: one sentence per line (or pipe on stdin)

## Layout

- `src/grammar/en.mjs` – English grammar: function words, verb inflection, a/an rule, regular plural
  recognition, interface messages, and construction shapes. No nouns or names.
- `src/core/parse.mjs`, `src/core/generate.mjs` – language-independent parser and realiser driven entirely
  by a grammar module. Output sentences are built word by word from atoms.
- `src/logic.mjs` – language-independent atoms and forward-chaining rules (assumption levels, tense, archiving).
- `src/system.mjs` – one session: parse, store, reason, realise.
- `tests/cases.json` – the document's examples; `tests/heldout.json` – same definitions with novel words.
- `fixtures/` – transcriptions of the Block 8 and 9 screenshots and the replayed prelude.

Scope is English only, by Eric's choice. The logic is language-independent, but no other grammar modules are planned.

## License

MIT. Copyright (c) 2026 Eric Waller. See LICENSE.
