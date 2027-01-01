# Appended between the frozen partition and optimizer sections of keeper_within.py.
target=dict(mu=mu.cpu().numpy(),oof=difficulty,fold=o['fold'])
plans={'plain':np.ones(len(train))}
for seed in range(8):
    group,centers=partition(12,seed)
    target[f'centers{seed}']=centers
    weights=np.ones(len(train))
    for j in range(12):
        member=group[train]==j
        donor=member&accepted
        recipient=member&hard
        if not recipient.any():continue
        weights[donor]-=.9
        weights[recipient]+=.9*donor.sum()/recipient.sum()
        np.testing.assert_allclose(weights[member].sum(),member.sum())
    plans[f'seed{seed}']=weights
plans['meanweight']=np.mean([plans[f'seed{i}'] for i in range(8)],axis=0)
dump(run/'target.npz',**target,**plans)
for name,weights in plans.items():
