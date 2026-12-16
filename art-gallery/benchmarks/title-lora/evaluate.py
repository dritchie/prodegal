"""Matched held-out generations and completion NLL; no gallery modification."""
from pathlib import Path
import json,time,random,argparse
import numpy as np
import mlx.core as mx
from mlx_lm import load,stream_generate
from mlx_lm.sample_utils import make_sampler
from mlx_lm.tuner.utils import load_adapters
from mlx_lm.tuner.trainer import evaluate
from train import MODEL,ROOT,title_loss,dataset
from prepare import prompt

def main():
    p=argparse.ArgumentParser();p.add_argument('--run',default='pilot');a=p.parse_args()
    out=ROOT/'work'/a.run
    bank=json.loads((ROOT.parents[1]/'dist/title-bank/titles.json').read_text())['rows'];byid={r['number']:r for r in bank}
    split=json.loads((ROOT/'split.json').read_text())['splits'];ids=sorted(split['test']);random.Random(9917).shuffle(ids);ids=ids[:12]
    results={'artworks':[{k:byid[i][k] for k in ['number','seed','image','titles']} for i in ids],'models':{},'prompt':prompt([]),'test_artworks':100,'test_examples':1600,'runtime':'MLX Metal, unquantized backbone; adapter remains unfused; not a browser benchmark'}
    all_titles={t.casefold().strip('\"') for r in bank for t in r['titles']}
    model,tok=load(MODEL)
    for variant in ['base','lora']:
        if variant=='lora':
            # Use validation-selected checkpoint, never test-selected.
            import shutil
            best=out/'selected';best.mkdir(exist_ok=True)
            shutil.copyfile(out/'best.safetensors',best/'adapters.safetensors');shutil.copyfile(out/'adapter_config.json',best/'adapter_config.json')
            load_adapters(model,str(best))
        model.eval();np.random.seed(171);start=time.perf_counter()
        nll=evaluate(model,dataset('test'),batch_size=16,num_batches=-1,max_seq_length=384,loss=title_loss)
        records=[]
        for number in ids:
            messages=[{'role':'user','content':prompt(byid[number]['titles'])}]
            prefix=tok.apply_chat_template(messages,tokenize=False,add_generation_prompt=True,enable_thinking=False)
            for sample in range(3):
                mx.random.seed(10000+number*10+sample);start=time.perf_counter();chunks=[];first=None;last=None
                for response in stream_generate(model,tok,prompt=prefix,max_tokens=32,sampler=make_sampler(temp=0.8,top_p=0.9)):
                    if first is None:first=time.perf_counter()-start
                    chunks.append(response.text);last=response
                elapsed=time.perf_counter()-start;text=''.join(chunks).strip()
                record={'number':number,'sample':sample,'text':text,'seconds':elapsed,'first_token_seconds':first,'tokens':last.generation_tokens,'finish_reason':last.finish_reason,'exact_bank_copy':text.strip('\"').casefold() in all_titles,'exact_source_copy':text.strip('"').casefold() in [t.casefold() for t in byid[number]['titles']]}
                records.append(record);print(variant,json.dumps(record),flush=True)
        results['models'][variant]={'test_nll':nll,'generations':records}
        (out/'evaluation.json').write_text(json.dumps(results,indent=2))
    print('COMPLETE',flush=True)
if __name__=='__main__':main()
