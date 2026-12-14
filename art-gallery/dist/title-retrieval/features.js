// Fixed before held-out retrieval. Pure image measurements; no recipe metadata.
export function features(rgba,w,h){
 const n=w*h,lum=new Float32Array(n),hue=new Array(12).fill(0),light=new Array(8).fill(0),sat=new Array(4).fill(0),grid=new Array(16).fill(0),counts=new Array(16).fill(0),orient=new Array(8).fill(0);
 let mean=0,sq=0,chroma=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,r=rgba[4*i]/255,g=rgba[4*i+1]/255,b=rgba[4*i+2]/255,hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo,s=hi?d/hi:0,l=.2126*r+.7152*g+.0722*b;
  let a=d===0?0:hi===r?((g-b)/d+6)%6:hi===g?(b-r)/d+2:(r-g)/d+4;
  hue[Math.min(11,Math.floor(a*2))]+=s;chroma+=s;light[Math.min(7,Math.floor(l*8))]++;sat[Math.min(3,Math.floor(s*4))]++;lum[i]=l;mean+=l;sq+=l*l;
  const k=Math.min(3,Math.floor(y*4/h))*4+Math.min(3,Math.floor(x*4/w));grid[k]+=l;counts[k]++;
 }
 mean/=n;let edges=0,ex=0,ey=0,mx=0,my=0,rad=0,edgeCount=0;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,gx=(lum[i+1]-lum[i-1])/2,gy=(lum[i+w]-lum[i-w])/2,e=Math.hypot(gx,gy),a=(Math.atan2(gy,gx)+Math.PI)%Math.PI;
  orient[Math.min(7,Math.floor(a/Math.PI*8))]+=e;edges+=e;ex+=e*x/(w-1);ey+=e*y/(h-1);rad+=e*Math.hypot(x/(w-1)-.5,y/(h-1)-.5);edgeCount+=e>.08?1:0;
  mx+=Math.abs(lum[i]-lum[y*w+(w-1-x)]);my+=Math.abs(lum[i]-lum[(h-1-y)*w+x]);
 }
 const m=(w-2)*(h-2);return {hue:hue.map(v=>v/n),light:light.map(v=>v/n),sat:sat.map(v=>v/n),grid:grid.map((v,i)=>v/counts[i]),orient:orient.map(v=>edges?v/edges:0),shape:[mean,Math.sqrt(Math.max(0,sq/n-mean*mean)),chroma/n,edges/m,edgeCount/m,mx/m,my/m,edges?ex/edges:.5,edges?ey/edges:.5,edges?rad/edges:0]};
}
const weights={hue:.18,light:.16,sat:.10,grid:.20,orient:.16,shape:.20};
export function distance(a,b){let d=0;for(const [k,w]of Object.entries(weights)){let q=0;for(let i=0;i<a[k].length;i++)q+=(a[k][i]-b[k][i])**2;d+=w*q/a[k].length;}return Math.sqrt(d);}
export function cosine(a,b){let d=0;for(let i=0;i<a.length;i++)d+=a[i]*b[i];return d;}
export function unit(a){const n=Math.hypot(...a);return Array.from(a,x=>x/n);}
export function rankFeatures(query,bank){return bank.map(x=>({seed:x.seed,score:-distance(query,x.features)})).sort((a,b)=>b.score-a.score||a.seed-b.seed);}
export function rankEmbedding(query,bank){return bank.map(x=>({seed:x.seed,score:cosine(query,x.embedding)})).sort((a,b)=>b.score-a.score||a.seed-b.seed);}
export function pickTitles(ranked,groups,seed,recent=[]){
 const used=new Set(recent.map(t=>t.toLowerCase())),out=[];
 for(const hit of ranked){const group=groups.find(g=>g.seed===hit.seed);if(!group)continue;
  // Stable within a source/query pair, independent of retrieval method.
  const start=((Math.imul(seed^hit.seed,2654435761)>>>0)%group.titles.length);
  for(let j=0;j<group.titles.length;j++){const t=group.titles[(start+j)%group.titles.length];if(!used.has(t.text.toLowerCase())){out.push({text:t.text,sourceSeed:hit.seed,association:group.associations[t.association],score:hit.score});used.add(t.text.toLowerCase());break;}}
  if(out.length===3)break;
 }return out;
}
