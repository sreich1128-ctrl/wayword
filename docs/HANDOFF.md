# Wayword handoff, updated 2026-12-05 (v68)

A short orientation for whoever picks this up next (human or AI). **Read "Current state" first.** The sections below it were written in October and are kept for the code map and history; where they disagree with "Current state", "Current state" wins.

## Current state (2026-12-10, v68)

**What the app is now.** A speaking-first travel phrasebook in 9 languages, with a cartoony, game-like feel (mascot, 3D buttons, sounds, combo, scoreboard). Two levels per language:
- **Level 1 · Basic:** 155 phrases in 15 situations, with swap-in variations and replies you'll hear.
- **Level 2 · Communicative:** 130 phrases and 53 replies as short exchanges (say → hear → follow up). It opens per language when every Level 1 phrase is started, or by a 20-question test the app marks itself (16 right).

**Layout.** Phones get the original layout. At 1024px and wider, a side menu and wider Today, Phrases and More screens; lessons stay centred and take Space / Enter / 1–9 (ADR 0002).

**Deploy.** Through a pull request only (ADR 0001): work on a branch, push it, and the three checks run and Vercel posts a private preview on the PR. The owner merges; merging to `main` updates GitHub Pages and Vercel (git-connected) by itself. `main` refuses direct pushes. Then check `sw.js` VERSION on both sites. Roll back: Vercel Instant Rollback, or a revert PR with a `VERSION` bump.

**Rules that changed since October.**
- New content is allowed as **labelled drafts** in `content/added/<code>.json` (the app shows a Draft tag). `content/lang/*.json` (vetted) is still never edited.
- Corrections to vetted pronunciation lines go in the overlay `content/pron/<code>.json`, never in the vetted file (`scripts/fix-pron.py`).
- Principles every change answers to: `docs/PRINCIPLES.md`.
- Never tell the owner to remove or reinstall the app: on iPhone that deletes all progress (it happened on 2026-11-18). Updates arrive when the app is closed and reopened; More has "Check for updates".
- The owner uses the preview at `localhost:5180` himself. Test in a separate tab at `http://127.0.0.1:5180` (its own storage) so his progress is never touched.

**Where things are documented.**

| Topic | File |
|---|---|
| Principles | `docs/PRINCIPLES.md` |
| Level 2: unlock rules, storage, batches, how to add content | `docs/LEVEL2.md` |
| Topic audit and the approved English lists (Level 1 repairs, Level 2) | `docs/TOPIC_AUDIT.md`, `docs/LEVEL_CUT.md` |
| Pronunciation-line audit and rules | `docs/PRON_AUDIT.md` |
| Karaoke, tap a word, hear-then-build | `docs/KARAOKE_NOTES.md` |
| Retention and the review ladder | `docs/lock-it-in.md` |
| Competitor notes: Dioma (ideas to borrow, publishing) | `docs/COMPETITOR_DIOMA.md` |
| Drafts and how they're checked | `content/added/README.md`, `docs/CROSSCHECK.md`, `docs/REVIEW_RESULTS.md` |

**Audio.** Recorded ElevenLabs voices: European Portuguese (Claudia, Level 1 only; drafts and all of Level 2 still use the phone voice) Spanish (Nelly for Level 1, Camilo for Level 2, everything recorded) and French (Nathalie for Level 1, Greg for Level 2, everything recorded, 2026-12-05, v55). The other 6 languages use the phone voice. ElevenLabs API keys can carry their own credit limit ("quota_exceeded"); the script reports it as "rejected the key". Record with `node scripts/generate-audio.mjs --lang=<code> --all`; voices and per-level voices are set in `content/audio-voices.json`. The key file `Wayword.keys.info.local` is never printed or committed.

**Open items, in rough priority.**
1. **Owner's lost progress.** Offered: a restore file marking Level 1 as learned in the languages he had at Level 2 (Spanish and Portuguese; Hebrew and French in progress). Waiting for him to say which.
2. **Quality of the drafts.** Everything added since October is unchecked by a native speaker: about 229 draft phrases, 84 replies and 173 variations per language. Not yet done: a ChatGPT review pass of Level 1 repairs and Level 2 (review sheets: `node scripts/review-sheets.mjs`), the Tatoeba check for Level 2 batches 3–4 (`node scripts/crosscheck.mjs`, slow), native review of lines whose `qa` starts with PRIORITY REVIEW.
3. **Brazilian Portuguese (all text drafted 2026-12-05, v63).** Hidden, draft-only: 285 phrases, 86 replies, 173 variations, 73 words in `content/added/pt-BR.json`, complete against the concept lists. See `docs/PTBR_NOTES.md`. Preview with `?preview=1`; not in `sw.js` `LANGS`; do not ship until a native check and the recording (sound guide done; voices chosen: Fernanda L1, Davi L2, by voice_id, not yet recorded).
3b. **More recorded voices.** Portuguese drafts and Level 2; then the other languages (the owner's ElevenLabs account has voices for it, ru, ja, ar, ro; French is done; Hebrew failed an earlier listening test). Ask before spending credits and do a 3-phrase listening test first.
4. **Karaoke word timings.** `scripts/align-audio.mjs` is ready, but the ElevenLabs key lacks the Forced Alignment permission; until then timing is estimated.
5. **Mic bug with some Bluetooth audio devices:** not reproduced; the app now says when the mic switches mid-take. Needs the phone and audio-device details and a Mic check result.
6. **Not built yet from the owner's plan:** a certificate or "level complete" page, Level 3 · Conversational (pilot in Spanish), accounts and sync, publication. Also the Claude Design pass (mascot poses, stamp emblems, situation icons): the brief was given in chat and no assets have come back.
7. Batches 2–4 of Level 2 and the pronunciation audit were checked by scripts and spot-checks, not line by line by ear.

**Tests.** `npm test` (47 passing), `npm run validate` (content consistency).

## What it is

A mobile-first travel phrasebook for 9 languages: European Portuguese, Spanish, French, Italian, Russian, Levantine Arabic, Hebrew, Japanese and Romanian. Plain HTML/CSS/JS with no build step; it works offline after the first visit.

- Repo: `~/04-Projects-and-Code/Claude-Code-Download/Language-apps/wayword` → github.com/sreich1128-ctrl/wayword (public).
- Live: https://sreich1128-ctrl.github.io/wayword/ and https://wayword-sigma.vercel.app. Pushing to `main` redeploys both; Vercel is git-connected.
- Local preview: `python3 -m http.server 5180`, or the `wayword` entry in the session's launch config.

## Ground rules (from the owner)

- **The dataset is the source of truth.** `content/languages.json`, `concepts.json` and `lang/*.json` are copied verbatim from the owner's dataset (and the owner's ChatGPT-built `ja.json` and `ro.json`). Never rewrite translations or fill gaps; show "Not in the dataset yet". Log problems in `DATA_REVIEW.md` instead.
- Curation files (`categories`, `tiers`, `scenarios`, `patterns`, `flight`, `language-meta`, `sounds/*`) may only reference **concept ids**, never language text. The exception is `sounds/*`, which explain sounds and say so on screen.
- **Bump `VERSION` in `sw.js` on every change**, or installed phones keep the old copy. Phones may need to be closed and reopened (sometimes twice).
- Accuracy over features. Don't add another queue or label system without checking `docs/lock-it-in.md`.

## Map of the code

| File | What it owns |
|---|---|
| `js/data.js` | Loads content and joins languages onto concepts. `slotPron` puts `___` into pattern transliterations (display only). |
| `js/store.js` | localStorage state (`wayword:v1`, schema `v: 2`): favourites, `learned` (Learning + Locked in), `srs` (the review queue), `locked`, prefs (level, toggles, voice, speed, mic mode, `trips`). |
| `js/schedule.js` | Lock it in maths: 1/3/7/14-day gaps, trip compression, box walk, migration. Pure functions, tested. |
| `js/app.js` | Every view, plus routing (`#/<lang>/<section>`) and events. Big but sectioned. Look for `/* ---------- name ---------- */` markers. |
| `js/speech.js` / `js/voices.js` | The audio player: natural recordings from `content/audio/<lang>/` when present, otherwise device text-to-speech. Voice ranking and gender labels, speed (live for recordings), pause/loop. |
| `js/typecheck.js` | Type it: compares typed text with the phrase (accents, missing/extra/misspelt words, order); pure, tested. |
| `scripts/generate-audio.mjs` | One-off natural-voice generation into `content/audio/<lang>/`. Default engine ElevenLabs (Azure also supported). Reads the key from `Wayword.keys.info.local` or `.env.local` (both git- and Vercel-ignored). Voices: `content/audio-voices.json`. Flags: `--list-voices`, `--dry-run`, `--lang=xx`, `--force`. Retries dropped connections; finished files are skipped on re-run. |
| `js/speak.js` | Microphone: record / speech check / both, level meter, auto-stop, plain-English failure reasons, word comparison (character-level for Japanese). |
| `css/style.css` | One design system; each language's accent comes from `language-meta.json`. |

## State of the features (all live)

- **Passport intro and visa-stamp home.** The intro plays once per session; stamps show "N due today" or "N learning · M locked in".
- **Levels** (Core 23 / Travel 49 / Explore 56, cumulative). Lists show phrases new to the selected level first, then "Already in …" dividers. Places has the toggle.
- **Learning flow:** next-step card, 5-minute sessions (listen → say it → quick check), Flying soon? (Core crash course, rescue kit, trip date, cheat sheet), flashcards (first-try Got it counts), Lock it in reviews.
- **Audio:** player with pause/loop/speed 0.5–1.5×, voice picker (female/male), Mic check screen, Say it panel. Arabic audio is on with a warning that phone voices are formal Arabic.
- **Sound guides** for all 9 languages.
- **Type it** practice: type the phrase, get told exactly what differs (accents letter by letter, missing/extra/misspelt words, order).
- **Natural audio:** Portuguese is live (ElevenLabs voice "Claudia", European Portuguese, 56 MP3s, 630 KB). Other languages still use the phone's voices until generated.

## Tests

- `npm test`: review schedule, store, and the Type it checker (17 tests, all passing on 2026-10-08).
- `npm run validate`: content consistency (concept ids, scenario/pattern/flight references, sound-guide highlights).
- `tests/mic-stress.html`: open on localhost and press Run. 20 checks on the real capture code with a simulated mic.
- **No automated UI tests.** Browser checks were done by hand in the preview pane at 375px, light and dark, Spanish, Arabic (right-to-left) and Japanese. Real microphones only work on a device; the owner's iPhone confirmed recording and the speech check work.

## History: where we left off, session by session (from 2026-10-09)

**Natural audio rollout (in progress)**
- The owner has an **ElevenLabs Starter** plan (bought 2026-10-08 for $1; renews at $6 around Nov 8). A Google Calendar reminder to cancel is set for **2026-11-05 10:00**. The plan allows Voice Library voices through the API; the free plan doesn't (it returned error 402).
- About 3,350 of 30,000 credits used (~1 credit per character; a full language is ~950). The remaining 7 languages are about 7,000 more. Playback never uses credits: the files ship with the app, and any phrase without a file plays in the device voice.
- **Portuguese v2 is live (2026-10-09), owner testing it on the phone.** Owner's listening tests: `eleven_multilingual_v2` slid toward Brazilian (no "esh" in estou); speed 0.95 + 64 kbps gave a robotic tail; `eleven_v3` kept the European sounds; v3 "robust" (stability 1.0) dropped sounds in longer phrases. So Claudia now runs on `eleven_v3`, `language_code: pt`, stability 0.5, normal speed, 128 kbps, with trailing silence trimmed by ffmpeg (stream copy). These are per-voice settings in `content/audio-voices.json`; other languages still use v2 at normal speed and 128 kbps until tested.
- v3 says "Estados Unidos" the natural Lisbon way (linked, short vowels). That's explained to the learner with the new **"How it's said" tips** (`tips` in `content/sounds/pt-PT.json`, shown on phrase cards, Learn and flashcard backs) and a "Words run together" Sound guide section.
- **Review flow:** `tests/audio-review.html?lang=<code>` lists every clip; ticking a phrase builds `node scripts/generate-audio.mjs --lang=<code> --force --only=<ids>` to redo just those (v3 varies per take).
- **Next:** wait for the owner's verdict on Portuguese live. Then, per language: decide v2 vs v3 (a short comparison first is worth it), generate, review on the audio-review page, bump `VERSION` in `sw.js`, commit on a branch, open a PR for Steven to merge. Consider "How it's said" tips for the other languages too.
- Chosen voices (exact names in `content/audio-voices.json`): pt-PT Claudia (f), ar-levantine "Laloosh – Soothing Arabic Conversational Voice" (f), es Matilda Paz (f, Spain accent: says c/z as "th"; the pronunciation line is Latin American; noted in the voice note), fr Greg (m), it Rossana (f), ru Maxim (m), ja Takuya (m), ro Claudiu (m).
- **Hebrew is skipped:** ElevenLabs Hebrew failed the owner's listening test (with a non-native voice). Native Hebrew voices are now in the account (Michal, Yael, Tomer). Optional: generate a few test phrases for the owner to judge before enabling (`--lang=he` after adding a `he` entry and removing `he` from `skip`).
- Optional with spare credits: a second voice per language (male/female). The manifest merges voices; add a second entry with a different `slot`. That needs a small generator change: currently one entry per language.
- Keys: the owner's key is in `Wayword.keys.info.local` (git-ignored, `.vercelignore`d). Never print it or commit it.

**Ongoing: audio quality (2026-10-12).** Owner: "getting there, not fully solved." Keep iterating per phrase with the review page; not blocking other work.

**Next big thread: flow and overwhelm (2026-10-12).** Owner loves the core loop (hear it, see the pronunciation, record yourself, compare) but finds the overall flow across phrases/places/patterns confusing and overwhelming. Plan: audit the current flows (screens, taps, decisions per task), owner supplies research sources (attention, behavioral psychology, smooth app flows), synthesize principles, then redesign. No code changes until the audit and principles are agreed. Research: `docs/research/` (ChatGPT, Claude; Gemini/NotebookLM skipped). Audit done 2026-10-12: `docs/FLOW_AUDIT.md`, which ends with 5 open questions for the owner. Owner answered (2026-10-12): for both pre-trip hobbyists and mid-trip travellers; keep the passport; follow the research on practice modes; readiness per situation replaces visible levels; no user test, rebuild now (based on many testers' feedback). Plan: `docs/REDESIGN_PLAN.md` (5 phases, phrase player first), all 3 confirmed. **Phase 1 (phrase player) shipped 2026-10-12**: one player (`mountPlayer`/`playerInner` in js/app.js) for Learn sessions and the Say it sheet; autoplay after a tap, one big button per step, guided compare native → you → native, a "Listen for" cue (tip or Sound guide entry, via `p.sound_cue` from js/data.js), sessions full-screen (`page(..., { focus: true })`). Still old: practice flashcards and the Quick check / Lock it in cards (Phase 2 folds them into one session engine). **Phase 2 (session engine) shipped 2026-10-12**: `js/plan.js` (`planSession`, tested in tests/plan.test.mjs) builds every session: up to 3 due reviews (5 if leaving within 3 days) recall-first, one "What did they say?" listening check, 2–5 new phrases heard-first, then a quick recall of the new ones; nothing new or due = a practice round. The player has a `recall` mode (prompt → say or Show me → reveal with native/compare → Got it / Not yet). Ends with "You can now say". Home card is one Continue. Old Learn/Quick check/Lock it in/review modes are gone; `?mode=flight` = Core-only new phrases. Still old: the Practice tab flashcard decks (go in Phase 3/5). **Phase 3 (home and navigation) shipped 2026-10-12**: levels no longer filter anything (`inTier` is always true; priority only sets teaching order); new "The basics" situation (first in scenarios.json); Today page = Continue card with "Working on: <situation>" picker (`prefs.focus[lang]`, automatic = The basics, then the situation closest to ready), "Need a phrase now?" row, situations with readiness bars; 3 tabs Today / Phrases / More (`viewMore`); welcome tour gone (one-time "How to read it" hint on the first phrase, `prefs.readHint`); situation pages have "Get ready for <situation>". "How it's said" tips now exist for all 9 languages (2026-10-12: pt-PT 24, es 18, fr 19, ru 17, ja 18, it 15, ro 10, he 7, ar-levantine 5), Claude-drafted and reviewed; Hebrew and Arabic deliberately small and worth a native check. Dataset issues found while writing them are in DATA_REVIEW.md. **Phase 4 (lookup) shipped 2026-10-12**: one lookup card everywhere (`phraseCard`: big play, Show, Practise, ★, status tag; the old "Learn" toggle is gone), "Show" = full-screen phrase to hand the phone over (`openShowIt`), Phrases tab = search (searches everything) + situation chips (`?s=<id>`, `?s=saved`), situation pages have "Save for offline" (fetches the recordings; sw.js keeps `/content/audio/` in a separate `wayword-audio` cache that survives version bumps), sessions preload their audio. The service worker only registers on https, so test offline on the live site. **Phase 5 (More and in-context extras) shipped 2026-10-12**: the player shows "Goes with" / "Same frame, other uses" after compare or reveal (`relatedPhrases` from content/patterns.json); the old flashcard decks (Flashcards, Reverse, Speak it, the Practice setup form) are removed; Type it is the only practice mode outside sessions (`#/<lang>/practice/run`, optional `?s=<situation>`), full-screen, reached from More. **The redesign in docs/REDESIGN_PLAN.md is complete.** Next: the language-corrections task (DATA_REVIEW.md), and the ongoing audio work (other languages' natural voices).

**Content audit (2026-10-13): `docs/CONTENT_AUDIT.md`.** All 9 languages have all 56 phrases, but 5 of 10 situations (Transportation, Directions, Hotel, Shopping, Barber) have no phrase of their own, the sentence frames have no swap-in words, and goodbye/sorry/you're welcome/emergencies are missing. It proposes ~55 new phrases + swap-in lists to generate with the owner's dataset tool. Waiting on the owner.

**Content expansion v2 shipped 2026-10-13** (`docs/EXPANSION_PLAN.md`, QA in `docs/EXPANSION_QA.md`): +56 phrases (112 total), 73 swap-in words in 8 banks (`content/vocab.json`), 14 likely replies (`content/replies.json`), 68 written-out frame examples per language, new categories and a "Help & emergencies" situation. All translations for the new content are **Claude drafts** in `content/added/<code>.json` (the vetted `content/lang/*.json` files are untouched); the app tags them "Draft". Readiness now counts only each situation's `counts` list; Continue teaches a situation's own phrases first; listening checks sometimes use replies; situation pages show "You might hear". Promote a draft by moving it into the lang file after a native check.
**Checking drafts without a person (2026-10-13):** `node scripts/crosscheck.mjs` looks every draft up on Tatoeba (native-written translations, CC BY 2.0 FR; cached in `.cache/`) → `content/added/crosscheck.json` + `docs/CROSSCHECK.md`; exact matches show a green "Matches native" tag instead of "Draft". `node scripts/review-sheets.mjs` writes `docs/review/<code>.md` sheets (everything not matched) for the owner to paste into ChatGPT/Gemini; their JSON answers go in `docs/review/<code>.<tool>.json`, then `node scripts/import-review.mjs` → `content/added/review.json` + `docs/REVIEW_RESULTS.md` (2 reviewers both ok = cross-checked; any fix/unsure = needs a look; fixes are applied by hand, never automatically).

**Retention update shipped 2026-10-15** (details at the end of `docs/lock-it-in.md`): keep checks on Locked in phrases (30/60/120/180 days), reviews that get harder (say → type → answer a reply), self-grading typed answers, say-it-back after listening checks, and a daily calendar reminder in More. Known gap: typed answers are checked against the dataset's one form, so a woman typing "Obrigada" is marked wrong (gender variants are a v2 item).

**Swap it shipped 2026-10-29** (`js/variants.js`): pattern phrases show a row of chips ("___" default, then 3–5 variations); tapping one swaps the phrase, pronunciation, English, audio and the record-and-compare target, on lookup cards and in the phrase player (Say it, sessions). Variations are complete sentences per language (content/added/<code>.json → examples), never word-in-template; `same_as` variations reuse an existing phrase and its recording. 24 patterns / 105 variations in all 9 languages (13 earlier frames + 11 new: do_you_have, how_much_is, i_need, is_there_nearby, pay_with, can_you, like_without, can_i_here, looking_for, is_included, where_can_i). All new text is Claude drafts. Portuguese: Claudia recordings for every frame and variation (`node scripts/generate-audio.mjs --lang=pt-PT --swaps`); still phone voice in pt-PT: 48 draft phrases and 13 replies.

**Game feel shipped 2026-10-30:** `js/sfx.js` (Web Audio dings/notes, no files; More → Sounds on/off, default on; Android buzz, none on iPhone); every graded answer (recognize, build, write) gets the same slide-up feedback panel with Continue (`feedbackSheet`); pop/shake animations; combo counter (🔥 N in a row, toasts at 3/5/10/15; misses reset it quietly); end-of-session scoreboard (right/answered, time, best combo, personal-best badges) and a per-language Scoreboard in More (`prefs.scores[lang]`: sessions, totalRight, bestCombo, bestRight, fastestPerfect, days, race). Build tiles can be dragged as well as tapped. **Swap race** (`#/<lang>/race`, from Phrases → Patterns and More): 8 rounds, hear a variation, tap the swapped word; best score and fastest perfect race saved. No daily streak on purpose (broken streaks demotivate).

**Product-test fixes 2026-11-01 (v40):** (1) Mic: `mic.prewarm()` opens the mic while a mic button is on screen (only if permission is already granted; closes after 20 s unused or on leaving), "Speak now" no longer waits for speech recognition when recording, one shared level-meter context (tests/speak.test.mjs). (2) Quick check alternates Build and Write; single words are written. (3) Session history (`prefs.history[lang]`, last 120) and a Progress page (`#/<lang>/progress`: 14-day chart, recent sessions, phrases by stage, situations) linked from a "This week" card on Today, More and the end of each session. (4) Chunky design layer at the end of css/style.css (3D lip buttons that press down, thick outlines, bigger corners) and an SVG mascot (`mascot(mood)`: happy / oops / cheer) in the feedback panel and end screens. iPhone behaviour of the warm mic is untested.

**App-wide cartoony pass 2026-11-01 (v41):** passport stamps are now chunky stickers (fill, white ring, 3D lip, gloss, solid glyph badge, staggered sticker-in); the mascot waves and talks in speech bubbles (`promptHead(text)` on every session prompt and new phrase, `todaySay()` on Today says hello in the language, the home greeting); bottom nav has a colour per tab with a raised active pill; situation icons sit in round 3D badges; More rows get coloured icon tiles; chunky coloured numbers on boards; `weekDots(code)` shows the last 7 days as ticked circles (Today's week card and Progress), no streak; list items pop in. CSS block "App-wide cartoony pass" at the end of css/style.css; respects reduced motion and dark mode. Animations use `backwards` fill so press-down transforms still work.

**Karaoke, tap to hear, hear then build 2026-11-05 (v42):** see `docs/KARAOKE_NOTES.md` and `docs/PRINCIPLES.md`. Words light up as a phrase plays (`js/karaoke.js`, `tts.currentWord()`), a tapped word plays alone (`tts.playWord`), and Build reviews take turns between reading the English and hearing the phrase (`buildPrompt` in plan.js). Portuguese word timings (`scripts/align-audio.mjs` → `content/audio/pt-PT/timings.json`) wait on the ElevenLabs key getting the Forced Alignment permission; until then timing is estimated.

**Playback volume fix 2026-11-05 (v43):** the mic is no longer opened ahead of time (v40's `mic.prewarm`, still in speak.js but unused): an open mic put phones in call mode, so phrases played quieter and their start was clipped. Every playback now switches iOS to media mode (`navigator.audioSession.type = 'playback'`) and closes any open mic first. Cost: tapping the mic waits ~0.3 s for it to open.

**Typing way-out 2026-11-09 (v44–45):** the typing step shows a clear box under the input (`typeOut`): 'Not sure how it's spelled?' (or 'No <language> keyboard…' for ru/ar/he/ja) with Build it with tiles / Say it instead, both still graded. 'Don't ask me to type in <language>' sets `prefs.noType[code]`: typing reviews and keep checks become Say, the quick check becomes Build. Switch back in More → Stay on it → Typing in <language>. The More → Type it practice mode is unaffected (you chose it).

**Bluetooth mic switch 2026-11-09 (v46):** with some Bluetooth audio devices, recording stopped hearing the speaker after audio switched between the device and the phone. Not reproduced. `capture()` now ends a take with `recError: 'device-changed'` if the mic track ends or stays muted (>0.7 s), and `explain()` says the mic switched; the near-silent message mentions Bluetooth audio and the Mic check. Waiting on: phone + audio device model, and which Mic check step fails in each state.

**Level 1 repairs 2026-11-14 (v47):** from the topic audit (`docs/TOPIC_AUDIT.md`) and the approved English cut (`docs/LEVEL_CUT.md`; ChatGPT's candidate files in `docs/review/chatgpt-levels/`). 32 new phrases, 18 new replies (+1 that reuses a phrase) and 19 new frame variations, in all 9 languages as labelled drafts (`scripts/apply-level1-repairs.py` merged them; vetted `content/lang/` untouched). Flirting rebuilt (16 of its own, incl. two ways to say no), Meeting People and Help & emergencies filled out, four new situations: Airport, Sightseeing, Bar, Numbers & time (small on purpose; mostly listening). Situation pages show their own phrases first; general ones fold under "Also useful here". Tatoeba cross-check rerun (docs/CROSSCHECK.md). Not done: Portuguese recordings for the new lines (phone voice until recorded), a ChatGPT review pass of the new drafts, and native review of the lines whose `qa` starts with PRIORITY REVIEW (medical, boundaries, Japanese/Arabic directness). Levels: Level 1 Basic = this; next is the Level 2 (Communicative) content, situation by situation, per LEVEL_CUT.md Part B.

**Level 2 mechanism + batch 1, 2026-11-14 (v48):** read `docs/LEVEL2.md`. Situations have a Level 1 / Level 2 switch; Level 2 unlocks per situation (all its Level 1 phrases started, or pass an 8-question quiz the app marks itself). Batch 1 content (The basics + recovery kit, Restaurant, Transportation) is live in 9 languages as drafts; batches 2–4 remain. New: `scripts/apply-batch.py`, `scripts/batches/`.

**Level 2 course-wide + batch 2, 2026-11-14 (v49–v50):** owner chose one course-wide Level 2 per language: it opens when every Level 1 phrase is started, or by a 20-question Level 2 test (16 right). Today has a level card. Batch 2 (Help & emergencies, Hotel, Lost / Directions) is live; batches 3–4 remain. Batch 2 was validated but not clicked through in the browser (the owner was using the preview tab; the mechanism was tested on batch 1).

**Level 2 batch 3, 2026-11-14 (v51):** Café, Shopping, Barber, Meeting People live in 9 languages as drafts (88 Level 2 phrases, 36 replies so far). Only batch 4 remains (Flirting, Airport, Sightseeing, Bar, Numbers & time). Validated, not clicked through in the browser.

**Level 2 batch 4 + pronunciation audit, 2026-11-14/18 (v52–v53):** all Level 2 content is live (130 phrases, 53 replies per language). Pronunciation lines audited and corrected in 8 languages: read `docs/PRON_AUDIT.md`. Vetted lines are corrected through the overlay `content/pron/<code>.json` (the vetted files stay untouched); `scripts/fix-pron.py` holds the rules. Next: Spanish recorded voice (needs a Latin American voice in the owner's ElevenLabs account; the account only has Spain-accent Spanish voices, and the text and pronunciation lines are Latin American).

**Spanish recorded voices + backup, 2026-11-18 (v54):** Spanish now plays ElevenLabs recordings (standard model, eleven_multilingual_v2): Nelly for Level 1 (303 clips), Camilo for Level 2 (233 clips), the owner's choice. `generate-audio.mjs --lang=es --all` records everything the app can play (drafts, variations, replies); a voice in `content/audio-voices.json` can carry `level`. The app plays whichever voice recorded a phrase (`naturalUrl` in speech.js). The owner removed the app from his iPhone to force an update and lost all progress, so: More → Back up or restore progress (file or text; `store.exportData/importData`, tests/backup.test.mjs), a backup nudge on Today after 10 phrases, and More → Check for updates. No word timings for Spanish yet (karaoke uses the estimate).

**After all phases: a language-corrections task.** The owner wants every small language correction logged in DATA_REVIEW.md as we go, then fixed in one pass once the redesign is done (dataset fixes come from the owner's dataset tool; never edit lang files by hand).

**Other open threads**
- **Pronunciation quality checks (proposed, not built).** Automatic checks in the validator: (1) the same word should be respelled the same way everywhere (a prototype caught Portuguese "com" kohn/kong); (2) letter-sound rules from the sound guides, count-based (a prototype caught Romanian "roh-MOO-nuh"); (3) format checks; (4) GitHub Actions to block bad deploys. Plus a shared respelling key, `docs/RESPELLING.md`, fed into the add-a-language prompt. Human layer: native spot-check and a per-language "checked by a native speaker" status, plus a "Flag this" button. The owner hasn't said go yet.
- **Arabic pronunciation:** options were offered (native recordings, a generated Jordanian voice (now ElevenLabs Laloosh), reading the pronunciation line aloud, tappable sounds that open the sound guide). The generated voice is the current path; native recordings remain the gold standard and would use the same manifest with `"native": true`.
- **ChatGPT practice comparison:** decided not to send users to ChatGPT. Borrowed ideas built: Type it, natural audio. Still open: per-phrase pronunciation tips ("swallowed vowels", "two r sounds") linking to the sound guide; a daily reminder (calendar `.ics`).

## Known gaps and open items

- Dataset issues are listed in `DATA_REVIEW.md` (Arabic ح spelling, a few Japanese respellings, Portuguese "com" spelled kohn/kong, French `nearest`, …). They wait on the owner or the dataset tool.
- No swap-in words for patterns yet (`content/patterns.json` has the slot).
- The level names came from the owner's "Core 20 / Travel 50 / Explore 100"; the tabs now show the real counts.
- Progress is per browser; there are no accounts or sync.
- The owner hasn't yet pasted a Mic check report from the iPhone. If one arrives, it says which mic mode works on that phone.
- Ideas mentioned but not built: stamp "visit dates" on the passport, a light check on Locked in phrases every ~30 days, native audio recordings (a per-entry `audio` field would slot in).

## Adding a language

Use `docs/ADD_A_LANGUAGE_PROMPT.md` with the owner's AI tool. Copy the file verbatim, then add it to:
- `languages.json` and `language-meta.json` (`bcp47`, `asr`, accent, glyph, motif; `no_spaces: true` for scripts without spaces);
- a `content/sounds/<code>.json` guide;
- `LANGS` in `sw.js`.

Then run `npm run validate`.


## Conversations (pilot, 2026-12-08, v63)
End-of-situation practice: `content/scenes.json` (language-free scripts: `them` = reply/concept ids, `you` = concept ids + English cue), player in js/app.js ("conversations" section; route `#/<lang>/scene/<sit>/<level>`), room tone in js/sfx.js (`sfx.ambience('cafe')`, synthesised). Level 1 = pick the answer, Level 2 = build it from tiles. 80% first-try earns a badge (`prefs.badges[lang]['cafe:1']`), shown on the situation page and rows. The Level 2 test ends with a Level 1 conversation whose first-try answers add to the score. All 15 situations have scenes (both levels); they work in every language that has the phrases, with existing recordings. See docs/CONVERSATIONS.md.

## Brazilian Portuguese visible, voices, pronunciation check (2026-12-15, v67)
- pt-BR is no longer hidden: its own stamp next to European Portuguese, marked **Draft** (not yet checked by a native speaker). Still `draft_only` (all text in content/added/pt-BR.json); precached via explicit entries in sw.js.
- Robot voice = no recording, so the phone's voice plays. Recorded in full: es, fr, pt-BR. pt-PT now recorded in full too (Claudia, 536 clips; the missing 362 recorded 2026-12-16, ~8.4k characters). No recordings at all: it (~12.5k chars), ru (~11.8k), ar-levantine (~8.9k), ja (~6.3k), ro (~12k), he (no voice set up). Ask before spending ElevenLabs credits.
- `scripts/pron-consistency.py` lists words whose pronunciation line is spelled more than one way (report: docs/PRON_CONSISTENCY.md). pt-BR: fixed dia/dias (JEE-ah) and boletim (boh-leh-CHEENG).

## Long phrases in pieces (2026-12-28, v71)
From a tester: long sentences don't stick; pieces would work better. Plan and decision: `planning/plans/2026-12-28-phrases-in-pieces.html`, `planning/decisions/0003-long-phrases-in-pieces.md`.
- `js/pieces.js` (pure, `tests/pieces.test.mjs`) cuts a phrase of 6+ words into 2 or 3 pieces by one rule (a comma, else near the middle, no short word left at the end of a piece). No language text is written. Frames with a blank and Japanese get none.
- Lessons: a new long phrase is heard whole, then piece by piece (`step: 'piece'` in the phrase player, `plStartPieces` / `plNextPiece` in js/app.js), then said whole. "Skip the pieces" goes straight on.
- Quick check: "Finish it" (`st.finish`): the first piece is placed, the rest is built from tiles, with a decoy even for two words (`decoyAt` in `buildTiles`).
- Answers in checks and reviews show a small bar between pieces and an "In pieces" button.
- Piece audio: the phone's voice (`tts.playPart`), until a recording has word timings; that cut-from-recording path is untested for lack of timings.
- Not done: pieces on the lookup card's Practise sheet, hand-tuned cuts, recorded piece clips. To read every cut in a language, loop `piecesOf` over `content/lang/<code>.json` and `content/added/<code>.json`.

## Fill the gap (2026-12-29, v72)
Plan and decision: `planning/plans/2026-12-29-fill-the-gap.html`, `planning/decisions/0004-fill-the-gap.md`.
- The quick check after a new phrase (when it would be Build) shows the phrase with one word missing and three blocks; one tap answers (`st.gap`, `plGapPick` in js/app.js). Long phrases keep Finish it.
- A missed full Build is requeued as a gap (`sessionRate`). Not seen in the app yet: it needs a phrase at the Build rung of its reviews.
- `gapIndex`, `commonWords`, `gapBlocks`, `tooClose` in `js/pieces.js` (pure, `tests/gap.test.mjs`): longest word that isn't an everyday filler word; wrong blocks from other phrases, never within two letters of the answer, capitals matched to the answer.
- Keys 1 to 3 pick a block on a computer. Dragging a block onto the phrase answers too.
