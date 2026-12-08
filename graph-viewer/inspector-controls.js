import {generatorControls} from './generator-controls.js';
// Inspector-only defaults. Never modify the recipe or renderer inputs.
export function warpControls(w){
 const p={type:w.type,amount:.5,reverse:false,cx:0,cy:0};
 if(!['twist','pinch','ripple'].includes(w.type))p.angle=0;
 if(['ripple','wave','noise'].includes(w.type))p.frequency=.5;
 if(['ripple','wave'].includes(w.type))p.phase=0;
 if(w.type==='noise')p.seed=0;
 return {...p,...w};
}
export function mappingControls(s){
 const mode=s.mode,p={mode,angle:0};
 if(['rotate','dihedral','tile','brick','glide'].includes(mode))p.count=4;
 if(['tile','brick','glide'].includes(mode))p.rows=s.count??4;
 const structured={kelvin:{radius:.3},mobius:{variant:'disk',strength:.35,direction:0},logPolar:{radius:.22,ratio:2,sectors:1,spiral:0},wallpaper:{frequency:3,group:'p6m'},hyperbolic:{view:'disk',p:5,q:4},joukowski:{radius:.2,direction:'inverse'}};
 if(structured[mode])Object.assign(p,{cx:0,cy:0,zoom:1,boundary:mode==='logPolar'?'repeat':'mirror'},structured[mode]);
 return {...p,...s};
}
export function inspectorControls(node){
 if(node.op==='isocontour')return {isoLevel:.5,width:.002,...node.params};
 if(node.op==='distanceTransform')return {threshold:.5,...node.params};
 let p=generatorControls(node)??{...node.params};
 if(node.pipeline){
  if(node.op==='deform')p={boundary:'repeat',...p};
  if(['glaze','relief','iridescent'].includes(node.op))p={amount:1,...(node.op==='relief'?{light:.25}:node.op==='iridescent'?{frequency:.5}:{}),...p};
 }
 if(node.op==='deform'&&p.type)p=warpControls(p);
 if(['symmetry','transform','vectorTransform'].includes(node.op)&&p.mode&&p.mode!=='sequence')p=mappingControls(p);
 return p;
}
