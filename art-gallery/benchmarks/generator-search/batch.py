import subprocess,sys,json
from pathlib import Path
root=Path('art-gallery/dist/generator-search')
for item in sys.argv[1:]:
 i,train,test=map(int,item.split(':'));p=root/'iterations'/str(i)
 subprocess.run([sys.executable,'art-gallery/benchmarks/generator-search/run.py',str(p/'config.json'),str(p),str(train),str(test)],check=True)
 if i>=30:
  subprocess.run(['node','art-gallery/benchmarks/generator-search/graph_diversity.mjs',str(i)],check=True)
  subprocess.run([sys.executable,'art-gallery/benchmarks/generator-search/diversity.py',str(i)],check=True)
  if test and json.loads((p/'config.json').read_text()).get('evaluationSplit','validation')=='validation':subprocess.run([sys.executable,'art-gallery/benchmarks/generator-search/contact_sheet.py',str(i)],check=True)
 print('BATCH ITERATION COMPLETE',i,flush=True)
