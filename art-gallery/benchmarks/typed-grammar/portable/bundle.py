"""Prepare a clean GPU handoff from authored sources only. Excludes labels and model data."""
import hashlib,tarfile,json
from pathlib import Path
here=Path(__file__).resolve().parent
gallery=here.parents[2]
def bundle():
    files=[gallery/'package.json']
    for folder in (here,here.parent/'renderer',here.parent/'language',here.parent/'transformer'):
        files.extend(p for p in folder.iterdir() if p.suffix in {'.py','.mjs','.cuh','.cu','.cpp','.h','.sh','.md'})
    dist=gallery/'dist'
    files.extend(dist.glob('*.js'))
    for child in ('graph-editor','gallery'):
        files.extend(p for p in (dist/child).rglob('*') if p.suffix in ('.js','.mjs'))
    folder=here/'runtime/metadata'
    folder.mkdir(parents=True,exist_ok=True)
    path=folder/'gpu-source.tar.gz'
    tmp=path.with_suffix('.tmp')
    with tarfile.open(tmp,'w:gz') as tar:
        for f in sorted(files):
            if f.is_symlink():raise ValueError(f)
            tar.add(f,arcname=f.relative_to(gallery),recursive=False)
    tmp.replace(path)
    print(hashlib.sha256(path.read_bytes()).hexdigest(),path)
if __name__=='__main__':bundle()
