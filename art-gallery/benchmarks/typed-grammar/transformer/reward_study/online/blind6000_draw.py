"""Run under portable/watch.py in keeper12088. Independent of both training jobs."""
import inspect, gzip, fcntl
from grammar_reuse_fp import enable_fp32
from grammar_variance_trace import ev, root, load9, SimpleNamespace, torch, Path, json

out = Path('blind6000')
out.mkdir(exist_ok=True)
lock = (out/'lock').open('a')
fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
torch.set_num_threads(2)
enable_fp32()
source = inspect.getsource(ev.generate)
cast = "dtype=torch.bfloat16 if dev.type=='cuda' else torch.float32"
assert source.count(cast) == 1
exec(source.replace(cast, 'dtype=torch.float32'), ev.__dict__)
net = load9()
schema = json.loads((root/'schema.json').read_bytes())
data = SimpleNamespace(schema=schema, vocab=schema['vocab'])
with ev.bridge() as js:
    for j in range(13):
        for i, arm in enumerate(('continuous9','triple9')):
            dest = out/f'{j}-{i}.gz'
            if dest.exists():
                assert len(json.load(gzip.open(dest))) == 64
                continue
            ck = torch.load(Path(arm)/'policy-6000.pt', map_location='cpu', weights_only=True)
            assert ck['step'] == 6000
            net.load_state_dict(ck['model'])
            del ck
            torch.manual_seed(66013100 + 2*j + i)
            rows = ev.generate(net, data, js, 64, 2560)
            assert sum('g' in row for row in rows) >= 50
            tmp = dest.with_suffix('.tmp')
            tmp.write_bytes(gzip.compress(json.dumps(rows,allow_nan=False).encode()))
            tmp.replace(dest)
            print(dest, flush=True)
print('Completed both arms')
