import json,sys,math
from pathlib import Path
import numpy as np
root=Path('art-gallery/dist/generator-search');norm=json.loads((root/'normalization.json').read_text())
def rows(i,split='validation'):
 p=root/'iterations'/str(i);m=json.loads((p/'manifest.json').read_text());s={r['id']:r['score'] for r in json.loads((p/'artclip-scores.json').read_text())['results']}
 return [{**r,'artclip':s[r['id']],'objective':(s[r['id']]-norm['scoreMean'])/norm['scoreSD']-.5*(math.log(r['nodes'])-norm['logNodesMean'])/norm['logNodesSD']} for r in m['rows'] if r['split']==split]
def stats(rs):
 return {'count':len(rs),'score':float(np.mean([r['artclip'] for r in rs])),'nodes':float(np.mean([r['nodes'] for r in rs])),'objective':float(np.mean([r['objective'] for r in rs])),'p10':float(np.quantile([r['artclip'] for r in rs],.1)),'families':len(set(r['choices']['field'] for r in rs)),'above12nodes':sum(r['nodes']>12 for r in rs)/len(rs)}
if __name__=='__main__':
 for i in sys.argv[1:]:
  rs=rows(i);print(i,json.dumps(stats(rs)))
