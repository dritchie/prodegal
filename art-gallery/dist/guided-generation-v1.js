// Semantic grammar v1. Planning never executes graph nodes or renders images.
// Both the gallery and generation-lab import this implementation.
export const GRAMMAR_VERSION=1;
const option=(id,label,prior,effect)=>({id,label,prior,effect});
export const ABSTRACTIONS=[
 {id:'field',label:'Build a substrate',intent:'Establish a continuous scalar composition.',options:[option('terrain','Soft terrain',.4,'Add a low-frequency fractal-noise node.'),option('waves','Interference',.35,'Add intersecting plane and radial waves.'),option('cells','Cellular regions',.25,'Add a nearest-site cellular distance field.')]},
 {id:'region',label:'Reserve an opening',intent:'Keep a silhouette clear of the surrounding composition.',options:[option('none','Uninterrupted',.5,'Leave the composition unmasked.'),option('center','Central opening',.2,'Add a soft circular region, invert it, and mask the foreground.'),option('offset','Off-center opening',.3,'Add an offset soft circular region, invert it, and mask the foreground.')]},
 {id:'marks',label:'Describe the substrate',intent:'Reuse the same substrate as continuous tone, contours, or traced marks.',options:[option('tone','Continuous tone',.4,'Keep the scalar substrate.'),option('contours','Contour lines',.3,'Add Contour Bands and read its coverage channel.'),option('flow','Flowing strokes',.3,'Add a Direction Field, Trace Flow, and a coverage-channel reader.')]},
 {id:'guide',label:'Guide around the opening',intent:'Blend the incoming direction with a tangent field around the reserved region.',when:s=>s.marks==='flow'&&s.region!=='none',options:[option('straight','Keep incoming direction',.4,'Keep the Direction Field unchanged; the opening still masks marks.'),option('tangent','Bend around region',.6,'Add Curl of the region and Mix it with the incoming velocity field.')]},
 {id:'density',label:'Set mark density',intent:'Choose a broad, learnable density range.',when:s=>s.marks!=='tone',options:[option('sparse','Sparse marks',.5,'Set contour frequency to 7–10 or stroke count to 70–100.'),option('dense','Dense marks',.5,'Set contour frequency to 19–25 or stroke count to 230–300.')]},
 {id:'symmetry',label:'Organize the composition',intent:'Optionally repeat the composition through a shared spatial mapping.',options:[option('none','Asymmetric',.6,'Keep the foreground and opening unchanged.'),option('mirror','Mirror',.25,'Wrap the field and opening mask in the same horizontal symmetry.'),option('radial','Radial repetition',.15,'Wrap the field and opening mask in the same rotational symmetry.')]},
 {id:'surface',label:'Color the surface',intent:'Use a flat, illuminated, or glazed material on the same geometry.',options:[option('flat','Flat color',.55,'Assign Apply Palette to the foreground.'),option('relief','Relief lighting',.25,'Assign Relief to the foreground, retaining the underlying field as height.'),option('glaze','Pigment glaze',.2,'Assign Glaze to the foreground.')]},
 {id:'palette',label:'Choose a palette',intent:'Choose color independently of the structural recipe.',options:[option('mono','Monochrome',.3,'Assign an ivory-to-charcoal palette to both layers.'),option('warm','Warm earth',.35,'Assign a cream, ochre, vermilion, and dark-brown palette.'),option('cool','Cool mineral',.35,'Assign a pale-blue, turquoise, indigo, and navy palette.')]}
];
export const TERMS=[...ABSTRACTIONS.flatMap(a=>a.options.map(o=>({id:`${a.id}:${o.id}`,label:`${a.label} / ${o.label}`,description:o.effect,penalty:1}))),{id:'interaction:dense-relief',label:'Dense marks × relief',description:'Additional preference when dense marks and relief occur together.',penalty:3}];
export const emptyModel=()=>({version:1,weights:{},galleries:0,pairs:0});
export function features(choices){const f={};for(const a of ABSTRACTIONS)if(choices[a.id]!==undefined)f[`${a.id}:${choices[a.id]}`]=1;if(choices.density==='dense'&&choices.surface==='relief')f['interaction:dense-relief']=1;return f;}
export const utility=(weights,f)=>Object.entries(f).reduce((v,[k,x])=>v+(weights[k]??0)*x,0);
export function nextDecision(choices){return ABSTRACTIONS.find(a=>choices[a.id]===undefined&&(!a.when||a.when(choices))&&ABSTRACTIONS.slice(0,ABSTRACTIONS.indexOf(a)).every(b=>choices[b.id]!==undefined||(b.when&&!b.when(choices))))??null;}
export function seededRandom(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
const logSumExp=xs=>{const m=Math.max(...xs);return m+Math.log(xs.reduce((s,x)=>s+Math.exp(x-m),0));};
export function createPlanner(model=emptyModel(),beta=1){
 const weights=Object.fromEntries(TERMS.map(t=>[t.id,Number.isFinite(model.weights?.[t.id])?model.weights[t.id]:0]));
 if(!Number.isFinite(beta)||beta<0||beta>10)throw new Error('Preference strength must be between 0 and 10.');
 const cache=new Map();
 // Exact authored-prior expectation of exp(beta * completed-trace utility).
 function logPartition(choices){const key=JSON.stringify(choices);if(cache.has(key))return cache.get(key);const a=nextDecision(choices);const z=a?logSumExp(a.options.map(o=>Math.log(o.prior)+logPartition({...choices,[a.id]:o.id}))):beta*utility(weights,features(choices));cache.set(key,z);return z;}
 function distribution(choices){const a=nextDecision(choices);if(!a)return null;const rows=a.options.map(o=>({...o,logContinuation:logPartition({...choices,[a.id]:o.id})}));const z=logSumExp(rows.map(o=>Math.log(o.prior)+o.logContinuation));return {id:a.id,label:a.label,options:rows.map(o=>({...o,probability:Math.exp(Math.log(o.prior)+o.logContinuation-z)}))};}
 return {weights,beta,distribution,logPartition};
}
export function createRun(seed,model=emptyModel(),{prior=false,beta=1}={}){return {version:1,seed:seed>>>0,choices:{},steps:[],prior,beta,weights:{...model.weights},modelGalleries:model.galleries??0};}
export function stepRun(run,forcedChoice){const planner=createPlanner({weights:run.weights},run.prior?0:run.beta),decision=planner.distribution(run.choices);if(!decision)return run;const draw=seededRandom((run.seed+Math.imul(run.steps.length+1,2654435761))>>>0)();let selected=decision.options.at(-1),sum=0;for(const o of decision.options){sum+=o.probability;if(draw<sum){selected=o;break;}}if(forcedChoice!==undefined){selected=decision.options.find(o=>o.id===forcedChoice);if(!selected)throw new Error('Choice is not eligible in this state.');}return {...run,choices:{...run.choices,[decision.id]:selected.id},steps:[...run.steps,{...decision,selected:selected.id,draw,forced:forcedChoice!==undefined}]};}
export function finishRun(run){while(nextDecision(run.choices))run=stepRun(run);return run;}
const palettes={mono:['#f5f0e4','#d7d1c5','#8c8a85','#414344','#141b20'],warm:['#fff0d2','#efc477','#d78242','#963f32','#302431'],cool:['#e6f3ef','#99d5cf','#3d99b0','#395586','#182839']};
// Prefix compilation is deterministic: inspecting or previewing cannot consume
// the sampler's random stream. Node identities below are paths in this graph.
export function compileRun(run){const c=run.choices,r=seededRandom(run.seed),seed=run.seed,regionRandom=seededRandom(seed^0x6273),markRandom=seededRandom(seed^0x9281),directionRandom=seededRandom(seed^0x1325);
 let field={op:'constant',value:.5};
 if(c.field==='terrain')field={op:'fbm',seed,frequency:1.8+r()*2.4,basis:'perlin',octaves:4,lacunarity:2.03,persistence:.52};
 if(c.field==='waves')field={op:'waves',seed,frequency:2+r()*2,modulation:.4,planeFrequency:3,radialFrequency:4,planeAmplitude:.28,radialAmplitude:.22};
 if(c.field==='cells')field={op:'cells',seed,siteCount:10+Math.floor(r()*12),distanceMode:'nearest'};
 const region=c.region&&c.region!=='none'?{op:'shapes',shape:'circle',profile:'soft',seed:seed+1,x:c.region==='offset'?.32:.5,y:c.region==='offset'?.61:.5,radius:.16+regionRandom()*.06,softness:.014}:null;
 const direction=.08+directionRandom()*.3;
 let flow={op:'directionField',field:{op:'linearRemap',a:field,outputMin:direction,outputMax:direction+.5},amount:1,turns:1};
 if(c.guide==='tangent')flow={op:'mix',inputType:'velocity',amount:.78,a:flow,b:{op:'curl',field:region,amount:1}};
 const dense=c.density==='dense';
 if(c.marks==='contours')field={op:'patternChannel',channel:'coverage',source:{op:'contourBands',seed,field,lineFrequency:dense?19+markRandom()*6:7+markRandom()*3,lineWidth:.12,lineSharpness:80,baseCoverage:0}};
 if(c.marks==='flow')field={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field,flow,strokeCount:Math.floor(dense?230+markRandom()*70:70+markRandom()*30),steps:80,strokeOpacity:.7,strokeRadius:1.1,speedScale:1}};
 let mask=region?{op:'invert',a:region}:null;
 if(c.symmetry&&c.symmetry!=='none'){const symmetry={mode:c.symmetry==='mirror'?'mirrorX':'rotate',count:4,angle:0,zoom:1,variation:'none'};field={op:'symmetry',a:field,symmetry};if(mask)mask={op:'symmetry',a:mask,symmetry};}
 const colors=palettes[c.palette??'mono'];
 return {version:2,fieldFormat:'literal-v1',seed,lineage:{kind:'preference-guided',parents:[],change:'Semantic grammar v1'},generationTrace:{version:1,seed,choices:{...c},features:features(c),steps:run.steps,prior:run.prior,beta:run.beta,weights:{...run.weights},modelGalleries:run.modelGalleries},layers:[{field:{op:'constant',value:0},treatment:'applyPalette',palette:0,colors,opacity:1,blend:'normal'},{field,treatment:({flat:'applyPalette',relief:'relief',glaze:'glaze'})[c.surface]??'applyPalette',palette:0,colors,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})}],effects:[]};
}
export function graphNodes(g){const result={};function visit(v,path){if(!v||typeof v!=='object')return;if(v.op){const params=Object.fromEntries(Object.entries(v).filter(([,x])=>x===null||typeof x!=='object'));result[path]={op:v.op,params};}for(const [k,x]of Object.entries(v))if(k!=='generationTrace'&&k!=='lineage')visit(x,`${path}.${k}`);}visit(g,'graph');for(const [i,l]of g.layers.entries())result[`graph.layers.${i}.material`]={op:l.treatment,params:{colors:l.colors,opacity:l.opacity}};return result;}
export function graphDelta(before,after){const a=graphNodes(before),b=graphNodes(after);return {added:Object.keys(b).filter(k=>!a[k]).map(path=>({path,...b[path]})),removed:Object.keys(a).filter(k=>!b[k]).map(path=>({path,...a[path]})),modified:Object.keys(b).filter(k=>a[k]&&JSON.stringify(a[k])!==JSON.stringify(b[k])).map(path=>({path,before:a[path],after:b[path]}))};}
export function guidedBatch(model=emptyModel(),r=Math.random,count=12){return Array.from({length:count},(_,i)=>compileRun(finishRun(createRun(Math.floor(r()*4294967296),model,{prior:i>=Math.ceil(count*.8)}))));}
