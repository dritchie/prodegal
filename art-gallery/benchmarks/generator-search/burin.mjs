// A second use for a keeper's growth history. Strokes collect the age
// at their start. Only those that begin on a fold can deposit ink.
// Coverage from the very same brush determines the new ink's tone.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
const root='../../dist/atelier/runs/'
const bank=JSON.parse(fs.readFileSync(root+'references/forest.json'))
const pens=[]
for(const [id,row] of bank.entries())for(const [j,n] of row.entries())if(n.form==='traceFlow')pens.push({id,j})

export function etchFold(g,used){
 const t=g.lineage,base=g.images[0]
 if(t.experiment!=='currents'||t.mode!=='finer'||g.images.length!==1)throw Error('Expected a single fold')
 const spine=base.field.b
 if(spine.op!=='growth'||spine.channel!=='age')throw Error('Missing age')
 const r=rng(t.seed^0x3720c41)
 const available=pens.filter(s=>!used.has(s.id)&&!t.parents.includes(s.id))
 const d=available[Math.floor(available.length*r())]
 if(!d)throw Error('No free pen')
 const op=t.forms.includes('gradient')?'curl':'gradient'
 const treatment=base.treatment==='relief'?'applyPalette':'relief'
 const forms=[...t.forms.slice(0,-1),op,'traceFlow',treatment,'composite','art']
 audit(forms.map(form=>({form,inputs:{}})))
 const flow={op,field:spine,amount:1,flowBoundary:'frame'}
 const mark={op:'traceFlow',...bank[d.id][d.j].params,field:spine,flow,seed:t.seed+51,
  strokeCount:4600+Math.floor(r()*5200),steps:9+Math.floor(22*r()),speedScale:.32+.36*r(),strokeOpacity:.3+.32*r(),strokeRadius:.46+.39*r()}
 const read=channel=>({op:'patternChannel',source:mark,channel})
 const colors=base.colors.slice().reverse()
 const foreground={kind:'paint',treatment,field:read('coverage'),palette:7,colors,
  ...treatment==='relief'?{normalBoundary:'frame',light:r(),slopeStrength:.85,lightElevation:1.03,ambient:.65,diffuse:.54,specular:.04,shininess:16}:{alpha:1}}
 const layer={kind:'composite',background:0,foreground:1,mask:read('value'),blend:'normal',opacity:.68+.26*r()}
 const edges=[...t.edges.slice(0,-1),'growth>field>'+op,'growth>field>traceFlow',op+'>flow>traceFlow','traceFlow>field>'+treatment,
  base.treatment+'>background>composite',treatment+'>foreground>composite','traceFlow>mask>composite','composite>color>art']
 const out={...g,images:[base,foreground,layer],lineage:{...t,experiment:'burin',mode:op,forms,edges,parents:[...t.parents,d.id],signals:[...t.signals,d]}}
 validateProgram(out);validateProgram(renderPrograms(out));assertDistinctBlends(out)
 used.add(d.id)
 return out
}

export function burinSet(){
 const controls=Array.from({length:64},(_,i)=>JSON.parse(fs.readFileSync(root+'sedgeOld/'+String(i).padStart(2,'0')+'.json')))
 const used=new Set(controls.flatMap(g=>g.lineage.parents))
 return controls.map(g=>etchFold(g,used))
}
