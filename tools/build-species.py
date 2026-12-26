"""tools/species.src.txt + 영어 이름(OpenFauna, CC BY-SA 4.0) -> src/data/species.txt
사용법: python3 tools/build-species.py en.json [검증용 학명 목록.json]"""
import json, sys
en = json.load(open(sys.argv[1]))
want = set(json.load(open(sys.argv[2]))) if len(sys.argv) > 2 else None
out, seen, kos, genus = [], set(), {}, ''
for ln in open('tools/species.src.txt', encoding='utf8').read().splitlines():
    if ln.startswith('@'):
        genus = ln[1:].split('|')[0]; out.append(ln); continue
    ep, ko, cm, spec = ln.split('|')
    sci = f'{genus} {ep}'
    assert sci not in seen, sci
    assert ko not in kos, (ko, sci, kos.get(ko))
    kos[ko] = sci
    seen.add(sci)
    out.append('|'.join([ep, ko, en[sci], cm, spec]))
if want is not None:
    assert seen == want, ('누락', sorted(want - seen), '초과', sorted(seen - want))
open('src/data/species.txt', 'w', encoding='utf8').write('\n'.join(out) + '\n')
print(len(seen), '종')
