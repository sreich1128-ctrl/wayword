# Brazilian Portuguese (pt-BR): notes

Status (2026-12-05): **started, hidden, draft only.** Not in the language picker, not in `sw.js` `LANGS`, not deployed as a language. Batch 1 covers The basics and Restaurant.

## How it is wired
- `content/languages.json`: pt-BR has `"hidden": true, "draft_only": true`. Hidden languages load only when the URL has `?preview` (`js/data.js`). Try it at `http://127.0.0.1:5180/?preview=1#/pt-BR`.
- `draft_only` means there is no vetted `content/lang/pt-BR.json` (we never write those). The loader, validator, review-sheets and audio scripts treat the missing file as `{ entries: [] }`.
- `content/added/pt-BR.json` holds every line, labelled `review: "draft"` and `partial: true`. The validator turns "missing phrase / word / example / reply" into warnings while `partial` is set. Remove `partial` when the language is complete.
- Preview 404s for `content/lang/pt-BR.json`, `sounds/`, `pron/` and `audio/pt-BR/manifest.json` are expected: those optional files don't exist yet.

## Batch 1 (scripts/batches/ptbr-batch1/)
- `pt-BR.txt`: `key | target | pronunciation`. Plain ids are phrases, `r:` replies, `x:frame~variant` variations, `w:` swap-in words.
- `qa.json`: reviewer notes by id. Allergy lines are **PRIORITY REVIEW**.
- `python3 scripts/apply-ptbr.py` merges them into `content/added/pt-BR.json` (adds only; asserts every id exists).
- Counts: 68 phrases, 14 replies, 56 variations, 19 words.

## Decisions to check with a native speaker
- Address: **você** throughout (not "tu"); a masculine/feminine address question is still open for the app as a whole.
- Respelling follows the app's English-reader key: stressed syllable in capitals, `ng`/`n` for nasal endings (tayng, VOH-say), `jee`/`chee` for t/d before i (OHN-jee), `h` for initial r (heh-koh-MEN-dah).
- Vocabulary differs from pt-PT: banheiro, cardápio, conta, ônibus, café da manhã, "tem" for "há". Check every line is Brazilian, not just Portuguese with "você".
- Nothing here is checked by a native speaker.

## Not done
- Other situations (emergency, cafe, transport, directions, hotel, shopping, meeting, flirting, barber, airport, sightseeing, bar, numbers) and the rest of the swap-in words. About 285 phrases, 73 words, 173 variations and 84 replies in all.
- A sound guide (`content/sounds/pt-BR.json`).
- A Brazilian voice: none in the ElevenLabs account yet (needs the Voice Library). Ask before spending credits; 3-phrase listening test first.
- Tatoeba cross-check.
- Do **not** add pt-BR to `sw.js` `LANGS` or un-hide it until it is complete and reviewed.
