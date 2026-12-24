"""Adapt a fresh copy of the frozen Floor trainer before each segment."""
import sys
from pathlib import Path
p=Path(sys.argv[1])
s=p.read_text()
def replace(old,new):
    global s
    assert s.count(old)==1,old
    s=s.replace(old,new)
replace('from dpp_reward import credit','from dpp_reward import credit\nfrom failure_credit import policy_credit,FAILURE_ADVANTAGE')
replace('assert len(valid)>=.90*len(ids)','assert len(valid)>=max(6,len(ids)//2)')
replace('advantage=torch.tensor(advantages,dtype=torch.float32)','advantage=policy_credit(rows,valid,advantages)')
replace('vocab,[ids[i] for i in valid],advantage','vocab,ids,advantage')
replace('m=dict(utility=utility',"""m=dict(failures=len(ids)-len(valid),failureAdvantage=FAILURE_ADVANTAGE,
                   utility=utility""")
replace('optimizer=opt.state_dict(),dpp=params','optimizer=opt.state_dict(),failure_advantage=FAILURE_ADVANTAGE,dpp=params')
if len(sys.argv)>2:
    step=int(sys.argv[2])
    replace("assert not (out/'metrics.jsonl').exists()",f"""resume={step}
    assert [json.loads(l)['batch'] for l in (out/'metrics.jsonl').read_text().splitlines()]==list(range(start,resume))""")
    replace("out.parent/'keeper-floor-4370/policy-4370.pt'",f"out/'before-penalty-{step}.pt'")
    replace("state['step']==start","state['step']==resume")
    replace("print('Restored',start","rng=state['rng']\n    print('Restored',resume")
    replace('torch.manual_seed(4951250+start)','torch.cuda.set_rng_state(rng)')
    replace('range(start,limit+3)','range(resume,limit+3)')
    replace('if step==start or','if step==resume or')
p.write_text(s)
