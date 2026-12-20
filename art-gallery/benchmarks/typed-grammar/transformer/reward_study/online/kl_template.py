def build(base):
    code=(base/'round.py').read_text()
    for old,new in [
     ('from rloo import','from kl_update import'),('limit=25','limit=250'),
     ('612701','816250'),('12000000+step','38000000+step'),
     ("cost=np.log2(r['generatedNodes']/stats['nodes'])","cost=max(0.,np.log2(r['generatedNodes']/32))"),
     ('if step in [0,10,20] or step>=limit:', 'if step%50==0 or step>=limit:'),
     ('                np.savez(out/', '            np.savez(out/'),
     ('                archive=torch.cat',"""                if step==0:assert abs(extra['kl'])<1e-5
                archive=torch.cat""")]:
        assert code.count(old)==1
        code=code.replace(old,new)
    return code
