from pathlib import Path
import json,shutil,statistics
ROOT=Path(__file__).resolve().parent
OUT=ROOT.parents[1]/'dist/title-lora'
def main():
    OUT.mkdir(exist_ok=True)
    data=json.loads((ROOT/'work/pilot/evaluation.json').read_text())
    data['assessment']=json.loads((ROOT/'assessment.json').read_text())['text'] if (ROOT/'assessment.json').exists() else 'Review pending.'
    for v in data['models'].values():
        g=v['generations'];v['summary']={'median_seconds':statistics.median(x['seconds'] for x in g),'min_seconds':min(x['seconds'] for x in g),'max_seconds':max(x['seconds'] for x in g),'exact_bank_copies':sum(x['exact_bank_copy'] for x in g),'length_capped':sum(x['finish_reason']=='length' for x in g),'sample_count':len(g)}
    data['runtime']='Native MLX Metal inference on Apple M1 Max, unquantized language backbone; adapter remains unfused. Excludes model loading and chat-template formatting; includes tokenization, prompt processing, and generation. The first generation includes extra initialization overhead; medians reflect subsequent warm performance. Not a browser/WebGPU benchmark.'
    data['metrics']=[json.loads(l) for l in (ROOT/'work/pilot/metrics.jsonl').read_text().splitlines()]
    for item in data['metrics']:
        if item['kind']=='validation' and item.get('val_time')==0:item['val_time']=None
    data['adapter_bytes']=(ROOT/'work/pilot/best.safetensors').stat().st_size
    data['best']=json.loads((ROOT/'work/pilot/best.json').read_text())
    data['audit']=json.loads((ROOT/'audit.json').read_text())
    data['run']=json.loads((ROOT/'work/pilot/run.json').read_text())
    data['stats']=json.loads((ROOT/'dataset-stats.json').read_text())
    (OUT/'results.json').write_text(json.dumps(data,indent=2))
    shutil.copyfile(ROOT/'split.json',OUT/'split.json')
    (OUT/'index.html').write_text('''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Title LoRA pilot</title><style>
    :root{color-scheme:dark;font:16px/1.6 system-ui;background:#111319;color:#e2e4ec}body{max-width:1400px;margin:0 auto;padding:36px}h1{font-size:36px;line-height:1.2}h2{font-size:24px}a{color:#a8c7ff}.muted{color:#a4acbe}section{border-top:1px solid #343a47;margin-top:36px;padding-top:24px}.grid{display:grid;grid-template-columns:340px 1fr 1fr;gap:28px}img{width:100%;border-radius:8px}.originals{font-size:14px;padding-left:20px}.title{font-size:20px;color:#f0e6cb;margin-bottom:4px}.sample{padding:12px 0;border-bottom:1px solid #303642}small{color:#a4acbe}table{border-collapse:collapse}td,th{text-align:left;padding:9px 18px;border-bottom:1px solid #343a47}@media(max-width:900px){.grid{grid-template-columns:1fr}body{padding:20px}}#assessment{background:#202633;padding:20px;border-radius:8px}
    </style><h1>Qwen 0.8B: a first LoRA pilot</h1><p class="muted">Local training on the original 16,000-title bank. The gallery is unchanged.</p><div id="summary"></div><div id="assessment"></div><p>Below: 12 randomly selected test artworks, all 16 original titles, and three independent generations from each model. Both models receive the same original titles and prompt, with matched random seeds. These images are shown for human review; neither model sees them.</p><div id="examples"></div><details><summary>Training history and reproducibility</summary><pre id="history"></pre><p><a href="results.json">Raw results</a> · <a href="split.json">Artwork split</a></p></details><script type="module">
    const d=await(await fetch('results.json')).json();const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
    document.querySelector('#summary').innerHTML=`<p>Rank-16 LoRA on all 24 language layers; frozen unquantized base weights. Initial pilot: 100 steps, batch 16, two targets per training artwork (1,600 examples). 800/100/100 artwork split; randomized 8–15 sibling titles → one omitted title. Completion-only loss includes the end-of-answer token. Best validation checkpoint: step ${d.best.iteration}. Training and validation took ${(d.metrics.at(-1).elapsed_seconds/60).toFixed(1)} minutes on an Apple M1 Max; peak recorded GPU memory ${Math.max(...d.metrics.filter(m=>m.kind==='train').map(m=>m.peak_memory)).toFixed(1)} GB. Adapter: ${(d.adapter_bytes/1e6).toFixed(1)} MB.</p><table><tr><th>Model</th><th>Test title-token loss ↓</th><th>Median title time</th><th>Exact bank copies</th><th>Token cap hit</th></tr>${Object.entries(d.models).map(([k,v])=>`<tr><td>${k==='base'?'Original Qwen 0.8B':'LoRA Qwen 0.8B'}</td><td>${v.test_nll.toFixed(3)}</td><td>${v.summary.median_seconds.toFixed(2)} s</td><td>${v.summary.exact_bank_copies}/${v.generations.length}</td><td>${v.summary.length_capped}/${v.generations.length}</td></tr>`).join('')}</table><p class="muted">${esc(d.runtime)} Temperature 0.8, top-p 0.9, maximum 32 new tokens. Loss measures predictability of original held-out titles, not artistic quality. Artwork holdout does not guarantee unseen themes or independent visual generator families.</p>`;
    document.querySelector('#assessment').textContent=d.assessment||'Review pending.';
    document.querySelector('#examples').innerHTML=d.artworks.map(r=>`<section><h2>Artwork ${r.number}</h2><div class="grid"><div><img loading="lazy" src="../title-bank/${esc(r.image)}" alt="Artwork ${r.number}"><details open><summary>Original 16 titles</summary><ol class="originals">${r.titles.map(t=>`<li>${esc(t)}</li>`).join('')}</ol></details></div>${['base','lora'].map(k=>`<div><h3>${k==='base'?'Original model':'LoRA model'}</h3>${d.models[k].generations.filter(g=>g.number===r.number).map(g=>`<div class="sample"><div class="title">${esc(g.text)}</div><small>${g.seconds.toFixed(2)} s · ${g.tokens} tokens · ${esc(g.finish_reason)}${g.exact_source_copy?' · SOURCE COPY':g.exact_bank_copy?' · BANK COPY':''}</small></div>`).join('')}</div>`).join('')}</div></section>`).join('');document.querySelector('#history').textContent=JSON.stringify(d.metrics,null,2);
    </script></html>''')
if __name__=='__main__':main()
