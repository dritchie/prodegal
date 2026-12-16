import subprocess,sys
from pathlib import Path
n=int(sys.argv[1])
base=Path(__file__).resolve().parents[3]
imgs=[base/'dist/title-4k/images'/f'{830000+i}.png' for i in range(n,n+25)]
assert all(p.exists() for p in imgs)
subprocess.run(['montage',*imgs,'-tile','5x5','-geometry','130x130+2+2',f'/private/tmp/art{n}.jpg'],check=True)
