// Two-pass discovery: a spatial skeleton, followed by typed appearance rewrites.
// The second pass inserts scalar texture and simulation nodes INSIDE the skeleton,
// as well as assigning materials to its image outputs. It is not an effects stack.
import {assignPalette,samplePalette} from './color-harmony.js';
import {sampleParameters} from './node-sampling.js';
import {ACTIVE_HYBRID_METHODS} from './hybrid-methods.js';
import {WARP_TYPES} from './coordinate-warps.js';
const pick=(r,values)=>values[Math.floor(r()*values.length)];
const copy=x=>structuredClone(x);
const cost=x=>!x||typeof x!=='object'?0:(x.op?1:0)+Object.entries(x).reduce((n,[k,v])=>n+(['lineage','colorPalette'].includes(k)?0:cost(v)),0);
export const SYMMETRY_MODES=['mirrorX','mirrorY','mirrorXY','rotate','dihedral','wallpaper','logPolar','hyperbolic','mobius','kelvin','joukowski'];
export const SPATIAL_PLANS=['continuous','inlay','confluence','ribbons'];
export const COMPOSITION_FAMILIES=['terrain','currents','organism','geometry','network','interference','strata','pigment'];
const seedOf=r=>Math.floor(r()*2147483647);
const norm=a=>({op:'normalize',a});
const remap=(a,min,max)=>({op:'linearRemap',a,outputMin:min,outputMax:max});
const mix=(a,b,amount)=>({op:'mix',a,b,amount});
const noise=(r,leaf,frequency=2+r()*3)=>({...leaf(r,pick(r,['fbm','ridged']),false),frequency,octaves:3+Math.floor(r()*3),persistence:.4+r()*.15,basis:pick(r,['value','perlin'])});
const warp=(a,r,leaf)=>({op:'warp',a,b:noise(r,leaf,1.4+r()*2),amount:.15+r()*.3,displacementScale:.35,offsetX:.07,offsetY:-.04,boundary:'mirror'});
function symmetry(a,r){
 const mode=pick(r,SYMMETRY_MODES),s={mode,angle:r()*Math.PI,variation:'none',count:2+Math.floor(r()*4),zoom:.9+r()*.2};
 if(mode==='kelvin')Object.assign(s,{radius:.2+r()*.15,boundary:'mirror'});
 if(mode==='mobius')Object.assign(s,{variant:pick(r,['disk','plane']),strength:.15+r()*.3,direction:r()*Math.PI*2,boundary:'mirror'});
 if(mode==='joukowski')Object.assign(s,{radius:.12+r()*.12,direction:'forward',boundary:'mirror'});
 if(mode==='hyperbolic')Object.assign(s,{view:pick(r,['disk','halfPlane','strip']),p:pick(r,[5,6,7]),q:4,boundary:'mirror'});
 if(mode==='wallpaper')Object.assign(s,{group:pick(r,['p4g','p3m1','p6m']),frequency:1.1+r()*.8,zoom:1,boundary:'mirror'});
 if(mode==='logPolar')Object.assign(s,{ratio:1.8+r()*1.4,radius:.25,sectors:2+Math.floor(r()*3),spiral:(r()-.5)*.8,zoom:1,boundary:'mirror'});
 return {op:'symmetry',a,symmetry:s};
}
function flowFor(field,r,depth=1){
 const op=pick(r,depth?['curl','gradient','directionField','vector','add','mix','transform','vectorChannel']:['curl','gradient','directionField','vector']);
 if(['add','mix'].includes(op))return {op,inputType:'velocity',amount:.3,a:flowFor(field,r,0),b:flowFor(field,r,0)};
 if(op==='transform')return {op,inputType:'velocity',a:flowFor(field,r,0),symmetry:symmetry(field,r).symmetry};
 if(op==='vector')return {op,x:copy(field),y:{op:'invert',a:copy(field)},amount:.4};
 if(op==='vectorChannel')return {op,artwork:smallArtwork(field,r)};
 return {op,field:copy(field),amount:.3+r()*.5,...(op==='directionField'?{turns:.5+r()}:{})};
}
function smallArtwork(field,r,treatment='applyPalette'){
 return {version:2,fieldFormat:'literal-v1',seed:seedOf(r),layers:[{field:copy(field),treatment,palette:0,opacity:1,blend:'normal',light:r()}],effects:[]};
}
function imageCombination(field,r,leaf,method){
 const a=smallArtwork(field,r,'relief'),b=smallArtwork(noise(r,leaf,3),r,'glaze');
 // No recursive calls to makeGenome: two small substrates and one image node.
 if(b.seed===a.seed)b.seed=(a.seed+1)%2147483647;
 const seed=seedOf(r),ak=`v2-${a.seed}`,bk=`v2-${b.seed}`,root=`v3-${seed}`;
 return {op:'artworkChannel',channel:'luminance',artwork:{version:3,fieldFormat:'literal-v1',seed,graph:{root,nodes:{[ak]:{kind:'source',genome:a},[bk]:{kind:'source',genome:b},[root]:{kind:'hybrid',method,seed,a:ak,b:bk,amount:.4,detail:.4,variant:0,materialChannel:'height',guideChannel:'height',mask:{op:'constant',value:.5},stack:[]}}}}};
}

export function buildStructure(r,leaf){
 const seed=seedOf(r),family=pick(r,COMPOSITION_FAMILIES);
 let field;
 if(family==='terrain'){
  const op=pick(r,['fbm','ridged','cells','julia']);field=leaf(r,op,false);
  if(['fbm','ridged'].includes(op))Object.assign(field,{frequency:1.5+r()*4,octaves:3+r()*3|0});
  if(op==='cells')Object.assign(field,{siteCount:8+Math.floor(r()*22)});
 }else if(family==='currents'){
  field={...leaf(r,'fluid',false),dyeFrequencyX:8+r()*16,dyeFrequencyY:6+r()*14,vortexCount:4+Math.floor(r()*6)};
 }else if(family==='organism'){
  field=leaf(r,pick(r,['growth','reaction','flame','physarum']),false);
  if(field.op==='growth'){Object.assign(field,{initialJitter:.012,subdivisionJitter:.0005,neighborSpacing:.018,subdivisionSpacing:.018,retainHistory:r()<.7});if(r()<.5)field.initialContours={op:'isocontour',a:noise(r,leaf,1.5+r()),isoLevel:.5,width:.002};}
  if(field.op==='reaction'&&r()<.5)field.feedField=noise(r,leaf,1.5);
 }else if(family==='geometry'){
  field={...leaf(r,'shapes',false),shape:pick(r,['circle','roundedBox','triangle','hexagon','star','capsule','crescent','diamond']),profile:pick(r,['bands','outline','fill']),coordinateScale:.65+r()*.9,bandFrequency:12+r()*20};
 }else if(family==='network'){
  field=leaf(r,pick(r,['branches','fracture','tiles']),false);
  if(field.op==='tiles')field.gridSize=4+Math.floor(r()*6);
  if(r()<.5)field.driver=noise(r,leaf,1.5+r()*2);
  if(r()<.45)field=norm({op:'distanceTransform',a:field,threshold:.2});
 }else if(family==='strata'){
  field=norm({op:'add',a:noise(r,leaf,1.5+r()*2),b:remap({...leaf(r,'waves',false),frequency:2,planeFrequency:2,radialAmplitude:0,planeAmplitude:.45},0,.4)});
 }else if(family==='pigment'){
  field={...leaf(r,'deposition',false),driver:noise(r,leaf,2),edgeDeposition:.45+r()*.5};
 }else{
  field={...leaf(r,pick(r,['waves','gyroid','gabor']),false),frequency:2+r()*5,planeFrequency:2+r()*4,radialFrequency:2+r()*4};
 }
 // Compose distinct scales before rendering. Fine texture alone cannot supply
 // the spatial relationships missing from a single noise/shape generator.
 const relation=pick(r,['displace','interlock','carve','contour','weave']);
 // Sparse line generators become a spatial carrier instead of isolated strokes.
 if(family==='network')field=norm({op:'distanceTransform',a:field,threshold:.12});
 const partner=leaf(r,pick(r,['julia','cells','gyroid','waves','fluid','reaction']),false);
 if(partner.op==='cells')partner.siteCount=9+Math.floor(r()*16);
 if(['waves','gyroid'].includes(partner.op))partner.frequency=3+r()*5;
 if(relation==='displace')field={op:'warp',a:field,b:partner,amount:.35+r()*.3,displacementScale:.55,offsetX:.1,offsetY:-.08,boundary:'mirror'};
 if(relation==='interlock')field=norm({op:'difference',a:field,b:remap(partner,0,.4+r()*.3)});
 if(relation==='carve')field=norm({op:'multiply',a:field,b:remap(partner,.15,.95)});
 if(relation==='contour')field=mix(field,{op:'ridge',a:partner},.35);
 if(relation==='weave')field=norm({op:'add',a:field,b:remap(partner,0,.35)});
 // A middle scale follows the larger form, rather than covering the canvas
 // with stationary grain. It remains part of the first-pass candidate.
 if(r()<.85){
  const detail=leaf(r,pick(r,['ridged','cells','reaction','gyroid']),false);
  if(detail.op==='ridged')Object.assign(detail,{frequency:5+r()*5,octaves:4,persistence:.48});
  if(detail.op==='cells')Object.assign(detail,{siteCount:30+Math.floor(r()*30),distanceMode:'boundaries'});
  if(detail.op==='gyroid')detail.frequency=7+r()*7;
  const bent={op:'warp',a:detail,b:field,amount:.5,displacementScale:.6,offsetX:.08,offsetY:-.12,boundary:'mirror'};
  field=norm({op:'difference',a:field,b:remap(bent,0,.45+r()*.25)});
 }
 // Spatial hierarchy: give two regions different scales and value roles.
 // Keep a continuous route too (the luminous, unadorned 4016 was liked).
 const spatialPlan=pick(r,SPATIAL_PLANS);
 if(spatialPlan!=='continuous'){
  const guide=noise(r,leaf,.8+r()*1.2);
  let region;
  if(spatialPlan==='ribbons'){
   const ribbons={...leaf(r,'waves',false),frequency:1.3+r()*1.2,planeFrequency:1.5+r()*1.5,radialAmplitude:0,planeAmplitude:.45};
   region={op:'warp',a:ribbons,b:guide,amount:.7,displacementScale:.6,offsetX:.13,offsetY:-.1,boundary:'mirror'};
  }else region=guide;
  const mask={op:'threshold',a:region,amount:.45+r()*.12,sharpness:spatialPlan==='confluence'?6:18};
  const accent=leaf(r,pick(r,['julia','reaction','cells','gyroid']),false);
  if(accent.op==='cells')Object.assign(accent,{siteCount:20+Math.floor(r()*35),distanceMode:'boundaries'});
  if(accent.op==='gyroid')accent.frequency=9+r()*8;
  const articulated=r()<.65?mix(accent,{op:'patternChannel',channel:'coverage',source:{op:'contourBands',field:accent,lineFrequency:7+r()*7,lineWidth:.3,lineSharpness:9}},.35):accent;
  const inset={op:'warp',a:articulated,b:guide,amount:.65,displacementScale:.6,offsetX:.1,offsetY:-.08,boundary:'mirror'};
  field=norm({op:'add',a:{op:'multiply',a:remap(field,.02,.62),b:{op:'invert',a:mask}},b:{op:'multiply',a:remap(inset,.28,1),b:mask}});
 }
 const markChoice=r(),markMode=markChoice<.55?'field':markChoice<.8?'drawing':'mixed';
 const drawing=markMode==='field'?null:insertDrawing(field,r,leaf,markMode);
 if(drawing)field=drawing.field;
 if(r()<.4)field=warp(field,r,leaf);
 if(r()<.42){
  // Sparse growth geometry is generated AFTER the group action so that fine
  // rasterized curves are not reduced to disconnected subpixel fragments.
  const growth=field.op==='growth'?field:null;
  const distance=field.op==='normalize'&&field.a.op==='distanceTransform'?field:null;
  field=symmetry(growth?{op:'shapes',shape:'circle',profile:'soft',x:.5,y:.5,radius:.25,softness:.03,strength:1}:distance?distance.a.a:field,r);
  if(r()<.65)field=symmetry(warp(field,r,leaf),r);
  if(distance)field=norm({...distance.a,a:field});
  if(growth)field={...growth,initialContours:{op:'isocontour',a:field,isoLevel:.5,width:.002}};
 }
 // Keep occasional discrete geometry, but do not posterize every image.
 if(r()<.12)field={op:'terrace',a:field,levels:5+Math.floor(r()*8)};
 return {seed,family,field,relation,spatialPlan,markMode,lineSource:drawing?.source??null};
}

// Marks can carry the image or coexist with a continuous field. Sources with
// actual geometry keep their strokes instead of being converted to distance fog.
export const LINE_SOURCES=['isocontour','contourBands','hatching','traceFlow','growth','branches','fracture','tiles','shapes','cells'];
function insertDrawing(field,r,leaf,mode){
 const root={field};
 const sites=insertionSites(root).filter(s=>cost(s.parent[s.key])<=24);
 const site=sites.length?pick(r,sites):{parent:root,key:'field'};
 const before=site.parent[site.key],drawing=drawForm(before,r,leaf);
 site.parent[site.key]=mode==='drawing'?drawing.field:mix(before,drawing.field,.52);
 return {source:drawing.source,field:root.field};
}
function drawForm(field,r,leaf){
 const source=pick(r,LINE_SOURCES);let lines;
 if(source==='isocontour')lines={op:'add',a:{op:'isocontour',a:field,isoLevel:.3+r()*.15,width:.002+r()*.002},b:{op:'isocontour',a:field,isoLevel:.6+r()*.15,width:.001}};
 else if(['contourBands','hatching','traceFlow'].includes(source)){
  const pattern={op:source,seed:seedOf(r),field,lineFrequency:5+r()*10,lineWidth:.14+r()*.12,lineSharpness:14,hatchSlope:2+r()*8,baseCoverage:0};
  if(source==='traceFlow')Object.assign(pattern,{flow:{op:'curl',field:noise(r,leaf,1.2+r()),amount:.5},strokeCount:250+r()*300|0,steps:50,strokeOpacity:.65,strokeRadius:.65,speedScale:.8});
  lines={op:'patternChannel',channel:'coverage',source:pattern};
 }else{
  lines=leaf(r,source,false);
  if(source==='growth')Object.assign(lines,{initialJitter:.008,subdivisionJitter:.0005,retainHistory:true,historyInterval:20,strokeWidth:.0015});
  if(source==='branches')Object.assign(lines,{startX:.2+r()*.6,startY:.15+r()*.7,baseWidth:.001,thicknessScale:.0008,driver:field});
  if(source==='fracture')Object.assign(lines,{initialCracks:3+r()*5|0,crackWidth:.0015,driver:field});
  if(source==='tiles')Object.assign(lines,{gridSize:3+r()*5|0,strokeWidth:.003,driver:field});
  if(source==='cells')Object.assign(lines,{siteCount:12+r()*25|0,distanceMode:'boundaries'});
  if(source==='shapes')Object.assign(lines,{profile:pick(r,['bands','outline']),bandFrequency:8+r()*12});
  // Growth and geometric paths are displaced by the motif; they remain strokes.
  if(['growth','shapes','cells'].includes(source))lines={op:'warp',a:lines,b:field,amount:.12,displacementScale:.25,offsetX:.1,offsetY:-.1,boundary:'mirror'};
 }
 return {source,field:lines};
}

// Only scalar backbone edges are rewrite sites. Velocity edges and initial
// contours have different contracts; they are constructed explicitly elsewhere.
function insertionSites(root){
 const sites=[];
 function visit(parent,key,depth){const n=parent[key];if(!n||depth>4)return;sites.push({parent,key,depth});for(const k of ['a','b'])if(n[k])visit(n,k,depth+1);}
 visit(root,'field',0);return sites;
}
function textureInsert(a,r,leaf,kind){
 if(kind==='microrelief')return mix(a,noise(r,leaf,8+r()*12),.025+r()*.055);
 if(kind==='pigment'){
  const pigment={...leaf(r,'deposition',false),driver:copy(a),dropCount:5+Math.floor(r()*8),edgeDeposition:.6+r()*.35};
  return mix(a,pigment,.25+r()*.3);
 }
 if(kind==='tracing'){
  const source={op:'traceFlow',seed:seedOf(r),field:copy(a),flow:flowFor(a,r),strokeCount:650+Math.floor(r()*650),steps:55+Math.floor(r()*40),strokeOpacity:.35,strokeRadius:.7,speedScale:.8};
  return mix(a,{op:'patternChannel',source,channel:'coverage'},.2+r()*.3);
 }
 if(kind==='engraving'){
  const source={op:pick(r,['hatching','contourBands','stipplePattern']),seed:seedOf(r),field:copy(a),lineFrequency:7+r()*11,lineWidth:.22,lineSharpness:12,hatchSlope:r()*2-1,baseCoverage:.05,dotCount:10000,dotOpacity:.7,radiusMin:.35,radiusRange:.7};
  return mix(a,{op:'patternChannel',source,channel:'coverage'},.12+r()*.25);
 }
 if(kind==='erosion')return norm({op:'difference',a,b:remap(noise(r,leaf,5+r()*7),0,.25)});
 if(kind==='fieldOperation'){
  const op=pick(r,['invert','ridge','multiply','threshold','isocontour','advect','transform','field']);
  if(op==='multiply')return norm({op,a,b:remap(noise(r,leaf,3),.65,1)});
  if(op==='advect')return {op,a,flow:flowFor(noise(r,leaf,2),r),steps:6,stepSize:.4};
  if(op==='transform')return {op,a,symmetry:symmetry(a,r).symmetry};
  if(op==='field')return {op,field:mix(a,{op:'constant',value:.5},.08)};
  if(op==='isocontour')return mix(a,{op,a:copy(a),isoLevel:.35+r()*.3,width:.002},.25);
  return {op,a,...(op==='threshold'?{amount:.4+r()*.2,sharpness:8}:{})};
 }
 if(kind==='imageCombination')return mix(a,imageCombination(a,r,leaf,pick(r,ACTIVE_HYBRID_METHODS)),.35);
 if(kind==='imageChannel')return mix(a,{op:'artworkChannel',artwork:smallArtwork(a,r,pick(r,['relief','iridescent','glaze'])),channel:pick(r,['luminance','edge','height','distance'])},.3);
 // Coordinate textures are upstream of subsequent repetitions and materials.
 const type=pick(r,WARP_TYPES),w=sampleParameters({type,amount:.2,frequency:.3,phase:r(),angle:r(),seed:seedOf(r),...(['displace','curl'].includes(type)?{driver:noise(r,leaf,3)}:{}),...(type==='flow'?{flow:leaf(r,'fluid',false)}:{})},r);
 w.amount=Math.min(w.amount,.35);return {op:'deform',a,warps:[w]};
}
export const APPEARANCE_INSERTIONS=['microrelief','pigment','tracing','engraving','erosion','deformation','fieldOperation','imageCombination','imageChannel'];
export function addAppearance(structure,r,leaf){
 const root={field:copy(structure.field)},insertions=[];
 // The first pass is already a complete image candidate. Stop here often.
 if(r()<.3)return assignPalette({version:2,fieldFormat:'literal-v1',seed:structure.seed,layers:[{field:root.field,treatment:'applyPalette',blend:'normal',opacity:1,palette:0}],effects:[],lineage:{kind:'discovery',generator:'composed-v5',family:structure.family,relation:structure.relation,spatialPlan:structure.spatialPlan,markMode:structure.markMode,lineSource:structure.lineSource,insertions,material:'applyPalette',appearance:'preserved',parents:[]}},r);
 // Prefer an interior edge when one exists; the original downstream operators
 // then act on the inserted texture. A second insertion gets its own site.
 for(let i=0,count=r()<.45?2:1;i<count;i++){
  const sites=insertionSites(root),inside=sites.filter(s=>s.depth>0),site=pick(r,inside.length&&r()<.8?inside:sites);
  const kind=pick(r,APPEARANCE_INSERTIONS),before=site.parent[site.key];
  // Do not recursively nest expensive deposit/trace simulations inside one another.
  if(i&&['pigment','tracing','imageCombination','imageChannel'].includes(kind)&&insertions.some(x=>['pigment','tracing','imageCombination','imageChannel'].includes(x.kind)))continue;
  site.parent[site.key]=textureInsert(before,r,leaf,kind);
  if(cost(root)>75){site.parent[site.key]=before;continue;}
  insertions.push({kind,depth:site.depth});
 }
 const field=root.field,light=r();
 const material=pick(r,structure.markMode==='drawing'?['applyPalette','applyPalette','relief','ink','glaze']:['relief','relief','glaze','applyPalette','applyPalette','ink','contours','filaments','stipple','iridescent']);
 const base={field,treatment:material,blend:'normal',opacity:1,palette:0,light,frequency:.3+r()*.45};
 sampleParameters(base,r);
 if(material==='relief')Object.assign(base,{slopeStrength:3+r()*5,ambient:.4+r()*.12,diffuse:.65,specular:.08+r()*.12,shininess:10+r()*12});
 if(material==='iridescent')Object.assign(base,{slopeStrength:8+r()*9,baseThickness:100+r()*80,thicknessRange:300+r()*450});
 if(material==='glaze')Object.assign(base,{baseAbsorption:.3,concentrationScale:1.3+r()*1.8});
 if(material==='filaments')Object.assign(base,{flow:flowFor(noise(r,leaf,2),r),strokeCount:1800,steps:100,strokeOpacity:.45,strokeRadius:.85});
 if(material==='stipple')Object.assign(base,{dotCount:7000,dotOpacity:.55,radiusMin:.25,radiusRange:.55});
 if(material==='contours')Object.assign(base,{lineFrequency:5+r()*9,lineWidth:.24,lineSharpness:12});
 const g={version:2,fieldFormat:'literal-v1',seed:structure.seed,layers:[base],effects:[],lineage:{kind:'discovery',generator:'composed-v5',family:structure.family,relation:structure.relation,spatialPlan:structure.spatialPlan,markMode:structure.markMode,lineSource:structure.lineSource,appearance:'developed',insertions,material,parents:[]}};
 // Particle and line materials sit on a quieter rendering of the SAME form.
 if(material==='iridescent')base.opacity=.24;
 if(['ink','contours','filaments','stipple'].includes(material)){base.opacity=.35+r()*.25;base.mask={op:'threshold',a:noise(r,leaf,1.2+r()),amount:.42,sharpness:7};}
 if(['filaments','stipple','ink','contours','iridescent'].includes(material))g.layers.unshift({field:remap(copy(structure.field),.08,.78),treatment:'applyPalette',blend:'normal',opacity:1,palette:0,light,slopeStrength:4,ambient:.4,diffuse:.65,specular:.1});
 // A secondary treatment reveals another property of the same structure.
 if(r()<.2){
  const treatment=pick(r,['relief','iridescent','glaze','contours','filaments','stipple']);
  const l={field:copy(field),treatment,blend:treatment==='glaze'?'multiply':pick(r,['normal','softlight']),opacity:.18+r()*.28,palette:0,light,frequency:.3+r()*.4};sampleParameters(l,r);
  if(treatment==='filaments')Object.assign(l,{flow:flowFor(noise(r,leaf,2),r),strokeCount:900,steps:65,strokeOpacity:.28,strokeRadius:.6});
  if(treatment==='relief')Object.assign(l,{slopeStrength:8,ambient:.35,diffuse:.75,specular:.2});
  if(r()<.5)l.mask={op:'threshold',a:copy(structure.field),amount:.35+r()*.3,sharpness:7};
  g.layers.push(l);
 }
 // Local image materials precede later layer composites; internal scalar
 // textures have already been processed by downstream spatial operations.
 if(r()<.12)base.pipeline=[sampleParameters({op:pick(r,['relief','iridescent','glaze']),amount:.3,light,...(r()<.5?{field:{op:'channel',parent:'self',channel:pick(r,['height','luminance','edge'])}}:{})},r)];
 if(r()<.35)g.effects.push(sampleParameters({op:pick(r,['bloom','soften','directional','chromaticDispersion','grain','vignette']),amount:.15,angle:r()},r));
 for(const e of g.effects){if(e.op==='grain')e.amount=.08;if(e.op==='bloom')e.intensity=.35;if(e.op==='directional')e.blendAmount=.2;if(e.op==='soften')e.blendAmount=.15;}
 while(g.layers.length>1&&cost(g)>160)g.layers.pop();
 if(!g.layers.includes(base))g.lineage.material=g.layers[0].treatment;
 assignPalette(g,r,samplePalette(r));
 // One coherent ramp across surfaces; material response provides variation.
 const colors=[...g.colorPalette.colors];for(const l of g.layers)l.colors=[...colors];
 return g;
}
export function makeComposedGenome(r,leaf){return addAppearance(buildStructure(r,leaf),r,leaf);}
