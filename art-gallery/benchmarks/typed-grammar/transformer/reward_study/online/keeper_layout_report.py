"""Fixed layout correction using paired patch logits. No new training."""
from keeper_survey import np,expit,out,tr,te,y,s,cost,shift,json
from keeper_five_curve import paired
from PIL import Image
out=out.parent/'keeper-layout'
out.mkdir(exist_ok=True)
a=dict(np.load(out.parent/'keeper-spatial/scores.npz'))
val=np.load('balanced/fits/linear-False.npz')['valid']
blind=np.arange(27088,30088)
ev=a['ev']
assert np.array_equal(ev,np.r_[val,te,blind])
# Fix 0.25-logit SD on selection, with a ±0.5 logit cap. Zero gains beyond.
def standard(d):
    v=d[:len(val)]
    norm=(d-v.mean())/v.std()
    z=np.zeros(len(s))
    z[ev]=np.clip(norm,-2,2)*.25
    return z
def hits(z,i):return int(sum((z[i]>=0)&y[i]))
def at(z,i,n):return hits(z+shift(z,i,n),i)
def difference(first,second):return (a[first].astype(float)-a[second]).mean(0)
layout=standard(difference('grid','scrambled'))
models={'Original':s,'Layout':s+layout,'Reverse':s-layout,'Grid vs pooled':s+standard(difference('grid','pool')),'Grid vs shuffle training':s+standard(difference('grid','shuffle'))}
def select(allow):
    # Include zero so fixed controls may win.
    candidates=[]
    for scale in [0,.25,-.25,.5,-.5,1,-1,2,-2]:
        z=s+scale*layout
        b=shift(z,val,allow)
        candidates.append((hits(z+b,val),-abs(scale),scale,b))
    _,_,k,b=max(candidates)
    print('selection',allow,k,b)
    return s+k*layout+b
models['Selected 45']=select(45)
models['Selected 90']=select(90)
from keeper_correction import publish
publish(out,models,layout,"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-spatial.html">PATCH MODELS</a></small>
<h1>Can layout correct the original score?</h1>
<p><b>The survey and blind results disagree.</b> At equal cost the layout term gained eight survey keepers but lost five blind keepers. Both paired intervals include zero. Close crossings include both recovered parallel contours and lost geometric repetition, with similar patterns among false positives.</p><p>The layout correction is the intact grid’s logit minus its own logit with shuffled positions. Center on the selection split, scale to 0.25 logit standard deviation and cap at ±0.5. Reverse subtracts it. Two controls substitute the pooled or shuffle-trained model for shuffled inference. These small fixed corrections cannot rescue scores originally below 26.9%.</p>
<p>Selected rows choose the scale from 0, ±0.25, ±0.5, ±1 and ±2 to maximize selection hits at 45 or 90 selection false positives. A fixed bias sets that budget. The original head saw the selection examples. Bias only shows original hits at each row’s FP count. Equal FP shows hits at the original count. Both comparisons are retrospective and all benchmarks have been reused.</p>""")
