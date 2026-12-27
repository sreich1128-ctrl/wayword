# Wayword: first audit

Dec 27, 2026. "Inferred" marks anything concluded from the files rather than seen working.

**Purpose.** A phrasebook for travellers that gets people speaking: hear a phrase, say it, compare, and meet it again later. Nine languages, with Brazilian Portuguese drafted but hidden.

**Architecture.** Plain files with no build step, served from two addresses, working offline. See [architecture.md](architecture.md). `js/app.js` holds nearly every screen in about 3,400 lines, so most changes touch the same file.

**Written decisions.** Many good ones, spread across `docs/`: principles, the review schedule, accounts on AWS. None is in ADR form, so the "why" takes some searching. `docs/HANDOFF.md` disagrees with itself on releases: its "Current state" says Vercel is not connected to GitHub. GitHub shows Vercel published the last pushed commit by itself.

**Cost.** Hosting and phone voices add no per-use cost (inferred). Recordings use ElevenLabs credits once, when made. Accounts are designed to stay inside AWS's free allowance, with a budget alert and an off switch.

**Checks before release.** `npm test` (75 tests) and `npm run validate` both passed today. Nothing runs them automatically, and a push to `main` goes live in both places. There are no automatic screen tests.

**State today.** Two commits are on the Mac and not pushed, including the switched-off accounts work (v69). The live sites serve v68.

## Top three next steps
1. **Run the tests automatically before anything goes live.** Today a push publishes even when a test would fail.
2. **Settle the release story in one place.** Correct the Vercel line in `docs/HANDOFF.md`, and decide whether two live addresses are still wanted. Progress saved at one does not appear at the other (inferred: browsers keep storage per address).
3. **Get the draft phrases checked by native speakers.** Each language has 229 added phrases. Some match a native source; the app labels the rest as drafts.

**Not checked:** a real phone, the microphone, the AWS design against a real account, or the quality of any translation.
