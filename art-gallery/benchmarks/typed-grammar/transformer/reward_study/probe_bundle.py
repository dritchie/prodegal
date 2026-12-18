from learn122 import *
probe=Path('models122')
extra=sorted(set(k for g in read(root/'study-v6.json') for k in g['images']))
assert len(extra)==540
with zipfile.ZipFile(probe/'probe.zip','w') as f:
    for i,k in enumerate(keys+extra):
        f.write(root/(k+'.webp'),str(i))
(probe/'probe_keys.json').write_text(json.dumps(keys+extra))
