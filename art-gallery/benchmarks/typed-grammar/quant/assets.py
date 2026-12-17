"""Download just the first score checkpoint and check the previous gallery digest."""
from pathlib import Path
import hashlib, struct, zlib, subprocess
root=Path('models/quant-artclip')
root.mkdir(exist_ok=True)
out=root/'artclip-score.pth'
sha='840f22f158633891ac53a7a5900dd00616aae06ce59cf02b7464115ae89e4fff'
if not out.exists():
    url='https://drive.usercontent.google.com/download?id=17DFyXCY2rzIlonKwzGIbvJDoCRJEEWM_&export=download&confirm=t'
    proc=subprocess.Popen(['curl','-fsSL','--retry','2','--max-time','600',url],stdout=subprocess.PIPE)
    f=proc.stdout
    try:
        for _ in range(3):
            magic,_,flags,method,_,_,crc,size,original,ns,es=struct.unpack('<4s5H3I2H',f.read(30))
            assert magic==b'PK\x03\x04' and not flags
            name=f.read(ns).decode()
            f.read(es)
            print(name,size,original,flush=True)
            if not size: continue
            assert 'ArtCLIP_reg_weight' in name and method==8 and size<800_000_000
            stage=root/'partial'
            decoder=zlib.decompressobj(-15)
            with stage.open('wb') as h:
                while size:
                    buf=f.read(min(1048576,size))
                    if not buf: raise EOFError()
                    size-=len(buf)
                    h.write(decoder.decompress(buf))
                h.write(decoder.flush())
            assert stage.stat().st_size==original and hashlib.sha256(stage.read_bytes()).hexdigest()==sha
            stage.rename(out)
            break
    finally:
        proc.terminate()
        proc.wait()
assert hashlib.sha256(out.read_bytes()).hexdigest()==sha
print('Verified')
