import {operationSettings,deformationSettings} from '../art-gallery/dist/operation-settings.js';
import {generatorControls} from './generator-controls.js';
// Inspector-only defaults. Never modify the recipe or renderer inputs.
export function warpControls(w){
 const p={type:w.type,amount:.5,reverse:false,cx:0,cy:0};
 if(!['twist','pinch','ripple'].includes(w.type))p.angle=0;
 if(['ripple','wave','noise'].includes(w.type))p.frequency=.5;
 if(['ripple','wave'].includes(w.type))p.phase=0;
 if(w.type==='noise')p.seed=0;
 return {...p,angle:0,frequency:.5,phase:0,seed:0,...w,...deformationSettings(w)};
}
export function mappingControls(s){
 const mode=s.mode,p={mode,angle:0};if(['mirrorX','mirrorY','mirrorXY','rotate','dihedral','tile','brick','glide'].includes(mode))Object.assign(p,{count:4,rows:s.count??4,variation:'none',paletteOffset:1,contrast:1,material:'none'});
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
 const audited=operationControls(node);if(audited)return audited;
 if(node.pipeline){
  if(node.op==='deform')p={boundary:'repeat',...p};
  if(['glaze','relief','iridescent'].includes(node.op))p={amount:1,...(node.op==='relief'?{light:.25}:node.op==='iridescent'?{frequency:.5}:{}),...p};
 }
 if(node.op==='deform'&&p.type)p=warpControls(p);
 if(['symmetry','transform','vectorTransform'].includes(node.op)&&p.mode&&p.mode!=='sequence')p=mappingControls(p);
 return p;
}

const consumed={mix:['amount'],multiply:[],difference:[],invert:[],ridge:[],threshold:['amount'],terrace:[],fold:[],advect:[],warp:['amount'],linearRemap:['inputMin','inputMax','outputMin','outputMax'],normalize:['reference'],gradient:['amount'],curl:['amount'],vector:['amount'],vectorMix:['amount'],applyPalette:['palette','colors'],contours:['palette','colors'],ink:['palette','colors'],relief:['palette','colors','light'],iridescent:['palette','colors'],glaze:['palette','colors'],filaments:['palette','colors'],stipple:['palette','colors'],bloom:[],soften:[],directional:['angle'],chromatic:[],grain:['amount','seed'],vignette:['amount'],composite:['mask','opacity','blend'],legacyGuidedComposite:['maskGain','guideContribution']};
export function operationControls(node){if(node.hybrid){const p={...node.params};delete p.controls;if(['mask','shade','multiscale','guided','coupled'].includes(node.op))delete p.detail;if(['grow','fracture','deposit','recursive'].includes(node.op))delete p.detail;if(node.op==='guided')delete p.amount;if(node.op==='coupled')delete p.seed;if(node.op==='advect')delete p.amount;if(node.op==='iridescent')delete p.amount;return p;}const keys=consumed[node.op];if(!keys)return null;const defaults={amount:['gradient','curl','vector','vectorMix'].includes(node.op)?1:.5,light:.25,mask:1,opacity:1,blend:'normal',reference:192,angle:0,seed:'Inherited from image'};const p=Object.fromEntries(keys.filter(k=>node.params[k]!==undefined||defaults[k]!==undefined).map(k=>[k,node.params[k]??defaults[k]]));if(node.pipeline){delete p.palette;delete p.colors;if(['glaze','relief','iridescent'].includes(node.op))p.amount=node.params.amount??1;}const settings=operationSettings({...node.params,op:node.op});if(node.op==='warp'){for(const k of node.preview?.type==='mask'?['displacementScale','offsetX','offsetY']:['maskDisplacementScale','maskOffsetX','maskOffsetY'])delete settings[k];}return {...p,...settings};}
export function operationDisabled(node,key){const p=node.params;
 if(node.op==='deform'){if(key==='angle')return ['twist','pinch','ripple'].includes(p.type);if(key==='frequency')return !['ripple','wave','noise'].includes(p.type);if(key==='phase')return !['ripple','wave'].includes(p.type);if(key==='seed')return p.type!=='noise';if(['lacunarity','persistence'].includes(key))return (p.octaves??5)===1;}
 if(node.hybrid){if(node.op==='mask'){if(key==='edgeInfluence')return p.variant!==1;if(['bandFrequency','bandAmplitude'].includes(key))return p.variant!==2;if(key==='contrast')return p.variant===2;}if(['effects','chromaticDispersion'].includes(node.op)&&key==='samplingDistance')return !(p.variant%2);if(node.op==='effects'&&key==='detail')return p.effect!=='directional';}
 if(['transform','symmetry','vectorTransform'].includes(node.op)){const mode=p.mode;if(key==='count')return !['rotate','dihedral','tile','brick','glide'].includes(mode);if(key==='rows')return !['tile','brick','glide'].includes(mode);if(['variation','paletteOffset','contrast','material'].includes(key)){if(node.preview?.type==='field'||node.op==='vectorTransform')return true;if(key==='variation')return !['mirrorX','mirrorY','mirrorXY','rotate','dihedral','tile','brick','glide'].includes(mode);return p.variation!=='alternate'||key==='paletteOffset'&&!!node.pipeline;}}
 if(node.op==='relief'&&key==='shininess')return p.specular===0;
 return false;
}
