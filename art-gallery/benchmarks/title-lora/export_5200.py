"""Build a gallery title model from a local adapter and official base safetensors.

Requires numpy and onnx. Run with the paths to the step-5200 adapter from
runs/corpus4k-long/checkpoint-005200/adapter_model.safetensors and the single
Qwen/Qwen3.5-0.8B weight shard (2fc06364715b967f1860aea9cf38778875588b17).
For step 3600 use runs/corpus4k-v1/checkpoint-003600/adapter_model.safetensors
and --step 3600. Pass --template dist/models/title-5200 to reuse frozen weights.
The adapter uses rank 16 and alpha 32. Only decoder projections are replaced.
"""
from pathlib import Path
import argparse, shutil, hashlib, urllib.request, json, numpy as np, onnx
parser=argparse.ArgumentParser()
parser.add_argument('lora',type=Path)
parser.add_argument('base',type=Path)
parser.add_argument('--step',choices=['3600','5200'],default='5200')
parser.add_argument('--template',type=Path)
args=parser.parse_args()
lora,base=args.lora,args.base
if args.step=='3600' and hashlib.sha256(lora.read_bytes()).hexdigest()!='68bd0b57562001517f51856620c6a2f1e0541334348a66cf704f4532e76f38ea':
 raise ValueError('Expected corpus4k-v1 checkpoint 3600')
dest=Path(__file__).resolve().parents[2]/f'dist/models/title-{args.step}'
if args.template:
 # All adapted projections are recomputed below from the original base shard.
 shutil.copytree(args.template,dest)
else:
 (dest/'onnx').mkdir(exist_ok=True,parents=True)
 url='https://huggingface.co/onnx-community/Qwen3.5-0.8B-ONNX-OPT/resolve/9a4c21d8f724176b0a7edaaed36303044451886e/'
 for file in ('config.json','generation_config.json','tokenizer.json','tokenizer_config.json','chat_template.jinja','processor_config.json','preprocessor_config.json'):
  urllib.request.urlretrieve(url+file,dest/file)
 for layer in ('embed_tokens','decoder_model_merged'):
  for suffix in ('.onnx','.onnx_data'):
   file='onnx/'+layer+'_q4'+suffix
   urllib.request.urlretrieve(url+file,dest/file)
def read(p):
 f=open(p,'rb')
 h=json.loads(f.read(int.from_bytes(f.read(8),'little')))
 off=f.tell()
 def get(k):
  e=h[k]
  return np.memmap(p,dtype={'BF16':'uint16','F32':'float32'}[e['dtype']],mode='r',offset=off+e['data_offsets'][0],shape=tuple(e['shape']))
 return get
l=read(lora)
b=read(base)
p=str(dest/'onnx/decoder_model_merged_q4.onnx')
m=onnx.load(p,load_external_data=False)
init={x.name:x for x in m.graph.initializer}
f=open(p+'_data','r+b')
def arr(k,typ):
 x=init[k]; meta={v.key:v.value for v in x.external_data}
 if not meta:return np.frombuffer(bytearray(x.raw_data),dtype=typ).reshape(tuple(x.dims))
 return np.memmap(f,dtype=typ,mode='r+',offset=int(meta['offset']),shape=tuple(x.dims))
def unpack(x):
 return np.stack([x&15,x>>4],axis=-1).reshape(x.shape[0],-1)
def pack(x):return x[...,::2]|(x[...,1::2]<<4)
count=0
for n in m.graph.node:
 if n.op_type!='MatMulNBits' or '/layers.' not in n.name:continue
 key='.'.join(n.name.split('/')[2:-1]).replace('.attn.','.self_attn.').replace('.gdn.','.linear_attn.')
 k='base_model.model.model.'+key+'.lora_'
 a=l(k+'A.weight');c=l(k+'B.weight')
 w=b('model.language_model.'+key+'.weight')
 w=(w.astype(np.uint32)<<16).view(np.float32) if w.dtype==np.uint16 else w.astype(np.float32)
 q,s,z=[arr(i,t) for i,t in zip(n.input[1:],['u1','f4','u1'])]
 v=(unpack(q).astype('f').reshape(*s.shape,32)-unpack(z)[:,:,None])*s[:,:,None]
 err=np.linalg.norm(v.reshape(w.shape)-w)/np.linalg.norm(w)
 assert err<.25,(key,err)
 u=(w+2*(c@a)).reshape(*s.shape,32)
 lo=np.minimum(0,u.min(-1));hi=np.maximum(0,u.max(-1))
 scale=np.maximum((hi-lo)/15,1e-10)
 zero=np.clip(np.rint(-lo/scale),0,15).astype('u1')
 quant=np.clip(np.rint(u/scale[:,:,None])+zero[:,:,None],0,15).astype('u1')
 q[:]=pack(quant);z[:]=pack(zero);s[:]=scale
 for name,val in zip(n.input[1:],[q,s,z]):
  if init[name].raw_data:init[name].raw_data=val.tobytes()
 count+=1
assert count==186
open(p,"wb").write(m.SerializeToString())
print(count)
