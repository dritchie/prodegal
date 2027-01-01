import {pad,get} from './pair-grid.js'
const el=id=>document.getElementById(id)
const which=el('which'),depth=el('depth')
for(let i=0;i<64;i++)which.add(new Option(pad(i),i))
which.value='10'
let serial=0
async function draw(){
 const n=++serial
 const graph=await get('orbitJoin/'+pad(which.value))
 if(n!==serial)return
 const maps=graph.images[0].field.b.transforms
 function move({x,y,scale,angle},[u,v]){
  const c=scale*Math.cos(angle),s=scale*Math.sin(angle)
  return [x+c*u-s*v,y+s*u+c*v]
 }
 // The fixed points of the first and last functions are the two ends.
 function end(m){
  let p=[0,0]
  for(let i=0;i<95;i++)p=move(m,p)
  return p
 }
 let segments=[[end(maps[0]),end(maps.at(-1))]]
 const path=()=>segments.map(([[x,y],[u,v]])=>'M'+(x*100).toFixed(3)+' '+(y*100).toFixed(3)+'L'+(u*100).toFixed(3)+' '+(v*100).toFixed(3)).join('')
 const d=Number(depth.value)
 el('depthValue').textContent=d
 for(let i=1;i<=d;i++){
  segments=maps.flatMap(m=>segments.map(segment=>segment.map(p=>move(m,p))))
  if(i===1)el('structure').setAttribute('d',path())
 }
 const p=el('recursive')
 p.setAttribute('d',path())
 p.setAttribute('stroke-width',Math.max(.18,1.4/d))
 el('segments').textContent=maps.length+' sections at depth 1, '+segments.length.toLocaleString()+' at depth '+d+'.'
}
which.onchange=depth.oninput=draw
draw()
