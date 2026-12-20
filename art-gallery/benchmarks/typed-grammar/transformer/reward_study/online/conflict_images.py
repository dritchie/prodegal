from pathlib import Path
import numpy as np,json,hashlib
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
D=Path('online/conflict1250')
root=Path('../../../../dist/graph-training/rloo')
names=['Luminance','Global contrast','Chroma','Color variety','Active area','Detail spread','Edge strength','Fine texture','Coarse contrast','Directional bias','Mirror similarity','Highlight area','Shadow area']
def measure(item):
    src,digest=item
    f=root/(src.replace('/','/detail/')+'.webp')
    assert hashlib.sha256(f.read_bytes()).hexdigest()==digest
    with Image.open(f) as im:
        assert im.size==(900,900)
        a=np.asarray(im.convert('RGB').resize((192,192),Image.Resampling.LANCZOS),dtype='f')/255
    y=a@np.array([.2126,.7152,.0722],dtype='f')
    dy,dx=np.gradient(y)
    rms=y.reshape(12,16,12,16).std((1,3)).ravel()
    coarse=y.reshape(8,24,8,24).mean((1,3))
    rg=a[:,:,0]-a[:,:,1];by=a[:,:,2]-.5*(a[:,:,0]+a[:,:,1])
    direction=np.hypot((dx*dx-dy*dy).mean(),2*(dx*dy).mean())/max(1e-9,(dx*dx+dy*dy).mean())
    mirror=max(((y-y.mean())*(b-y.mean())).mean() for b in [y[::-1],y[:,::-1]])/max(1e-9,y.var())
    return [y.mean(),y.std(),np.ptp(a,2).mean(),np.hypot(rg.std(),by.std()),(rms>.05).mean(),
            rms.mean()**2/max(1e-10,(rms*rms).mean()),np.hypot(dx,dy).mean(),y.reshape(96,2,96,2).std((1,3)).mean(),
            coarse.std(),direction,mirror,(y>.95).mean(),(y<.05).mean()]
if __name__=='__main__':
    D.mkdir(exist_ok=True)
    files=[]
    x=np.vstack([np.load('online/fresh1500/prior.npz')['x'],np.load('online/corrective1250/full_features.npz')['x']])
    for s in 'fresh00 blind250 blind500 blind750 adaptive750 keeper750 blind1000 keeper1000 blind1250 keeper1250 corrective1250'.split():
        h=np.load('online/'+s+'/full_features.npz')
        assert np.array_equal(h['x'],x[len(files):len(files)+len(h['x'])])
        files.extend(('online-'+s+'/'+k,dig) for k,dig in zip(h['keys'],h['hashes']))
    assert len(files)==len(x)
    with ThreadPoolExecutor(5) as t:values=np.array(list(t.map(measure,files)))
    np.savez(D/'images.npz',files=[k for k,_ in files],values=values)
    print(values.shape)
