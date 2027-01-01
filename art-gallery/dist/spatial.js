import {isStructured,randomTransform,spatialJacobian,mappedJacobian,resampleSpatial,resampleVectors} from './spatial-transforms.js?v=warp-distance-1';
import {gpuTransformScalar,gpuTransformImage,gpuTransformVectors} from './gpu-spatial.js?v=warp-distance-1';
// Coordinate-domain replication. All mappings return canonical coordinates and
// the inverse coordinate Jacobian for transporting vectors to each copy.
export const SYMMETRIES=['mirrorX','mirrorY','mirrorXY','rotate','dihedral'];
export const SHAPES=['circle','box','roundedBox','triangle','pentagon','hexagon','octagon','star','capsule','ring','cross','diamond','crescent','heart'];
const mod=(x,n)=>((x%n)+n)%n;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function randomSymmetry(r){return {mode:SYMMETRIES[Math.floor(r()*SYMMETRIES.length)],count:2+Math.floor(r()*7),rows:2+Math.floor(r()*4),angle:0,variation:r()<.55?'alternate':'none',paletteOffset:1+Math.floor(r()*7),contrast:.7+r()*.7,material:['none','invert','ink','glow'][Math.floor(r()*4)]}}
export function randomSpatial(r){const s=r()<.5?randomSymmetry(r):randomTransform(r);return isStructured(s)&&r()<.3?{mode:'sequence',steps:[randomSymmetry(r),s]}:s;}
export function mapSpace(u,v,s){
 if(s?.mode==='sequence'){const map=(x,y)=>{for(const step of [...s.steps].reverse()){const p=mapSpace(x,y,step);if(p.valid===false)return null;x=p.u;y=p.v;}return [x,y];};return {...mappedJacobian(map,u,v),cell:0,parity:0};}
 if(isStructured(s)&&s.mode!=='sequence')return {...spatialJacobian(s)(u,v),cell:0,parity:0};
 if(!s)return {u,v,cell:0,parity:0,a:1,b:0,c:0,d:1};
 const angle=s.angle??0,co=Math.cos(angle),si=Math.sin(angle);let x=co*u+si*v,y=-si*u+co*v,a=1,b=0,c=0,d=1,cell=0;
 const count=clamp(Math.round(s.count??4),2,12),rows=clamp(Math.round(s.rows??count),2,12);
 if(s.mode==='mirrorX'||s.mode==='mirrorXY'){a=x<0?-.5:.5;cell+=x<0?1:0;x=Math.abs(x)*2-.5}
 if(s.mode==='mirrorY'||s.mode==='mirrorXY'){d=y<0?-.5:.5;cell+=y<0?1:0;y=Math.abs(y)*2-.5}
 // Legacy repetition modes remain renderable for saved artwork.
 if(['tile','brick','glide'].includes(s.mode)){
  const row=Math.floor((y+.5)*rows),shift=s.mode==='brick'?mod(row,2)*.5:0,col=Math.floor((x+.5)*count+shift);
  x=mod((x+.5)*count+shift,1)-.5;y=mod((y+.5)*rows,1)-.5;cell=col+row;a=1/count;d=1/rows;
  if(s.mode==='glide'&&mod(col,2)){y=-y;d=-1/rows}
 }
 if(s.mode==='rotate'||s.mode==='dihedral'){
  const sector=2*Math.PI/count,theta=Math.atan2(y,x),k=Math.floor((theta+sector/2)/sector),rot=k*sector,cc=Math.cos(rot),ss=Math.sin(rot);
  const xx=cc*x+ss*y,yy=-ss*x+cc*y;x=xx;y=yy;a=cc;b=-ss;c=ss;d=cc;cell=k;
  if(s.mode==='dihedral'&&y<0){y=-y;b=-b;d=-d;cell=k*2+1}else if(s.mode==='dihedral')cell=k*2;
 }
 return {u:x,v:y,cell,parity:mod(cell,2),a:co*a-si*c,b:co*b-si*d,c:si*a+co*c,d:si*b+co*d};
}
// Clamped bilinear sampling avoids wrapping opposite edges at mirror seams.
export function readGrid(src,n,u,v,channels=1,c=0){const x=clamp((u+.5)*n-.5,0,n-1),y=clamp((v+.5)*n-.5,0,n-1),ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,at=(xx,yy)=>src[(yy*n+xx)*channels+c];return (at(ix,iy)*(1-fx)+at(Math.min(n-1,ix+1),iy)*fx)*(1-fy)+(at(ix,Math.min(n-1,iy+1))*(1-fx)+at(Math.min(n-1,ix+1),Math.min(n-1,iy+1))*fx)*fy}
export function transformScalar(src,n,s){if(!s)return src;if(s.mode==='sequence')return s.steps.reduce((a,t)=>transformScalar(a,n,t),src);const accelerated=gpuTransformScalar(src,n,s);if(accelerated)return accelerated;if(isStructured(s))return resampleSpatial(src,n,s);
 // A rotated mirror can overshoot the source by at most sqrt(2)-1.
 // Reflect only that overshoot before the one bilinear read.
 const reflect=s.scalarBoundary==='mirror'&&['mirrorX','mirrorY','mirrorXY'].includes(s.mode);
 const fold=t=>t>.5?1-t:t<-.5?-1-t:t;
 const out=new Float32Array(src.length);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const p=mapSpace((x+.5)/n-.5,(y+.5)/n-.5,s);
  out[y*n+x]=reflect?readGrid(src,n,fold(p.u),fold(p.v)):readGrid(src,n,p.u,p.v);
 }
 return out
}
export function transformVectors(u,v,n,s){if(!s)return {u,v};if(s.mode==='sequence')return s.steps.reduce((a,t)=>transformVectors(a.u,a.v,n,t),{u,v});if(isStructured(s))return gpuTransformVectors(u,v,n,s)??resampleVectors(u,v,n,s);const uu=new Float32Array(u.length),vv=new Float32Array(v.length);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const p=mapSpace((x+.5)/n-.5,(y+.5)/n-.5,s),i=y*n+x,ux=readGrid(u,n,p.u,p.v),vy=readGrid(v,n,p.u,p.v);uu[i]=p.a*ux+p.b*vy;vv[i]=p.c*ux+p.d*vy}return {u:uu,v:vv}}
function segment(x,y,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);return Math.hypot(x-ax-t*dx,y-ay-t*dy)}
function polygon(x,y,points){let inside=false,d=Infinity;for(let i=0,j=points.length-1;i<points.length;j=i++){const [ax,ay]=points[i],[bx,by]=points[j];d=Math.min(d,segment(x,y,ax,ay,bx,by));if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside}return inside?-d:d}
function box(x,y,w,h){const a=Math.abs(x)-w,b=Math.abs(y)-h;return Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(Math.max(a,b),0)}
const polygonCache=new Map();
export function sdf(shape,x,y,detail=.5){
 const radius=.24;
 switch(shape){
 case'circle':return Math.hypot(x,y)-radius;
 case'box':return box(x,y,.26,.17);
 case'roundedBox':return box(x,y,.22,.14)-.04;
 case'capsule':return segment(x,y,-.2,0,.2,0)-.09;
 case'ring':return Math.abs(Math.hypot(x,y)-.22)-.035;
 case'cross':return Math.min(box(x,y,.08,.28),box(x,y,.28,.08));
 case'diamond':return polygon(x,y,[[0,-.32],[.22,0],[0,.32],[-.22,0]]);
 case'crescent':return Math.max(Math.hypot(x,y)-.27,-(Math.hypot(x-.12,y+.02)-.24));
 case'heart':{let points=polygonCache.get('heart');if(!points){points=[];for(let i=0;i<40;i++){const t=i/40*Math.PI*2;points.push([.018*16*Math.sin(t)**3,-.018*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))]) }polygonCache.set('heart',points)}return polygon(x,y,points)}
 default:{const sides={triangle:3,pentagon:5,hexagon:6,octagon:8,star:5}[shape]??6,count=shape==='star'?sides*2:sides,key=shape+':'+detail;let points=polygonCache.get(key);if(!points){points=[];for(let i=0;i<count;i++){const angle=i/count*2*Math.PI-Math.PI/2,r=shape==='star'&&i%2?radius*(.3+detail*.4):radius;points.push([Math.cos(angle)*r,Math.sin(angle)*r]) }polygonCache.set(key,points);if(polygonCache.size>128)polygonCache.delete(polygonCache.keys().next().value)}return polygon(x,y,points)}
 }
}
// Apply after rendering so geometry, lighting and stochastic particle traces
// all share the same symmetry. Optional second material is selected by copy ID.
export function transformImage(rgb,alpha,n,s,alternate=null){if(!s)return {rgb,alpha};if(s.mode==='sequence')return s.steps.reduce((a,t)=>transformImage(a.rgb,a.alpha,n,t,alternate),{rgb,alpha});if(isStructured(s))return gpuTransformImage(rgb,alpha,n,s,null)??{rgb:resampleSpatial(rgb,n,s,3),alpha:alpha?resampleSpatial(alpha,n,s):null};if(s.colors&&s.variation==='alternate')alternate=recolor(rgb,s.colors);if(typeof alternate==='function')alternate=s.variation==='alternate'?alternate(rgb,s):null;const accelerated=gpuTransformImage(rgb,alpha,n,s,alternate);if(accelerated)return accelerated;const out=new Float32Array(rgb.length),coverage=alpha?new Float32Array(alpha.length):null;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const p=mapSpace((x+.5)/n-.5,(y+.5)/n-.5,s),i=y*n+x,odd=s.variation==='alternate'&&p.parity,source=odd&&alternate?alternate:rgb;let col=[0,1,2].map(c=>readGrid(source,n,p.u,p.v,3,c));
  if(odd){const contrast=s.contrast??1;col=col.map(v=>clamp((v-.5)*contrast+.5,0,1));if(s.material==='invert')col=col.map(v=>1-v);if(s.material==='ink')col=col.map(v=>Math.floor(v*5)/4);if(s.material==='glow')col=col.map(v=>Math.sqrt(Math.max(0,v)));}
  for(let c=0;c<3;c++)out[i*3+c]=col[c];if(coverage)coverage[i]=readGrid(alpha,n,p.u,p.v);
 }return {rgb:out,alpha:coverage};
}

export function recolor(rgb,palette){const colors=palette.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)),out=new Float32Array(rgb.length);for(let i=0;i<rgb.length;i+=3){const t=clamp((rgb[i]*.2126+rgb[i+1]*.7152+rgb[i+2]*.0722)*4,0,3.999),j=Math.floor(t),f=t-j;for(let c=0;c<3;c++)out[i+c]=colors[j][c]*(1-f)+colors[j+1][c]*f}return out}
