import {deformationSettings} from './operation-settings.js';
// Inverse coordinate maps: evaluate the original shape at the mapped point.
// These deform implicit surfaces; the resulting value is not an exact Euclidean SDF.
export const WARP_TYPES=['twist','bend','taper','pinch','ripple','wave','noise','displace','curl','flow'];
export const WARP_LABELS={twist:'Radial twist',bend:'Parabolic bend',taper:'Variable taper',pinch:'Radial pinch',ripple:'Radial ripples',wave:'Crossed sine warp',noise:'Turbulent coordinates',displace:'Field displacement',curl:'Field curl warp',flow:'Fluid coordinate advection'};
const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
export const activeCoordinateWarps=warps=>warps.slice(0,3).filter(w=>(w.amount??.5)>0);
export function coordinateMapper(warps=[],{noise,scalar,velocity}={}){
 const maps=activeCoordinateWarps(warps).map(w=>{
  const cfg=deformationSettings(w),strength=limit(w.amount??.5,0,1),a=strength*(w.reverse?-1:1),f=1+limit(w.frequency??.5,0,1)*7,phase=(w.phase??0)*Math.PI*2,angle=(w.angle??0)*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle),cx=w.cx??0,cy=w.cy??0;
  const driver=['displace','curl'].includes(w.type)?scalar(w.driver):null,flow=w.type==='flow'?velocity(w.flow):null;
  return (u,v)=>{
   if(!strength)return [u,v];
   let x=c*(u-cx)+s*(v-cy),y=-s*(u-cx)+c*(v-cy),xx=x,yy=y;
   const radius=Math.hypot(x,y);
   switch(w.type){
    case'twist':{const t=a*8*Math.exp(-radius*radius*cfg.falloff),co=Math.cos(t),si=Math.sin(t);xx=co*x-si*y;yy=si*x+co*y;break;}
    case'bend':xx=x+a*2*y*y;break;
    case'taper':xx=x*Math.exp(limit(a*2*y,-2,2));break;
    case'pinch':{const factor=Math.exp(a*1.6*Math.exp(-radius*radius*cfg.falloff));xx=x*factor;yy=y*factor;break;}
    case'ripple':{const factor=1+a*.55*Math.sin(radius*f*6+phase);xx=x*factor;yy=y*factor;break;}
    case'wave':xx=x+a*.17*Math.sin(y*f*6+phase);yy=y+a*.17*Math.sin(x*f*6-phase);break;
    case'noise':xx=x+a*.5*(noise(x*f+17,y*f+31,w.seed??0,cfg)-.5);yy=y+a*.5*(noise(x*f+53,y*f+7,(w.seed??0)+83,cfg)-.5);break;
    case'displace':xx=x+a*.45*(driver(x,y)-.5);yy=y+a*.45*(driver(x+cfg.offsetX,y+cfg.offsetY)-.5);break;
    case'curl':{const e=.008;for(let k=0;k<cfg.integrationSteps;k++){const dx=(driver(xx+e,yy)-driver(xx-e,yy))/(2*e),dy=(driver(xx,yy+e)-driver(xx,yy-e))/(2*e),norm=Math.max(1,Math.hypot(dx,dy));xx+=a*cfg.integrationDistance*dy/norm;yy-=a*cfg.integrationDistance*dx/norm;}break;}
    case'flow':{ // Midpoint backtracing through the frozen, projected velocity field.
     const dt=a*cfg.integrationDistance/cfg.integrationSteps;for(let k=0;k<cfg.integrationSteps;k++){const [vx,vy]=flow(xx,yy),[mx,my]=flow(xx-dt*vx*.5,yy-dt*vy*.5);xx-=dt*mx;yy-=dt*my;}break;
    }
   }
   return [limit(c*xx-s*yy+cx,-8,8),limit(s*xx+c*yy+cy,-8,8)];
  };
 });
 return (u,v)=>{for(const map of maps)[u,v]=map(u,v);return [u,v]};
}
