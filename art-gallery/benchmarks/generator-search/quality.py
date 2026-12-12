from search_policy import check_recipe
from analyze import root,rows,stats
import json,sys
def make(i,parent,name,**opts):
 p=root/'iterations'/str(i);p.mkdir(exist_ok=True)
 c=json.loads((root/'iterations'/str(parent)/'config.json').read_text())
 c.update(iteration=i,name=name,description=name,**opts)
 c["singlePass"]=True
 check_recipe(c)
 (p/'config.json').write_text(json.dumps(c,indent=2))
def show(i):
 d=json.loads((root/'iterations'/str(i)/'diversity.json').read_text())['metrics'];split=next(iter(d));d=d[split];a=rows(i,split)
 print(i,*[round(stats(a)[k],2) for k in ['score','nodes','p10']],sum(r['artclip']>=60 for r in a),len(a),*[round(d[k][m],3) for k,m in [('color','meanPairwise'),('appearance','medianNearestNeighbor'),('graph','medianNearestNeighbor')]],d['uniqueSkeletons'])
if __name__=='__main__':
 if len(sys.argv)>1:
  for i in sys.argv[1:]:show(i)
 else:
  for i,parent in [(53,39),(54,36)]:make(i,parent,'Quality first · '+str(150 if i==53 else 400)+' terms',**{'lambda':.16,'temperature':.16})
