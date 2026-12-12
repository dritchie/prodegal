// Convert archived controls for matched comparisons only. New grammar runs
// construct one hatch directly and are validated without this conversion.
import {hatchSlope} from '../../dist/guided-blends.js';
export function convertArchivedBlends(genome){
 let changed=false;
 function visit(n){
  if(!n||typeof n!=='object')return n;
  if(n.op==='mix'&&n.amount===.68&&n.a?.op==='warp'&&n.b?.op==='warp'&&
     n.b.a?.a?.op==='distanceTransform'&&JSON.stringify(n.a)===JSON.stringify(n.b.a.a.a)){
   changed=true;
   return n.b;
  }
  if(n.op==='mix'&&n.a?.source?.op==='hatching'&&n.b?.source?.op==='hatching'){
   const {hatchSlope:slope,...a}=n.a.source;
   const {hatchSlope:other,...b}=n.b.source;
   if(slope===-other&&JSON.stringify(a)===JSON.stringify(b)){
    changed=true;
    return slope*hatchSlope(a.seed)>0?n.a:n.b;
   }
  }
  for(const k of Object.keys(n))if(k!=='generationTrace'&&n[k]&&typeof n[k]==='object')n[k]=visit(n[k]);
  return n;
 }
 visit(genome);
 return changed;
}
