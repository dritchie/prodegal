"""Supervised production run. Resume at deterministic minibatch boundaries."""
from mixture_prepare import root,status
from number_train import *
import fcntl
decay_epochs=10
patience=4

def best_epoch(history):
    return min(range(len(history)),key=lambda i:history[i]['val']['loss'])+1 if history else 0

def should_stop(history):
    recent=history[-(patience+1):]
    return len(recent)==patience+1 and all(
        curr['val']['loss']>prev['val']['loss']
        for prev,curr in zip(recent,recent[1:]))


def main():
    while not (root/'ready.json').exists():time.sleep(10)
    if (root/'test.json').exists():return
    data=Data(root,compact=True)
    assert np.bincount(data.index[:,0]).tolist()==[990000,5000,5000]
    assert data.seq[1].size==data.seq[2].size==data.index[:,5].sum()
    steps=len(data.batches(0,0))
    torch.manual_seed(65031)
    model=Network('mixture',**data.config).cuda()
    opt=torch.optim.AdamW(model.parameters(),betas=(.9,.95),weight_decay=.01,fused=True)
    config=dict(model=data.config,mode='mixture',decay_epochs=decay_epochs,patience=patience,monitor='val.loss',stop_rule='consecutive_increases',steps=steps,
                parameters=sum(p.numel() for p in model.parameters()),
                schema_sha256=hashlib.sha256((root/'schema.json').read_bytes()).hexdigest(),
                index_sha256=hashlib.sha256((root/'index.json').read_bytes()).hexdigest())
    save(root/'config.json',config)
    latest=root/'latest.pt'
    history=[];offset=0;previous=None
    if latest.exists():
        ck=torch.load(latest,weights_only=True,map_location='cpu')
        old=ck['config']
        if 'epochs' in old:
            old.update(decay_epochs=old.pop('epochs'),patience=patience,monitor='val.loss')
            if ck['history']:
                # Existing best used structural NLL. Re-select from saved epochs.
                import shutil
                tmp=root/'migrate.tmp'
                shutil.copyfile(root/f"epoch-{best_epoch(ck['history']):02d}.pt",tmp)
                tmp.replace(root/'best.pt')
        if 'stop_rule' not in old and old.get('patience') in (3,patience):
            old.update(patience=patience,stop_rule=config['stop_rule'])
        assert old==config
        model.load_state_dict(ck['model']);opt.load_state_dict(ck['opt'])
        history,offset,previous=ck['history'],ck['offset'],ck['previous']
        del ck
    def checkpoint(name,batch=0,partial=None):
        tmp=root/'checkpoint.tmp'
        torch.save(dict(config=config,model=model.state_dict(),history=history,
                        opt=opt.state_dict() if name=='latest' else None,
                        offset=batch,previous=partial),tmp)
        tmp.replace(root/(name+'.pt'))
    def update(batch,partial):
        if batch%2500==0 or batch==1:checkpoint('latest',batch,partial)
        s=partial['sums']
        status('Training',epoch=e+1,batch=batch,steps=steps,patience=patience,
               seconds=partial['elapsed'],loss=s[8]/s[5],structural_nll=s[1]/s[0],history=history)
    while not should_stop(history):
        e=len(history)
        tr=run(model,data,0,e,opt,e*steps+offset,decay_epochs*steps,offset,previous,update)
        offset=0;previous=None
        val=run(model,data,1,0)
        assert math.isfinite(val['loss'])
        history.append(dict(train=tr,val=val))
        if best_epoch(history)==len(history):checkpoint('best')
        checkpoint(f'epoch-{e+1:02d}')
        checkpoint('latest')
        status('Validated',epoch=e+1,history=history)
    ck=torch.load(root/'best.pt',weights_only=True,map_location='cpu')
    assert len(ck['history'])==best_epoch(history)
    model.load_state_dict(ck['model'])
    result=dict(best=len(ck['history']),history=history,test=run(model,data,2,0))
    save(root/'test.json',result)
    status('Complete',**result)
if __name__=='__main__':
    with (root/'train.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        main()
