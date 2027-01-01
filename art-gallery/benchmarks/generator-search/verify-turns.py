"""Verify a matched replay and attribute the two independent re-reviews."""
from pathlib import Path
import json,sys
root=Path('../../dist/atelier/runs')
read=lambda p:json.loads(p.read_text())

def verify(record=False):
    # Only these two masks involve rotated mirrors. The two trials are
    # themselves replays of these gallery keys, with the same donors.
    slots={(0,50):0,(2,7):1}
    rows=[]
    order=read(root/'folds/pairs.json')
    critics=read(root/'folds/votes.json')
    assert len(critics)==2
    for page in range(3):
        old,new=[root/f'best-{v}-{page}' for v in (1507,1513)]
        row=read(old/'review.json')
        for i in range(64):
            if (root/'STOP').exists():raise SystemExit(2)
            a,b=[d/f'{i:02}' for d in (old,new)]
            before,after=[read(p.with_suffix('.json')) for p in (a,b)]
            assert after['lineage']['gallery']['revision']==1513
            after['lineage']['gallery']['revision']=1507
            if (page,i) not in slots:
                assert before==after
                assert a.with_suffix('.png').read_bytes()==b.with_suffix('.png').read_bytes()
                continue
            j=slots[page,i]
            for draw,d in [(a,'turnClamp'),(b,'turnDirect')]:
                assert draw.with_suffix('.png').read_bytes()==(root/d/f'{j:02}.png').read_bytes()
            assert after['images'][2]['mask']['symmetry'].pop('scalarBoundary')=='mirror'
            assert after['lineage']['mode']=='direct'
            after['lineage']['mode']='strokes'
            assert after==before
            side='B' if order[j]['first']=='A' else 'A'
            preferences=sum(t['choices'][j]==side for t in critics)
            label=f'{j:02}{side}'
            for k in ('strong','novel'):
                keep=all(label in t[k] for t in critics)
                row[k]=sorted((set(row[k])-{i})|({i} if keep else set()))
            row['notes']+=f' Updated {i:02} matches folds {label}. {preferences} of 2 critics preferred the reflected corners.'
            row['boundaryReview']={'index':i,'study':'folds','side':label}
        rows.append((new/'review.json',row))
    if record:
        for p,row in rows:
            if (root/'STOP').exists():raise SystemExit(2)
            tmp=p.with_suffix('.tmp')
            tmp.write_text(json.dumps(row,indent=2))
            tmp.replace(p)
    print('Verified 190 unchanged drawings and 2 exact reviewed repairs')

if __name__=='__main__':
    verify(sys.argv[1:]==['--record'])
