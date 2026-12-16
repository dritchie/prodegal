"""Audit only the directly authored additions; no draft-model path is read."""
import json,re,hashlib,difflib
from pathlib import Path
ROOT=Path(__file__).resolve().parent
bank=json.loads((ROOT.parents[2]/'dist/title-bank/titles.json').read_text())['rows']
splits=json.loads((ROOT.parent/'split.json').read_text())['splits']
by={r['number']:r for r in bank}
norm=lambda t:re.sub(r'[^\w\s]','',t.casefold()).strip()
original={norm(t) for r in bank for t in r['titles']};seen=set();rows=[];issues=[];near=[]
for path in sorted(ROOT.glob('author-output-*.json')):
 for r in json.loads(path.read_text()):
  if r['source']!='assistant-authored' or len(r['titles'])!=2:issues.append(['schema',r['number']])
  for t in r['titles']:
   n=norm(t)
   if n in original or n in seen:issues.append(['duplicate',r['number'],t])
   seen.add(n)
   if not 4<=len(t.split())<=13 or '\n' in t:issues.append(['length',r['number'],t])
   closest=max(by[r['number']]['titles'],key=lambda s:difflib.SequenceMatcher(None,n,norm(s)).ratio())
   score=difflib.SequenceMatcher(None,n,norm(closest)).ratio()
   if score>.8:near.append({'number':r['number'],'title':t,'source':closest,'ratio':score})
  rows.append(r)
assert len({r['number'] for r in rows})==len(rows)
expected=set(splits['train']+splits['validation'])
missing=sorted(expected-{r['number'] for r in rows});unexpected=sorted({r['number'] for r in rows}-expected)
report={'artworks':len(rows),'titles':len(seen),'missing':missing,'unexpected':unexpected,'issues':issues,'near_copy_review':near,'provenance':'direct assistant authorship from original16 only; Qwen drafts excluded'}
(ROOT/'audit.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
if not missing and not unexpected and not issues:
 (ROOT/'additions.json').write_text(json.dumps(sorted(rows,key=lambda r:r['number']),indent=2)+'\n')
