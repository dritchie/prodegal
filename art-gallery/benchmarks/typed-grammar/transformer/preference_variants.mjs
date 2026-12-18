// Rebuild local comparison candidates with Node, using a single parameter per family.
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {renderPixels} from '../../../dist/engine.js'
import {renderHybrid} from '../../../dist/hybrid-renderer.js'
import {validateProgram} from '../../../dist/hybrid-genome.js'
import {renameOperations} from '../../../dist/operation-names.js'
import {guidedBatch,seededRandom} from '../../../dist/gallery-generator.js'
process.chdir(fileURLToPath(new URL('../../../dist/',import.meta.url)))
const read=f=>JSON.parse(fs.readFileSync(f))
const out='graph-training/rloo/studies/'
fs.mkdirSync(out,{recursive:true})
const rng=seededRandom(769)
function shuffle(a){
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1))
  ;[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
const sources={}
for(const {step,rows} of read('graph-training/rloo/follow.json').galleries){
 if(step>2900)continue
 const name=step===0?'epoch10':step<=500?'early':step<=1900?'middle':'late'
 rows.forEach((row,i)=>{
  if(row.stage==='rendered'&&row.nodes<=85)(sources[name]??=[]).push('graph-training/rloo/programs/'+step+'-'+i+'.json')
 })
}
sources.grammar=Array.from({length:300},(_,i)=>'type-only/'+(i+1)+'.json').filter(fs.existsSync)
sources.gallery=Array.from({length:60},(_,i)=>i+71300)
sources.archive=[8,999,1174].flatMap(i=>{
 const dir='generator-search/iterations/'+i+'/programs/'
 return fs.existsSync(dir)?fs.readdirSync(dir).filter(n=>n.endsWith('.json')).map(n=>dir+n):[]
})
sources.legacy=read('aesthetic-review/manifest.json').rows.map(r=>'aesthetic-review/'+r.program)
const unit=new Set('opacity amount light persistence detail threshold metallic specular roughness softness intensity saturation ambient coverage lineWidth'.split(' '))
const scale=new Set('frequency scale viewScale lineFrequency slopeStrength heightScale width strokeWidth radius coordinateScale strokeScale spacing warpScale contrast period thickness frequencyX frequencyY'.split(' '))
const angle=new Set(['angle','rotation','orientation','hatchSlope','phase'])
function controls(o,path=[],a=[]){
 if(!o||typeof o!=='object')return a
 for(const [key,value] of Object.entries(o)){
  if(['lineage','generationTrace','audit','titles','descriptors','controlsMetadata'].includes(key))continue
  const p=[...path,key]
  if(typeof value==='object')controls(value,p,a)
  if(typeof value!=='number'||Number.isInteger(value)&&value!==1&&value!==0)continue
  if(unit.has(key)&&value>=0&&value<=1)a.push({p,value,kind:'unit'})
  else if(angle.has(key))a.push({p,value,kind:'angle'})
  else if(scale.has(key)&&value>0)a.push({p,value,kind:'scale'})
 }
 return a
}
function render(g){
 validateProgram(g)
 return (g.version===3?renderHybrid:renderPixels)(g,192)
}
function distance(a,b){
 let sum=0
 for(let j=0;j<a.length;j+=4)for(let c=0;c<3;c++)sum+=Math.abs(a[j+c]-b[j+c])
 return sum/(a.length*.75)
}
function generate(id,source){
 const raw=typeof source==='number'?guidedBatch(undefined,seededRandom(source),1)[0]:read(source)
 const g=renameOperations(raw.genome??raw)
 delete g.generationTrace
 const base=render(g)
 const options=shuffle(controls(g))
 for(const {p,value,kind} of options.slice(0,5)){
  const sign=value>.5?-1:1
  const step=0.13+rng()*.075
  const changes=kind==='unit'?[sign*3,sign,-sign,sign*2].map(k=>value+k*step).filter(x=>x>=0&&x<=1):
   kind==='angle'?[1,-.65,.42,-1.1].map(k=>value+k*(.4+rng()*.3)):
   [1.45,.67,1.19,.84].map(k=>value*(k+rng()*.05))
  const images=[base],values=[value]
  for(const v of changes){
   const copy=structuredClone(g)
   p.slice(0,-1).reduce((a,k)=>a[k],copy)[p.at(-1)]=v
   const img=render(copy)
   const d=Math.min(...images.map(x=>distance(x,img)))
   if(images.length===1&&d<4)break
   if(d<2.4||distance(base,img)>68)continue
   images.push(img);values.push(v)
   if(images.length===4)break
  }
  if(images.length!==4)continue
  images.forEach((img,i)=>{
   const tmp=out+id+'.ppm'
   fs.writeFileSync(tmp,Buffer.concat([Buffer.from('P6\n192 192\n255\n'),Buffer.from(img.filter((_,j)=>j%4!==3))]))
   try{execFileSync('cwebp',['-quiet','-lossless',tmp,'-o',out+id+'-'+i+'.webp'])}
   finally{fs.unlinkSync(tmp)}
  })
  fs.writeFileSync(out+id+'.json',JSON.stringify({source,g,path:p,values}))
  return true
 }
}
const name=process.argv[2]
let done=0
for(const [j,src] of shuffle(sources[name]).entries()){
 const id=name+j
 try{
  if(generate(id,src))done++
  if(done===15)break
 }catch(e){console.warn(id,e.message.slice(0,90))}
}
console.log(name,done)
