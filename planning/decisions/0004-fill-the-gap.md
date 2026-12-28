# ADR 0004: Fill the gap is an easier way of asking Build it, not a new step in the review schedule

**Status:** Accepted, Dec 29, 2026. Plan: [plans/2026-12-29-fill-the-gap.html](../plans/2026-12-29-fill-the-gap.html).

## Context
Between hearing a new phrase and building all of it from blocks there was a big jump. The owner asked for a gradual release: show part of the phrase and let the learner fill in the rest ("¿Cómo ___?" with a few blocks to choose from), for short phrases as well as long ones. Options weighed:
- **(a) A new rung in the review ladder** between "pick the meaning" and "build". Every phrase would need one more review before it is locked in, and saved progress would have to be moved over.
- **(b) A second, easier way of asking the Build step**, as "Finish it" and "hear it, then build it" already are. Chosen.

## Decision
The quick check after a new phrase asks **Fill the gap** in place of the full Build: the phrase is shown with one word missing and three blocks, and one tap answers it. Long phrases keep Finish it (ADR 0003). A missed full Build in a review comes back a minute later as Fill the gap. Review dates and saved progress do not change.

`js/pieces.js` chooses the hidden word by one rule for every language with spaces between words: the longest word, and the later one when two are equally long. Words that five or more of the language's phrases use ("por", "favor") are passed over when the phrase has another word, so "Un café, por favor" hides "café". The two wrong blocks come from other phrases in the same language; a block within two letters of the answer is never offered, and wrong blocks start with a capital only when the answer does.

## Consequences
**Wins**
- The first check after learning is one tap and hard to fail for the wrong reason.
- Works for two-word phrases, which Build it barely tests.
- A miss gets an easier second try.
- No change to saved progress, review dates or content.

**Costs**
- A wrong block could still sometimes fit the gap; the app would mark it wrong. The two-letter rule makes this rare, not impossible.
- The first check is easier, so a phrase enters reviews on less proof than before.
- The rule may hide a less useful word in some phrases.
- Japanese and one-word phrases get nothing.
- The "missed Build comes back as a gap" path was not seen in the app before release: it needs a phrase that is several days into its reviews.
