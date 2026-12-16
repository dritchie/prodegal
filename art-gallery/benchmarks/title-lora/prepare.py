"""Deterministic artwork-level split, followed by completion-only augmentation."""
from pathlib import Path
import json, random, hashlib
from transformers import AutoTokenizer
ROOT=Path(__file__).resolve().parent
BANK=ROOT.parents[1]/'dist/title-bank/titles.json'
PROMPT='Write one new title that belongs with these titles. Preserve their thematic concerns, tone, and level of abstraction. Do not copy an existing title. Return only the new title, without explanation.\n\nExisting titles:\n'
def prompt(titles):
    return PROMPT+'\n'.join('- '+t for t in titles)
def main():
    rows=json.loads(BANK.read_text())['rows']
    assert len(rows)==1000 and all(len(r['titles'])==16 for r in rows)
    # Group exact shared titles as an additional leakage safeguard.
    parent=list(range(len(rows)))
    def find(i):
        while parent[i]!=i:
            parent[i]=parent[parent[i]]; i=parent[i]
        return i
    seen={}
    for i,r in enumerate(rows):
        for t in r['titles']:
            key=' '.join(t.lower().split()).strip('.!?')
            if key in seen: parent[find(i)]=find(seen[key])
            seen[key]=i
    groups={}
    for i in range(len(rows)): groups.setdefault(find(i),[]).append(i)
    rng=random.Random(20261214); groups=list(groups.values());rng.shuffle(groups)
    splits={'test':[],'validation':[],'train':[]}
    for g in sorted(groups,key=len,reverse=True):
        dest=next((s for s in ['test','validation'] if len(splits[s])+len(g)<=100),'train')
        splits[dest]+=g
    assert sorted(sum(splits.values(),[]))==list(range(1000))
    manifest={'seed':20261214,'bank_sha256':hashlib.sha256(BANK.read_bytes()).hexdigest(),'split_unit':'artwork; exact shared-title components kept together','splits':{k:[rows[i]['number'] for i in v] for k,v in splits.items()},'prompt':PROMPT}
    (ROOT/'split.json').write_text(json.dumps(manifest,indent=2)+'\n')
    tok=AutoTokenizer.from_pretrained('/private/tmp/prodegal-title-lora-model',local_files_only=True)
    work=ROOT/'work';work.mkdir(exist_ok=True)
    stats={}
    for name,indices in splits.items():
        examples=[]
        for i in indices:
            titles=rows[i]['titles']
            for target in range(16):
                available=[j for j in range(16) if j!=target];rng.shuffle(available)
                context=available[:rng.randint(8,15)]
                prefix=tok.apply_chat_template([{'role':'user','content':prompt([titles[j] for j in context])}],tokenize=True,add_generation_prompt=True,enable_thinking=False,return_dict=False)
                answer=tok.encode(titles[target],add_special_tokens=False)+[tok.eos_token_id]
                assert target not in context
                examples.append({'artwork':rows[i]['number'],'context_indices':context,'target_index':target,'tokens':prefix+answer,'offset':len(prefix)})
        (work/f'{name}.json').write_text(json.dumps(examples))
        stats[name]={'artworks':len(indices),'examples':len(examples),'max_tokens':max(len(e['tokens']) for e in examples),'supervised_tokens':sum(len(e['tokens'])-e['offset'] for e in examples)}
    (ROOT/'dataset-stats.json').write_text(json.dumps(stats,indent=2)+'\n')
    print(json.dumps(stats,indent=2));print('EOS',tok.eos_token_id,tok.eos_token)
if __name__=='__main__': main()
