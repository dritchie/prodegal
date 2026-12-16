"""Build a local review from downloaded CUDA run artifacts."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RUN = ROOT.parent / 'work/cuda-full-lora-v2'
OUT = ROOT.parents[2] / 'dist/title-lora-cuda'


def main():
    data = json.loads((RUN / 'evaluation.json').read_text())
    data['metrics'] = [json.loads(line) for line in (RUN / 'metrics.jsonl').read_text().splitlines()]
    prior_path = ROOT.parent / 'work/cuda-recovery-original/metrics.jsonl'
    prior = []
    if prior_path.exists():
        for line in prior_path.read_text().splitlines():
            try:
                item = json.loads(line)
                if item.get('step', 0) < 300:
                    prior.append(item)
            except json.JSONDecodeError:
                pass
    data['metrics'] = prior + data['metrics']
    for name in ('run', 'best', 'complete'):
        data[name] = json.loads((RUN / f'{name}.json').read_text())
    assessment = ROOT / 'assessment.json'
    data['assessment'] = json.loads(assessment.read_text()) if assessment.exists() else {'summary': 'Review pending.', 'notes': {}}
    OUT.mkdir(exist_ok=True)
    (OUT / 'results.json').write_text(json.dumps(data, indent=2) + '\n')
    (OUT / 'index.html').write_text('''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Full title LoRA training</title>
<style>:root{color-scheme:dark;font:16px/1.6 system-ui;background:#111319;color:#e2e4ec}body{max-width:1550px;margin:auto;padding:36px}h1{font-size:36px;line-height:1.2}h2{font-size:24px}a{color:#a8c7ff}.muted,small{color:#a4acbe}table{border-collapse:collapse}th,td{text-align:left;padding:9px 18px;border-bottom:1px solid #343a47}.table{overflow:auto}section{border-top:1px solid #343a47;margin-top:36px;padding-top:24px}.grid{display:grid;grid-template-columns:280px repeat(3,minmax(0,1fr));gap:24px}img{width:100%;border-radius:8px}.originals{font-size:14px;padding-left:20px}.sample{padding:12px 0;border-bottom:1px solid #303642}.title{font-size:19px;color:#f0e6cb;white-space:pre-wrap;overflow-wrap:anywhere}.assessment{padding:20px;background:#202633;border-radius:8px;margin:24px 0}.note{color:#d3bd91}pre{white-space:pre-wrap;font-size:13px}@media(max-width:1100px){.grid{grid-template-columns:1fr 1fr}}@media(max-width:650px){body{padding:18px}.grid{grid-template-columns:1fr}}</style>
<h1>Qwen 0.8B: full LoRA training</h1><p class="muted">Trained on endymion’s RTX 3090. <a href="../title-lora/">Previous pilot report</a> · <a href="../">Gallery</a></p><div id="summary"></div><div id="assessment" class="assessment"></div><p>Each model receives the same 16 original titles and writes three independent candidates. Images are for human review; the models see titles only. The first 12 artworks match the pilot review, followed by 12 additional test artworks. Nothing has been filtered out.</p><div id="examples"></div><details><summary>Validation history and reproducibility</summary><div id="history"></div><pre id="config"></pre><p><a href="results.json">Raw results, timings, and training metrics</a></p></details>
<script type="module">
const d=await(await fetch('results.json')).json();const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const names={base:'Original 0.8B',pilot:'Pilot LoRA',full:'Full-run LoRA'};
const training=d.metrics.filter(m=>m.kind==='train');
document.querySelector('#summary').innerHTML=`<p>Rank-16 LoRA, alpha 32, dropout 0.05; frozen BF16 language backbone. Original 800/100/100 artwork split, 12,800 training examples per epoch, with all 16 omitted-title targets per artwork. Contexts contain 8–15 sibling titles and change each epoch. Only the target and stop token receive loss. Completed ${d.complete.steps} updates (${training.at(-1).epoch.toFixed(2)} epochs). The resumed phase took ${(d.complete.elapsed_seconds/60).toFixed(1)} minutes after restoring step 300; validation selected step ${d.best.step}. Peak PyTorch-allocated GPU memory: ${Math.max(...training.map(m=>m.peak_gpu_gb)).toFixed(1)} GB.</p><div class="table"><table><tr><th>Model</th><th>Test title-token loss ↓</th><th>Median title time</th><th>Exact bank copies</th><th>Token cap hit</th></tr>${Object.entries(d.models).map(([k,v])=>`<tr><td>${names[k]}</td><td>${v.test_nll.toFixed(3)}</td><td>${v.summary.median_seconds.toFixed(2)} s</td><td>${v.summary.exact_bank_copies}/${v.generations.length}</td><td>${v.summary.length_capped}/${v.generations.length}</td></tr>`).join('')}</table></div><p>The first attempt was interrupted by an unexplained host reboot. The run resumed from its verified step-300 checkpoint with a 200 W GPU cap, telemetry, and an 80°C stop threshold. The cause of the reboot remains undetermined.</p><p class="muted">${esc(d.runtime)} Temperature 0.8, top-p 0.9, maximum 32 new tokens. All three models are measured on the same GPU; these are not browser/WebGPU timings. The pilot adapter was converted from MLX and checked against its original validation loss. Both adapters were merged into their base weights for evaluation, with validation loss checked before and after merging. Test loss covers 1,600 examples from 100 held-out artworks. This split was previously inspected in the pilot; it is not used for training, checkpoint selection, or early stopping. Lower loss does not by itself establish better titles.</p>`;
document.querySelector('#assessment').textContent=d.assessment.summary;
document.querySelector('#examples').innerHTML=d.artworks.map(r=>`<section><h2>Artwork ${r.number}</h2>${d.assessment.notes?.[r.number]?`<p class="note">${esc(d.assessment.notes[r.number])}</p>`:''}<div class="grid"><div><img loading="lazy" src="../title-bank/${esc(r.image)}" alt="Artwork ${r.number}"><details open><summary>Original 16 titles</summary><ol class="originals">${r.titles.map(t=>`<li>${esc(t)}</li>`).join('')}</ol></details></div>${['base','pilot','full'].map(k=>`<div><h3>${names[k]}</h3>${d.models[k].generations.filter(g=>g.number===r.number).map(g=>`<div class="sample"><div class="title">${esc(g.text)}</div><small>${g.seconds.toFixed(2)} s · ${g.tokens} tokens · ${esc(g.finish_reason)}${g.exact_source_copy?' · SOURCE COPY':g.exact_bank_copy?' · BANK COPY':''}</small></div>`).join('')}</div>`).join('')}</div></section>`).join('');
document.querySelector('#history').innerHTML=`<table><tr><th>Step</th><th>Epoch</th><th>Validation loss</th></tr>${d.metrics.filter(m=>m.kind==='validation').map(m=>`<tr><td>${m.step}</td><td>${m.epoch.toFixed(2)}</td><td>${m.loss.toFixed(4)}</td></tr>`).join('')}</table>`;document.querySelector('#config').textContent=JSON.stringify(d.run,null,2);
</script></html>''')


if __name__ == '__main__':
    main()
