"""Pack browser-encoded batches in seed order. The first row is the original control."""
from pathlib import Path
import json,hashlib,sys,struct,math
src=Path(__file__).resolve().parent
bank=src.parents[2]/'dist/title-bank'
corpus=bank.parent/'title-4k'
temp=Path(sys.argv[1])
rows=[]
for r in sorted(json.loads((corpus/'review.json').read_text()),key=lambda r:r['number']):
    if r['number']<=1000:continue
    m=json.loads((src/f"manifests/{r['number']}.json").read_text())
    assert r['seed']==m['seed']==831001+len(rows)
    assert hashlib.sha256((corpus/r['image']).read_bytes()).hexdigest()==m['imageSha256']
    choices={k:m['choices'][k] for k in ('field','appearance')}
    rows.append(dict(**{k:r[k] for k in ('seed','number','titles')},image='../title-4k/'+r['image'],
        imageSha256=m['imageSha256'],sampling=m['sampling'],choices=choices,
        observation=f"{choices['field'].capitalize()} · {choices['appearance']}"))
assert len(rows)==3000
features=json.loads((temp/'bank4fp16-5000').read_text())
assert len(features)==3000
for precision in [16,32]:
    data=b''.join((temp/f'bank4fp{precision}-{i}').read_bytes() for i in range(0,3001,50))
    assert len(data)==3001*3072
    old=(bank/('embeddings.f32' if precision==16 else 'embeddings-cpu.f32')).read_bytes()
    cosine=sum(a*b for a,b in zip(struct.unpack('<768f',old[:3072]),struct.unpack('<768f',data[:3072])))
    print(precision,cosine)
    assert cosine>.999
    for vector in struct.iter_unpack('<768f',data):
        assert abs(math.hypot(*vector)-1)<1e-5
    (bank/f'additional-fp{precision}.f32').write_bytes(data[3072:])
for name,value in [('additional-titles',rows),('additional-features',features)]:
    (bank/f'{name}.json').write_text(json.dumps(value,separators=(',',':')))
