// One field has two scales. A local fold defines the motif. A larger
// pressure field sets how far its bands reach and which lobes remain.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {pigments} from './cambium.mjs'

const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={waves:[],gyroid:[],fbm:[],shapes:[],contourBands:[],relief:[]}
for(const [id,nodes] of bank.entries())for(const [j,n] of nodes.entries()){
 if(!Object.hasOwn(pool,n.form))continue
 if(['waves','gyroid','fbm'].includes(n.form)&&Object.keys(n.inputs).length)continue
 pool[n.form].push({id,j})
}
export function bed(seed,seen,vary){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const nodes=[],signals=[],parents=[]
 function borrow(key){
  const s=pick(pool[key].filter(t=>!seen.has(t.id)&&!parents.includes(t.id)))
  if(!s)throw Error('No remaining '+key+' donor')
  signals.push(s);parents.push(s.id)
  return {...bank[s.id][s.j].params}
 }
 function add(form,inputs={},params={},out='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+out
 }
 const p={...pigments(seed),design:'bed'}
 const type=pick(['fbm','gyroid','waves'])
 const weather=add(type,{},{...borrow(type),frequency:.61+1.61*r(),...(type==='fbm'?{octaves:2}:{} )})
 const wash=add('normalize',{a:weather})
 const power=add('linearRemap',{a:wash},{inputMin:0,inputMax:1,outputMin:vary?.035:.685,outputMax:vary?1.23:.685})
 const count=2+Math.floor(6*r()),pitch=.092+r()*.225,offset=(r()-.38)*2.16/count
 const sigma=.033+.041*r(),radius=Math.min(.194,.464-pitch-1.48*sigma)
 const petal=add('shapes',{},{...borrow('shapes'),seed,shape:r()<.18?'spots':'circle',profile:'soft',
  x:.5+pitch*Math.cos(offset),y:.5+pitch*Math.sin(offset),radius,softness:sigma,invert:false,strength:1})
 const fold=add('symmetry/dihedral/scalar',{a:petal},{count,angle:r()*Math.PI})
 const grid=pick(['brick','brick','tile','glide']),cols=2+Math.floor(r()*5)
 const rows=Math.max(2,Math.round(cols*(.68+r()*.87)))
 const lattice=add('transform/'+grid+'/scalar',{a:fold},{count:cols,rows,angle:(r()-.5)*Math.PI})
 const height=add('multiply',{a:lattice,b:power})
 const cutoff=.178+r()*.15
 const mask=add('threshold',{a:height},{amount:cutoff,sharpness:32+44*r()})
 const stripe=add('contourBands',{field:height},{...borrow('contourBands'),lineFrequency:3.52+4.26*r(),
  lineWidth:.194+.392*r(),lineSharpness:4.5+4.3*r()},'coverage')
 const body=add('mix',{a:height,b:stripe},{amount:.185+.34*r()})
 const background=add('applyPalette',{field:wash},{colors:p.colors},'color')
 const foreground=add('relief',{field:body},{...borrow('relief'),colors:p.inkColors,ambient:.5+.11*r(),
  diffuse:.52+.16*r(),specular:.049+.11*r(),slopeStrength:1.45+2.16*r(),lightElevation:.74+.49*r()},'color')
 const out=add('composite',{background,foreground,mask},{opacity:.97,blend:'normal'},'color')
 add('art',{color:out},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[1].normalBoundary='frame'
 assertDistinctBlends(g)
 validateProgram(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'bed',mode:vary?'variable':'even',seed,parents,signals,type,cols,rows,grid,count,
  material:'relief',colorDesign:p.design,forms:nodes.map(t=>t.form),
  edges:nodes.flatMap(t=>Object.entries(t.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+t.form))}
 for(const id of parents)seen.add(id)
 return g
}
export function bedSet(vary){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>bed(1216710000+8*i,seen,vary))
}
