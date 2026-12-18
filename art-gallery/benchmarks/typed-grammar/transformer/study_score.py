"""Stream only project artworks to the existing Endymion scorers, then cache results locally."""
import os,shlex,subprocess
from pathlib import Path

pool=Path(os.environ['POOL'])
code=Path(__file__).with_name('study_features.py').read_bytes()
remote=Path(__file__).resolve().parents[2]/'title-lora/cuda/remote.py'
cmd='cd ~/prodegal && PYTHONPATH=tools/quant-packages:src/rloo.rWm79o envs/title-lora/bin/python -c '+shlex.quote('exec(bytes.fromhex('+repr(code.hex())+'))')
with (pool/'images.zip').open('rb') as f,(pool/'features.tmp').open('wb') as out:
    subprocess.run(['python3',remote,cmd],stdin=f,stdout=out,check=True)
(pool/'features.tmp').replace(pool/'features.npz')
