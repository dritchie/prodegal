"""Append archived graph-operation diagnostics to a keeper review."""
from keeper_opbias_report import ops,paths,keep,blind,np,summary,table,expit
from PIL import Image

def attach(out,models,primary):
    rows=[]
    details=''
    for name,z in models.items():
        data=summary(z)
        top=np.argsort(-z[blind])[:50]
        row=[name,int(keep[top].sum())]
        for key in ['relief treatment','symmetry']:
            row.extend(next(v[4:] for v in data if v[0]==key))
        rows.append(row)
        details+=f'<details><summary>{name}</summary>'+table(['Operation','Draw %','Keeper %','Keeper n','Top 50 %','Top K %','Gap pp'],data)+'</details>'
    print('Operation audit',rows)
    html="""<h2>Graph operations in the highest scores</h2><p>Paint relief appears in 66.7% of draws and 73.1% of keepers. Symmetry appears in 54.3% and 52.6%. Top 50 ranks all 3,000 draws. Top K ranks the 50 highest scoring human keepers. Gap is mean score with minus without the operation among all 350 keepers, in percentage points. Groups overlap. See the <a href="keeper-opbias.html">operation audit</a> for definitions.</p>"""
    html+=table(['Model','Hits of 50','Paint top 50 %','Top K %','Gap pp','Sym top 50 %','Top K %','Gap pp'],rows)+details
    sheet=Image.new('RGB',(800,320))
    for j,name in enumerate(['Peak agree',primary]):
        z=models[name]
        html+=f'<h2>Highest scores · {name}</h2><article>'
        for col,i in enumerate(np.argsort(-z[blind])[:5]):
            path=paths[i]
            sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*j))
            desc=', '.join(k for k,m in ops.items() if m[i] and k not in ('relief','symmetry'))
            html+=f'<div><a href="{path}"><img src="{path}"></a>{expit(z[blind[i]]):.2%} · {"Keeper" if keep[i] else "Reject"}<br><small>{desc}</small></div>'
        html+='</article>'
    sheet.save(out/'top.jpg')
    p=out.parent/(out.name+'.html')
    p.write_text(p.read_text().replace('</html>',html+'</html>'))
