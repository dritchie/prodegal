from score_five import *
sets=sorted(test,key=lambda g:g['style'])
codes=np.array(Path('calibration_votes.txt').read_text().split()).reshape(3,40)
shuffled=np.array(Path('calibration_repeat.txt').read_text().split()).reshape(3,40)
perm=read(Path('models122/order.json'))
repeat=np.array([[''.join(str(p[int(k)-1]+1) for k in c[:2])+c[2:] for c,p in zip(row,perm)] for row in shuffled])
codes=np.vstack([codes,repeat])
assess=[]
for name,arm in zip(['Original rubric','Detailed rubric','Detailed + same-style examples']*2,codes):
    hits=[];tp=fp=best=bad=0
    for g,c in zip(sets,arm):
        a,b=int(c[0])-1,int(c[1])-1
        assert a!=b
        if c.endswith('r'):
            if g['reason']=='reject':tp+=1
            else:fp+=1
        if g['order']:
            z=np.zeros(4)
            z[a],z[b]=1,-1
            hits.extend(pairs(g,z))
            best+=g['order'][a]==2
            bad+=g['order'][a]==0
    assess.append([name,float(np.sum(hits)),best,bad,tp,fp])
if __name__=='__main__':
    print(assess)
    for group in range(5):
        gs=[g for g in sets if g['order'] and g['style']==group]
        print(group,len(gs),[sum(g['order'][int(arm[sets.index(g)][0])-1]==2 for g in gs) for arm in codes])
    for j,g in enumerate(sets):
        if g['order'] and len(set(c[0] for c in codes[:,j]))==1:print(g['i'],g['order'][int(codes[0,j][0])-1])
