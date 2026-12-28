# Planning Wayword

Where changes to Wayword are audited, planned and reviewed before any code.

## The four steps

1. **Audit.** Read the app as it is today: [audit.md](audit.md) and [architecture.md](architecture.md). Fix them if they are out of date.
2. **Plan.** Claude fills in one page from the shared template (`~/My Agents/reference/plan-review-template.html`) and saves it in `plans/` as `YYYY-MM-DD-short-name.html`. It shows what the change is for, the cost, the parts of the picture that change, and the decision.
3. **Review.** Steven opens the page and answers approve, change or drop. Nothing is coded before a clear yes.
4. **Code.** Claude builds what was approved, runs the checks, and records the choice as an ADR in `planning/decisions/`.

Small fixes (a typo, a broken link, one wrong value) skip all this.

**ADR** means Architecture Decision Record: a one-page note on a big choice and why it was made. **C4** is a way to draw software at four zoom levels: 1, the people and outside services; 2, the main parts; 3, inside one part; 4, the code. Plans use levels 1 to 3.

## Current plans

Status words: Draft, Waiting for Steven, Approved, Building, Done, Dropped.

| Plan | Status | Since |
|---|---|---|
| Release path: branch, checks, preview, merge: [plans/2026-12-27-ci-cd.html](plans/2026-12-27-ci-cd.html), [ADR 0001](decisions/0001-branch-checks-preview-merge.md) | Done: live since PR 1 | Dec 27, 2026 |
| Computer layout: side menu, wider pages, keyboard keys: [plans/2026-12-28-desktop-layout.html](plans/2026-12-28-desktop-layout.html), [ADR 0002](decisions/0002-wide-screen-layout.md) | Done: live since PR 3 | Dec 28, 2026 |
| Long phrases in pieces: hear, say and rebuild a long phrase piece by piece: [plans/2026-12-28-phrases-in-pieces.html](plans/2026-12-28-phrases-in-pieces.html), [ADR 0003](decisions/0003-long-phrases-in-pieces.md) | Done: live since PR 6 | Dec 28, 2026 |
| Fill the gap: one word missing, pick the block, before building the whole phrase: [plans/2026-12-29-fill-the-gap.html](plans/2026-12-29-fill-the-gap.html), [ADR 0004](decisions/0004-fill-the-gap.md) | Building: in a pull request, waiting for the owner to try the preview | Dec 29, 2026 |
| Accounts and synced progress: [docs/ACCOUNTS.md](../docs/ACCOUNTS.md) | Building: written and tested, switched off, waiting for an AWS account | Dec 23, 2026 |

**This repo is public.** Write nothing private in this folder: no names, no money, no keys.
