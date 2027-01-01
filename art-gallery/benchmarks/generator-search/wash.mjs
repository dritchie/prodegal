// Isolate a single change in pigment application on free forest drawings.
// With a rising ramp the stroke both lightens the pigment and deepens the
// absorption. Try letting the two effects reinforce one another.
function eligible(g){
 if(g.version!==2||g.lineage?.kind!=='keeper-forest'||g.lineage.experiment||g.images.length!==1)return false
 const m=g.images[0]
 if(m.kind!=='paint'||m.treatment!=='glaze'||m.colors?.length!==5)return false
 let f=m.field
 while(f.op==='normalize')f=f.a
 if(f.op!=='patternChannel'||f.source.op!=='traceFlow')return false
 const y=m.colors.map(c=>.2126*parseInt(c.slice(1,3),16)+.7152*parseInt(c.slice(3,5),16)+.0722*parseInt(c.slice(5),16))
 return y.every((v,i)=>!i||v>y[i-1])
}
export function descendingWash(g){
 if(!eligible(g))return g
 const m=g.images[0]
 // Keep the sampled palette intact. Only this layer uses it in reverse.
 m.colors=m.colors.slice().reverse()
 g.lineage.descendingWash=true
 return g
}
// Alternative on the same seeds. Preserve the dark ground and the exact
// color direction. Let the amount of pigment change only slightly.
export function evenWash(g){
 if(!eligible(g))return g
 g.images[0].baseAbsorption=1.32
 g.images[0].concentrationScale=.12
 g.lineage.evenWash=true
 return g
}
