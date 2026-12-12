import {samplePalette,paletteFromLatents} from './engine/continuous-palette.js';
export function paletteBin(p){const c=p.lch.reduce((s,x)=>s+x[1],0)/p.lch.length;return c<.035?'neutral':c<.10?'muted':'colorful';}
import * as base from '../../guided-generation.js';
export const BASE_ABSTRACTIONS=base.ABSTRACTIONS;
const priorPlanner=base.createPlanner();
export const EDITS=[
 {id:'sourceScale',label:'Rescale existing structure',description:'Multiply existing source frequencies; no nodes added. Does not alter the symmetry choice.',options:[{id:'broad',factor:.5},{id:'open',factor:.75},{id:'native',factor:1},{id:'fine',factor:1.5},{id:'intricate',factor:2.2}]},
 {id:'dynamics',label:'Retune existing simulation',description:'Modify fluid duration/vortices or reaction kinetics in place; no new simulation branches.',options:[{id:'calm',factor:.65},{id:'native',factor:1},{id:'energetic',factor:1.5}]},
 {id:'lighting',label:'Retune existing relief',description:'Modify ambient/diffuse/specular balance on existing relief materials; leaves other materials unchanged.',options:[{id:'soft',factor:.6},{id:'native',factor:1},{id:'sculpted',factor:1.5}]},
 {id:'markScale',introduced:2,label:'Respace existing marks',description:'Change contour/hatch frequency or flow/stipple density while compensating stroke width. Reuses the same field and adds no nodes.',options:[{id:'open',factor:.55},{id:'native',factor:1},{id:'fine',factor:1.8}]},
 {id:'warpStrength',introduced:2,label:'Retune coordinate coupling',description:'Scale existing warp and deformation amplitudes in place without adding another driver or changing symmetry.',options:[{id:'gentle',factor:.5},{id:'native',factor:1},{id:'strong',factor:1.6}]}
];
export function featureMap(g,c,edits={},interactions=false){
 const f=base.features(c,6);
 for(const a of EDITS)f[`edit:${a.id}:${edits[a.id]??'native'}`]=1;
 if(interactions){
  for(const [a,b] of [['field','appearance'],['field','surface'],['appearance','marks'],['field','rewrite'],['field','deformation'],['surface','finish']])if(c[a]!==undefined&&c[b]!==undefined)f[`pair:${a}=${c[a]}|${b}=${c[b]}`]=1;
  f[`pair:field=${c.field}|sourceScale=${edits.sourceScale??'native'}`]=1;
  if(c.marks)f[`pair:marks=${c.marks}|markScale=${edits.markScale??'native'}`]=1;
  if(c.deformation)f[`pair:deformation=${c.deformation}|warpStrength=${edits.warpStrength??'native'}`]=1;
 }
 return f;
}
export function generate(seed,libraryVersion=0,symmetry,radialConstraint,config={}){
 const priors=config.optimizePriors&&config.libraryPriors;
 const planner=priors?{distribution(choices){
  const decision=priorPlanner.distribution(choices);
  const weights=priors[decision.id];
  // The reference field uses coupled draws in sampleDetailed.
  if(!weights||decision.id==='field')return decision;
  return {...decision,options:decision.options.map(o=>({...o,prior:weights[o.id],probability:weights[o.id]}))};
 }}:priorPlanner;
 let run=base.createRun(seed);const pr=base.seededRandom(seed^0x41371);
 while(base.nextDecision(run.choices)){
  const a=base.nextDecision(run.choices),allowed=config.allowedChoices?.[a.id];let forced;
  if(allowed&&a.kind!=='continuous'){
   const options=planner.distribution(run.choices).options.filter(o=>allowed.includes(o.id));
   if(!options.length)throw Error('Pruned library has no eligible choice for '+a.id);
   let draw=pr()*options.reduce((sum,o)=>sum+o.probability,0);forced=options.at(-1).id;
   for(const o of options){draw-=o.probability;if(draw<=0){forced=o.id;break;}}
  }
  if(a.id==='field'&&config.sourceTarget)forced=config.sourceTarget;
  if(a.kind!=='continuous'&&config.forcedChoices?.[a.id]!==undefined)forced=config.forcedChoices[a.id];
  run=base.stepRun(run,forced,planner);
  if(a.kind==='continuous'&&config.forcedChoices?.palette)run.choices.palette=config.forcedChoices.palette;
  if(a.kind==='continuous'&&(config.paletteTarget||Number.isFinite(config.hueAnchor))){
   const anchor=p=>{if(!Number.isFinite(config.hueAnchor))return p;const z=[...p.latents];z[0]=(config.hueAnchor+(config.hueRadius??0)*(2*z[0]-1)+1)%1;return paletteFromLatents(z);};run.choices.palette=anchor(run.choices.palette);
   if(config.paletteTarget&&paletteBin(run.choices.palette)!==config.paletteTarget){let found=false;for(let j=0;j<256;j++){const palette=anchor(samplePalette((seed^0x217531)+Math.imul(j+1,2654435761),{},0).palette);if(paletteBin(palette)===config.paletteTarget){run.choices.palette=palette;found=true;break;}}if(!found){if(config.paletteReference)run.choices.palette=config.paletteReference;else throw Error('Palette stratum rejection failed');}}
  }

 }
 if(symmetry!==undefined)run.choices.symmetry=symmetry;
 if(radialConstraint!==undefined){
  if(radialConstraint)run.choices.field='radial';
  else if(run.choices.field==='radial'){
   const opts=BASE_ABSTRACTIONS.find(a=>a.id==='field').options.filter(o=>o.id!=='radial'),total=opts.reduce((s,o)=>s+o.prior,0);let draw=base.seededRandom(seed^0x8329)()*total;
   for(const o of opts){draw-=o.prior;if(draw<=0){run.choices.field=o.id;break;}}
  }
 }
 const edits={},r=base.seededRandom(seed^0x739891);
 if(libraryVersion>=1)for(const a of EDITS.filter(a=>(a.introduced??1)<=libraryVersion)){let draw=r();
  if(priors?.[a.id]){
   const pos=a.options.findIndex(o=>(draw-=priors[a.id][o.id])<0);
   draw=(pos<0?a.options.length-.5:pos+.5)/a.options.length;
  }
  edits[a.id]=config.enabledEdits&&!config.enabledEdits.includes(a.id)?'native':(config.forcedEdits?.[a.id]??a.options[Math.floor(draw*a.options.length)].id);}
 const g=(config.replayCompiler??base.compileRun)(run,{keepGround:true});
 if(libraryVersion>=1){
  const scale=EDITS[0].options.find(o=>o.id===edits.sourceScale).factor,energy=EDITS[1].options.find(o=>o.id===edits.dynamics).factor,light=EDITS[2].options.find(o=>o.id===edits.lighting).factor;
  const mark=EDITS.find(a=>a.id==='markScale').options.find(o=>o.id===(edits.markScale??'native')).factor,warp=EDITS.find(a=>a.id==='warpStrength').options.find(o=>o.id===(edits.warpStrength??'native')).factor;
  const seen=new WeakSet();function visit(n){if(!n||typeof n!=='object'||seen.has(n))return;seen.add(n);
   if(n.op&&['fbm','ridged','waves','gyroid','julia','gabor','shapes'].includes(n.op)){for(const k of ['frequency','planeFrequency','radialFrequency','carrierFrequency','cellFrequency','bandFrequency'])if(Number.isFinite(n[k]))n[k]*=scale;}
   if(['contourBands','hatching'].includes(n.op)&&n.lineFrequency)n.lineFrequency*=mark;
   if(n.op==='traceFlow'){n.strokeCount=Math.round(Math.min(4000,n.strokeCount*mark));n.strokeRadius/=Math.sqrt(mark);}
   if(n.op==='stipplePattern'){n.dotCount=Math.round(Math.min(40000,n.dotCount*mark));n.radiusMin/=Math.sqrt(mark);n.radiusRange/=Math.sqrt(mark);}
   if(n.op==='warp'&&Number.isFinite(n.amount))n.amount*=warp;
   if(n.op==='deform')for(const w of n.warps??[])if(Number.isFinite(w.amount))w.amount*=warp;
   if(n.op==='fluid'){n.iterations=Math.max(8,Math.min(48,Math.round(n.iterations*energy)));n.vortexCount=Math.max(2,Math.min(10,Math.round(n.vortexCount/energy)));}
   if(n.op==='reaction'){n.feedRate=Math.max(.025,Math.min(.05,n.feedRate+(energy-1)*.012));n.killRate=Math.max(.05,Math.min(.068,n.killRate+(energy-1)*.006));}
   if(n.treatment==='relief'||n.op==='relief'){n.slopeStrength=(n.slopeStrength??4)*light;n.ambient=Math.min(.85,(n.ambient??.3)/light);n.specular=Math.min(.5,(n.specular??.2)*light);}
   for(const [k,v]of Object.entries(n))if(!['generationTrace','lineage'].includes(k))visit(v);
  }visit(g);
 }
 // Revisions change existing abstractions, not their option count or node wiring.
 if(config.abstractionRevision){
  const visited=new WeakSet();function revise(n){if(!n||typeof n!=='object'||visited.has(n))return;visited.add(n);
   if(['reaction-seeding','varied-reaction'].includes(config.abstractionRevision)&&n.op==='reaction'){delete n.seedField;n.feedInfluence=.006;n.iterations=520;if(config.abstractionRevision==='varied-reaction'){const q=base.seededRandom(n.seed^0x53719),style=run.choices.articulation;const count=style==='calm'?6:style==='pleated'?32:14,steps=style==='calm'?280:style==='pleated'?520:380;n.spotCount=Math.round(count*(.8+.4*q()));n.iterations=Math.round(steps*(.8+.4*q()));}}
   if(config.abstractionRevision==='scale-coherence'){
    // Undo excessive broadening for tonal appearances; keep both source and carrier coherent.
    const tonal=['gradient','atmosphere'].includes(run.choices.appearance);
    if(tonal&&n.frequency)n.frequency*=1.45;
    if(n.op==='cells')n.siteCount=Math.max(4,Math.round(n.siteCount*Math.pow(EDITS[0].options.find(o=>o.id===edits.sourceScale).factor,2)));
    if(n.op==='fbm'){n.octaves=Math.max(3,n.octaves??3);n.persistence=.38;}
   }
   if(config.abstractionRevision==='material-range'&&(n.treatment==='relief'||n.op==='relief')){
    // Tie lighting to the existing articulation choice instead of one glossy default.
    const style=run.choices.articulation;
    n.specular=style==='calm'?.08:style==='pleated'?.2:.12;
    n.shininess=style==='pleated'?30:10;
    n.ambient=style==='calm'?.42:.25;
    n.slopeStrength=(n.slopeStrength??4)*(style==='calm'?.7:1.15);
   }
   for(const [k,v] of Object.entries(n))if(!['generationTrace','lineage'].includes(k))revise(v);
  }revise(g);
 }
 g.generationTrace.searchEdits=edits;return {genome:g,choices:run.choices,edits};
}
export function snapshot(config){return {libraryVersion:config.libraryVersion,baseGrammarVersion:6,abstractions:BASE_ABSTRACTIONS.map(a=>({id:a.id,label:a.label,intent:a.intent,conditional:!!a.when,kind:a.kind??'discrete',options:a.options.filter(o=>!config.allowedChoices?.[a.id]||config.allowedChoices[a.id].includes(o.id))})),edits:EDITS.filter(a=>(a.introduced??1)<=config.libraryVersion&&(!config.enabledEdits||config.enabledEdits.includes(a.id))),preferenceTerms:[...base.TERMS,...Object.keys(config.predictor?.weights??{}).filter(id=>!base.TERMS.some(t=>t.id===id)).map(id=>({id,label:id,category:id.startsWith('pair:')?'Construction interactions':'Parameter edits',description:id.startsWith('context:')?'Joint occurrence of '+id.slice(8).replace('|',' and '):id.startsWith('palette-context:')?'Palette property conditional on '+id.slice(16).replace('|','; '):id.startsWith('parameter:')?'Mean signed log node parameter '+id.slice(10):id.startsWith('pair:')?'Preference for the joint occurrence of '+id.slice(5).replace('|',' and '):'Preference for the in-place edit '+id.slice(5)}))],initialWeights:config.predictor?.weights??{},predictorIntercept:config.predictor?.intercept??0,sampling:config};}

// Couple the two categorical priors so unchanged draws keep their exact artwork.
export function fieldWithPrior(seed,original,prior){
 const options=BASE_ABSTRACTIONS.find(a=>a.id==='field').options;
 const p=options.find(o=>o.id===original).prior;
 const random=base.seededRandom(seed^0xaf52873);
 if(random()*p<prior[original])return original;
 const gain=o=>Math.max(0,prior[o.id]-o.prior);
 let draw=random()*options.reduce((s,o)=>s+gain(o),0);
 for(const o of options)if((draw-=gain(o))<0)return o.id;
 throw Error('Invalid field prior');
}
