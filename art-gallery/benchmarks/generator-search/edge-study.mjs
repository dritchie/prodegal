// A matched test of two ways to change line polarity. The difference
// operation is between unrelated signals with distinct producers.
import fs from 'node:fs'
import {hexLch} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'

export function edgeChange(g){
 const l=g.lineage
 if(l.experiment!=='counterchange'||l.forms.includes('difference'))throw Error('Incompatible print')
 const paint=g.images[0],f=paint.field
 if(f.op!=='mix'||f.amount!==.25||f.a.op!=='threshold'||f.b.source.op!=='hatching'||f.b.source.baseCoverage!==0)throw Error('Expected a two-field print')
 const forms=l.forms.map(n=>n==='mix'?'difference':n)
 audit(forms.map(form=>({form,inputs:{}})))
 // a=0,1 and b=.25,1 give .25,1,.75,0. Put the two dark
 // stops together so a soft boundary does not cross two extra highlights.
 const colors=[4,0,2,3,1].map(j=>paint.colors[j])
 paint.colors=colors
 g.colorPalette={...g.colorPalette,colors,lch:colors.map(hexLch)}
 f.op='difference'
 delete f.amount
 f.b.source.baseCoverage=.25
 l.forms=forms
 l.edges=l.edges.map(e=>e.split('>').map(x=>x==='mix'?'difference':x).join('>'))
 l.edge='difference'
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function matched(){
 const result=[]
 for(let v=1371;v<=1378;v++)for(let i=0;i<64;i++){
  const draw=v+'/'+String(i).padStart(2,'0')
  const g=JSON.parse(fs.readFileSync('../../dist/atelier/runs/'+draw+'.json'))
  if(g.lineage.experiment!=='counterchange'||g.lineage.forms.includes('difference'))continue
  g.lineage.matched=draw
  result.push(edgeChange(g))
  if(result.length===64)return result
 }
 throw Error('Insufficient compatible prints')
}
