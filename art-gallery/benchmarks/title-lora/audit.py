"""Check split/augmentation integrity and record lexical overlap limitations."""
from pathlib import Path
import json,numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
ROOT=Path(__file__).resolve().parent
rows=json.loads((ROOT.parents[1]/'dist/title-bank/titles.json').read_text())['rows']
splits=json.loads((ROOT/'split.json').read_text())['splits'];sets=[set(v) for v in splits.values()]
assert len(set.union(*sets))==1000 and not any(a&b for i,a in enumerate(sets) for b in sets[i+1:])
for name,ids in splits.items():
    data=json.loads((ROOT/'work'/f'{name}.json').read_text());assert len(data)==len(ids)*16
    for r in data:
        assert r['artwork'] in ids and r['target_index'] not in r['context_indices']
        assert 8<=len(r['context_indices'])<=15 and r['tokens'][-1]==248046
        assert len(r['tokens'])>r['offset']
x=TfidfVectorizer(ngram_range=(1,2),stop_words='english',min_df=2).fit_transform([' '.join(r['titles']) for r in rows]);s=(x@x.T).toarray();np.fill_diagonal(s,0)
pairs=np.argwhere(s>=.5)
train=[i for i,r in enumerate(rows) if r['number'] in splits['train']]
test=[i for i,r in enumerate(rows) if r['number'] in splits['test']]
closest=[]
for i in test:
 j=train[int(np.argmax(s[i,train]))];closest.append({'test_artwork':rows[i]['number'],'train_artwork':rows[j]['number'],'cosine':float(s[i,j])})
audit={'integrity':'passed','pools_at_or_above_cosine_0_5':len(pairs)//2,'closest_test_train_pools':sorted(closest,key=lambda p:-p['cosine'])[:10],'caveat':'Lexical overlap audit only. Artwork holdout does not guarantee unseen themes or independent visual generator families.'}
(ROOT/'audit.json').write_text(json.dumps(audit,indent=2)+'\n');print(json.dumps(audit,indent=2))
