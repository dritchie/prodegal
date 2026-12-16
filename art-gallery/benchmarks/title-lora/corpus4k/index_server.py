import http.server as h,os,pathlib,re
os.chdir(pathlib.Path(__file__).resolve().parents[3]/'dist')
class H(h.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path=='/features':
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers()
   self.wfile.write(b"""<pre id="statusText">Computing visual features</pre><script type=module>
import {features} from './title-retrieval/features.js'
const c=new OffscreenCanvas(64,64),ctx=c.getContext('2d',{willReadFrequently:true}),rows=[]
for(let seed=831001;seed<=834000;seed++){
 const b=await createImageBitmap(await(await fetch('./title-4k/images/'+seed+'.png')).blob())
 ctx.drawImage(b,0,0,64,64);b.close()
 rows.push(features(ctx.getImageData(0,0,64,64).data,64,64))
 if(seed%100===0)statusText.textContent=String(rows.length)
}
const r=await fetch('/fp16-5000',{method:'POST',body:JSON.stringify(rows)})
statusText.textContent=r.ok?'Saved':'Failed'
</script>
""");return
  if self.path=='/build':
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers()
   self.wfile.write(b"""<pre id=s>Starting</pre><script type=module>
import {unit} from './title-retrieval/features.js'
const api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js')
api.env.allowLocalModels=false
const {modelId,revision}=await(await fetch('/title-bank/bank-vectors.json')).json()
const processor=await api.AutoProcessor.from_pretrained(modelId,{revision})
for(const dtype of ['fp16','fp32']){
 s.textContent='Loading '+dtype
 const model=await api.SiglipVisionModel.from_pretrained(modelId,{revision,dtype,device:'webgpu'})
 for(let i=0;i<3001;i+=50){
 const vectors=[]
 for(let j=i;j<Math.min(i+50,3001);j++){
 const image=await api.RawImage.read(location.origin+(j?'/title-4k/images/'+(831000+j):'/title-bank/images/830001')+'.png')
 const input=await processor(image),output=await model(input),tensor=output.pooler_output
 const f=tensor.type==='float16'?tensor.to('float32'):tensor
 vectors.push(...unit(f.data))
 if(f!==tensor)f.dispose()
 for(const t of [...Object.values(input),...Object.values(output)])t.dispose?.()
 }
 const r=await fetch('/'+dtype+'-'+i,{method:'POST',body:new Float32Array(vectors)})
 if(!r.ok)throw Error('save')
 s.textContent=dtype+' '+(i+vectors.length/768)
 }
 await model.dispose()
}
s.textContent='Done'
</script>""");return
  super().do_GET()
 def do_POST(self):
  if not re.fullmatch('/fp(16|32)-[0-9]+',self.path) or self.headers.get('Origin')!='http://localhost:5196':return self.send_error(403)
  pathlib.Path('/private/tmp/bank4'+self.path[1:]).write_bytes(self.rfile.read(int(self.headers['Content-Length'])))
  self.send_response(204);self.end_headers()
h.ThreadingHTTPServer(('127.0.0.1',5196),H).serve_forever()
