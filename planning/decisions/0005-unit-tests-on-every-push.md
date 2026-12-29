# ADR 0005: The small tests run on every push

**Status:** Proposed. Accepted when the owner merges it.

## Context
Wayword has 93 small tests (`npm test`) for things such as the review schedule, saved progress and backups. They ran only when someone remembered. The three checks from ADR 0001 don't cover them, so a change could break saved progress and still show all green.

Options weighed:
- **(a) Keep running them by hand.** Free, and easy to forget.
- **(b) Add them to an existing check.** One less line on the PR, but a red mark wouldn't say what broke.
- **(c) A fourth check of their own.** Chosen.

## Decision
A fourth check, "The small tests pass", runs `npm test` on every push to every branch. ADR 0001 still stands: branch, checks, preview, the owner merges.

## Consequences
**Wins**
- A change that breaks one of these tests shows red on its pull request.
- The tests take seconds and need no packages installed.

**Costs**
- Money: $0. GitHub Actions is free for public repos.
- Upkeep: when a rule changes on purpose, its test changes in the same branch.
- It only blocks a merge once the owner adds it to the required checks for `main` in GitHub's settings. Until then it warns.
- It proves only what the tests cover. Trying the preview is still needed.
