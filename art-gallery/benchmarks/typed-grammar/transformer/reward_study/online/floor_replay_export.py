from pathlib import Path
import subprocess,sys,zipfile,io,shlex
d=Path('online/keeper_e10_live')
buf=io.BytesIO()
with zipfile.ZipFile(buf,'w') as z:
    for k in ['linear.npz','model.npz']:z.write(d/'versions/floor-1750'/k,k)
cmd='cd ~/prodegal/runs/keeper-floor-1750 && OPENBLAS_NUM_THREADS=1 ../../envs/title-lora/bin/python -c '+shlex.quote('exec(bytes.fromhex('+repr(Path('online/floor_replay_remote.py').read_bytes().hex())+'))')
data=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py',cmd],input=buf.getvalue())
assert len(data.splitlines())==250
(d/'dpp/floor-replay.jsonl').write_bytes(data)
