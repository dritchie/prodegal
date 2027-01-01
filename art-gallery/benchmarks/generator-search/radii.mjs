// One wedge supplies all the marks. Compare a common light after
// folding with a rotated, reflected light already painted on the wedge.
import {rng} from '../../dist/engine.js'
import {hexLch,oklchHex,samplePalette} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {keeperChips,combine} from './islets.mjs'
const reserved=['shapes','multiply','fold','mix/vector','add/vector']
const pool=keeperChips().filter(t=>t.nodes.every(n=>!reserved.includes(n.form)&&!n.form.includes('/joukowski/')))
const paint=seed=>{
 const p=samplePalette((seed^0xa95cd778)>>>0).palette,z=p.latents
 const large=z[5]>.77,h=z[0],arc=(.175+.275*z[7])*(z[6]>.5?-1:1)
 const sat=z[11]<.115?.085:.66+.62*z[2]
 const colors=[.104+z[3]*.052,.286,.508,.736,.907+z[4]*.046].map((l,i)=>
  oklchHex(large?1.041-l:l,[.046,.093,.139,.148,.052][i]*sat,h+arc*[-.11,0,.18,1,1.26][i]))
 return {...p,colors,lch:colors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0]),accent:colors[3],design:'radii'}
}
// Use a measured slice of the scalar, not the global distribution.
// Compare the radii of the two sets of marks where reflections meet.
export function wedge(t,count){
 const edge=[[],[]],values=[]
 for(let i=2;i<=25;i++){
  const row=[]
  for(let j=0;j<=10;j++){
   const angle=Math.PI/count*j/10
   const x=Math.floor(30+i*Math.cos(angle)),y=Math.floor(30+i*Math.sin(angle))
   const v=t.layout[y*60+x]
   row.push(v)
   values.push(v)
  }
  edge[0].push(row[0]);edge[1].push(row.at(-1))
 }
 values.sort((x,y)=>x-y)
 const lo=values[19],hi=values.at(-20),level=values[142],span=hi-lo
 if(span<.104)return
 const mass=edge.map(a=>a.reduce((s,x,i)=>s+(x>level?i+2:0),0)/Math.max(1,a.filter(x=>x>level).length))
 if(!mass[0]||!mass[1])return
 const gap=Math.abs(mass[0]-mass[1])/60
 return {lo,hi,level,gap,mass}
}
export function radii(seed,used,whole,role=null){
 const r=rng(seed),pick=a=>a[Math.floor(a.length*r())],p=paint(seed)
 const free=pool.filter(t=>!used.has(t.id))
 const order=4+Math.floor(8*r()),offset=.042+.045*r()
 for(let attempt=0;attempt<900;attempt++){
  let b=pick(free),a=pick(free)
  if(!a||!b||a.id===b.id||a.nodes.length+b.nodes.length<3)continue
  // In the role study both keeper fields must be readable as a
  // wedge. The same two chips are used on either side of the pair.
  if(role){
   const left=wedge(a,order),right=wedge(b,order)
   if(!left||!right||left.gap===right.gap)continue
   if(attempt<60&&Math.abs(left.gap-right.gap)<.044)continue
   if((left.gap>right.gap)===(role==='far'))[a,b]=[b,a]
  }
  const graph=combine(a,b)
  if(!graph)continue
  // Reserve both maps for the paired trial, including transform aliases.
  try{audit([...graph.nodes,{form:'post/transform/dihedral',inputs:{}},{form:'fold',inputs:{}}])}catch{continue}
  const arc=wedge(b,order)
  if(!arc||!role&&attempt<90&&arc.gap<offset)continue
  const {nodes,A,B}=graph
  const add=(form,inputs,params,port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const wide=arc.hi-arc.lo
  const body=add('linearRemap',{a:B},{inputMin:arc.lo-.12*wide,inputMax:arc.hi+.12*wide,outputMin:.045,outputMax:.971})
  const turns=.39+.99*r()
  const flow=add('directionField',{field:A},{turns,amount:.56+.4*r()},'velocity')
  const marks=add('traceFlow',{field:body,flow},{seed,strokeCount:2200+Math.floor(2600*r()),steps:42+Math.floor(64*r()),
    strokeOpacity:.32+.29*r(),strokeRadius:.72+.46*r(),speedScale:.42+.46*r()},'coverage')
  const grain=add('mix',{a:body,b:marks},{amount:.24+.33*r()})
  // Fade beyond the drawn region before either map can leave the frame.
  const radius=.318+.106*r()
  const paper=add('shapes',{},{shape:'circle',profile:'soft',seed,x:.5,y:.5,radius,strength:1,softness:(.495-radius)/7})
  const height=add('multiply',{a:grain,b:paper},{})
  const field=whole?height:add('fold',{a:height},{sectors:order})
  const color=add('relief',{field},{colors:p.colors,light:Math.PI*2*r(),lightElevation:.53+.54*r(),
    slopeStrength:.82+2.46*r(),ambient:.54+.15*r(),diffuse:.57+.19*r(),specular:.098+.16*r(),shininess:15+24*r()},'color')
  const base=add('art',{color},{seed},'art')
  if(whole)add('post/transform/dihedral',{base},{angle:Math.PI/order,count:order,variation:'none'},'art')
  audit(nodes)
  const g=compile(nodes)
  g.images[0].normalBoundary='frame'
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',seed,experiment:'radii',mode:whole?'paint':'field',order,arc,radius,
   material:'relief',colorDesign:p.design,parents:[a.id,b.id],signals:[a,b].map(({id,j})=>({id,j})),
   forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,s])=>nodes[parseInt(s)].form+'>'+k+'>'+n.form))}
  if(role)Object.assign(g.lineage,{role,guideArc:wedge(a,order)})
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  for(const id of g.lineage.parents)used.add(id)
  return g
 }
 throw Error('No distinct sources left '+seed)
}
export function roleSet(role){
 const used=new Set()
 return Array.from({length:64},(_,i)=>radii(1850000000+139*i,used,true,role))
}
export function radiiSet(whole){
 const used=new Set()
 return Array.from({length:64},(_,i)=>radii(1820000000+367*i,used,whole))
}
