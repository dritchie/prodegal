// Audit every fourth pair at full resolution. Replay the exact final
// pixels, then neutralize one leaf at a time to test actual contribution.
import fs from 'node:fs'
import {evaluateGraph,neutralize,compose} from '../../dist/hybrid-renderer.js'
import {renderPrograms} from '../../dist/program-format.js'
import {png} from '../guided-review/png.mjs'
const n=900,dir='../../dist/atelier/runs/',out=dir+'nested/audit/'
fs.mkdirSync(out,{recursive:true})
const save=(file,data)=>{fs.writeFileSync(file+'.tmp',data);fs.renameSync(file+'.tmp',file)}
function draw(color){
 const pixels=new Uint8ClampedArray(4*n*n)
 for(let j=0;j<n*n;j++){
  for(let c=0;c<3;c++)pixels[j*4+c]=255*color[j*3+c]
  pixels[j*4+3]=255
 }
 return png(n,n,pixels)
}
function rms(a,b){
 let sq=0
 for(let i=0;i<a.length;i++)sq+=(a[i]-b[i])**2
 return Math.sqrt(sq/a.length)
}
const all=[]
for(let i=0;i<64;i+=4){
 if(fs.existsSync(dir+'STOP'))process.exit(2)
 const key=String(i).padStart(2,'0'),path=out+key
 if(fs.existsSync(path+'.json')){all.push(JSON.parse(fs.readFileSync(path+'.json')));continue}
 const g=JSON.parse(fs.readFileSync(dir+'nestForm/'+key+'.json'))
 const {nodes,root}=renderPrograms(g).graph
 const light=nodes[root],join=nodes[light.a]
 const read=k=>evaluateGraph({...g,graph:{...g.graph,root:k}},n,undefined,{nativeResolution:true})
 const sources=[join.a,join.b,light.b].map(read)
 for(const j of [0,1,2])save(path+'-'+j+'.png',draw(sources[j].color))
 const record={key,channel:light.materialChannel}
 for(const name of ['nestForm','nestInk']){
  const lit={...light,reverse:name==='nestInk'}
  function test([a,b,c]){return compose(lit,compose(join,a,b),c).color}
  const reference=test(sources)
  const file=dir+name+'/'+key+'.png'
  if(!fs.existsSync(file)){
   save(path+'-'+name+'.png',draw(reference))
  }else if(!fs.readFileSync(file).equals(draw(reference)))throw Error('Native mismatch '+file)
  record[name]=sources.map((s,j)=>rms(reference,test(sources.map((a,k)=>j===k?neutralize(a):a))))
 }
 save(path+'.json',JSON.stringify(record))
 console.log(key,record.nestForm.map(x=>x.toFixed(3)),record.nestInk.map(x=>x.toFixed(3)))
 all.push(record)
}
if(all.length!==16)throw Error('Missed a quartet')
for(const {key} of all)for(const name of ['nestForm','nestInk']){
 const test=out+key+'-'+name+'.png'
 if(!fs.existsSync(test))continue
 const dest=dir+name+'/'+key+'.png'
 const until=Date.now()+300000
 while(!fs.existsSync(dest)&&Date.now()<until){
  if(fs.existsSync(dir+'STOP'))process.exit(2)
  await new Promise(resolve=>setTimeout(resolve,1000))
 }
 if(!fs.readFileSync(test).equals(fs.readFileSync(dest)))throw Error('Replay mismatch '+test)
}
save(out+'index.json',JSON.stringify(all))
