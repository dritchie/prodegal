"""Build a local review from downloaded CUDA run artifacts."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RUN = ROOT.parent / 'work/cuda-expanded-comparison-v1'
OUT = ROOT.parents[2] / 'dist/title-lora-expanded'


def main():
    data = json.loads((RUN / 'evaluation.json').read_text())
    additions={t.casefold() for r in json.loads((ROOT/'additions.json').read_text()) for t in r['titles']}
    for v in data['models'].values():
        for g in v['generations']: g['exact_addition_copy']=g['text'].strip(chr(34)).casefold() in additions
        v['summary']['exact_addition_copies']=sum(g['exact_addition_copy'] for g in v['generations'])
    training_dir=ROOT.parent/'work/cuda-expanded-authored-v1'
    data['training']={n:json.loads((training_dir/(n+'.json')).read_text()) for n in ('run','best','complete')}
    data['training']['validation']=[json.loads(l) for l in (training_dir/'metrics.jsonl').read_text().splitlines() if json.loads(l)['kind']=='validation']
    assessment = ROOT / 'assessment.json'
    data['assessment'] = json.loads(assessment.read_text()) if assessment.exists() else {'summary': 'Review pending.', 'notes': {}}
    OUT.mkdir(exist_ok=True)
    (OUT / 'results.json').write_text(json.dumps(data, indent=2) + '\n')
    (OUT / 'index.html').write_text('''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Expanded title-pool experiment</title>
<style>:root{color-scheme:dark;font:16px/1.6 system-ui;background:#111319;color:#e2e4ec}body{max-width:1550px;margin:auto;padding:36px}h1{font-size:36px;line-height:1.2}h2{font-size:24px}a{color:#a8c7ff}.muted,small{color:#a4acbe}table{border-collapse:collapse}th,td{text-align:left;padding:9px 18px;border-bottom:1px solid #343a47}.table{overflow:auto}section{border-top:1px solid #343a47;margin-top:36px;padding-top:24px}.grid{display:grid;grid-template-columns:280px repeat(3,minmax(0,1fr));gap:24px}img{width:100%;border-radius:8px}.originals{font-size:14px;padding-left:20px}.sample{padding:12px 0;border-bottom:1px solid #303642}.title{font-size:19px;color:#f0e6cb;white-space:pre-wrap;overflow-wrap:anywhere}.assessment{padding:20px;background:#202633;border-radius:8px;margin:24px 0}.note{color:#d3bd91}pre{white-space:pre-wrap;font-size:13px}@media(max-width:1100px){.grid{grid-template-columns:1fr 1fr}}@media(max-width:650px){body{padding:18px}.grid{grid-template-columns:1fr}}</style>
<h1>Expanded title pools: baseline versus new adapter</h1><p class="muted">Trained on endymion’s RTX 3090. <a href="../title-lora-cuda/">Full training report</a> · <a href="../">Gallery</a></p><p><a href="training-titles.html">Review all 1,800 directly authored additions</a></p><div id="training"></div><div id="summary"></div><div id="assessment" class="assessment"></div><p>Each model receives the same 16 original titles and writes three independent candidates. Images are for human review; the models see titles only. The first 24 artworks match the prior comparison; the next 24 are additional held-out test artworks. Nothing has been filtered out.</p><div id="examples"></div><details><summary>Prompt and reproducibility</summary><pre id="config"></pre><p><a href="results.json">Raw results, timings, and training metrics</a></p></details>
<script type="module">
const d=await(await fetch('results.json')).json();const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const names={full:'Previous 0.8B',expanded:'Expanded-pool 0.8B',qwen4b:'Qwen 3.5 4B'};

document.querySelector('#summary').innerHTML=`<p>The previous step-800 adapter is compared with a rank-16 continuation trained on directly assistant-authored 18-title pools, using shuffled sets of 16 inputs and a separate target. Qwen 4B is only a comparison model and supplied no training titles. All three are rerun on the same RTX 3090 at a 200 W cap, in BF16, using only the language component. Each gets the same prompt, original titles, sampling settings, and per-candidate random seed.</p><div class="table"><table><tr><th>Model</th><th>Test title-token loss ↓</th><th>Median title time</th><th>Exact bank copies</th><th>Authored-addition copies</th><th>Token cap hit</th></tr>${Object.entries(d.models).map(([k,v])=>`<tr><td>${names[k]}</td><td>${v.test_nll.toFixed(3)}</td><td>${v.summary.median_seconds.toFixed(2)} s</td><td>${v.summary.exact_bank_copies}/${v.generations.length}</td><td>${v.summary.exact_addition_copies}/${v.generations.length}</td><td>${v.summary.length_capped}/${v.generations.length}</td></tr>`).join('')}</table></div><p class="muted">${esc(d.runtime)} Temperature 0.8, top-p 0.9, maximum 32 new tokens. All three models are measured on the same GPU; these are not browser/WebGPU timings. Thinking is disabled. Warm single-title generation includes prefill and decoding, excludes loading/tokenization, and uses no prefix reuse between candidates. Longer outputs, including explanations, increase latency. Vocabulary and prompt-token equality were checked across models. No outputs are trimmed or regenerated. Test loss covers 1,600 examples from 100 held-out artworks. This split was previously inspected in the pilot; it is not used for training, checkpoint selection, or early stopping. Lower loss does not by itself establish better titles. This is a shared-prompt comparison, not a search for each model’s best prompt.</p>`;
document.querySelector('#training').innerHTML=`<p>Training completed ${d.training.complete.steps} updates in ${(d.training.complete.elapsed_seconds/60).toFixed(1)} minutes; expanded validation selected step ${d.training.best.step}. Rank 16, peak learning rate 0.00002, and 6,400 examples per epoch, balanced between original and new targets. This continues the prior adapter; it is not a fresh run from base weights.</p><details><summary>Training validation history</summary><table><tr><th>Step</th><th>Expanded loss</th><th>Original loss</th></tr>${d.training.validation.map(v=>`<tr><td>${v.step}</td><td>${v.loss.toFixed(3)}</td><td>${v.original_loss.toFixed(3)}</td></tr>`).join('')}</table></details>`;
document.querySelector('#assessment').textContent=d.assessment.summary;
document.querySelector('#examples').innerHTML=d.artworks.map(r=>`<section><h2>Artwork ${r.number}</h2>${d.assessment.notes?.[r.number]?`<p class="note">${esc(d.assessment.notes[r.number])}</p>`:''}<div class="grid"><div><img loading="lazy" src="../title-bank/${esc(r.image)}" alt="Artwork ${r.number}"><details open><summary>Original 16 titles</summary><ol class="originals">${r.titles.map(t=>`<li>${esc(t)}</li>`).join('')}</ol></details></div>${['full','expanded','qwen4b'].map(k=>`<div><h3>${names[k]}</h3>${d.models[k].generations.filter(g=>g.number===r.number).map(g=>`<div class="sample"><div class="title">${esc(g.text)}</div><small>${g.seconds.toFixed(2)} s · ${g.tokens} tokens · ${esc(g.finish_reason)}${g.exact_source_copy?' · SOURCE COPY':g.exact_bank_copy?' · BANK COPY':g.exact_addition_copy?' · ADDITION COPY':''}</small></div>`).join('')}</div>`).join('')}</div></section>`).join('');
document.querySelector('#config').textContent=JSON.stringify({prompt:d.prompt,sampling:d.sampling,models:Object.fromEntries(Object.entries(d.models).map(([k,v])=>[k,{provenance:v.provenance,language_parameters:v.language_parameters,peak_allocated_gpu_gb:v.peak_allocated_gpu_gb,summary:v.summary}]))},null,2);
</script></html>''')


if __name__ == '__main__':
    main()
