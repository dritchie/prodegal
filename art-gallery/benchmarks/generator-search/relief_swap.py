"""Matched diagnostic, deliberately selected on the original scores."""
from aesthetics import evaluate
from style_report import study,root
from tune import tests,sweep
import json,sys

def cohort():
 rows=study(836)
 w=evaluate(rows)['membership']
 seeds=[]
 for j in sorted(range(len(rows)),key=lambda j:-rows[j]['artclip']):
  r=rows[j]
  g=json.loads((root/'iterations'/str(r['run'])/r['program']).read_text())['genome']
  if w[j,0]>.5 and len(g['layers'])==1 and g['layers'][0]['treatment']=='relief' and not g['layers'][0].get('pipeline'):
   seeds.append(g['seed'])
   if len(seeds)==32:break
 assert len(set(seeds))==32
 return seeds

if __name__=='__main__':
 seeds=cohort()
 for i in map(int,sys.argv[1:]):
  style=['palette','pigment','flow','print','wash'][i-857]
  tests[i]=('Relief replacement · '+style,'motif-reliefSwap',dict(style=style,seeds=seeds))
  sweep(i,836)
