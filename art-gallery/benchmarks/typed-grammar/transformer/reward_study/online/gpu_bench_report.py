"""Build a local timing report from four supervised Taranoke benchmark records."""
from pathlib import Path
from statistics import mean
import json

here = Path(__file__).resolve().parent
out = here.parents[4] / 'dist/graph-training/rloo/keeper-e10/gpu-bench'
out.mkdir(parents=True, exist_ok=True)
rows = [json.loads((here/f'gpu-bench/{i}.json').read_text()) for i in range(4)]
assert len({r['step'] for r in rows}) == 1 and len({r['seed'] for r in rows}) == 4
configs = [
    ('Current', 'base','dual'),
    ('One GPU', 'base','single'),
    ('Split generation', 'split','dual'),
    ('Compact generation', 'compact','dual'),
    ('Split and compact', 'both','dual'),
]
def phases(r,mode,render):
    return [r[mode],r['sync'] if mode in ('split','both') else 0,
            r[render+'Render'],r[render+'Score'],r['credit']+r['update']]

def table(headers,values):
    def row(cells,tag):
        return '<tr>'+''.join(f'<{tag}>{v}</{tag}>' for v in cells)+'</tr>'
    return '<div><table>'+row(headers,'th')+''.join(row(v,'td') for v in values)+'</table></div>'

totals=[]
summary=[]
for name,mode,render in configs:
    samples = [phases(r,mode,render) for r in rows]
    totals.append(list(map(sum,samples)))
    avg = list(map(mean,zip(*samples)))
    summary.append([name,*[f'{v:.2f}' for v in avg],f'{sum(avg):.2f}',f'{mean(totals[0])/sum(avg):.2f}×'])
batches=[[r['seed'],r['length'],r['valid'],*[f'{v[i]:.2f}' for v in totals]] for i,r in enumerate(rows)]
print(*summary,*batches,sep='\n')
html=f"""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Taranoke · GPU timings</title>
<style>body{{background:#141717;color:#ecefe9;font:16px/1.6 system-ui;margin:5vw auto;width:min(94%,1120px)}}h2,a,th{{color:#93e0c0}}div{{overflow:auto}}table{{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}}td,th{{padding:10px;text-align:right;border-bottom:1px solid #444}}td:first-child,th:first-child{{text-align:left}}p{{max-width:82ch}}small{{color:#bbccc5}}</style>
<a href="../training.html?run=coverage9">Coverage dashboard</a>
<h1>Taranoke GPU timings</h1><small>Coverage step {rows[0]['step']} · 2 × RTX 2080 Ti · 4 batches × 128 draws · one warm-up excluded</small>
<h2>Mean seconds per batch</h2>
{table(['Configuration','Generate','Sync','Render','Score','Credit + update','Total','Throughput'],summary)}
<p>Totals sum measured phases. All configurations share the same two-pass update on GPU 0. Timings exclude checkpoint writes, evaluation, and dashboard publication. Only the one-GPU configuration renders and scores on GPU 0 alone.</p>
<h2>Seconds by batch</h2>
{table(['Seed','Longest program','Rendered',*[x[0] for x in configs]],batches)}
<h2>What the timings capture</h2>
<p>The current sampler generated each batch. Other samplers continued sampling but replayed recorded grammar decisions to match graph structure and length. Split generation includes sending those decisions, returning graphs and traces, and a separate weight copy. This tests timing, not equivalence of freely sampled programs.</p>
<p>Compaction skips finished sequences in the transformer when the active count drops by a quarter. The output head and grammar still use the full batch. Dual rendering includes waiting for the other GPU and receiving its images. The mean wait including receipt was {mean(r['wait'] for r in rows):.2f} s. The largest absolute difference between single and dual keeper probabilities was {max(r['maxDelta'] for r in rows):.2g}.</p>"""
(out/'index.html').write_text(html)
