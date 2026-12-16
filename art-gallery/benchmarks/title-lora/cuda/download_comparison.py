"""Download pinned official comparison weights into the remote project via curl."""
import concurrent.futures
import json
import subprocess
from pathlib import Path
root=Path.home()/'prodegal/models'
for size in ('2B','4B'):
    repo='Qwen/Qwen3.5-'+size
    target=root/('Qwen3.5-'+size)
    target.mkdir(exist_ok=True)
    provenance=target/'provenance.json'
    metadata=json.loads(subprocess.check_output(['curl','-fsSL','--connect-timeout','15','--max-time','60','https://huggingface.co/api/models/'+repo]))
    revision=json.loads(provenance.read_text())['revision'] if provenance.exists() else metadata['sha']
    files=[f['rfilename'] for f in metadata['siblings'] if f['rfilename'] in ('config.json','generation_config.json','tokenizer.json','tokenizer_config.json','vocab.json','merges.txt') or f['rfilename'].endswith(('.safetensors','.safetensors.index.json'))]
    provenance.write_text(json.dumps({'repo':repo,'revision':revision,'files':files},indent=2)+'\n')
    print('Downloading',repo,revision,flush=True)
    def download(name):
        path=target/name
        if path.exists():return
        temporary=path.with_name(path.name+'.partial')
        subprocess.run(['curl','-fL','--retry','3','--connect-timeout','15','--speed-limit','1024','--speed-time','90','-o',str(temporary),'https://huggingface.co/'+repo+'/resolve/'+revision+'/'+name],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        temporary.replace(path)
        print('Ready',size,name,path.stat().st_size,flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(download,files))
    print('Ready',repo,flush=True)
