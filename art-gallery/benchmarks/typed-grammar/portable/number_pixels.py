"""Render in a disposable CUDA context."""
import sys,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'renderer'))
from renderer import Renderer
if __name__=='__main__':
    with Renderer('cuda',microbatch=8 if len(sys.argv)>1 else 32,cpu_workers=4,resolution=int(sys.argv[1]) if len(sys.argv)>1 else 192) as r:
        pixels,_=r.render(json.load(sys.stdin))
        sys.stdout.buffer.write(pixels.permute(0,2,3,1).contiguous().cpu().numpy().tobytes())
