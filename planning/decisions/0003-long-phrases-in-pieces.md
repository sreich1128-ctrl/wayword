# ADR 0003: Cut long phrases into pieces by one rule, from the phrase's own words

**Status:** Accepted, Dec 28, 2026. Plan: [plans/2026-12-28-phrases-in-pieces.html](../plans/2026-12-28-phrases-in-pieces.html).

## Context
A tester said long sentences don't stick and that learning them in pieces would work better. Pieces need a place to cut. Options weighed:
- **(a) Hand-written cut points** for every long phrase in every language: about 1,000 choices, none checked by a native speaker.
- **(b) One rule for every language.** Chosen.
- **(c) Recorded clips per piece.** Best sound, but it spends recording credits and still needs (a) or (b) to say where to cut.

The app's standing rule is that language text is never invented, and tap-a-word already plays words taken from the phrase itself.

## Decision
`js/pieces.js` cuts any phrase of 6 words or more: two pieces for 6 to 8 words, three for 9 or more. It cuts after a comma or other mark inside the phrase when one is near; otherwise near the middle, never leaving a word of three letters or fewer at the end of a piece. Every piece has at least two words. Frames with a blank and languages written without spaces (Japanese) get no pieces.

In a lesson, a new long phrase is heard whole, then one piece at a time (the piece is lit, the rest dimmed; you hear it and say it out loud), then said whole with the usual record-and-compare. The quick check after it is "Finish it": the first piece is already in place and the rest is built from tiles. When a long phrase is shown as the answer in a check or review, a small bar marks where its pieces are and "In pieces" walks through them again.

A piece is said by the phone's voice, as tapped words are, until a recording has real word timings; then it is cut from the recording (`playPart` in `js/speech.js`). A piece has no meaning line: the English stays whole.

## Consequences
**Wins**
- Works in every language with spaces between words, drafts included, with no new text and no recording cost.
- No new screen: it lives inside the "New phrase" and "Build it" steps.
- The rule is one small tested file (`tests/pieces.test.mjs`), easy to tune.

**Costs**
- The rule knows no grammar, so some cuts fall in an odd spot. Seen while reading the lists: French "Je ne parle | pas bien français", Spanish "¿Has estado alguna | vez en Estados Unidos?".
- In Spanish, French and Portuguese a piece is said by the phone's voice, not the recorded one.
- Pieces are said out loud but not recorded or compared one by one; only the whole phrase is.
- A long new phrase takes two or three more taps to learn ("Skip the pieces" is one tap).
- The cut-from-recording path cannot be tried until a language has word timings.
