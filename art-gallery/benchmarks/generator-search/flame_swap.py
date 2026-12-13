from relief_swap import *
def flames():
 rows=study(836)
 w=evaluate(rows)['membership']
 seeds=[]
 for j in sorted(range(len(rows)),key=lambda j:-rows[j]['artclip']):
  r=rows[j]
  g=json.loads((root/'iterations'/str(r['run'])/r['program']).read_text())['genome']
  layers=g.get('layers',[])
  if w[j,0]>.5 and len(layers)==2 and layers[0]['field']['op']=='flame' and layers[1].get('mask',{}).get('op')=='threshold':
   seeds.append(g['seed'])
 return seeds
if __name__=='__main__':
 seeds=flames()
 for i in map(int,sys.argv[1:]):
  style=['front','back','poster','brush','haze'][i-862]
  tests[i]=('Flame study · '+style,'motif-flameSwap',dict(style=style,seeds=seeds))
  sweep(i,836)
