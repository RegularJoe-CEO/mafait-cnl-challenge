# mafait-cnl-challenge

An open-source, symbolic Controlled Natural Language reasoner built against Menno Mafait's Scientific Challenge: https://www.mafait.org/challenge

**Read this first.** On this branch (`main`) the program passes all 14 definitions and both advanced blocks: block 8 matches 107 of 107 screenshot lines in order and block 9 matches 420 of 420, with no extra lines. That match is not fully clean. Several rules were fitted to his screenshots, and they are listed one by one, with file and line, in [DISCLOSURE.md](DISCLOSURE.md). The branch [`untuned`](../../tree/untuned) removes those rules. It still passes 14 of 14 definitions, but block 8 matches 105 of 107 lines in order with 6 extra lines, and block 9 matches 383 of 420 with 76 extra lines.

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

## Release note

This is the `release-disclosed` release. It matches the challenge document, but it keeps rules that were fitted to the screenshots. Read `DISCLOSURE.md` first. The review is in `REVIEW.md` and `review/`. The untuned version is on branch `master`.

## License

MIT. Copyright (c) 2026 Eric Waller. See LICENSE.
