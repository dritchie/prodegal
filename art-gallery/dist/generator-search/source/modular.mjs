import {sourceNode} from './engine/guided-abstractions.js';

const normalize=a=>({op:'normalize',a});
const distance=a=>normalize({op:'distanceTransform',a,threshold:.3});
const noise=(seed,frequency)=>({...sourceNode('fbm',seed),frequency});
export const styles=['sculptural','painterly','illustrative','graphic','atmospheric'];
// Relative suitability in styles order. Forced columns are experimental controls.
const affinity={
 streets:[0,1,5,4,0],
 folds:[0,6,3,1,0],
 islands:[1,4,3,2,0],
 facets:[1,1,6,2,0],
 estuary:[0,5,0,0,5]
};
function draw(seed,salt){
 let x=(seed^salt)>>>0;
 x=Math.imul(x^(x>>>16),0x7feb352d);
 x=Math.imul(x^(x>>>15),0x846ca68b);
 return ((x^(x>>>16))>>>0)/4294967296;
}
export function plan(seed,style){
 const name=Object.keys(affinity)[Math.floor(draw(seed,731)*Object.keys(affinity).length)];
 if(style==='mixed'){
  let t=draw(seed,3391)*10;
  style=styles[affinity[name].findIndex(w=>(t-=w)<0)];
 }
 if(!styles.includes(style))throw Error('Invalid rendering treatment');
 return {name,style};
}
export function layout(name,seed){
 const guide=noise((seed^131)>>>0,1.65);
 switch(name){
 case 'streets':return distance({...sourceNode('tiles',seed,guide),gridSize:3+seed%5,strokeWidth:.01,connectionProbability:.25+.5*draw(seed,81)});
 case 'folds':return normalize({...sourceNode('waves',seed),frequency:2,planeFrequency:3,radialAmplitude:0,planeAmplitude:.46,modulation:.6});
 case 'islands':return distance({op:'isocontour',a:normalize(guide),isoLevel:.48,width:.008});
 case 'facets':return normalize({op:'cells',seed,siteCount:5+seed%12,distanceMode:'boundaries'});
 case 'estuary':return normalize({op:'advect',a:guide,flow:{op:'curl',field:noise(seed,3),amount:.8},steps:9,stepSize:.9});
 default:throw Error('Unknown layout');
 }
}
function render(field,style,seed,[,b,m,d,e]){
 const a='#111016', colors=[a,b,m,d,e];
 const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
 const levels=3+seed%4;
 const steps={op:'terrace',a:field,levels};
 switch(style){
 case 'illustrative':{
  const mask={op:'patternChannel',channel:'coverage',source:{op:'contourBands',field,seed,lineFrequency:levels,lineWidth:.22,lineSharpness:28,baseCoverage:0}};
  return [plate(steps,[b,m,d,e,b]),plate(field,[a,a,a,a,a],mask)];
 }
 case 'graphic':return [plate(steps,[a,m,b,e,d])];
 case 'sculptural':return [{...plate(field,colors),treatment:'relief',slopeStrength:4,ambient:.55,diffuse:.7,specular:.27,shininess:14}];
 case 'painterly':return [plate({op:'advect',a:field,flow:{op:'curl',field:noise((seed^913)>>>0,16),amount:.8},steps:7,stepSize:.8},colors)];
 case 'atmospheric':return [{...plate(field,colors),pipeline:[{op:'soften',amount:.95,blurRadius:.035,secondaryRadius:.066}]}];
 }
}
export function applyModular(g,c,variant){
 if((c.marks??c.appearance)!=='contours'||g.pipeline?.length)return false;
 if(variant==='selective'){
  if(!['cells','terrain'].includes(c.field)||draw(g.seed,712)<.33)return false;
  variant='mixed';
 }
 const seed=g.seed>>>0,{name,style}=plan(seed,variant);
 g.layers=render(layout(name,seed),style,seed,g.layers.at(-1).colors);
 return true;
}
