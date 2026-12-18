from PIL import Image
from study7 import *
scores=np.load(out/'study7scores.npy')
exposed=np.isin(record_keys,list(mapping.values()))
trainids={mapping[k] for r in train6+bad for k in r['images'] if k in mapping}
learned=np.isin(record_keys,list(trainids))
for a in (np.arange(len(scores)),np.flatnonzero(~exposed)):
    rng=np.random.default_rng(45281)
    draws=np.stack([rng.choice(a,256,replace=False) for _ in range(2000)])
    ids=draws[np.arange(len(draws))[:,None],scores[draws].argmax(1)]
    top=a[np.argsort(-scores[a],axis=0)[:12]]
    print(len(a),(ids==ids[:,:1]).mean(0),exposed[ids].mean(0),learned[ids].mean(0),learned[top].sum(0))
    print([len(set(top[:,0])&set(t)) for t in top.T])
    print(np.mean(np.array([r['p'] for r in records])[ids],0).round(3))
    if len(a)<20000:
        im=Image.new('RGB',(900,360))
        for j,row in enumerate(top.T):
            for i,k in enumerate(row[:10]):
                im.paste(Image.open(out/'images'/(record_keys[k]+'.webp')).resize((89,89)),(90*i,90*j))
        im.save('/tmp/novel7.jpg')
