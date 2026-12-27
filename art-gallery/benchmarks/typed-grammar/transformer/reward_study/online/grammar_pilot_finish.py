"""Wait for complete synced draws before freezing the diagnostic scores and reporting."""
from pathlib import Path
import subprocess,sys,time
extended='--to250' in sys.argv
step='250' if extended else '50'
arms=['initial','baseline','reuse'] if extended else ['initial','baseline','reuse','double']
paths=[Path(f'grammar_pilot{step}/{name}/eval{i}/complete') for name in arms for i in range(4)]
while not all(p.exists() for p in paths):time.sleep(10)
for name in ['freeze_blind','blind_results']:
    subprocess.run([sys.executable,'online/'+name+'.py',step,'--mixture-pilot'],cwd='..',check=True)
print('Ready')
