"""Endymion sidecar for the in-flight keeper 500–1000 segment."""
import json,subprocess,time,os
from pathlib import Path
root=Path(__file__).resolve().parent
metrics=root/'metrics.jsonl'
pid=int((root/'pid').read_text())
def progress():
    return metrics.read_bytes().count(b'\n')+500
assert progress()<749 and not (root/'STOP').exists()
print('Armed for 750 at',progress(),flush=True)
while progress()<749:
    os.kill(pid,0)
    time.sleep(.25)
# The next iteration starts immediately after the metrics write. Let it
# pass the stop check before requesting exit at the next boundary.
time.sleep(2)
(root/'STOP').touch()
print('Requested stop',progress(),flush=True)
while Path(f'/proc/{pid}').exists():time.sleep(1)
assert progress()==750 and (root/'policy-750.pt').is_file()
assert json.loads(metrics.read_text().splitlines()[-1])['batch']==749
print('Training stopped at 750',flush=True)
python='envs/title-lora/bin/python'
for name,args,log in [('eval750.py',[],'eval750.log'),('blind_draw.py',['750',root.name],'blind.log')]:
    with (root/log).open('w') as stream:
        subprocess.run([python,'-u',str(root/name),*args],stdout=stream,stderr=subprocess.STDOUT,check=True)
    assert progress()==753
(root/'complete').touch()
