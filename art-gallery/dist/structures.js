// Deterministic, bounded geometry and simulations. Coordinates are normalized;
// retained segments can be rasterized again for native-resolution exports.
import {rng} from './legacy-engine.js?v=resolution-1';
import {sample,normalize} from './simulation.js?v=resolution-1';
export const STRUCTURES=['growth','branches','fracture','flame','tiles','deposition','gabor','physarum'];
const tau=Math.PI*2,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const segment=(a,b,age=0,region=0,width=.002)=>({a:[...a],b:[...b],age,region,width});
export function geometry(node,guide=()=>.5,velocity=()=>[0,0]){
 const r=rng(node.seed),detail=node.detail??.5,bias=node.bias??.5,scale=node.scale??.5,segments=[];
 if(node.op==='growth'){
  let pts=Array.from({length:32},(_,i)=>{const t=i/32*tau;return [.5+Math.cos(t)*(.23+(r()-.5)*.035),.5+Math.sin(t)*(.23+(r()-.5)*.035)]});
  for(let t=0;t<180;t++){
   // Repulsion has finite support. Visit only nearby buckets, in original
   // point order, so arithmetic and seeded geometry remain unchanged.
   const buckets=new Map();for(let j=0;j<pts.length;j++){const p=pts[j],key=Math.floor(p[0]/.025)+64*Math.floor(p[1]/.025);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(j);}
   // Growth points stay within [0,1]; stride 64 keeps these 0.025-wide buckets distinct.
   const nearby=new Map();const neighbors=p=>{const x=Math.floor(p[0]/.025),y=Math.floor(p[1]/.025),key=x+64*y;if(nearby.has(key))return nearby.get(key);const ids=[];for(let yy=y-1;yy<=y+1;yy++)for(let xx=x-1;xx<=x+1;xx++)ids.push(...(buckets.get(xx+64*yy)??[]));ids.sort((a,b)=>a-b);nearby.set(key,ids);return ids;};
   const next=pts.map((p,i)=>{const prev=pts[(i+pts.length-1)%pts.length],after=pts[(i+1)%pts.length];let dx=0,dy=0;for(const q of [prev,after]){const d=Math.hypot(p[0]-q[0],p[1]-q[1])||1,rest=.025+detail*.015+guide(...p)*.012;dx+=(p[0]-q[0])/d*(rest-d)*.3;dy+=(p[1]-q[1])/d*(rest-d)*.3;}
    for(const j of neighbors(p)){if(j===i||j===(i+1)%pts.length||j===(i+pts.length-1)%pts.length)continue;const q=pts[j],x=p[0]-q[0],y=p[1]-q[1];if(Math.abs(x)>=.025||Math.abs(y)>=.025)continue;const d=Math.hypot(x,y);if(d>0&&d<.025){dx+=x/d*(.025-d)*.15;dy+=y/d*(.025-d)*.15}}
    const v=velocity(...p),g=guide(...p);return [clamp(p[0]+dx+v[0]*.001+(p[0]-.5)*.001*g,.07,.93),clamp(p[1]+dy+v[1]*.001+(p[1]-.5)*.001*g,.07,.93)];});
   pts=[];for(let i=0;i<next.length;i++){const p=next[i],q=next[(i+1)%next.length];pts.push(p);if(pts.length+next.length-i<420&&Math.hypot(p[0]-q[0],p[1]-q[1])>.012+scale*.01)pts.push([(p[0]+q[0])/2+(r()-.5)*.001,(p[1]+q[1])/2+(r()-.5)*.001]);}
   if(t===179||(bias>.5&&t%30===0))for(let i=0;i<pts.length;i++)segments.push(segment(pts[i],pts[(i+1)%pts.length],t/180,Math.floor(t/30),.001+detail*.002));
  }
 }else if(node.op==='branches'){
  let targets=Array.from({length:260},()=>[r(),r()]).filter(p=>r()<.15+.85*guide(...p));const points=[[.5,.85]],parents=[-1];
  for(let t=0;t<100&&points.length<650&&targets.length;t++){
   const forces=new Map();targets=targets.filter(p=>{let best=-1,dist=.28;for(let i=0;i<points.length;i++){const dx=p[0]-points[i][0],dy=p[1]-points[i][1];if(Math.abs(dx)>=dist||Math.abs(dy)>=dist)continue;const d=Math.hypot(dx,dy);if(d<dist){dist=d;best=i}}if(dist<.025)return false;if(best>=0){const f=forces.get(best)??[0,0];f[0]+=(p[0]-points[best][0])/dist;f[1]+=(p[1]-points[best][1])/dist;forces.set(best,f)}return true});
   if(!forces.size)break;for(const [i,f] of forces){if(points.length>=650)break;const p=points[i],v=velocity(...p);f[0]+=v[0]*bias;f[1]+=v[1]*bias-.1;const d=Math.hypot(...f)||1,q=[clamp(p[0]+f[0]/d*.018),clamp(p[1]+f[1]/d*.018)];parents.push(i);points.push(q);}
  }
  const mass=points.map(()=>1);for(let i=points.length-1;i>0;i--)mass[parents[i]]+=mass[i];for(let i=1;i<points.length;i++)segments.push(segment(points[parents[i]],points[i],i/points.length,i,.001+Math.sqrt(mass[i])*.0007));
 }else if(node.op==='fracture'){
  const occupied=new Uint8Array(128*128),tips=Array.from({length:5+Math.floor(detail*12)},(_,i)=>({p:[r(),r()],angle:r()*tau,id:i}));
  for(let t=0;t<100;t++)for(const tip of [...tips]){if(tip.dead)continue;const p=tip.p,e=.01,gx=guide(p[0]+e,p[1])-guide(p[0]-e,p[1]),gy=guide(p[0],p[1]+e)-guide(p[0],p[1]-e);tip.angle+=(r()-.5)*.35+(gx*Math.cos(tip.angle)+gy*Math.sin(tip.angle))*bias;const q=[p[0]+Math.cos(tip.angle)*.009,p[1]+Math.sin(tip.angle)*.009];if(q.some(v=>v<0||v>=1)){tip.dead=true;continue}const k=Math.floor(q[1]*128)*128+Math.floor(q[0]*128);if(occupied[k]&&occupied[k]!==tip.id+1){tip.dead=true;continue}occupied[k]=tip.id+1;segments.push(segment(p,q,t/100,tip.id,.001+scale*.002));tip.p=q;if(tips.length<65&&r()<.025)tips.push({p:[...q],angle:tip.angle+(r()<.5?-1:1)*(.6+r()),id:tips.length});}
 }else if(node.op==='tiles'){
  const count=4+Math.floor(scale*12),horizontal=Array.from({length:count+1},()=>Array.from({length:count},()=>r()<.5)),vertical=Array.from({length:count},()=>Array.from({length:count+1},()=>r()<.5));
  // Shared edge variables guarantee compatible neighbors. Interior routing is
  // a local shape grammar, including junctions and curved two-port motifs.
  for(let y=0;y<count;y++)for(let x=0;x<count;x++){const ports=[];if(horizontal[y][x])ports.push([.5,0]);if(horizontal[y+1][x])ports.push([.5,1]);if(vertical[y][x])ports.push([0,.5]);if(vertical[y][x+1])ports.push([1,.5]);const center=[.25+r()*.25+guide((x+.5)/count,(y+.5)/count)*.25,.3+r()*.4],world=p=>[(x+p[0])/count,(y+p[1])/count];for(const p of ports){let last=p;const dest=ports.length===2?ports[1-ports.indexOf(p)]:center;if(ports.length===2&&p!==ports[0])continue;for(let s=1;s<=12;s++){const t=s/12,q=[(1-t)**2*p[0]+2*t*(1-t)*center[0]+t*t*dest[0],(1-t)**2*p[1]+2*t*(1-t)*center[1]+t*t*dest[1]];segments.push(segment(world(last),world(q),t,y*count+x,.002+detail*.006));last=q;}}}
 }
 return {segments,kind:node.op};
}
// Fracture strokes are designed on the preview field. Preserve that footprint
// (including its minimum radius and edge ramp) when rasterizing more pixels.
export function geometryRasterSpec(model,s,n){
 const reference=s.referenceResolution??model.referenceResolution??192,edgeScale=n/reference;
 return {radius:Math.max(1,s.width*reference)*edgeScale,edgeScale,steps:Math.max(1,Math.ceil(Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1])*reference*1.5))};
}
export function rasterizeGeometry(model,n,channel='density'){
 if(model.kind==='fracture'&&channel==='region')return rasterizeRegions(model,n);
 const out=new Float32Array(n*n),weight=new Float32Array(n*n);for(const s of model.segments){const dx=s.b[0]-s.a[0],dy=s.b[1]-s.a[1],{radius:rad,edgeScale,steps}=geometryRasterSpec(model,s,n);for(let j=0;j<=steps;j++){const x=(s.a[0]+dx*j/steps)*n,y=(s.a[1]+dy*j/steps)*n;for(let yy=Math.max(0,Math.floor(y-rad-edgeScale*.5));yy<=Math.min(n-1,Math.ceil(y+rad+edgeScale*.5));yy++)for(let xx=Math.max(0,Math.floor(x-rad-edgeScale*.5));xx<=Math.min(n-1,Math.ceil(x+rad+edgeScale*.5));xx++){const i=yy*n+xx;if(weight[i]===1)continue;const w=clamp((rad+edgeScale*.5-Math.hypot(xx-x,yy-y))/edgeScale);if(w<=weight[i])continue;weight[i]=w;out[i]=channel==='age'?s.age*w:channel==='region'?((s.region*.61803398875)%1)*w:channel==='thickness'?clamp(s.width*100)*w:channel==='orientation'?(Math.atan2(dy,dx)/tau+.5)*w:w;}}}return out;
}
export function simulateStructure(node,guide=()=>.5,velocity=()=>[0,0],n=96){
 const r=rng(node.seed),len=n*n;let a=new Float32Array(len);const detail=node.detail??.5,bias=node.bias??.5;
 if(node.op==='physarum'){
  const agents=Array.from({length:700},()=>[r()*n,r()*n,r()*tau]);
  for(let t=0;t<150;t++){for(const p of agents){const sense=angle=>{const x=p[0]+Math.cos(angle)*4,y=p[1]+Math.sin(angle)*4;return sample(a,n,x,y)+guide(x/n,y/n)*.3;};const l=sense(p[2]-.6),c=sense(p[2]),rr=sense(p[2]+.6);p[2]+=c>=l&&c>=rr?(r()-.5)*.1:l>rr?-.35:.35;const v=velocity(p[0]/n,p[1]/n);p[0]=(p[0]+Math.cos(p[2])+v[0]*.2+n)%n;p[1]=(p[1]+Math.sin(p[2])+v[1]*.2+n)%n;a[Math.floor(p[1])*n+Math.floor(p[0])]+=.3;}
   const b=new Float32Array(len);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;b[i]=(a[i]*4+a[y*n+(x+n-1)%n]+a[y*n+(x+1)%n]+a[((y+n-1)%n)*n+x]+a[((y+1)%n)*n+x])/8*.97}a=b;}
 }else{
  const drops=Array.from({length:8},()=>[r(),r(),.025+r()*.09]),substrate=Float32Array.from({length:len},()=>r());let wet=Float32Array.from({length:len},(_,i)=>{const x=(i%n)/n,y=Math.floor(i/n)/n;let pool=0;for(const [u,v,s]of drops)pool+=Math.exp(-((x-u)**2+(y-v)**2)/s);return clamp(pool)*guide(x,y);}),pig=Float32Array.from(wet,(v,i)=>v*(.5+substrate[i]));
  // Drivers are frozen fields: preserve double precision while sampling each cell once.
  const velocities=new Float64Array(len*2);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const v=velocity(x/n,y/n),i=(y*n+x)*2;velocities[i]=v[0];velocities[i+1]=v[1];}
  for(let t=0;t<80;t++){const next=new Float32Array(len),water=new Float32Array(len);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,xx=x-velocities[i*2]*.3,yy=y-velocities[i*2+1]*.3,avg=(sample(wet,n,xx-1,yy)+sample(wet,n,xx+1,yy)+sample(wet,n,xx,yy-1)+sample(wet,n,xx,yy+1))/4;const absorb=.008+substrate[i]*.025*(.3+detail),edge=Math.abs(wet[i]-avg),deposit=clamp(absorb+edge*bias,.002,.35);water[i]=Math.max(0,(sample(wet,n,xx,yy)*.7+avg*.3)*(1-absorb));const mobile=sample(pig,n,xx,yy)*.65+(sample(pig,n,xx-1,yy)+sample(pig,n,xx+1,yy)+sample(pig,n,xx,yy-1)+sample(pig,n,xx,yy+1))*.0875;next[i]=mobile*(1-deposit);a[i]+=mobile*deposit;}wet=water;pig=next;}for(let i=0;i<len;i++)a[i]+=pig[i];
 }
 return normalize(a);
}
export function flame(node,n,guide=()=>.5){
 const r=rng(node.seed),out=new Float32Array(n*n),transforms=node.transforms??Array.from({length:3+Math.floor(node.detail*3)},()=>({angle:r()*tau,scale:.3+r()*.45,x:(r()-.5)*1.2,y:(r()-.5)*1.2,variation:Math.floor(r()*4)}));const prepared=transforms.map(t=>({...t,co:Math.cos(t.angle),si:Math.sin(t.angle)})),guideCache=new Float64Array(n*n).fill(NaN);let x=0,y=0;
 for(let i=0;i<n*n*12+50;i++){const t=prepared[Math.floor(r()*prepared.length)],u=t.scale*(x*t.co-y*t.si)+t.x,v=t.scale*(x*t.si+y*t.co)+t.y,d=u*u+v*v+.1;switch(t.variation){case 0:x=u;y=v;break;case 1:x=Math.sin(u*2);y=Math.sin(v*2);break;case 2:x=u*Math.sin(d)-v*Math.cos(d);y=u*Math.cos(d)+v*Math.sin(d);break;default:x=u/d*.6;y=v/d*.6;}const xx=Math.floor((x/3+.5)*n),yy=Math.floor((y/3+.5)*n);if(i>50&&xx>=0&&yy>=0&&xx<n&&yy<n){const k=yy*n+xx;if(Number.isNaN(guideCache[k]))guideCache[k]=guide(xx/n,yy/n);out[k]+=.1+guideCache[k];}}
 for(let i=0;i<out.length;i++)out[i]=Math.log1p(out[i]);return normalize(out);
}
export function gabor(u,v,node,guide=()=>.5,velocity=()=>[0,0]){
 const f=6+node.scale*35,cx=Math.floor(u*f),cy=Math.floor(v*f),flow=velocity(u,v),angle=node.bias*tau+Math.atan2(flow[1],flow[0])*.7+guide(u,v)*2;let sum=0;
 for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const r=rng((node.seed^Math.imul(cx+i,73856093)^Math.imul(cy+j,19349663))>>>0),x=u*f-(cx+i+r()),y=v*f-(cy+j+r()),phase=r()*tau;sum+=Math.exp(-(x*x+y*y)*3)*Math.cos((x*Math.cos(angle)+y*Math.sin(angle))*(5+node.detail*16)+phase);}
 return .5+sum*.25;
}

// Region identity is part of the artwork, not the output pixel grid. Freeze the
// preview's partition and extend its labels through the crack interiors. Those
// label seams remain covered by the continuously rasterized crack geometry.
const regionReferenceSize=192,regionModels=new WeakMap();
function regionModel(model){
 if(regionModels.has(model))return regionModels.get(model);
 const n=regionReferenceSize,labels=fragmentRegions(model,n),queue=new Int32Array(n*n);let head=0,tail=0;
 for(let i=0;i<labels.length;i++)if(labels[i])queue[tail++]=i;
 while(head<tail){const i=queue[head++],x=i%n,y=Math.floor(i/n);for(const j of [x?i-1:-1,x<n-1?i+1:-1,y?i-n:-1,y<n-1?i+n:-1])if(j>=0&&!labels[j]){labels[j]=labels[i];queue[tail++]=j;}}
 const value={labels};regionModels.set(model,value);return value;
}
function rasterizeRegions(model,n){
 const {labels}=regionModel(model),reference=regionReferenceSize,out=new Float32Array(n*n),coverage=new Float32Array(n*n);
 // Match the preview's minimum crack footprint in normalized coordinates.
 // Evaluate distances to retained line segments at the destination resolution;
 // a fixed world-space edge transition also keeps relief lighting consistent.
 for(const s of model.segments){
  const ax=s.a[0]*n,ay=s.a[1]*n,bx=s.b[0]*n,by=s.b[1]*n,dx=bx-ax,dy=by-ay,len2=dx*dx+dy*dy;
  const radius=(Math.max(1/reference,s.width)+.35/reference)*n,edge=n/reference,reach=radius+edge*.5;
  for(let y=Math.max(0,Math.ceil(Math.min(ay,by)-reach));y<=Math.min(n-1,Math.floor(Math.max(ay,by)+reach));y++)for(let x=Math.max(0,Math.ceil(Math.min(ax,bx)-reach));x<=Math.min(n-1,Math.floor(Math.max(ax,bx)+reach));x++){
   const t=len2?clamp(((x-ax)*dx+(y-ay)*dy)/len2):0,d=Math.hypot(x-ax-t*dx,y-ay-t*dy),v=clamp((radius-d)/edge+.5),i=y*n+x;
   coverage[i]=Math.max(coverage[i],v*v*(3-2*v));
  }
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,rx=Math.min(reference-1,Math.round(x/n*reference)),ry=Math.min(reference-1,Math.round(y/n*reference));out[i]=labels[ry*reference+rx]*(1-coverage[i]);}
 return out;
}

// Canonical connected components used to assign stable fragment materials.
export function fragmentRegions(model,n=96){const cracks=rasterizeGeometry(model,n),ids=new Int32Array(n*n).fill(-1),queue=new Int32Array(n*n);let region=0;for(let i=0;i<ids.length;i++){if(ids[i]>=0||cracks[i]>.15)continue;let head=0,tail=1;queue[0]=i;ids[i]=region;while(head<tail){const k=queue[head++],x=k%n,y=Math.floor(k/n);for(const j of [x? k-1:-1,x<n-1?k+1:-1,y?k-n:-1,y<n-1?k+n:-1])if(j>=0&&ids[j]<0&&cracks[j]<=.15){ids[j]=region;queue[tail++]=j;}}region++;}return Float32Array.from(ids,v=>v<0?0:((v+1)*.61803398875)%1);}
