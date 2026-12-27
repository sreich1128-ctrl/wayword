# ADR 0001: Every change goes through a branch, three checks, a preview and the owner's merge

**Status:** Accepted, Dec 27, 2026.

## Context
Every push to `main` went straight to two live addresses: GitHub Pages and Vercel. Nothing checked it first, and nothing stopped a direct push. One person approves, and Claude does the work.

Options weighed:
- **(a) Keep it as it is.** No setup, but no safety net.
- **(b) Checks only.** They'd warn about a bad change but not stop it.
- **(c) Branch, checks, preview and a protected `main`.** Chosen.
- **(d) A separate staging site.** More to look after, and Vercel previews already do the job.

## Decision
Changes are made on branches and opened as pull requests. Three GitHub Actions checks must pass on each: the app opens, the main button works, and no secrets are in the code. Vercel builds a private preview of each branch. The owner merges after trying it. `main` refuses direct pushes, admins included. Claude never merges.

## Consequences
**Wins**
- A broken home screen, a broken Start button or a leaked key can't reach `main`.
- Every change can be tried on a phone before it's live.
- Every release is one PR, so the history shows what changed and why, and any release can be undone in one step.

**Costs**
- **Money: $0.**
  - GitHub Actions minutes are free and unlimited for public repos.
  - Branch protection is free on public repos.
  - Gitleaks is free for personal accounts.
  - Vercel previews are included in the Hobby plan. Hobby is for non-commercial use, so if Wayword starts charging, Vercel Pro costs $20 a month.
- **Time:**
  - About 2 minutes of checks per push.
  - About 1 minute to try a preview and press Merge.
  - About 1 hour, once, to set up.
- **Upkeep:**
  - Update the smoke test when the home screen or the Start button changes.
  - Update the Playwright version about twice a year.
  - Now and then a check fails for no real reason. Rerun it once. If it fails twice, it's real.
- **What we live with:**
  - Previews need a Vercel sign-in to open.
  - Previews start with empty progress.
  - GitHub Pages has no previews or instant rollback. Going back there means a revert PR.
  - When accounts go live, previews need their own test setup so they never touch real data.

## How to go back if a release breaks
1. **Fastest, Vercel only:** Vercel → Deployments → the last good one → Instant Rollback. GitHub Pages is not changed by this.
2. **Both addresses:** a branch that reverts the bad merge and bumps `VERSION` in `sw.js`; checks run; The owner merges.
3. Progress on phones is never touched by going back. A release that changes how progress is stored says so in its PR and can still read the old format.
