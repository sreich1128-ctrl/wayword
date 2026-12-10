# Conversations (all 15 situations, 2026-12-08)

**What:** a short scripted exchange at the end of each situation and level. They speak (existing reply recordings), you answer with what you've learned. Picture header, avatar, synthesised room tone (muted with More → Sounds or the speaker button).

**Content:** `content/scenes.json`, `scenes.<situation>.<level>.turns`. `{ who: 'them', reply: <reply or concept id> }`, `{ who: 'you', say: <concept id>, cue: 'English hint, never the answer', also: [other concept ids that would also be right] }`. Checked by `npm run validate`. A scene only shows if every line exists in the language (`sceneFor`).

**Rules:** Level 1 turns are a 3-way pick (distractors from the same situation); Level 2 turns are Build-it tiles (falls back to a pick for one-word phrases). Wrong = try again; two misses shows the answer and it stops counting as a first try. 80% first-try = badge. Badges: `prefs.badges[lang]['<sit>:<level>']`; chips on situation rows, a card on the situation page.

**Test:** the Level 2 test finishes with a Level 1 conversation from a random situation that has a scene; its first-try answers add to the 20 questions (pass = 80% of all).

**Coverage:** every situation has a Level 1 and a Level 2 scene (30 in all, 5 to 6 turns each); all 30 resolve in all 10 languages (checked from the data; 'sceneFor' still hides any scene a language can't fully play). Played through end to end in Spanish for all 30. Ambience kinds in js/sfx.js: cafe, restaurant, bar, station, airport, street, hotel, shop, barber; Basics and Help & emergencies are silent on purpose.

**Writing rules learned:** only whole phrases for 'you' turns (the validator rejects patterns with a blank); put near-duplicates in 'also' so a second right answer is never marked wrong; 'them' lines come from replies.json (recorded) or any concept id. Flirting teaches taking a no gracefully (okay / nice meeting you). Help & emergencies scenes are practice only and should get a native check like the rest of that situation.

**Answering out loud (v63):** on by default where the phone's speech check returns words (`mic.canRecognize` and micMode recognize/both); a switch on the intro screen, a per-turn 'Use the options instead' and 'Answer out loud instead'. The phrase (or any `also` phrase) is marked right at 75% of words heard (`SPOKEN_PASS`), the heard text is shown on a miss with the pronunciation as a hint, two misses reveal it. Room tone stops while recording. Where no words come back (iPhone default 'record' mode) you hear the right version and rate yourself; that self-rating is not allowed in the Level 2 test's conversation, which then uses the options. Tested with a mocked speech recognizer in Chrome, not on a real phone.

**Not done:** real artwork instead of emoji; a passport page of badges; scenes only use existing replies, so some exchanges are a little loose (e.g. a reply fits the situation but not exactly the question). Add a reply to content/replies.json plus a draft per language if a scene needs a tighter line. Whether badges should gate Level 2 is still open (not now). Level 2 conversation isn't part of the Level 2 test (Level 1 only).

**Fitting the words (v64):** every `them` line is a recorded reply (heard, not asked), so the intro screen now lists them all with pronunciation, English and a Listen button, plus any answer that isn't from this section (e.g. okay, thank you) under 'words from earlier sections'. English under their bubbles is always visible, even with English hidden in settings. **Badge case:** `#/<lang>/badges` (More > Badge case), a shelf per level with a gold badge or empty dashed slot per situation; empty slots open the situation.
