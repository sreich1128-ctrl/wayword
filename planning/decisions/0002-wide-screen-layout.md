# ADR 0002: One app that rearranges itself on wide screens, not a separate computer version

**Status:** Accepted, Dec 28, 2026. Plan: [plans/2026-12-28-desktop-layout.html](../plans/2026-12-28-desktop-layout.html).

## Context
Wayword was built for phones. On a computer it showed the phone layout in a 640-pixel column, with the Today / Phrases / More bar along the bottom, so more than half a laptop screen stayed empty. Options weighed:
- **(a) Only widen the column.** Quickest, but the cards stretch and the bottom bar still looks like a phone.
- **(b) The same screens, rearranged at 1024 pixels and wider.** Chosen.
- **(c) Separate computer screens in the code.** The most freedom, but every feature would be built twice, and the two would drift apart.

## Decision
Keep one set of screens. Wide-screen rules at the end of `css/style.css` apply only at 1024 pixels and wider:
- The bottom bar becomes a side menu.
- Today puts "Start here" beside your level and shows the situations as a grid.
- Phrases lists the categories down the side and shows the cards in two columns.
- More shows its groups in two columns.
- Lessons, practice and conversations stay in one centred column, 720 pixels wide.

`js/app.js` only names the current screen on `<body data-view>` and adds keyboard keys in lessons: Space plays, Enter goes on, and 1–9 pick an answer. The smoke checks run at phone size and at laptop size.

## Consequences
**Wins**
- Wayword looks and works like a computer app on a laptop.
- Phones can't change, because the new rules only apply on wide screens. When it was built, pictures of 13 screens at phone size (light and dark) and at tablet size (820 wide) matched the "before" pictures exactly. The only difference was the version number on More.
- Each feature is still built once.

**Costs**
- Each new screen needs a look at two sizes. The checks cover the home screen, the menu and Start at both sizes.
- The checks take a few seconds longer.
- A tablet 1024 or wider (for example, an iPad held sideways) gets the computer layout. Worth a look on a real iPad.
- The layout uses the CSS `:has()` selector, so browsers from before 2023 keep the phone layout on a computer.
