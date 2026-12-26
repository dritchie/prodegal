from grammar_spatial_fit import *
v=torch.load(R/'global.pt',weights_only=True)
x=torch.cat(v[:5],1)/math.sqrt(5)
for factor in (.125,.25,.5,1.):
    for k in (1,2):
        linear(f'combo_grid{k}_{factor}',torch.cat([x]+[a*factor/math.sqrt(k) for a in v[5:5+k]],1)/math.sqrt(1+factor**2))
