# Brazilian Portuguese (pt-BR): notes

Status (2026-12-05): **all text written, hidden, draft only.** Not in the language picker, not in `sw.js` `LANGS`, not deployed as a language. Batch 1 = The basics and Restaurant; batch 2 = everything else. Level 1 (155 phrases, 15 situations) and Level 2 are complete as text: 285 phrases, 86 replies, 173 variations, 73 words. The `partial` flag is removed, so the validator now treats any gap as an error.

## How it is wired
- `content/languages.json`: pt-BR has `"hidden": true, "draft_only": true`. Hidden languages load only when the URL has `?preview` (`js/data.js`). Try it at `http://127.0.0.1:5180/?preview=1#/pt-BR`.
- `draft_only` means there is no vetted `content/lang/pt-BR.json` (we never write those). The loader, validator, review-sheets and audio scripts treat the missing file as `{ entries: [] }`.
- `content/added/pt-BR.json` holds every line, labelled `review: "draft"`. (While drafting it carried `partial: true`, which made gaps warnings; removed 2026-12-05 once batch 2 landed.)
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

## Batch 2 (scripts/batches/ptbr-batch2/)
Same format and script: `python3 scripts/apply-ptbr.py scripts/batches/ptbr-batch2`. 217 phrases, 72 replies, 117 variations, 54 words; `qa.json` carries reviewer notes.

## More Brazilian choices to check
- Transport: **passagem** (bus/train/plane), **ingresso** (attractions, shows); **trem**, **ônibus**, **ponto de ônibus**, **baldeação** (changing lines), **metrô**.
- Daily words: celular, caixa eletrônico, chuveiro, café da manhã, senha do Wi-Fi, suco, sacola, bolsa (handbag; mala = suitcase), chope (draft beer), boletim de ocorrência (police report), nota fiscal.
- Informal pronoun **te** in flirting lines (everyday Brazilian, even with você).
- Address gender: masculine forms by default ("Sou novo", "engraçado"); "Você está linda" is written to a woman. Needs the app-wide address question.
- PRIORITY REVIEW (native check before anyone relies on them): allergy, medical, emergency and boundary lines (see `qa` notes).

## Sound guide
`content/sounds/pt-BR.json` (2026-12-05, v58): 8 sounds (t/d before i, clear final vowels, nasals, the Brazilian R, nh/lh, final l, s/z, soft consonants) and 6 "How it's said" tips. Drafted from general knowledge of the standard Brazilian accent; regional variation (Rio sh, Bahia, the south) is mentioned only for s. Needs a native check like everything else.

## Not done
- Recording: voices chosen 2026-12-05 after a listening test, **Fernanda (Level 1) and Davi (Level 2)**, set in `content/audio-voices.json` by `voice_id` (the API key lacks `voices_write`, so they aren't in the account; `generate-audio.mjs` now accepts `voice_id`). Not recorded yet: ~12,700 characters (305 Fernanda clips + 233 Davi clips). Ask before spending credits. Command: `node scripts/generate-audio.mjs --lang=pt-BR --all`.
- Native-speaker review, then a Tatoeba cross-check.
- Shipping: un-hide in `languages.json`, add to `sw.js` `LANGS`, `languages.json` picker order, audio, HANDOFF. Do **not** do this until reviewed.

## Audio recorded (2026-12-07, v60)
All 538 clips recorded with `node scripts/generate-audio.mjs --lang=pt-BR --all`: Fernanda (L1, 305) and Davi (L2, 233), 15 MB in `content/audio/pt-BR/` with `manifest.json`. Not yet committed. Still hidden/draft-only; native review comes before shipping.
