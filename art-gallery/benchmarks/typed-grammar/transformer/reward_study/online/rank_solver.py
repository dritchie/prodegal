"""L-BFGS for regularized binary cross entropy, including tier ties."""
import numpy as np

def solve(z,y,w,reg,observe=None,loss_grad=None):
    def fg(u):
        p=z@u
        if loss_grad is not None:
            loss,grad=loss_grad(p,y)
            return w@loss+.5*(reg*u)@u,z.T@(w*grad)+reg*u
        return w@(np.logaddexp(0,p)-p*y)+.5*(reg*u)@u,z.T@(w*(np.exp(-np.logaddexp(0,-p))-y))+reg*u
    return minimize(fg,np.zeros(z.shape[1]),observe)

def minimize(fg,u,observe=None,max_iter=1000):
    f,g=fg(u);hist=[]
    for it in range(max_iter):
        if observe is not None:observe(it,u)
        if np.linalg.norm(g)<1e-5:return u
        p=g.copy();alphas=[]
        for v,beta,r in reversed(hist):
            alphas.append(r*(v@p));p-=alphas[-1]*beta
        if hist:
            v,beta,r=hist[-1]
            p/=r*(beta@beta)
        else:p*=.1
        for v,beta,r in hist:p+=v*(alphas.pop()-r*(beta@p))
        rate=1.
        while True:
            new=u-rate*p
            val,grad=fg(new)
            if val<=f-1e-4*rate*(p@g)+1e-12:break
            rate*=.5
            assert rate>1e-13
        v=new-u;beta=grad-g
        if v@beta>1e-14:hist=(hist+[(v,beta,1/(v@beta))])[-12:]
        u,f,g=new,val,grad
    raise RuntimeError(np.linalg.norm(g))
