import {generatorSettings} from './generator-settings.js?v=sparse-growth-1';
// Marching squares on a non-periodic grid. Shared edge IDs preserve topology;
// the bilinear asymptotic decider resolves ambiguous saddle cells.
export function extractContours(values,n,level=.5){
 const vertices=new Map(),segments=[],adj=new Map();
 const edge=(id,a,b,va,vb)=>{if(!vertices.has(id)){const t=(level-va)/(vb-va);vertices.set(id,[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}return id;};
 const join=(a,b)=>{const i=segments.length;segments.push([a,b]);for(const id of [a,b]){if(!adj.has(id))adj.set(id,[]);adj.get(id).push(i);}};
 for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){
  const v=[values[y*n+x],values[y*n+x+1],values[(y+1)*n+x+1],values[(y+1)*n+x]];
  if(!v.every(Number.isFinite))throw Error('Initial curve field contains non-finite values');
  const p=[[x/n,y/n],[(x+1)/n,y/n],[(x+1)/n,(y+1)/n],[x/n,(y+1)/n]],ids=[`h${x},${y}`,`v${x+1},${y}`,`h${x},${y+1}`,`v${x},${y}`],cross=[];
  for(let k=0;k<4;k++){const j=(k+1)%4;if((v[k]>=level)!==(v[j]>=level))cross.push([k,edge(ids[k],p[k],p[j],v[k],v[j])]);}
  if(cross.length===2)join(cross[0][1],cross[1][1]);
  else if(cross.length===4){const q=(v[0]-level)*(v[2]-level)-(v[1]-level)*(v[3]-level);const pairs=q>=0?[[0,1],[2,3]]:[[0,3],[1,2]];for(const [a,b]of pairs)join(cross[a][1],cross[b][1]);}
 }
 const used=new Set(),curves=[];
 function trace(start){let id=start;const points=[vertices.get(id)];let closed=false;while(true){const i=adj.get(id).find(i=>!used.has(i));if(i===undefined)break;used.add(i);const [a,b]=segments[i];id=a===id?b:a;if(id===start){closed=true;break;}points.push(vertices.get(id));}const clean=points.filter((p,i)=>!i||Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1])>1e-10);if(clean.length>=(closed?3:2))curves.push({points:clean,closed});}
 for(const [id,edges]of adj)if(edges.length===1&&!used.has(edges[0]))trace(id);
 for(const [a]of segments)if(adj.get(a).some(i=>!used.has(i)))trace(a);
 return curves;
}
function resample(curve,spacing){
 const {points,closed}=curve,count=points.length,ends=closed?count:count-1,lengths=[0];for(let i=0;i<ends;i++)lengths.push(lengths[i]+Math.hypot(points[(i+1)%count][0]-points[i][0],points[(i+1)%count][1]-points[i][1]));
 const total=lengths.at(-1);if(total<1e-9)return null;const steps=Math.max(closed?3:1,Math.ceil(total/spacing)),out=[];let k=0;
 for(let i=0;i<(closed?steps:steps+1);i++){const d=i/steps*total;while(k<ends-1&&lengths[k+1]<d)k++;const t=(d-lengths[k])/(lengths[k+1]-lengths[k]||1),a=points[k],b=points[(k+1)%count];out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}return {...curve,points:out};
}
export function growContours(curves,node,guide,velocity){
 const cfg=generatorSettings({...node,op:'growth'}),spacing=cfg.subdivisionSpacing,history=cfg.retainHistory,limit=12000;
 let paths=curves.map(c=>resample(c,spacing)).filter(Boolean);const segments=[];
 const gridWidth=Math.ceil(1/cfg.repulsionRadius)+3,buckets=[],touched=[],empty=[];
 // Transformed input contours may begin outside the canvas. Keep sparse
 // overflow cells distinct; subsequent moving points are clamped as before.
 const cell=(x,y)=>x>=0&&y>=0&&x<gridWidth&&y<gridWidth?y*gridWidth+x:`${x},${y}`;
 const total=()=>paths.reduce((sum,c)=>sum+c.points.length,0);if(total()>limit)throw Error('Initial contours exceed the 12,000-point growth budget; simplify the field or increase subdivision spacing.');
 for(let step=0;step<cfg.iterations;step++){
  for(const key of touched)buckets[key].length=0;touched.length=0;
  for(let c=0;c<paths.length;c++)for(let i=0;i<paths[c].points.length;i++){const p=paths[c].points[i],key=cell(Math.floor(p[0]/cfg.repulsionRadius)+1,Math.floor(p[1]/cfg.repulsionRadius)+1),bucket=buckets[key]??=[];if(!bucket.length)touched.push(key);bucket.push(c,i,p);}
  const moved=paths.map((curve,c)=>{const ps=curve.points,len=ps.length;return {...curve,points:ps.map((p,i)=>{
   // Boundary-crossing contours remain open, with anchored endpoints.
   if(!curve.closed&&(i===0||i===len-1))return p;
   const before=(i+len-1)%len,after=(i+1)%len,g=guide(...p),rest=cfg.neighborSpacing+g*cfg.guideInfluence;let dx=0,dy=0;
   for(const j of [before,after]){const q=ps[j],d=Math.hypot(p[0]-q[0],p[1]-q[1])||1;dx+=(p[0]-q[0])/d*(rest-d)*cfg.springStrength;dy+=(p[1]-q[1])/d*(rest-d)*cfg.springStrength;}
   const bx=Math.floor(p[0]/cfg.repulsionRadius),by=Math.floor(p[1]/cfg.repulsionRadius);
   // Numeric cells and reusable flat lists preserve the original y/x/point
   // accumulation order without allocating strings and neighbor tuples.
   for(let y=by-1;y<=by+1;y++)for(let x=bx-1;x<=bx+1;x++){const bucket=buckets[cell(x+1,y+1)]??empty;for(let k=0;k<bucket.length;k+=3){const cc=bucket[k],j=bucket[k+1],q=bucket[k+2];if(cc===c&&(j===i||j===before||j===after))continue;const qx=p[0]-q[0],qy=p[1]-q[1];if(Math.abs(qx)>=cfg.repulsionRadius||Math.abs(qy)>=cfg.repulsionRadius)continue;const d=Math.hypot(qx,qy);if(d>0&&d<cfg.repulsionRadius){dx+=(p[0]-q[0])/d*(cfg.repulsionRadius-d)*cfg.repulsionStrength;dy+=(p[1]-q[1])/d*(cfg.repulsionRadius-d)*cfg.repulsionStrength;}}}
   const v=velocity(...p);return [Math.max(0,Math.min(1,p[0]+dx+v[0]*cfg.flowInfluence)),Math.max(0,Math.min(1,p[1]+dy+v[1]*cfg.flowInfluence))];
  })};});
  // Retain every extracted curve; stop subdivision at the shared point budget.
  let available=limit-total();paths=moved.map(curve=>{const out=[],ps=curve.points;let curveAvailable=Math.max(0,cfg.maxCurvePoints-ps.length);for(let i=0;i<ps.length;i++){out.push(ps[i]);if(!curve.closed&&i===ps.length-1)continue;const q=ps[(i+1)%ps.length];if(available>0&&curveAvailable>0&&Math.hypot(ps[i][0]-q[0],ps[i][1]-q[1])>spacing){out.push([(ps[i][0]+q[0])/2,(ps[i][1]+q[1])/2]);available--;curveAvailable--;}}return {...curve,points:out};});
  if(step===cfg.iterations-1||(history&&step%cfg.historyInterval===0))for(let c=0;c<paths.length;c++){const {points,closed}=paths[c];for(let i=0;i<points.length-(closed?0:1);i++)segments.push({a:[...points[i]],b:[...points[(i+1)%points.length]],age:step/cfg.iterations,region:c,width:cfg.strokeWidth});}
 }
 return {segments,kind:'growth'};
}
