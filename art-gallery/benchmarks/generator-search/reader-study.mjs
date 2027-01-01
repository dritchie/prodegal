import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {auditGallery} from './flock-audit.mjs'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {readerLight} from './reader-light.mjs'
const root='../../dist/atelier/runs/'
const read=k=>JSON.parse(fs.readFileSync(root+k+'.json'))
const original=read('best-1690-0/22')
export const historical=read('readerLight-survey').result.filter(x=>x.alpha<.30&&x.quantiles&&
 (x.path==='/0/glaze'||x.path.startsWith('/0/glaze/'))&&+x.k.split('/')[0]>=1410).map(t=>t.k)
if(historical.length!==12)throw Error('Changed archive selection')
const chips=read('references/signals').filter(x=>x.nodes.length<=3&&x.sd>.11&&x.broad>.28&&x.nodes.every(n=>!n.form.includes('deform')&&n.form!=='linearRemap'))
export function readerSet(adjust){
 const used=new Set(original.lineage.parents)
 return Array.from({length:64},(_,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const g=i>=52?read(historical[i-52]):structuredClone(original)
  if(i>0&&i<52){
   const t=g.lineage,seed=1666000000+131*i,r=rng(seed),list=chips.filter(s=>!used.has(s.id))
   const s=list[Math.floor(list.length*r())]
   used.add(s.id)
   delete t.gallery;delete t.hueSplits;delete t.colorDesign
   t.seed=g.seed=seed
   t.parents=[s.id,original.lineage.parents[1]]
   t.signals=[{id:s.id,j:s.j}]
   const w=g.images[0].field,a=w.a.artwork.images[0]
   const graph=[...s.nodes,{form:'applyPalette',inputs:{field:s.port},params:{palette:1}},
    {form:'art',params:{seed},inputs:{color:s.nodes.length+'.color'}}]
   a.field=compile(graph).images[0].field
   t.forms.splice(0,1,...s.nodes.map(n=>n.form))
   t.edges.splice(0,1,...s.nodes.flatMap(n=>Object.entries(n.inputs).map(([k,ref])=>s.nodes[parseInt(ref)].form+'>'+k+'>'+n.form)),s.nodes[parseInt(s.port)].form+'>field>applyPalette')
   g.colorPalette=samplePalette((seed^0x53a9c271)>>>0).palette
   g.images[0].colors=g.colorPalette.colors.slice()
   a.colors=g.colorPalette.colors.slice()
   w.amount=.16+.65*r()
   w.cx=r()*.58-.29;w.cy=r()*.58-.29
   w.reverse=r()>.5
   a.alpha=i<32?.051+.061*r():.28+.67*r()
  }
  auditGallery(g);validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  return adjust?readerLight(g):g
 })
}
