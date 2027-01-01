"""Common held-out tables and visual checks for keeper score corrections."""
from keeper_survey import np,expit,te,y,s,cost,shift,json
from keeper_five_curve import paired
from PIL import Image
val=np.load('balanced/fits/linear-False.npz')['valid']
blind=np.arange(27088,30088)
def hits(z,i):return int(sum((z[i]>=0)&y[i]))
def at(z,i,n):return hits(z+shift(z,i,n),i)
splits=[('Blind reviews',blind),('Survey holdout',te),('Blind 1750–3620',blind[:1500]),('Blind 6000',blind[1500:]),('Selection',val)]
def result(z,i):
    p=i[y[i]]
    n=cost(z,i)
    return [hits(z,i),sum((s[p]<0)&(z[p]>=0)),sum((s[p]>=0)&(z[p]<0)),n,at(s,i,n),at(z,i,cost(s,i)),hits(z,i[s[i]<-1])]
def table(headers,rows):
    return '<section><table><thead><tr>'+''.join(f'<th>{h}</th>' for h in headers)+'</tr></thead><tbody>'+''.join('<tr>'+''.join(f'<td>{v}</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table></section>'
header="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Keeper study</title>
<style>body{margin:4vw auto;padding:0 4%;max-width:1060px;background:#14181b;color:#eeeae4;font:16px/1.55 system-ui}h1{font:clamp(32px,5vw,58px) Georgia;margin:14px 0}h2{margin-top:40px}small,a,summary{color:#91dcca}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px;text-align:right;border-bottom:1px solid #384042;white-space:nowrap}td:first-child,th:first-child{text-align:left}tr:hover{background:#253337}section{overflow:auto}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}img{width:100%;display:block}p{max-width:84ch}summary{cursor:pointer;padding:12px 0}details{border-bottom:1px solid #384042}</style>
"""
def publish(out,models,layout,intro):
    html=header+intro
    for title,i in splits:
        rows=[[name,*result(z,i)] for name,z in models.items()]
        print(title,rows)
        html+=f'<details {"open" if title in ["Blind reviews","Survey holdout"] else ""}><summary>{title} · {y[i].sum()} keepers</summary>'+table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard hits'],rows)+'</details>'
    for title,i in splits[:2]:
        lo,hi=paired(dict(Original=s,Specialists=s+layout),y,i,cost(s,i))
        print(title,lo,hi)
        html+=f'<p>{title} · 95% paired bootstrap interval for extra hits from the primary correction at the original cost is {lo} to {hi} across 2,000 image resamples. Related images can make this interval too narrow.</p>'
    man=[json.loads((out.parent/f'live/blind-direct{tag}-v2/manifest.json').read_text()) for tag in ['1750-3620','6000']]
    sheet=Image.new('RGB',(800,480))
    z=s+layout
    html+='<h2>Blind crossings</h2><p>Largest changes among images crossing 50% with the primary correction.</p>'
    for r,(title,mask) in enumerate([('Recovered keepers',y&(s<0)&(z>=0)),('Lost keepers',y&(s>=0)&(z<0)),('New false positives',~y&(s<0)&(z>=0))]):
        ids=blind[mask[blind]]
        html+=f'<h3>{title} · {len(ids)}</h3><article>'
        for col,k in enumerate(ids[np.argsort(-abs(layout[ids]))[:5]]):
            j,num=divmod(int(k)-27088,1500)
            tag=['1750-3620','6000'][j]
            path=f'live/blind-direct{tag}-v2/{man[j][num]["file"]}.webp'
            sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*r))
            html+=f'<div><a href="{path}"><img src="{path}" alt="{tag} draw {num}"></a><small>{tag} · #{num}</small><br>{expit(s[k]):.1%} → {expit(z[k]):.1%}</div>'
        html+='</article>'
    sheet.save(out/'review.jpg')
    (out.parent/(out.name+'.html')).write_text(html+'</html>')
