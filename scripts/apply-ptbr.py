# Merges a Brazilian Portuguese draft batch into content/added/pt-BR.json.
#   python3 scripts/apply-ptbr.py scripts/batches/ptbr-batch1
# The folder holds pt-BR.txt, one line per item:  key | target | pronunciation
#   plain id = phrase · r:<id> = reply · x:<frame>~<variant> = a frame's variation · w:<word_id> = swap-in word
# and optionally qa.json ({id: note for the reviewer}). Adds only: existing items are left alone.
# pt-BR is a draft_only language: there is no content/lang/pt-BR.json, so everything is a labelled draft.
import json, os, sys
src = sys.argv[1]
J = lambda p: json.load(open(p, encoding='utf-8'))
path = 'content/added/pt-BR.json'
a = J(path) if os.path.exists(path) else {
    'language_code': 'pt-BR', 'review': 'draft', 'partial': True,
    'source': 'Claude draft, 2026-12-05. Not yet checked by a native speaker. Adapted from the European Portuguese drafts for Brazil (docs/PTBR_NOTES.md).',
    'entries': [], 'vocab': {}, 'examples': {}, 'replies': {}}
ids = {c['id'] for c in J('content/concepts.json')}
rids = {r['id'] for r in J('content/replies.json')['replies']}
words = {w['id'] for w in J('content/vocab.json')['words']}
qa = J(os.path.join(src, 'qa.json')) if os.path.exists(os.path.join(src, 'qa.json')) else {}
n = {'e': 0, 'r': 0, 'x': 0, 'w': 0}
for line in open(os.path.join(src, 'pt-BR.txt'), encoding='utf-8'):
    if not line.strip(): continue
    p = [x.strip() for x in line.rstrip('\n').split(' | ')]
    assert len(p) == 3, line
    key, target, pron = p
    item = {'target': target, 'pronunciation_easy': pron}
    if qa.get(key): item['qa'] = qa[key]
    if key.startswith('r:'):
        k = key[2:]; assert k in rids, key
        if k not in a['replies']: a['replies'][k] = item; n['r'] += 1
    elif key.startswith('w:'):
        k = key[2:]; assert k in words, key
        if k not in a['vocab']: a['vocab'][k] = item; n['w'] += 1
    elif key.startswith('x:'):
        pid, vid = key[2:].split('~')
        assert pid in ids, key
        lst = a['examples'].setdefault(pid, [])
        if not any(x['word'] == vid for x in lst): lst.append({'word': vid, **item}); n['x'] += 1
    else:
        assert key in ids, key
        if '___' in item['target'] or True:
            if not any(e['id'] == key for e in a['entries']): a['entries'].append({'id': key, **item}); n['e'] += 1
open(path, 'w', encoding='utf-8').write(json.dumps(a, ensure_ascii=False, indent=2) + '\n')
print('added', n, '| totals:', len(a['entries']), 'phrases', len(a['replies']), 'replies', sum(len(v) for v in a['examples'].values()), 'variations', len(a['vocab']), 'words')
