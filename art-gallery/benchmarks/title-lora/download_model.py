"""Download the pinned, unquantized checkpoint for local LoRA training."""
from pathlib import Path
import json
import urllib.request
ROOT=Path('/private/tmp/prodegal-title-lora-model')
REPO='Qwen/Qwen3.5-0.8B'
REVISION='2fc06364715b967f1860aea9cf38778875588b17'
FILES=['config.json','tokenizer.json','tokenizer_config.json','vocab.json','merges.txt','model.safetensors.index.json','model.safetensors-00001-of-00001.safetensors']
ROOT.mkdir(parents=True,exist_ok=True)
for name in FILES:
    target=ROOT/name
    if not target.exists():
        temporary=target.with_suffix(target.suffix+'.partial')
        urllib.request.urlretrieve(f'https://huggingface.co/{REPO}/resolve/{REVISION}/{name}',temporary)
        temporary.replace(target)
    print(name,target.stat().st_size,flush=True)
(ROOT/'provenance.json').write_text(json.dumps({'repo':REPO,'revision':REVISION},indent=2))
