# Conversations (pilot: Cafe, 2026-12-08)

**What:** a short scripted exchange at the end of each situation and level. They speak (existing reply recordings), you answer with what you've learned. Picture header, avatar, synthesised room tone (muted with More → Sounds or the speaker button).

**Content:** `content/scenes.json`, `scenes.<situation>.<level>.turns`. `{ who: 'them', reply: <reply or concept id> }`, `{ who: 'you', say: <concept id>, cue: 'English hint, never the answer', also: [other concept ids that would also be right] }`. Checked by `npm run validate`. A scene only shows if every line exists in the language (`sceneFor`).

**Rules:** Level 1 turns are a 3-way pick (distractors from the same situation); Level 2 turns are Build-it tiles (falls back to a pick for one-word phrases). Wrong = try again; two misses shows the answer and it stops counting as a first try. 80% first-try = badge. Badges: `prefs.badges[lang]['<sit>:<level>']`; chips on situation rows, a card on the situation page.

**Test:** the Level 2 test finishes with a Level 1 conversation from a random situation that has a scene; its first-try answers add to the 20 questions (pass = 80% of all).

**Not done:** scenes for the other 14 situations (about 5 to 8 turns each, both levels); the Level 2 conversation isn't in the test; no spoken answers yet (mic); real artwork instead of emoji; ambience only for the cafe (add kinds in `AMBIENCE` in js/sfx.js); a passport page of badges; whether badges should gate Level 2 (not now).
