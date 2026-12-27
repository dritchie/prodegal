"""Pairwise score-gradient inner products to replay different batch assignments."""
from grammar_variance import *
# Normalize each row before half-precision storage. Accumulate products in float32.
A=torch.empty(N,sum(p.numel() for p in model.parameters()),device='cuda',dtype=torch.float16)
for i in range(N):
    lp,*_=replay(i)
    model.zero_grad(set_to_none=True)
    lp.sum().backward()
    row=torch.cat([(p.grad if p.grad is not None else torch.zeros_like(p)).flatten() for p in model.parameters()])
    A[i]=row/row.norm()
K=torch.zeros(N,N,device='cuda')
for chunk in A.split(32768,1):
    z=chunk.float()
    K.addmm_(z,z.T)
size=np.concatenate([np.load(d/f'fixed{b}.npz')['gram'][:,0,0] for b in range(N//B)])**.5
np.testing.assert_allclose(K.diag().cpu().numpy(),1,atol=.001)
K=K.cpu().numpy()*np.outer(size,size)
np.savez(d/'similarity.npz',K=K,center=center)
print('done')
