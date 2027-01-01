// Trace native scalar inputs of saved paint nodes without changing the draw.
import fs from 'node:fs'
import {renderPrograms} from '../../dist/program-format.js'
import {field,context} from '../../dist/fields.js'

for(const draw of process.argv.slice(2)){
 const graph=JSON.parse(fs.readFileSync('../../dist/atelier/runs/'+draw+'.json'))
 const ctx={...context(900),nativeResolution:true}
 const seen=new Set()
 function visit(node){
  if(!node||typeof node!=='object'||seen.has(node))return
  seen.add(node)
  if(Array.isArray(node.images))for(const layer of node.images)visit(layer.field)
  if(node.graph)for(const child of Object.values(node.graph.nodes))visit(child.genome)
  for(const k of ['artwork','field','a','b','seedField','feedField'])visit(node[k])
  if(node.op==='patternChannel')visit(node.source.field)
  if(!node.op)return
  const samples=field(node,ctx)
  let min=Infinity,max=-Infinity,mean=0,m2=0,n=0
  for(const x of samples){
   min=Math.min(min,x);max=Math.max(max,x)
   const delta=x-mean
   mean+=delta/++n
   m2+=delta*(x-mean)
  }
  const tag=[node.op,node.channel,node.source?.op].filter(Boolean).join('/')
  console.log(draw,tag,...[min,max,mean,Math.sqrt(m2/n)].map(x=>+x.toPrecision(4)))
 }
 visit(renderPrograms(graph))
}
