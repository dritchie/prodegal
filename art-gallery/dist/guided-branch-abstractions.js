// Reusable constructions over existing scalar, material and image nodes.
// A single companion is shared by all edits; no recursive grammar expansion.
const option=(id,label,prior,effect)=>({id,label,prior,effect});
export const branchActive=c=>['detailWeave','imageBlend','selective'].some(k=>c[k]&&c[k]!=='none');
const active=(c,k)=>!!c[k]&&c[k]!=='none';
const needsCompanion=c=>active(c,'detailWeave')||active(c,'imageBlend');
const parameter=(id,label,when,description)=>({id,label,when,parameter:true,intent:description+' Five sampled levels share smooth preference features.',options:[0,.25,.5,.75,1].map((value,i)=>({...option(String(i),`${Math.round(value*100)}%`,[.1,.2,.4,.2,.1][i],description),value}))});
export const BRANCH_ABSTRACTIONS=[
 {id:'detailWeave',label:'Structure-following detail',intent:'Modify the substrate with a finer branch carried by its own structure.',options:[option('none','Keep existing detail',.55,'Leave the substrate unchanged.'),option('etched','Etched contours',.15,'Warp fine contour bands with the substrate and mix their coverage into its height.'),option('folded','Folded field',.15,'Carry a finer ridged field through the substrate’s curl and mix it into the height.'),option('fibrous','Directional fibers',.15,'Warp a fine directional wave field with the substrate before mixing its height.')]},
 {id:'imageBlend',label:'Full-color branch composition',intent:'Combine independently colored branches without reducing their output to luminance.',options:[option('none','Keep layered image',.65,'Keep the existing colored layers.'),option('shade','Coupled shading',.175,'Use the companion as geometry to shade the original full-color image.'),option('multiscale','Color across scales',.175,'Combine fine companion color with broad original color using Multiscale.')]},
 {id:'selective',label:'Selective detail and light',intent:'Apply detail or illumination through a structural mask. Reuse the structural field, without an extra noise branch.',options:[option('none','No selective pass',.6,'Keep the existing local contrast.'),option('detail','Localized relief',.2,'Shade the existing structural height through its own mask; add no independent noise field.'),option('light','Localized light',.2,'Apply a restrained masked bloom to bright parts of the image.')]},
 {id:'branchAlignment',label:'Independent branch transforms',when:needsCompanion,intent:'Move only the companion branch; preserve the shared symmetry choice.',options:[option('shared','Aligned coordinates',.65,'Keep the companion in its original coordinate frame.'),option('deform','Displaced coordinates',.35,'Deform the companion with an independent noise mapping before combining it.')]},
 parameter('branchScale','Companion detail scale',needsCompanion,'Set the spatial frequency of the companion, from broad to fine.'),
 parameter('branchCoupling','Structural coupling',needsCompanion,'Set how strongly the substrate warps or carries the companion.'),
 parameter('branchStrength','Detail contribution',c=>active(c,'detailWeave'),'Set how much companion detail changes the substrate height.'),
 parameter('branchMix','Color contribution',c=>active(c,'imageBlend'),'Set the companion contribution in the full-color combination.'),
 parameter('branchCoverage','Selective coverage',c=>active(c,'selective'),'Set how broadly the structural mask admits detail or illumination.'),
 parameter('branchLight','Highlight strength',c=>c.selective==='light','Set the intensity of localized illumination.'),
 parameter('branchDisplacement','Branch displacement',c=>needsCompanion(c)&&c.branchAlignment==='deform','Set the amount of independent companion deformation.')
];
export const parameterValue=(c,id)=>BRANCH_ABSTRACTIONS.find(a=>a.id===id)?.options.find(o=>o.id===c[id])?.value??.5;
const basis=x=>[(1-x)**2,2*x*(1-x),x*x];
export const BRANCH_TERMS=BRANCH_ABSTRACTIONS.filter(a=>a.parameter).flatMap(a=>['low','middle','high'].map((level,i)=>({id:`${a.id}:${level}`,name:`${a.label} · ${level}`,label:`${a.label} · ${level}`,category:a.label,description:`Preference for ${level} values. ${a.intent} This is a construction parameter, not an image-quality measurement.`,penalty:1})));
export function branchOptionFeatures(a,o){return a.parameter?Object.fromEntries(basis(o.value).map((v,i)=>[`${a.id}:${['low','middle','high'][i]}`,v])):{[`${a.id}:${o.id}`]:1};}
export function branchFeatures(c){return Object.assign({},...BRANCH_ABSTRACTIONS.filter(a=>a.parameter&&a.when(c)&&c[a.id]!==undefined).map(a=>branchOptionFeatures(a,a.options.find(o=>o.id===c[a.id])??a.options[2])));}
const mix=(a,b,amount)=>({op:'mix',a,b,amount});
const remap=(a,lo,hi)=>({op:'linearRemap',a,outputMin:lo,outputMax:hi});
export function companionField(field,c,seed){
 if(!needsCompanion(c))return field;
 const scale=parameterValue(c,'branchScale'),coupling=parameterValue(c,'branchCoupling'),frequency=3+21*scale;
 let detail=c.detailWeave==='etched'?{op:'patternChannel',channel:'coverage',source:{op:'contourBands',field,lineFrequency:frequency,lineWidth:.12,lineSharpness:32,baseCoverage:0}}:c.detailWeave==='fibrous'?{op:'waves',seed,frequency,planeFrequency:frequency,radialFrequency:0,planeAmplitude:.48,radialAmplitude:0,modulation:.25}:{op:'ridged',seed,frequency,octaves:3,basis:'perlin',lacunarity:2.03,persistence:.42};
 // Move an independent displacement inside the companion when the
 // substrate already ends in Deform. Avoid a second parallel Advect.
 const displace=a=>({op:'deform',a,boundary:'mirror',warps:[{type:'noise',seed:seed+1,amount:.02+.22*parameterValue(c,'branchDisplacement'),frequency:1.2,angle:.3,phase:.4,cx:0,cy:0}]});
 const shift=c.branchAlignment==='deform';
 if(shift&&field.op==='deform')detail=displace(detail);
 if(c.detailWeave==='folded'&&field.op!=='advect')detail={op:'advect',a:detail,flow:{op:'curl',field,amount:.12+.65*coupling},steps:5,stepSize:.3};
 else detail={op:'warp',a:detail,b:field,amount:.05+.65*coupling,displacementScale:.2,offsetX:.13,offsetY:-.09,boundary:'mirror'};
 if(shift&&field.op!=='deform')detail=displace(detail);
 return detail;
}
export function weaveField(field,detail,c){return active(c,'detailWeave')?mix(field,detail,.03+.17*parameterValue(c,'branchStrength')):field;}
export function composeBranches(base,structure,detail,c,seed,palette){
 if(!branchActive(c))return base;
 // Local image stages preserve color. Their mask is independent of fine detail.
 const symmetry=base.layers.find(l=>l.symmetry)?.symmetry;
 const mapped=f=>symmetry?{op:'transform',a:f,symmetry}:f;
 const mask=mapped({op:'threshold',a:structure,amount:.78-.56*parameterValue(c,'branchCoverage'),sharpness:12});
 const stages=[];
 if(c.selective==='detail')stages.push({op:'relief',field:mapped(structure),mask,amount:.7,slopeStrength:9,light:.18,lightElevation:.65,ambient:.55,diffuse:.65,specular:.16,shininess:22});
 if(c.selective==='light')stages.push({op:'bloom',mask,threshold:.48,highlightGain:1.6,blurRadius:.008,secondaryRadius:.004,intensity:.12+.65*parameterValue(c,'branchLight')});
 if(!active(c,'imageBlend'))return stages.length?{...base,pipeline:[...(base.pipeline??[]),...stages]}:base;
 const companion={version:2,fieldFormat:'literal-v1',seed:seed+1,layers:[{field:mix(remap(structure,.15,.8),detail,.65),treatment:'relief',colors:palette.inkColors??palette.colors,palette:0,opacity:1,blend:'normal',light:.18,slopeStrength:7,ambient:.4,diffuse:.65,specular:.18,shininess:20,...(symmetry?{symmetry}: {})}],effects:[]};
 const root=`v3-${seed}`,a=`branch-detail-${seed}`,b=`branch-base-${seed}`;
 const {generationTrace,lineage,...source}=base;
 return {version:3,fieldFormat:'literal-v1',seed,lineage,generationTrace,graph:{root,nodes:{[a]:{kind:'source',genome:companion},[b]:{kind:'source',genome:source},[root]:{kind:'hybrid',method:c.imageBlend,seed,a,b,stack:[],amount:.15+.55*parameterValue(c,'branchMix'),detail:.4,variant:0,materialChannel:'height',guideChannel:'height',mask:{op:'constant',value:.5},controls:{shade:{geometryWeight:.7,blurRadius:.004,ambient:.9-.4*parameterValue(c,'branchMix'),diffuse:.25+.6*parameterValue(c,'branchMix'),shadingExponent:.8},multiscale:{blurRadius:.012,backgroundRadiusRatio:1.5}},...(stages.length?{pipeline:stages}:{})}}}};
}
