// The contour node traces its input on a 128-square grid, even for
// 900px output. Use that exact domain to detect unreachable levels.
import fs from 'node:fs'
import {context,contourCurves,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
function lookup(node){
 if(!node||typeof node!=='object')return
 if(node.op==='isocontour')return node
 // No intervention in channel readers or coverage-only trace inputs.
 if(node.op==='artworkChannel'||node.op==='patternChannel'&&node.source.op==='traceFlow'&&node.channel==='coverage')return
 for(const child of Object.values(node)){
  const iso=lookup(child)
  if(iso)return iso
 }
}
function target(g){
 if(g.lineage?.kind!=='keeper-forest'||g.version!==2||g.lineage.experiment||!g.lineage.forms.includes('isocontour'))return
 return lookup(g.images)
}
export function fitLevel(g){
 const iso=target(g)
 if(!iso)return g
 const decoded=lookup(renderPrograms(g).images)
 if(!decoded)return g
 const ctx={...context(900),nativeResolution:true}
 if(contourCurves(decoded,ctx).length)return g
 const values=field(decoded.a,{...ctx,n:128,cache:new Map()}).slice().sort()
 const lo=values[0],hi=values.at(-1)
 if(!(hi>lo))return g
 const q=values[Math.floor(values.length*(.2+.6*Math.max(0,Math.min(1,decoded.isoLevel))))]
 const newLevel=q>lo&&q<hi?q:lo+(hi-lo)/2
 if(!contourCurves({...decoded,isoLevel:newLevel},ctx).length)return g
 g.lineage.levelFit={from:iso.isoLevel,lo,hi,to:newLevel}
 iso.isoLevel=newLevel
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function levelStudy(){
 const root='../../dist/atelier/runs/',list=[]
 const runs=[0,1,2].map(i=>'best-1419-'+i).concat([0,1,2,8,10,11,12].map(i=>'best-1410-'+i),Array.from({length:68},(_,i)=>1418-i))
 for(const run of runs)for(let i=0;i<64;i++){
  const id=run+'/'+String(i).padStart(2,'0')
  const g=JSON.parse(fs.readFileSync(root+id+'.json'))
  if(!target(g))continue
  list.push({id,g})
  if(list.length===64)return list
 }
 throw Error('Insufficient contour inputs')
}
