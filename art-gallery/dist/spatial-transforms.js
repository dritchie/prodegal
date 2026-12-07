// Structured pullback maps: output coordinates -> coordinates in the source.
// No random displacement. Parameters and view domains are in artwork units.
export const SPATIAL_TRANSFORMS=['kelvin','mobius','logPolar','wallpaper','hyperbolic','joukowski'];
export const SPATIAL_LABELS={kelvin:'Circle inversion',mobius:'Möbius mapping',logPolar:'Scale / spiral repetition',wallpaper:'Wallpaper symmetry',hyperbolic:'Hyperbolic symmetry',joukowski:'Joukowski mapping'};
export const isStructured=s=>!!s&&(SPATIAL_TRANSFORMS.includes(s.mode)||s.mode==='sequence');
const tau=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mod=(x,n=1)=>((x%n)+n)%n;
const value=(s,k,d,a=-Infinity,b=Infinity)=>clamp(Number.isFinite(s[k])?s[k]:d,a,b);
const divide=(x,y,a,b)=>{const d=a*a+b*b;return d<1e-20?null:[(x*a+y*b)/d,(y*a-x*b)/d]};
const mm=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3]];
const cm=z=>[z[0],-z[1],z[1],z[0]];
const circleJ=(x,y,k)=>{const d=x*x+y*y;return [k*(1-2*x*x/d),-2*k*x*y/d,-2*k*x*y/d,k*(1-2*y*y/d)];};
const complexDerivative=(x,y,k=1)=>cm(divide(k,0,x*x-y*y,2*x*y)??[0,0]);
export function randomTransform(r){const mode=SPATIAL_TRANSFORMS[Math.floor(r()*SPATIAL_TRANSFORMS.length)],s={mode,angle:(r()-.5)*tau,cx:(r()-.5)*.5,cy:(r()-.5)*.5,zoom:.8+r()*.5};
 if(mode==='kelvin')Object.assign(s,{radius:.18+r()*.22,boundary:'mirror'});
 if(mode==='mobius')Object.assign(s,{variant:r()<.65?'disk':'plane',strength:.15+r()*.5,direction:r()*tau,boundary:'mirror'});
 if(mode==='logPolar')Object.assign(s,{ratio:1.5+r()*2,radius:.22,sectors:1+Math.floor(r()*4),spiral:r()<.4?0:(r()<.5?-1:1)*(.2+r()*.6),boundary:'repeat'});
 if(mode==='wallpaper')Object.assign(s,{group:['p4g','p3m1','p6m'][Math.floor(r()*3)],frequency:2+r()*3,boundary:'mirror'});
 if(mode==='hyperbolic')Object.assign(s,{view:['disk','halfPlane','strip'][Math.floor(r()*3)],p:[5,6,7][Math.floor(r()*3)],q:4,cx:0,cy:0,zoom:1,boundary:'mirror'});
 if(mode==='joukowski')Object.assign(s,{radius:.12+r()*.16,direction:'forward',boundary:'mirror'});
 return s;
}
export function spatialLabel(s){return s?.mode==='sequence'?s.steps.map(spatialLabel).join(' → '):SPATIAL_LABELS[s?.mode]?(SPATIAL_LABELS[s.mode]+(s.group?' '+s.group:s.view?' ('+s.view+')':'')):(s?.mode??'Identity');}
export function spatialFeatures(s,add){if(!s)return;if(s.mode==='sequence'){for(const step of s.steps??[])spatialFeatures(step,add);return;}if(SPATIAL_TRANSFORMS.includes(s.mode)){add(`transform:${s.mode}`);if(s.group)add(`wallpaper:${s.group}`);if(s.view)add(`hyperbolic:${s.view}`);if(s.mode==='logPolar')add(s.spiral?'repeat:spiral':'repeat:scale');}else add(`symmetry:${s.mode}`);}
// Wallpaper groups act on a torus. Select one representative of the finite
// point-group orbit; the glide in p4g includes a half-lattice translation.
// p3m1 uses the mirror family through ALL threefold centers (not p31m).
const h=Math.sqrt(3)/2;
const rotations={3:[[1,0],[-.5,h],[-.5,-h]],4:[[1,0],[0,1],[-1,0],[0,-1]],6:[[1,0],[.5,h],[-.5,h],[-1,0],[-.5,-h],[.5,-h]]};
const latticePhase=x=>Math.abs(x-Math.round(x))<1e-6?0:mod(x);
function wallpaper(x,y,group,differential=false){let best=null,bestJ,sumInverse=[0,0,0,0],copies=0;const order=group==='p3m1'?3:group==='p6m'?6:4;
 for(let flip=0;flip<2;flip++)for(let k=0;k<order;k++){
  let a=x,b=y,f=[1,0,0,1];if(flip){if(group==='p3m1'){a=-a;f[0]=-1;}else{b=-b;f[3]=-1;}if(group==='p4g'){a+=.5;b+=.5;}}
  const [c,t]=rotations[order][k],u=c*a-t*b,v=t*a+c*b,lattice=group==='p4g'?[1,0,0,1]:[1,-1/Math.sqrt(3),0,2/Math.sqrt(3)];
  const py=latticePhase(group==='p4g'?v:v*2/Math.sqrt(3)),px=latticePhase(group==='p4g'?u:u-v/Math.sqrt(3));
  const candidate=differential?mm(lattice,mm([c,-t,t,c],f)):null;
  if(!best||px<best[0]-1e-6||Math.abs(px-best[0])<1e-6&&py<best[1]-1e-6){best=[px,py];if(differential){bestJ=candidate;sumInverse=[0,0,0,0];copies=0;}}
  if(differential&&Math.abs(px-best[0])<1e-6&&Math.abs(py-best[1])<1e-6){const det=candidate[0]*candidate[3]-candidate[1]*candidate[2],inv=[candidate[3]/det,-candidate[1]/det,-candidate[2]/det,candidate[0]/det];sumInverse=sumInverse.map((v,i)=>v+inv[i]);copies++;}
 }const result=[best[0]-.5,best[1]-.5];if(differential){result.j=bestJ;result.projection=mm(bestJ,sumInverse.map(v=>v/copies));}return result;
}
function hyperbolic(x,y,s,differential=false){
 let z,j=[1,0,0,1];
 if(s.view==='halfPlane'){const h=(y+.52)*3;if(h<=0)return null;z=divide(x*3,h-1,x*3,h+1);if(differential)j=mm(cm([0,6]),complexDerivative(x*3,h+1));}
 else if(s.view==='strip'){if(Math.abs(y)>=.5)return null;const a=Math.exp(clamp(x*4,-30,30)),t=Math.PI*(y+.5);const wx=a*Math.cos(t),wy=a*Math.sin(t);z=divide(wx,wy-1,wx,wy+1);if(differential)j=mm(mm(cm([0,2]),complexDerivative(wx,wy+1)),mm(cm([wx,wy]),[Math.abs(x*4)<30?4:0,0,0,Math.PI]));}
 else {z=[x/.49,y/.49];if(differential)j=[1/.49,0,0,1/.49];}
 if(!z||Math.hypot(...z)>=1-1e-9)return null;
 const p=Math.round(value(s,'p',5,3,12)),q=Math.round(value(s,'q',4,3,12)),a=Math.PI/p;
 if(1/p+1/q>=.5)return null;
 // Orthogonality gives R²=d²−1; the angle at the other vertex
 // requires cos(π/q)=d sin(π/p)/R.
 const cb=Math.cos(Math.PI/q),sa=Math.sin(a),d=cb/Math.sqrt(cb*cb-sa*sa),rr=d*d-1;
 let [u,v]=z,settled=false;
 for(let i=0;i<80;i++){
  const raw=Math.atan2(v,u);let theta=mod(raw,2*a);if(Math.min(theta,2*a-theta)<1e-6)theta=0;else if(Math.abs(theta-a)<1e-6)theta=a;const angle=theta>a?2*a-theta:theta,r=Math.hypot(u,v);if(differential){const reflected=theta>a,t=reflected?angle+raw:angle-raw,c=Math.cos(t),sn=Math.sin(t);j=mm(reflected?[c,sn,sn,-c]:[c,-sn,sn,c],j);}u=r*Math.cos(angle);v=r*Math.sin(angle);
  const dist=(u-d)**2+v*v;if(dist>=rr-1e-7){settled=true;break;}const k=rr/dist;if(differential)j=mm(circleJ(u-d,v,k),j);u=d+(u-d)*k;v*=k;
 }
 if(!settled)return null;
 // Affinely fit the fundamental triangle's bounding box to the source.
 const vertex=d*Math.cos(a)-Math.sqrt(Math.max(0,d*d*Math.cos(a)**2-1));
 const fx=1/(vertex*Math.cos(a)),fy=1/(vertex*Math.sin(a)),result=[u*fx-.5,v*fy-.5];
 if(differential){result.j=mm([fx,0,0,fy],j);let projection=[1,0,0,1],seams=0;const tangent=(nx,ny)=>{projection=mm([1-nx*nx,-nx*ny,-nx*ny,1-ny*ny],projection);seams++;};if(Math.abs(v)<2e-5)tangent(0,1);if(Math.abs(-u*Math.sin(a)+v*Math.cos(a))<2e-5)tangent(-Math.sin(a),Math.cos(a));const dx=u-d,rrr=Math.hypot(dx,v);if(Math.abs(rrr-Math.sqrt(rr))<2e-5)tangent(dx/rrr,v/rrr);result.projection=seams>1?[0,0,0,0]:mm(mm([fx,0,0,fy],projection),[1/fx,0,0,1/fy]);}return result;
}
export function spatialMap(s,differential=false){
 const angle=value(s,'angle',0),co=Math.cos(angle),si=Math.sin(angle),cx=value(s,'cx',0),cy=value(s,'cy',0),zoom=value(s,'zoom',1,.1,10);
 return (u,v)=>{
  let x=(co*(u-cx)+si*(v-cy))/zoom,y=(-si*(u-cx)+co*(v-cy))/zoom,z,j=[co/zoom,si/zoom,-si/zoom,co/zoom];
  switch(s.mode){
   case'kelvin':{const d=x*x+y*y;if(d<1e-20)return null;const k=value(s,'radius',.3,.01,2)**2/d;if(differential)j=mm(mm([co,-si,si,co],circleJ(x,y,k)),j);z=[cx+co*x*k-si*y*k,cy+si*x*k+co*y*k];break;}
   case'mobius':{const t=value(s,'direction',0),strength=value(s,'strength',.35,0,.85),a=strength*Math.cos(t),b=strength*Math.sin(t);if(s.variant==='plane'){const dx=1+a*x-b*y,dy=a*y+b*x;z=divide(x,y,dx,dy);if(differential)j=mm(complexDerivative(dx,dy),j);}else{const dx=1-2*(a*x+b*y),dy=2*(b*x-a*y);z=divide(2*x-a,2*y-b,dx,dy);if(differential)j=mm(complexDerivative(dx,dy,1-a*a-b*b),j);if(z)z=z.map(k=>k*.5);}break;}
   case'logPolar':{const r=Math.hypot(x,y);if(r<1e-12)return null;const t=Math.log(r/value(s,'radius',.22,.01,2))/Math.log(value(s,'ratio',2,1.1,10));const sectors=Math.round(value(s,'sectors',1,1,12)),spiral=value(s,'spiral',0,-3,3);z=[t,Math.atan2(y,x)/tau*sectors-spiral*t];if(differential){const ax=x/(r*r*Math.log(value(s,'ratio',2,1.1,10))),ay=y/(r*r*Math.log(value(s,'ratio',2,1.1,10)));j=mm([ax,ay,-sectors*y/(tau*r*r)-spiral*ax,sectors*x/(tau*r*r)-spiral*ay],j);}break;}
   case'wallpaper':{const f=value(s,'frequency',3,.5,12);z=wallpaper(x*f,y*f,s.group??'p6m',differential);if(differential)j=mm(z.j.map(v=>v*f),j);break;}
   case'hyperbolic':z=hyperbolic(x,y,s,differential);if(differential&&z)j=mm(z.j,j);break;
   case'joukowski':{const a=value(s,'radius',.2,.01,1)**2;if(s.direction==='forward'){const d=x*x+y*y;if(d<1e-20)return null;z=[x+a*x/d,y-a*y/d];if(differential){const f=divide(a,0,x*x-y*y,2*x*y);j=mm(cm([1-f[0],-f[1]]),j);}}else{const re=x*x-y*y-4*a,im=2*x*y,r=Math.hypot(re,im),root=Math.sqrt(Math.max(0,(r+Math.abs(re))/2)),sx=re>=0?root:root?Math.abs(im)/(2*root):0,sy=re>=0?(root?im/(2*root):0):(im<0?-root:root);const z1=[(x+sx)/2,(y+sy)/2],z2=[(x-sx)/2,(y-sy)/2];z=Math.hypot(...z1)>=Math.hypot(...z2)?z1:z2;if(differential){const f=divide(a,0,z[0]*z[0]-z[1]*z[1],2*z[0]*z[1]);j=mm(cm(f?(divide(1,0,1-f[0],-f[1])??[0,0]):[0,0]),j);}}break;}
   default:throw new Error(`Unknown spatial transform ${s.mode}`);
  }
  if(z&&differential)z.j=j;return z&&z.every(Number.isFinite)?z:null;
 };
}
export function mappedJacobian(map,u,v,e=1e-5){const p=map(u,v);if(!p)return {u:0,v:0,a:0,b:0,c:0,d:0,valid:false};const x=map(u+e,v),y=map(u,v+e);if(!x||!y)return {u:p[0],v:p[1],a:0,b:0,c:0,d:0,valid:true};const a=(x[0]-p[0])/e,b=(y[0]-p[0])/e,c=(x[1]-p[1])/e,d=(y[1]-p[1])/e,det=a*d-b*c;return {u:p[0],v:p[1],a:Math.abs(det)>1e-10?d/det:0,b:Math.abs(det)>1e-10?-b/det:0,c:Math.abs(det)>1e-10?-c/det:0,d:Math.abs(det)>1e-10?a/det:0,valid:true};}
function pyramid(src,n,channels){
 const levels=[{data:src,n}];
 while(n>1){
  const prev=levels.at(-1),size=Math.max(1,Math.floor(n/2)),data=new Float32Array(size*size*channels),scale=n/size;
  // Area-weighted reduction keeps odd-sized preview/export grids aligned and
  // makes the final texel the true mean rather than overweighting edge pixels.
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const x0=x*scale,x1=(x+1)*scale,y0=y*scale,y1=(y+1)*scale;
   for(let yy=Math.floor(y0);yy<Math.ceil(y1);yy++)for(let xx=Math.floor(x0);xx<Math.ceil(x1);xx++){
    if(xx>=n||yy>=n)continue;
    const weight=(Math.min(x1,xx+1)-Math.max(x0,xx))*(Math.min(y1,yy+1)-Math.max(y0,yy))/(scale*scale);
    for(let c=0;c<channels;c++)data[(y*size+x)*channels+c]+=prev.data[(yy*n+xx)*channels+c]*weight;
   }
  }
  levels.push({data,n:size});n=size;
 }
 return levels;
}
function sample(level,u,v,c,channels,boundary){const {n,data}=level;const coord=k=>boundary==='repeat'?mod(k,n):boundary==='transparent'?k:((k=mod(k,n*2))<n?k:2*n-1-k);const x=(u+.5)*n-.5,y=(v+.5)*n-.5,ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;const at=(a,b)=>{a=coord(a);b=coord(b);return a<0||b<0||a>=n||b>=n?0:data[(b*n+a)*channels+c];};return (at(ix,iy)*(1-fx)+at(ix+1,iy)*fx)*(1-fy)+(at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx)*fy;}
// Mip filtering bounds work per pixel even arbitrarily close to an inversion
// pole. Invalid points use the source mean (or zero for transparent boundaries).
// A render-local lookup preserves double-precision mapping/LOD calculations and
// shares them across every bundle channel. It owns no source image or mip data.
export function prepareSpatial(n,s,mapOverride=null){
 const map=mapOverride??spatialMap(s),coords=new Float64Array(n*n*3),valid=new Uint8Array(n*n),step=.25/n;let levels=1;for(let size=n;size>1;size=Math.max(1,Math.floor(size/2)))levels++;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,u=(x+.5)/n-.5,v=(y+.5)/n-.5,p=map(u,v);if(!p)continue;valid[i]=1;coords[i*3]=p[0];coords[i*3+1]=p[1];const px=map(u+step,v),py=map(u,v+step),foot=px&&py?Math.max(Math.hypot(px[0]-p[0],px[1]-p[1]),Math.hypot(py[0]-p[0],py[1]-p[1]))/step:2**levels;coords[i*3+2]=clamp(Math.log2(Math.max(1,foot)),0,levels-1);}
 return {n,s,coords,valid};
}
export function resampleSpatial(src,n,s,channels=1,mapOverride=null,prepared=null){
 const plan=prepared??prepareSpatial(n,s,mapOverride),levels=pyramid(src,n,channels),out=new Float32Array(src.length),boundary=s.boundary??(s.mode==='logPolar'?'repeat':'mirror'),last=levels.at(-1);
 for(let j=0;j<n*n;j++){const i=j*channels;if(!plan.valid[j]){for(let c=0;c<channels;c++)out[i+c]=s.mode==='hyperbolic'||boundary==='transparent'?0:last.data[c];continue;}const u=plan.coords[j*3],v=plan.coords[j*3+1],lod=plan.coords[j*3+2],lo=Math.floor(lod),hi=Math.min(lo+1,levels.length-1),f=lod-lo;for(let c=0;c<channels;c++)out[i+c]=sample(levels[lo],u,v,c,channels,boundary)*(1-f)+sample(levels[hi],u,v,c,channels,boundary)*f;}
 return out;
}
export function vectorMap(s){const raw=spatialMap(s),boundary=s.boundary??(s.mode==='logPolar'?'repeat':'mirror');return (u,v)=>{const p=raw(u,v);if(!p)return null;if(boundary==='transparent')return p.some(x=>Math.abs(x)>.5)?null:p;return p.map(x=>{if(boundary==='repeat')return mod(x+.5)-.5;const t=mod(x+.5,2);return t<1?t-.5:1.5-t;});};}
export function spatialJacobian(s){const map=spatialMap(s,true),boundary=s.boundary??(s.mode==='logPolar'?'repeat':'mirror');return (u,v)=>{const p=map(u,v),zero={u:0,v:0,a:0,b:0,c:0,d:0,valid:false};if(!p||boundary==='transparent'&&p.some(x=>Math.abs(x)>.5))return zero;let j=p.j,projection=p.projection??[1,0,0,1];if(boundary==='mirror'){const signs=p.map(x=>mod(x+.5,2)<1?1:-1);j=mm([signs[0],0,0,signs[1]],j);const tangent=p.map(x=>Math.abs(x+.5-Math.round(x+.5))<2e-6?0:1);projection=mm([tangent[0],0,0,tangent[1]],projection);}const det=j[0]*j[3]-j[1]*j[2];if(!Number.isFinite(det)||Math.abs(det)<1e-10)return {...zero,u:p[0],v:p[1]};const inverse=mm([j[3]/det,-j[1]/det,-j[2]/det,j[0]/det],projection);return {u:p[0],v:p[1],a:inverse[0],b:inverse[1],c:inverse[2],d:inverse[3],valid:true};};}
export function resampleVectors(u,v,n,s){const uu=resampleSpatial(u,n,s),vv=resampleSpatial(v,n,s),map=spatialJacobian(s);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,p=map((x+.5)/n-.5,(y+.5)/n-.5),a=uu[i],b=vv[i];uu[i]=clamp(p.a*a+p.b*b,-1e4,1e4);vv[i]=clamp(p.c*a+p.d*b,-1e4,1e4);}return {u:uu,v:vv};}
