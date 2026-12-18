import os,subprocess,shlex,sys
from pathlib import Path
here=Path(__file__).resolve().parent
work=Path(os.environ['REWARD_WORK'])
cmd='cd ~/prodegal && PYTHONPATH=tools/quant-packages:src/rloo.rWm79o envs/title-lora/bin/python -c '+shlex.quote('exec(bytes.fromhex('+repr((here/'adapters.py').read_bytes().hex())+'))')
with (work/'input.zip').open('rb') as inp,(work/'art.tmp').open('wb') as out:
    result=subprocess.run([sys.executable,here.parents[2]/'title-lora/cuda/remote.py',cmd],stdin=inp,stdout=out)
    if result.returncode:sys.exit(result.returncode)
(work/'art.tmp').replace(work/'art.npz')
