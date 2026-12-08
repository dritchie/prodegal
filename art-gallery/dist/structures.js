import {branchSettings} from './branches-format.js';
// Deterministic, bounded geometry and simulations. Coordinates are normalized;
// retained segments can be rasterized again for native-resolution exports.
import {rng} from './legacy-engine.js?v=operation-names-1';
import {sample,normalize} from './simulation.js?v=operation-names-1';
export const STRUCTURES=['growth','branches','fracture','flame','tiles','deposition','gabor','physarum'];
const tau=Math.PI*2,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const segment=(a,b,age=0,region=0,width=.002)=>({a:[...a],b:[...b],age,region,width});
// Keep the hot point-update loop separate from the geometry builders so it
// reaches optimized execution promptly, including the first simulation.
function advanceGrowth(px,py,nx,ny,count,detail,nearby,guide,velocity){
   for(let i=0;i<count;i++){const x=px[i],y=py[i],prev=(i+count-1)%count,after=(i+1)%count,g=guide(x,y),rest=.025+detail*.015+g*.012;let dx=0,dy=0;
    for(let k=0;k<2;k++){const j=k?after:prev,d=Math.hypot(x-px[j],y-py[j])||1;dx+=(x-px[j])/d*(rest-d)*.3;dy+=(y-py[j])/d*(rest-d)*.3;}
    for(const j of nearby[Math.floor(x/.025)+64*Math.floor(y/.025)]){if(j===i||j===after||j===prev)continue;const xx=x-px[j],yy=y-py[j];if(Math.abs(xx)>=.025||Math.abs(yy)>=.025)continue;const d=Math.hypot(xx,yy);if(d>0&&d<.025){dx+=xx/d*(.025-d)*.15;dy+=yy/d*(.025-d)*.15}}
    const v=velocity(x,y);nx[i]=clamp(x+dx+v[0]*.001+(x-.5)*.001*g,.07,.93);ny[i]=clamp(y+dy+v[1]*.001+(y-.5)*.001*g,.07,.93);
   }
}
export function geometry(node,guide=()=>node.op==='branches'?node.attractorDensity??.5:node.op==='growth'?node.growthBias??.5:.5,velocity=()=>node.op==='branches'?node.branchVelocity??[0,0]:node.op==='growth'?node.growthVelocity??[0,0]:[0,0]){
 const r=rng(node.seed),detail=node.detail??.5,bias=node.bias??.5,scale=node.scale??.5,segments=[];
 if(node.op==='growth'){
  const px=new Float64Array(420),py=new Float64Array(420),nx=new Float64Array(420),ny=new Float64Array(420);let count=32;
  for(let i=0;i<count;i++){const angle=i/32*tau;px[i]=.5+Math.cos(angle)*(.23+(r()-.5)*.035);py[i]=.5+Math.sin(angle)*(.23+(r()-.5)*.035);}
  // Scatter ascending point IDs into adjacent cells. Each list is already in
  // reference accumulation order; no per-cell concatenation or sorting needed.
  const nearby=Array.from({length:64*64},()=>[]),touched=[];
  for(let t=0;t<180;t++){
   for(const key of touched)nearby[key].length=0;touched.length=0;
   for(let j=0;j<count;j++){const x=Math.floor(px[j]/.025),y=Math.floor(py[j]/.025);for(let yy=y-1;yy<=y+1;yy++)for(let xx=x-1;xx<=x+1;xx++){const key=xx+64*yy,ids=nearby[key];if(!ids.length)touched.push(key);ids.push(j);}}
   advanceGrowth(px,py,nx,ny,count,detail,nearby,guide,velocity);
   let nextCount=0;for(let i=0;i<count;i++){const j=(i+1)%count;px[nextCount]=nx[i];py[nextCount++]=ny[i];if(nextCount+count-i<420&&Math.hypot(nx[i]-nx[j],ny[i]-ny[j])>.012+scale*.01){px[nextCount]=(nx[i]+nx[j])/2+(r()-.5)*.001;py[nextCount++]=(ny[i]+ny[j])/2+(r()-.5)*.001;}}
   count=nextCount;if(t===179||(bias>.5&&t%30===0))for(let i=0;i<count;i++){const j=(i+1)%count;segments.push(segment([px[i],py[i]],[px[j],py[j]],t/180,Math.floor(t/30),.001+detail*.002));}
  }
 }else if(node.op==='branches'){
  const cfg=branchSettings(node);
  let targets=Array.from({length:cfg.attractorCount},()=>[r(),r()]).filter(p=>r()<.15+.85*guide(...p));const points=[[cfg.startX,cfg.startY]],parents=[-1],children=[[]];
  const canGrow=i=>{
   if(cfg.maxChildren>0&&children[i].length>=cfg.maxChildren)return false;
   if(!children[i].length||!cfg.minForkSpacing||children[i].length>=2)return true;
   // A new fork must be separated from every existing fork along the tree.
   const pending=[[i,-1,0]];while(pending.length){const [j,previous,d]=pending.pop();if(j!==i&&children[j].length>=2)return false;
    for(const k of [...children[j],parents[j]])if(k>=0&&k!==previous){const next=d+Math.hypot(points[j][0]-points[k][0],points[j][1]-points[k][1]);if(next<cfg.minForkSpacing)pending.push([k,j,next]);}}
   return true;
  };
  for(let t=0;t<cfg.iterations&&points.length<cfg.maxPoints&&targets.length;t++){
   const eligible=points.map((_,i)=>canGrow(i)),forces=new Map();targets=targets.filter(p=>{let best=-1,dist=cfg.attractionRadius;for(let i=0;i<points.length;i++){const dx=p[0]-points[i][0],dy=p[1]-points[i][1];if(Math.abs(dx)>=Math.max(dist,cfg.removalDistance)||Math.abs(dy)>=Math.max(dist,cfg.removalDistance))continue;const d=Math.hypot(dx,dy);if(d<cfg.removalDistance)return false;if(eligible[i]&&d<dist){dist=d;best=i}}if(best>=0){const f=forces.get(best)??[0,0];f[0]+=(p[0]-points[best][0])/dist;f[1]+=(p[1]-points[best][1])/dist;forces.set(best,f)}return true});
   if(!forces.size)break;for(const [i,f]of forces){if(points.length>=cfg.maxPoints)break;if(!canGrow(i))continue;const p=points[i],v=velocity(...p);f[0]+=v[0]*cfg.flowInfluence;f[1]+=v[1]*cfg.flowInfluence-cfg.upwardBias;const d=Math.hypot(...f)||1,q=[clamp(p[0]+f[0]/d*cfg.stepLength),clamp(p[1]+f[1]/d*cfg.stepLength)];children[i].push(points.length);parents.push(i);points.push(q);children.push([]);}
  }
  const mass=points.map(()=>1);for(let i=points.length-1;i>0;i--)mass[parents[i]]+=mass[i];for(let i=1;i<points.length;i++)segments.push(segment(points[parents[i]],points[i],i/points.length,i,cfg.baseWidth+Math.sqrt(mass[i])*cfg.thicknessScale));
  return {segments,kind:node.op,points,parents};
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
  let b=new Float32Array(len);const sense=(px,py,angle)=>{const x=px+Math.cos(angle)*4,y=py+Math.sin(angle)*4;return sample(a,n,x,y)+guide(x/n,y/n)*.3;};
  for(let t=0;t<150;t++){for(const p of agents){const l=sense(p[0],p[1],p[2]-.6),c=sense(p[0],p[1],p[2]),rr=sense(p[0],p[1],p[2]+.6);p[2]+=c>=l&&c>=rr?(r()-.5)*.1:l>rr?-.35:.35;const v=velocity(p[0]/n,p[1]/n);p[0]=(p[0]+Math.cos(p[2])+v[0]*.2+n)%n;p[1]=(p[1]+Math.sin(p[2])+v[1]*.2+n)%n;a[Math.floor(p[1])*n+Math.floor(p[0])]+=.3;}
   for(let y=0;y<n;y++){const row=y*n,up=((y+n-1)%n)*n,down=((y+1)%n)*n;for(let x=0;x<n;x++){const i=row+x;b[i]=(a[i]*4+a[row+(x?x-1:n-1)]+a[row+(x+1===n?0:x+1)]+a[up+x]+a[down+x])/8*.97;}}const old=a;a=b;b=old;}
 }else{
  const drops=Array.from({length:8},()=>[r(),r(),.025+r()*.09]),substrate=Float32Array.from({length:len},()=>r());let wet=Float32Array.from({length:len},(_,i)=>{const x=(i%n)/n,y=Math.floor(i/n)/n;let pool=0;for(const [u,v,s]of drops)pool+=Math.exp(-((x-u)**2+(y-v)**2)/s);return clamp(pool)*guide(x,y);}),pig=Float32Array.from(wet,(v,i)=>v*(.5+substrate[i]));
  // Frozen velocities imply frozen sample coordinates. Compile the five
  // bilinear stencils once, retaining double precision and sample()'s exact
  // operation order, rather than repeating modulo/floor work in every step.
  const indices=new Uint32Array(len*5*4),fractions=new Float64Array(len*5*2),offsets=[[0,0],[-1,0],[1,0],[0,-1],[0,1]];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const v=velocity(x/n,y/n),xx=x-v[0]*.3,yy=y-v[1]*.3;for(let k=0;k<5;k++){const sx=(((xx+offsets[k][0])%n)+n)%n,sy=(((yy+offsets[k][1])%n)+n)%n,ix=Math.floor(sx),iy=Math.floor(sy),q=(y*n+x)*5+k,j=iy*n,row=((iy+1)%n)*n;indices[q*4]=j+ix;indices[q*4+1]=j+(ix+1)%n;indices[q*4+2]=row+ix;indices[q*4+3]=row+(ix+1)%n;fractions[q*2]=sx-ix;fractions[q*2+1]=sy-iy;}}
  const read=(field,k)=>{const fx=fractions[k*2],fy=fractions[k*2+1],j=k*4;return (field[indices[j]]*(1-fx)+field[indices[j+1]]*fx)*(1-fy)+(field[indices[j+2]]*(1-fx)+field[indices[j+3]]*fx)*fy;};
  let next=new Float32Array(len),water=new Float32Array(len);
  for(let t=0;t<80;t++){for(let i=0;i<len;i++){const k=i*5,avg=(read(wet,k+1)+read(wet,k+2)+read(wet,k+3)+read(wet,k+4))/4,absorb=.008+substrate[i]*.025*(.3+detail),edge=Math.abs(wet[i]-avg),deposit=clamp(absorb+edge*bias,.002,.35);water[i]=Math.max(0,(read(wet,k)*.7+avg*.3)*(1-absorb));const mobile=read(pig,k)*.65+(read(pig,k+1)+read(pig,k+2)+read(pig,k+3)+read(pig,k+4))*.0875;next[i]=mobile*(1-deposit);a[i]+=mobile*deposit;}const oldWet=wet,oldPig=pig;wet=water;pig=next;water=oldWet;next=oldPig;}for(let i=0;i<len;i++)a[i]+=pig[i];
 }
 return normalize(a);
}
// Explicit transform fields give the orbit loop one stable object layout across
// simulations, including custom transforms with extra or reordered properties.
// Guide fields are frozen. Count visits first to keep guide lookup and Float32
// intensity writes out of the orbit loop. Repeated fround below preserves every
// original accumulation rounding (multiplying count by intensity would not).
export function flame(node,n,guide=()=>.5){
 const r=rng(node.seed),out=new Float32Array(n*n),transforms=node.transforms??Array.from({length:3+Math.floor(node.detail*3)},()=>({angle:r()*tau,scale:.3+r()*.45,x:(r()-.5)*1.2,y:(r()-.5)*1.2,variation:Math.floor(r()*4)}));const prepared=transforms.map(t=>({scale:t.scale,x:t.x,y:t.y,variation:t.variation,co:Math.cos(t.angle),si:Math.sin(t.angle)})),visits=new Uint32Array(n*n);let x=0,y=0;
 for(let i=0;i<n*n*12+50;i++){const t=prepared[Math.floor(r()*prepared.length)],u=t.scale*(x*t.co-y*t.si)+t.x,v=t.scale*(x*t.si+y*t.co)+t.y,d=u*u+v*v+.1;switch(t.variation){case 0:x=u;y=v;break;case 1:x=Math.sin(u*2);y=Math.sin(v*2);break;case 2:{const sin=Math.sin(d),cos=Math.cos(d);x=u*sin-v*cos;y=u*cos+v*sin;break;}default:x=u/d*.6;y=v/d*.6;}const xx=Math.floor((x/3+.5)*n),yy=Math.floor((y/3+.5)*n);if(i>50&&xx>=0&&yy>=0&&xx<n&&yy<n){visits[yy*n+xx]++;}}
 for(let i=0;i<out.length;i++){let value=0;if(visits[i]){const increment=.1+guide((i%n)/n,Math.floor(i/n)/n);for(let j=0;j<visits[i];j++)value=Math.fround(value+increment);}out[i]=Math.log1p(value);}return normalize(out);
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
