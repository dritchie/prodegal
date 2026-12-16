import {compactBlackGround} from './black-ground.js';
import {hatchSlope,assertDistinctBlends} from './guided-blends.js';
import * as v5 from './guided-generation-v5.js';
import {applyEconomyPrior,economyFeatures,constructionCost,ECONOMY_TERM} from './guided-economy.js';
import * as v4 from './guided-generation-v4.js';
import {BRANCH_ABSTRACTIONS,BRANCH_TERMS,branchOptionFeatures,branchFeatures,branchActive,companionField,weaveField,composeBranches} from './guided-branch-abstractions.js';
import * as v3 from './guided-generation-v3.js';
import {PALETTE_TERMS,paletteFeatures,samplePalette,defaultPalette} from './continuous-palette.js';
import * as v2 from './guided-generation-v2.js';
import {sourceVariants,rewriteVariants,flowVariants,symmetryVariants,WARP_TYPES,sourceNode,velocityEdit,rewriteField,deformField,mapping} from './guided-abstractions.js';
import * as legacy from './guided-generation-v1.js';
// Semantic grammar v6. Planning never executes graph nodes or renders images.
// Both the gallery and generation-lab import this implementation.
export const GRAMMAR_VERSION=6;
const option=(id,label,prior,effect)=>({id,label,prior,effect});
export const ABSTRACTIONS=[
 {id:'field',label:'Build a substrate',intent:'Establish a continuous scalar composition.',options:[option('terrain','Carved terrain',.25,'Add a low-frequency fractal-noise node.'),option('waves','Sweeping bands',.25,'Add intersecting plane and radial waves.'),option('cells','Cellular mosaic',.18,'Add cellular distances and sharpen their tonal divisions.'),option('gyroid','Folded ribbons',.17,'Add a gyroid section. Coordinate deformation is a separate choice.'),option('radial','Eccentric rings',.15,'Add an off-center radial field. Coordinate deformation is a separate choice.')]},
 {id:'composition',label:'Arrange the masses',intent:'Keep one material field, or explicitly reserve a ground around it.',options:[option('allover','Continuous fabric',.48,'Fill the frame with a single material field.'),option('islands','Interlocking regions',.24,'Threshold the structural field to reserve regions of the ground.'),option('sweep','Crossing sweep',.2,'Place a broad curved band across a quieter ground.'),option('medallion','Floating medallion',.08,'Place an offset silhouette against a quiet ground.')]},
 {id:'region',label:'Reserve an opening',intent:'Keep a silhouette clear of the surrounding composition.',options:[option('none','Uninterrupted',.85,'Leave the composition unmasked.'),option('center','Central opening',.05,'Add a soft circular region, invert it, and mask the foreground.'),option('offset','Off-center opening',.10,'Add an offset soft circular region, invert it, and mask the foreground.')]},
 {id:'marks',when:c=>c.appearance==='graphic',label:'Describe the substrate',intent:'Reuse the same substrate as continuous tone, contours, or traced marks.',options:[option('tone','Tonal planes',.4,'Keep the scalar substrate.'),option('contours','Contour engraving',.17,'Add Contour Bands and read its coverage channel.'),option('flow','Flowing strands',.2,'Add a Direction Field, Trace Flow, and a coverage-channel reader.'),option('hatch','Hatching',.08,'Draw a single set of hatch lines along the field. The seed determines the slope.'),option('ribbons','Broad ribbons',.1,'Widen the existing flow marks and reduce their count.'),option('stipple','Pigment granules',.05,'Place small opaque marks with density following the existing substrate.')]},
 {id:'guide',label:'Guide around the opening',intent:'Blend the incoming direction with a tangent field around the reserved region.',when:s=>['flow','ribbons'].includes(s.marks)&&s.region!=='none',options:[option('straight','Keep incoming direction',.4,'Keep the Direction Field unchanged; the opening still masks marks.'),option('tangent','Bend around region',.6,'Combine the region tangent with the incoming velocity field.')]},
 {id:'density',label:'Set mark density',intent:'Choose a broad, learnable density range.',when:s=>s.marks!==undefined&&s.marks!=='tone',options:[option('sparse','Open spacing',.45,'Use 5–9 contour cycles, 700 fine strands, or 90 broad ribbons.'),option('dense','Close spacing',.55,'Use 13–20 contour cycles, 1,600 fine strands, or 180 broad ribbons.')]},
 {id:'articulation',label:'Reshape existing structure',intent:'Edit the source and warp parameters in place; reuse the edit across every mark type and composition.',options:[option('calm','Broad gestures',.35,'Reduce existing source frequencies and noise octaves; soften coordinate displacement.'),option('pleated','Tight folds',.35,'Increase existing source frequencies, reduce warp scale and tighten the tonal levels.'),option('turbulent','Swept distortion',.3,'Increase the existing coordinate warp and rotate its displacement offsets.')]},
 {id:'symmetry',label:'Organize the composition',intent:'Optionally repeat the composition through a shared spatial mapping.',options:[option('none','Asymmetric',.92,'Keep the foreground and opening unchanged.'),option('mirror','Mirror',.05,'Wrap the field and opening mask in the same horizontal symmetry.'),option('radial','Radial repetition',.03,'Wrap the field and opening mask in the same rotational symmetry.')]},
 {id:'surface',label:'Color the surface',intent:'Use a flat, illuminated, or glazed material on the same geometry.',options:[option('flat','Flat color',.65,'Assign Apply Palette to the foreground.'),option('relief','Subtle relief',.2,'Assign Relief to the foreground, retaining the underlying field as height.'),option('glaze','Pigment glaze',.15,'Assign Glaze to the foreground.')]},
 {id:'palette',label:'Generate continuous colors',kind:'continuous',intent:'Sample coherent background, main colors and accent in perceptual color space; learn from smooth color features.',options:[]}

];
// Full language routes are explicit choices, visible and forceable in the lab.
const extend=(id,variants,mass,effect)=>{const a=ABSTRACTIONS.find(a=>a.id===id);for(const o of a.options)o.prior*=1-mass;a.options.push(...variants.map(([key,label])=>option(key,label,mass/variants.length,effect)));};
extend('field',sourceVariants,.34,'Build a bounded source with a compatible guide and connect it to the composition.');
extend('symmetry',symmetryVariants.map(x=>[x,x]),.04,'Replace the existing shared spatial mapping for every layer.');
extend('surface',[['iridescent','Thin-film color']],.06,'Blend a thin iridescent response over a palette-colored substrate.');
const insertion=(before,definition)=>ABSTRACTIONS.splice(ABSTRACTIONS.findIndex(a=>a.id===before),0,definition);
insertion('composition',{id:'rewrite',label:'Reinterpret the substrate',intent:'Rewrite the existing scalar edge while preserving its downstream consumers.',options:rewriteVariants.map(([id,label])=>option(id,label,id==='none'?.55:.45/(rewriteVariants.length-1),'Replace the substrate edge with a typed, connected reinterpretation.'))});
insertion('composition',{id:'deformation',label:'Remap coordinates',intent:'Apply a spatial change upstream of color and marks.',options:[option('none','Keep coordinates',.85,'Leave coordinates unchanged.'),...WARP_TYPES.map(id=>option(id,id,.15/WARP_TYPES.length,'Insert this coordinate mapping on the shared scalar edge.'))]});
insertion('field',{id:'appearance',label:'Choose an appearance',intent:'Render the selected source as broad tone, native texture, relief, atmosphere, or marks; do not add hidden noise.',options:[
 option('gradient','Continuous gradients',.2,'Broaden the selected source without mixing in another field.'),
 option('texture','Native texture',.2,'Render the selected source at its native scale; additional detail is an explicit, separately costed choice.'),
 option('relief','Sculpted light',.2,'Shade a continuous height field with a shared directional light and specular response.'),
 option('atmosphere','Broad atmosphere',.2,'Broaden the selected source; optional materials and effects provide further atmosphere.'),
 option('graphic','Graphic marks',.2,'Describe the substrate using contours, strands, hatching, ribbons, stippling or tonal planes.')
]});
insertion('surface',{id:'tonality',label:'Shape tonal transitions',intent:'Choose smooth shading or explicitly add stepped tonal planes.',options:[option('smooth','Smooth',.9,'Preserve continuous scalar values.'),option('terraced','Terraced',.1,'Mix in discrete tonal steps before material shading.')]});
insertion('surface',{id:'accent',label:'Add contour accents',intent:'Make outlining optional, independent of continuous material rendering.',options:[option('none','No outlines',.9,'Leave the continuous material uninterrupted.'),option('contours','Fine contour accents',.1,'Overlay a sparse, thin accent contour on the material.')]});
insertion('guide',{id:'velocity',label:'Set the mark direction',intent:'Replace the velocity input used by the existing tracing construction.',when:c=>['flow','ribbons'].includes(c.marks),options:flowVariants.map(([id,label])=>option(id,label,id==='direction'?.45:.55/(flowVariants.length-1),'Replace the tracing velocity input; retain the mark and material nodes.'))});

ABSTRACTIONS.push({id:'finish',label:'Finish the surface',intent:'Add a restrained whole-image or local finishing operation.',options:[option('none','Unfinished',.65,'Keep the image unchanged.'),...['bloom','soften','directional','chromaticDispersion','grain','vignette','localRelief'].map(id=>option(id,id,.35/7,'Apply a bounded finishing pass to the assembled image.'))]});
ABSTRACTIONS.push(...BRANCH_ABSTRACTIONS);
applyEconomyPrior(ABSTRACTIONS);
export const TERMS=[ECONOMY_TERM,...PALETTE_TERMS,...BRANCH_TERMS,...ABSTRACTIONS.filter(a=>!a.parameter).flatMap(a=>a.options.map(o=>({id:`${a.id}:${o.id}`,label:`${a.label} / ${o.label}`,description:o.effect,penalty:1}))),{id:'interaction:dense-relief',label:'Dense marks × relief',description:'Additional preference when dense marks and relief occur together.',penalty:3}];
export const emptyModel=()=>({version:1,weights:{},galleries:0,pairs:0});
const oldPaletteCache=new Map();
export function legacyPaletteFeatures(choices){if(typeof choices.palette!=='string')return {};const key=JSON.stringify([choices.palette,choices.ground]);if(!oldPaletteCache.has(key)){const compiler=choices.ground?v2:legacy,g=compiler.compileRun({...compiler.createRun(1),choices:{field:'terrain',palette:choices.palette,ground:choices.ground}});oldPaletteCache.set(key,paletteFeatures({colors:g.layers[1].colors,ground:g.layers[0].colors[0],accent:g.layers.at(-1).colors[0]}));}return oldPaletteCache.get(key);}
export function features(choices,grammarVersion=6){if(grammarVersion<6)return v5.features(choices);const f={};for(const a of ABSTRACTIONS)if(a.kind!=='continuous'&&!a.parameter&&choices[a.id]!==undefined)f[`${a.id}:${choices[a.id]}`]=1;if(choices.palette&&typeof choices.palette==='object')Object.assign(f,paletteFeatures(choices.palette));else Object.assign(f,legacyPaletteFeatures(choices));Object.assign(f,branchFeatures(choices));if(grammarVersion>=6)Object.assign(f,economyFeatures(choices));if(choices.density==='dense'&&choices.surface==='relief')f['interaction:dense-relief']=1;return f;}

export const utility=(weights,f)=>Object.entries(f).reduce((v,[k,x])=>v+(weights[k]??0)*x,0);
export function nextDecision(choices,grammarVersion=6){if(grammarVersion===1)return legacy.nextDecision(choices);if(grammarVersion===2)return v2.nextDecision(choices);if(grammarVersion===3)return v3.nextDecision(choices);if(grammarVersion===4)return v4.nextDecision(choices);if(grammarVersion===5)return v5.nextDecision(choices);return ABSTRACTIONS.find(a=>choices[a.id]===undefined&&(!a.when||a.when(choices)))??null;}
export function seededRandom(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
const logSumExp=xs=>{const m=Math.max(...xs);return m+Math.log(xs.reduce((s,x)=>s+Math.exp(x-m),0));};
export function createPlanner(model=emptyModel(),beta=1,grammarVersion=6,grammar){
 if(grammarVersion===1)return legacy.createPlanner(model,beta);if(grammarVersion===2)return v2.createPlanner(model,beta);if(grammarVersion===3)return v3.createPlanner(model,beta);if(grammarVersion===4)return v4.createPlanner(model,beta);if(grammarVersion===5)return v5.createPlanner(model,beta);
 const library=grammar?.abstractions??ABSTRACTIONS;
 const decide=grammar?.nextDecision??nextDecision;
 const weights=Object.fromEntries((grammar?.terms??TERMS).map(t=>[t.id,Number.isFinite(model.weights?.[t.id])?model.weights[t.id]:0]));
 if(!Number.isFinite(beta)||beta<0||beta>10)throw new Error('Preference strength must be between 0 and 10.');
 const cache=new Map();
 const gain=(a,o,c)=>beta*(utility(weights,branchOptionFeatures(a,o))+(weights[ECONOMY_TERM.id]??0)*constructionCost(a.id,o.id)+(a.id==='surface'&&o.id==='relief'&&c.density==='dense'?(weights['interaction:dense-relief']??0):0));
 // Sum out independent suffix choices. Only these decisions influence
 // eligibility or interaction terms downstream; past utility cancels on normalization.
 function suffix(c){const a=decide(c);if(!a)return 0;if(a.kind==='continuous')return suffix({...c,[a.id]:true});const index=library.findIndex(x=>x.id===a.id),key=JSON.stringify(index<library.length-BRANCH_ABSTRACTIONS.length?[index,c.appearance,c.region,c.marks,c.density,grammar&&c.rewrite==='ridge']:[index,c.detailWeave,c.imageBlend,c.selective,c.branchAlignment]);if(cache.has(key))return cache.get(key);const z=logSumExp(a.options.map(o=>Math.log(o.prior)+gain(a,o,c)+suffix({...c,[a.id]:o.id})));cache.set(key,z);return z;}
 function distribution(c){const a=decide(c);if(!a)return null;if(a.kind==='continuous')return {...a,continuous:true,beta};const rows=a.options.map(o=>({...o,logContinuation:gain(a,o,c)+suffix({...c,[a.id]:o.id})})),z=logSumExp(rows.map(o=>Math.log(o.prior)+o.logContinuation));return {id:a.id,label:a.label,options:rows.map(o=>({...o,probability:Math.exp(Math.log(o.prior)+o.logContinuation-z)}))};}
 return {weights,beta,distribution,// Color normalization is independent and cancels from every structural choice.
 logStructuralPartition:c=>beta*utility(weights,Object.fromEntries(Object.entries((grammar?.features??features)(c)).filter(([k])=>!k.startsWith('color:'))))+suffix(c)};
}
export function createRun(seed,model=emptyModel(),{prior=false,beta=1}={}){return {version:1,grammarVersion:6,seed:seed>>>0,choices:{},steps:[],prior,beta,weights:{...model.weights},modelGalleries:model.galleries??0};}
export function stepRun(run,forcedChoice,sharedPlanner){if(run.grammarVersion===1)return legacy.stepRun(run,forcedChoice);if(run.grammarVersion===2)return v2.stepRun(run,forcedChoice);if(run.grammarVersion===3)return v3.stepRun(run,forcedChoice);if(run.grammarVersion===4)return v4.stepRun(run,forcedChoice);if(run.grammarVersion===5)return v5.stepRun(run,forcedChoice);const planner=sharedPlanner??createPlanner({weights:run.weights},run.prior?0:run.beta),decision=planner.distribution(run.choices);if(!decision)return run;if(decision.continuous){if(forcedChoice!==undefined)throw Error('Continuous palettes are sampled, not chosen from named options.');const sampled=samplePalette(run.seed^0x5a17c9,run.weights,run.prior?0:run.beta);return {...run,choices:{...run.choices,palette:sampled.palette},steps:[...run.steps,{id:'palette',label:decision.label,continuous:true,selected:'continuous',options:[],...sampled,weights:{...run.weights},forced:false}]};}const draw=seededRandom((run.seed+Math.imul(run.steps.length+1,2654435761))>>>0)();let selected=decision.options.at(-1),sum=0;for(const o of decision.options){sum+=o.probability;if(draw<sum){selected=o;break;}}if(forcedChoice!==undefined){selected=decision.options.find(o=>o.id===forcedChoice);if(!selected)throw new Error('Choice is not eligible in this state.');}return {...run,choices:{...run.choices,[decision.id]:selected.id},steps:[...run.steps,{...decision,selected:selected.id,draw,forced:forcedChoice!==undefined}]};}
export function finishRun(run){const planner=createPlanner({weights:run.weights},run.prior?0:run.beta,run.grammarVersion);while(nextDecision(run.choices,run.grammarVersion))run=stepRun(run,undefined,planner);return run;}
const constant=value=>({op:'constant',value});
const remap=(a,min,max)=>({op:'linearRemap',a,outputMin:min,outputMax:max});
const mix=(a,b,amount)=>({op:'mix',a,b,amount});
const mul=(a,b)=>({op:'multiply',a,b});
const inverse=a=>({op:'invert',a});
const sharpen=(a,level=.5,sharpness=25)=>({op:'threshold',a,amount:level,sharpness});
const solid=color=>Array(5).fill(color);
export function compileRun(run,{keepGround=false,combine}={}){
 if(run.grammarVersion===1)return legacy.compileRun(run);if(run.grammarVersion===2)return v2.compileRun(run);if(run.grammarVersion===3)return v3.compileRun(run);if(run.grammarVersion===4)return v4.compileRun(run);if(run.grammarVersion===5)return v5.compileRun(run);
 const c=run.choices,appearance=c.appearance??'graphic',seed=run.seed,r=seededRandom(seed),rr=seededRandom(seed^0x6273),mr=seededRandom(seed^0x9281);
 const noise=(frequency,offset=0,octaves=3)=>({op:'fbm',seed:seed+offset,frequency,basis:'perlin',octaves,lacunarity:2.03,persistence:.45});
 const driver=noise(1.2+r()*1.5,31);
 let field=constant(.5);
 if(c.field==='terrain')field=noise(2+r()*2,0,4);
 if(c.field==='waves')field=({op:'waves',seed,frequency:1.5+r()*2,modulation:.6,planeFrequency:2.8,radialFrequency:2,planeAmplitude:.38,radialAmplitude:.12});
 if(c.field==='cells')field=({op:'cells',seed,siteCount:10+Math.floor(r()*15),distanceMode:'nearest'});
 if(c.field==='gyroid')field=({op:'gyroid',seed,frequency:8+r()*8});
 if(sourceVariants.some(([id])=>id===c.field))field=sourceNode(c.field,seed,driver);
 if(c.field==='radial')field=({op:'shapes',shape:'circle',profile:'bands',x:.32+r()*.35,y:.3+r()*.4,frequency:3+r()*3,phase:r()*6.28,seed});
 // These edits rewrite existing source parameters, rather than append nodes.
 function reshape(node){if(!node||typeof node!=='object')return;for(const child of Object.values(node))reshape(child);if(c.articulation==='calm'){if(node.frequency)node.frequency*=.7;if(node.octaves)node.octaves=2;if(node.op==='warp')node.amount=.18;}if(c.articulation==='pleated'){if(node.frequency)node.frequency*=1.7;if(node.op==='warp')node.displacementScale=.12;}if(c.articulation==='turbulent'&&node.op==='warp'){node.amount=.85;node.displacementScale=.38;node.offsetX=-.17;node.offsetY=.19;}}
 reshape(field);
 field=rewriteField(c.rewrite,field,noise(6,71),seed+100);field=deformField(c.deformation,field,driver,seed+101);
 // Appearance adjusts the selected source, never buries it under extra noise.
 if(appearance==='gradient'||appearance==='atmosphere'){
  function broaden(n){if(!n||typeof n!=='object')return;if(n.frequency)n.frequency*=.55;for(const v of Object.values(n))broaden(v);}broaden(field);
 }
 if(combine)field=combine(field);
 const structure=field,companion=branchActive(c)?companionField(structure,c,seed+401):null;
 if(companion)field=weaveField(field,companion,c);
 const region=c.region&&c.region!=='none'?{op:'shapes',shape:'circle',profile:'soft',seed:seed+1,x:c.region==='offset'?.32:.5,y:c.region==='offset'?.61:.5,radius:.09+rr()*.06,softness:.003}:null;
 const broad=({op:'shapes',shape:'circle',profile:'soft',seed:seed+2,x:.38+rr()*.2,y:.4+rr()*.2,radius:.32+rr()*.08,softness:.035});
 let mass=null;
 if(c.composition==='islands')mass=sharpen(structure,.48,45);
 if(c.composition==='sweep')mass=sharpen(({op:'waves',seed:seed+13,frequency:1.8,planeFrequency:2.6,radialFrequency:0,planeAmplitude:.5,radialAmplitude:0,modulation:.8}),.52,70);
 if(c.composition==='medallion')mass=sharpen(broad,.5,90);

 if(region)mass=mass?mul(mass,inverse(region)):inverse(region);
 const nativeGeometry=appearance==='graphic'&&['growth','branches','fracture','tiles','flame'].includes(c.field)&&['none',undefined].includes(c.rewrite);
 const geometricInk=field;if(nativeGeometry&&c.marks&&c.marks!=='tone')field={op:'normalize',a:{op:'distanceTransform',a:field,threshold:.3}};
 const dense=c.density==='dense',frequency=dense?13+mr()*7:5+mr()*4;
 let coverage=nativeGeometry&&c.marks==='tone'?geometricInk:null;
 if(c.marks==='contours')coverage={op:'patternChannel',channel:'coverage',source:{op:'contourBands',seed,field,lineFrequency:frequency,lineWidth:.20+mr()*.15,lineSharpness:24,baseCoverage:0}};
 if(['flow','ribbons'].includes(c.marks)){
  let flow=velocityEdit(c.velocity,remap(field,.1,.85),seed+102);
  if(c.guide==='tangent'){
   // Combine scalar guides before taking one normalized curl.
   flow=flow.op==='curl'
    ?{op:'curl',field:mix(flow.field,region,.65/(.65+.35*flow.amount)),amount:.65+.35*flow.amount}
    :{op:'mix',inputType:'velocity',a:flow,b:{op:'curl',field:region,amount:1},amount:.65};
  }
  coverage={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field,flow,strokeCount:c.marks==='ribbons'?(dense?180:90):(dense?1600:700),steps:c.marks==='ribbons'?150:110,strokeOpacity:c.marks==='ribbons'?.9:.5,strokeRadius:c.marks==='ribbons'?(dense?3:5):(dense?1.05:1.55),speedScale:1}};
 }
 if(c.marks==='hatch'){
  coverage={op:'patternChannel',channel:'coverage',source:{op:'hatching',seed,field,lineFrequency:frequency,lineWidth:.2,lineSharpness:30,hatchSlope:hatchSlope(seed),baseCoverage:0}};
 }
 if(c.marks==='stipple')coverage={op:'patternChannel',channel:'coverage',source:{op:'stipplePattern',field:sharpen(field,.55,18),seed,dotCount:dense?18000:6500,dotOpacity:.85,radiusMin:.65,radiusRange:dense?1.1:1.6}};
 const palette=c.palette&&typeof c.palette==='object'?c.palette:defaultPalette(),colors=palette.colors,ground=palette.ground;
 const light=.12+r()*.65;
 const material=({flat:'applyPalette',relief:'relief',glaze:'glaze',iridescent:'iridescent'})[c.surface]??'applyPalette';
 const layer=(f,cs,mask=null,opacity=1,treatment='applyPalette')=>({field:f,treatment,palette:0,colors:cs,opacity,blend:'normal',light,...(mask?{mask}:{}),...(treatment==='relief'?{slopeStrength:appearance==='relief'?9:4,ambient:.3,diffuse:.85,specular:.25,shininess:18,lightElevation:.6}:{}),...(treatment==='glaze'?{baseAbsorption:.1,concentrationScale:.8}:{}),...(treatment==='iridescent'?{slopeStrength:2,baseThickness:130,thicknessRange:280,refractiveIndex:1.4}:{})});
 // Material shading acts on the broad substrate; sharp marks are colored through
 // coverage, never embossed as binary heights. A second scale shares the geometry.
 const tonal=c.tonality==='terraced'?mix(field,{op:'terrace',a:field,levels:c.articulation==='pleated'?10:4+Math.floor(r()*3)},.65):field;
 // An opaque all-over image needs one field and one material, not three layers.
 const layers=[];
 if(!c.field||mass||coverage)layers.push(layer(constant(0),solid(ground)));
 if(c.field){
  const treatment=appearance==='relief'&&material==='applyPalette'?'relief':material;
  if(coverage){
   layers.push(layer(field,palette.inkColors??colors,mass?mul(coverage,mass):coverage));
  }else{
   layers.push(layer(tonal,colors,mass,1,treatment));
   if(c.accent==='contours'){
    const detail={op:'patternChannel',channel:'coverage',source:{op:'contourBands',seed:seed+5,field:structure,lineFrequency:3+r()*3,lineWidth:.06,lineSharpness:50,baseCoverage:0}};
    layers.push(layer(constant(0),solid(palette.accent),mass?mul(detail,mass):detail,.65));
   }
  }
 }
 if(c.symmetry&&c.symmetry!=='none'){const symmetry=mapping(c.symmetry==='mirror'?'mirrorX':c.symmetry==='radial'?'rotate':c.symmetry,seed);for(const l of layers)if(l.field.op!=='constant'||l.mask)l.symmetry=symmetry;}
 const effects=[];if(c.finish&&c.finish!=='none'){if(c.finish==='localRelief')layers.at(-1).pipeline=[{op:'relief',field:{op:'channel',parent:'self',channel:'height'},slopeStrength:1,ambient:.7,diffuse:.3,specular:.05}];else effects.push({op:c.finish,amount:c.finish==='grain'?.025:.12,angle:.3,intensity:.22,blendAmount:.12,channelShift:.0024,falloff:.5});}
 const base={version:2,fieldFormat:'literal-v1',seed,lineage:{kind:'preference-guided',parents:[],change:'Semantic grammar v6'},generationTrace:{version:1,grammarVersion:6,seed,choices:{...c},features:features(c),steps:run.steps,prior:run.prior,beta:run.beta,weights:{...run.weights},modelGalleries:run.modelGalleries},layers,effects};
 const genome=composeBranches(base,structure,companion,c,seed,palette);
 assertDistinctBlends(genome);
 return keepGround?genome:compactBlackGround(genome);
}
export function graphNodes(g){const result={};function visit(v,path){if(!v||typeof v!=='object')return;
 const params=()=>Object.fromEntries(Object.entries(v).filter(([,x])=>x===null||typeof x!=='object'));
 if(v.op)result[path]={op:v.op,params:params()};
 if(v.kind==='hybrid')result[path]={op:'hybrid:'+v.method,params:{...params(),controls:v.controls}};
 if(v.type&&WARP_TYPES.includes(v.type))result[path]={op:'deform:'+v.type,params:params()};
 if(v.treatment)result[path+'.material']={op:v.treatment,params:{...params(),colors:v.colors}};
 if(v.symmetry)result[path+'.mapping']={op:'symmetry',params:v.symmetry};
 for(const [k,x]of Object.entries(v))if(k!=='generationTrace'&&k!=='lineage')visit(x,`${path}.${k}`);
 }visit(g,'graph');return result;}
export function graphDelta(before,after){const a=graphNodes(before),b=graphNodes(after);return {added:Object.keys(b).filter(k=>!a[k]).map(path=>({path,...b[path]})),removed:Object.keys(a).filter(k=>!b[k]).map(path=>({path,...a[path]})),modified:Object.keys(b).filter(k=>a[k]&&JSON.stringify(a[k])!==JSON.stringify(b[k])).map(path=>({path,before:a[path],after:b[path]}))};}
export function guidedBatch(model=emptyModel(),r=Math.random,count=12,{beta=1}={}){return Array.from({length:count},()=>compileRun(finishRun(createRun(Math.floor(r()*4294967296),model,{beta}))));}
