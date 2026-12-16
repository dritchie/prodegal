"""Copy only run metadata/results back to the Mac; no model data is published."""
import argparse
import io
import base64
import json
import shlex
import subprocess
import tarfile
import time
from pathlib import Path
from datetime import datetime, timezone

parser = argparse.ArgumentParser()
parser.add_argument('--run', default='full-lora-v2')
parser.add_argument('--once', action='store_true')
a = parser.parse_args()
assert a.run.replace('-', '').isalnum()
ROOT = Path(__file__).resolve().parent
LOCAL = ROOT.parent / ('work/cuda-' + a.run)
WEB = ROOT.parents[2] / 'dist/title-lora-cuda'
LOCAL.mkdir(exist_ok=True)
WEB.mkdir(exist_ok=True)
EXPORT = '''from pathlib import Path
import sys,tarfile
root=Path.home()/'prodegal/runs/RUN_PLACEHOLDER'
with tarfile.open(fileobj=sys.stdout.buffer,mode='w|') as archive:
 for name in ('metrics.jsonl','run.json','best.json','complete.json','evaluation.json'):
  path=root/name
  if path.exists():archive.add(path,arcname=name)
'''
EXPORT = EXPORT.replace('RUN_PLACEHOLDER', a.run)
while True:
    try:
        data = subprocess.check_output(['python3', str(ROOT / 'remote.py'), 'python3 -c ' + shlex.quote('import base64;exec(base64.b64decode(' + repr(base64.b64encode(EXPORT.encode()).decode()) + '))')], timeout=90)
        extracted = {}
        with tarfile.open(fileobj=io.BytesIO(data)) as archive:
            for name in ('metrics.jsonl', 'run.json', 'best.json', 'complete.json', 'evaluation.json'):
                if name in archive.getnames():
                    raw = archive.extractfile(name).read()
                    if name.endswith('.json'):
                        json.loads(raw)
                    extracted[name] = raw
        if not all(name in extracted for name in ('metrics.jsonl', 'run.json', 'best.json')):
            raise ValueError('Awaiting first checkpoint')
        metrics = []
        for line in extracted['metrics.jsonl'].decode().splitlines():
            try:
                metrics.append(json.loads(line))
            except json.JSONDecodeError:
                pass  # Last append may be in flight; a subsequent sync captures it.
        for name, raw in extracted.items():
            temporary = LOCAL / (name + '.partial')
            temporary.write_bytes(raw)
            temporary.replace(LOCAL / name)
        best = json.loads(extracted['best.json'])
        training = [m for m in metrics if m['kind'] == 'train']
        progress = {'synced_utc': datetime.now(timezone.utc).isoformat(),
                    'latest': training[-1] if training else {}, 'best': best,
                    'training_complete': 'complete.json' in extracted,
                    'evaluation_models': list(json.loads(extracted.get('evaluation.json', b'{"models":{}}'))['models'])}
        (WEB / 'progress.json').write_text(json.dumps(progress, indent=2) + '\n')
        print(json.dumps(progress), flush=True)
        if a.once or len(progress['evaluation_models']) == 3:
            break
    except (OSError, subprocess.SubprocessError, ValueError, tarfile.TarError) as error:
        print('Sync retry:', str(error), flush=True)
    time.sleep(30)
