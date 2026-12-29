# Wayword

Start with `docs/HANDOFF.md` (current state) and `docs/PRINCIPLES.md`. This repo is public: no secrets, personal notes or money details in any file.

## Plan before code
- For any change bigger than a small fix: read `planning/audit.md`, `planning/architecture.md` and the code it touches first.
- Then write the plan page: copy `~/My Agents/reference/plan-review-template.html` to `planning/plans/YYYY-MM-DD-short-name.html`, fill it in, add it to the table in `planning/README.md`, open it in the browser, and stop.
- Code only after Steven's clear yes. If he asks for changes, redraw the plan first.
- Record an accepted choice as an ADR in `planning/decisions/`, from `0000-template.md`. A changed mind gets a new ADR, never an edit of the old one.
- Small fixes (a typo, a broken link, one wrong value) go straight ahead.

## Releasing: branch, checks, preview, the owner merges
See `planning/decisions/0001-branch-checks-preview-merge.md`.
- Never commit or push to `main`. Make a branch (`fix/…`, `feat/…`, `content/…`), push it, open one pull request.
- Four checks run on every push (`.github/workflows/checks.yml`): the app opens, the main button works, the small tests pass, nothing secret in the code. On the Mac, `npm run smoke` runs the first two and `npm test` runs the third.
- Vercel posts a preview link on the PR. It needs the owner's Vercel sign-in and starts with empty progress.
- **Claude never merges.** The owner merges after trying the preview; merging to `main` updates GitHub Pages and Vercel by itself.
- If the home screen or the Start button changes, update `tests/smoke.spec.mjs` in the same branch.
- The checks run at phone size and laptop size. Computer-only styles live in the 1024px block at the end of `css/style.css` (ADR 0002); look at a new screen at both sizes.
