// Keep the outliers. A keeper contour's counts, arc lengths and closure
// are known before growing a line. Measure those, never finished images.
export function outlineGap(a,b){
 const length=x=>x.paths.reduce((s,p)=>s+p.length,0)
 const closed=x=>x.paths.reduce((s,p)=>s+(p.closed?p.length:0),0)/length(x)
 const share=x=>x.paths[0].length/length(x)
 return Math.abs(closed(a)-closed(b))+
  Math.abs(Math.log(length(a)/length(b)))+
  Math.abs(share(a)-share(b))+
  .35*Math.abs(Math.log(a.paths.length/b.paths.length))+
  .25*Number(a.forms[0]!==b.forms[0])+.15*Number(a.material!==b.material)
}
export function centralFold(batch,key){
 const all=batch.flatMap((g,i)=>g.lineage.experiment==='currents'?[i]:[])
 const fine=all.filter(i=>batch[i].lineage.mode==='finer')
 if(all.length!==4||fine.length!==3)throw Error('Expected four current drawings with three fine contours')
 const cost=i=>all.reduce((s,j)=>s+outlineGap(batch[i].lineage,batch[j].lineage),0)
 // Cycle the first choice for tied outlines on successive even keys.
 const start=(key/2)%3
 return [...fine.slice(start),...fine.slice(0,start)].sort((i,j)=>cost(i)-cost(j))[0]
}
