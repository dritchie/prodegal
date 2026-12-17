"""Random access for the graph-tokens-v1 shards. No Torch dependency."""
from pathlib import Path
import bisect, hashlib, json, os
import numpy as np

class GraphTokens:
    def __init__(self, root, split='train'):
        self.root=Path(root)
        if split not in ('train','validation','test'):
            raise ValueError(split)
        report=json.loads((self.root/'manifest.json').read_text())
        assert report['format']=='graph-tokens-v1'
        assert hashlib.sha256((self.root/'vocab.json').read_bytes()).hexdigest()==report['vocabulary']
        self.files=[f for f in report['files'] if f['split']==split]
        self.ends=[]
        n=0
        for f in self.files:
            n+=f['rows']
            self.ends.append(n)
        self._open={}
        self._pid=os.getpid()
    def __len__(self):
        return self.ends[-1]
    def __getstate__(self):
        return dict(self.__dict__,_open={})
    def __getitem__(self, i):
        if not 0<=i<len(self):raise IndexError(i)
        if self._pid!=os.getpid():
            self._open={}
            self._pid=os.getpid()
        k=bisect.bisect_right(self.ends,i)
        if k not in self._open:
            if len(self._open)>=32:
                self._open.pop(next(iter(self._open)))
            path=self.root/self.files[k]['stem']
            self._open[k]=(np.memmap(path.with_suffix('.idx'),dtype='<u4',mode='r').reshape(-1,3),
                           np.memmap(path.with_suffix('.bin'),dtype='<u2',mode='r'))
        index,data=self._open[k]
        ident,start,size=map(int,index[i-(self.ends[k-1] if k else 0)])
        return ident,data[start:start+size].astype(np.int64)

if __name__=='__main__':
    import sys
    for split in ('train','validation','test'):
        ds=GraphTokens(sys.argv[1],split)
        for n in [0,ds.ends[0]-1,ds.ends[0],len(ds)//2,len(ds)-1]:
            ident,ids=ds[n]
            assert ids[0]==1 and ids[-1]==2 and ids.min()>0 and ids.max()<2048
        print(split,len(ds),'examples. Last record',ident,len(ids))
