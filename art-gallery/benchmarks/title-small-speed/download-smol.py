"""Download the pinned alternative q4 export; weights stay outside Git."""
from pathlib import Path
import json
import urllib.request

report = Path(__file__).resolve().parents[2] / 'dist/title-small-speed'
model = json.loads((report / 'models.json').read_text())['smollm2-360-q4']
root = Path('/private/tmp/prodegal-smollm2-360-q4')
(root / 'onnx').mkdir(parents=True, exist_ok=True)
for name in ['config.json', 'generation_config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_q4.onnx']:
    target = root / name
    temporary = target.with_suffix(target.suffix + '.partial')
    urllib.request.urlretrieve(f"https://huggingface.co/{model['id']}/resolve/{model['revision']}/{name}", temporary)
    temporary.replace(target)
    print(name, target.stat().st_size, flush=True)
link = report / model['localId']
if not link.exists():
    link.symlink_to(root, target_is_directory=True)
