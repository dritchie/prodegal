from dataset import *
from collections import Counter

def decode(line):
    tokens=line.split()
    assert len(tokens)==2*len(blind)
    rank=[]; confidence=[]; abstain=[]
    for r,order,code in zip(blind,tokens[::2],tokens[1::2]):
        assert sorted(order)==list('1234')
        rank.append([4-order.index(str(i)) for i in range(1,5)])
        confidence.append(int(code[0]))
        abstain.append({'r':'reject','s':'similar','':None}[code[1:]])
    return rank,confidence,abstain
rank,conf,actions=map(np.array,zip(*[decode(l) for l in (here/'judges.txt').read_text().splitlines()]))
def panel(weights):
    # Each pair gets majority rule. Tied votes count half.
    votes=np.sign(rank[:,:,:,None]-rank[:,:,None,:])
    vote=np.sign((votes*weights[:,:,None,None]).sum(0))
    return vote
majority=panel(np.ones_like(conf))
weighted=panel(conf)
choice=[Counter(a).most_common(1)[0][0] for a in actions.T]
def correct(vote):
    values=[]
    for i,r in enumerate(blind):
        if r['reason']:continue
        loc=r['images'].index
        values.append([(1+vote[i,loc(x),loc(y)])/2 for x,y in pairs(r)])
    return np.array(values)
if __name__=='__main__':
    for j in range(3):
        v=panel(np.eye(3,dtype=int)[j,:,None]*np.ones_like(conf))
        print(j,correct(v).mean(),correct(v)[:,2].mean(),Counter(actions[j]))
    print('majority',correct(majority).mean(),correct(majority)[:,2].mean(),correct(weighted).mean())
    print(Counter((r['reason'],q) for r,q in zip(blind,choice)))
    for r,j in zip(blind,range(len(blind))):
        if r['reason']:continue
        loc=r['images'].index
        print(j+1,r['version'],choice[j],r['images'].index(r['best'])+1,r['images'].index(r['worst'])+1,conf[:,j].sum(),rank[:,j].sum(0))
