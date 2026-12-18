from score_five import *
rng=np.random.default_rng(51022)
def make(part,name,labeled):
    w=114 if labeled else 150
    sheet=Image.new('RGB',((4*w+64)*2,(w+10)*((len(part)+1)//2)),'#222')
    pen=ImageDraw.Draw(sheet)
    for j,g in enumerate(part):
        x=(j%2)*(4*w+64);y=j//2*(w+10)
        label=g['reason'] or '%d > %d'%(g['order'].index(2)+1,g['order'].index(0)+1) if labeled else str(j+1)
        pen.text((x+4,y+w//2),label,fill='white')
        for i,k in enumerate(g['images']):
            sheet.paste(Image.open(root/(k+'.webp')).resize((w-2,w-2)),(x+60+i*w,y))
    sheet.save('/tmp/cal5'+name+'.jpg',quality=95)
for i in range(5):
    a=[g for g in test if g['style']==i]
    b=[g for g in train if g['style']==i]
    assert len(a)==8 and len(b)==12
    make(a,str(i),False)
    make(b,'examples'+str(i),True)
make(train[:20],'base',True)
perm=[]
for i in range(5):
    part=[]
    for g in test:
        if g['style']==i:
            p=rng.permutation(4).tolist()
            perm.append(p)
            part.append(dict(g,images=[g['images'][k] for k in p]))
    make(part,'shuffle'+str(i),False)
Path('models122/order.json').write_text(json.dumps(perm))
