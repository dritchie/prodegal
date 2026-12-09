const leaf=(op,seed,extra={})=>({op,seed,scale:.44,detail:.58,bias:.6,...extra});
const layer=field=>({field,treatment:'applyPalette',palette:7,frequency:.22,light:.4,opacity:1,blend:'normal'});
const base=(seed,field)=>({version:2,seed,layers:[layer(field)],effects:[],lineage:{kind:'discovery',parents:[]}});
export const examples=[
 {name:'Warped cells',program:{...base(31,{op:'terrace',amount:.36,a:{op:'warp',amount:.48,a:leaf('cells',12),b:leaf('fbm',72)}}),effects:[{op:'bloom',amount:.36},{op:'vignette',amount:.22}]}},
 {name:'Reaction–diffusion',program:{...base(51,leaf('reaction',41,{seedField:leaf('shapes',12,{shape:'circle',profile:'fill'}),feedField:leaf('fbm',66)})),effects:[{op:'bloom',amount:.3}]}},
 {name:'Interference',program:{...base(81,{op:'symmetry',symmetry:{mode:'dihedral',count:6,angle:Math.PI/6},a:{op:'difference',amount:.5,a:leaf('waves',8),b:leaf('gyroid',13)}}),layers:[{...layer({op:'symmetry',symmetry:{mode:'dihedral',count:6,angle:Math.PI/6},a:{op:'difference',amount:.5,a:leaf('waves',8),b:leaf('gyroid',13)}}),treatment:'iridescent'}],effects:[{op:'soften',amount:.3}]}}
];

// Deliberately small, deterministic programs: each entry exposes its named operation.
for(const example of examples)example.group='Combinations';
let nextSeed=1000;
const add=(group,name,program)=>examples.push({group,name,program});
const source=(op,extra={})=>{const result=leaf(op,++nextSeed,extra);return op==='radial'?{op:'shapes',shape:'circle',profile:'bands',x:.5,y:.5,frequency:result.scale*8/(2*Math.PI),phase:0}:result;};
const specimen=field=>base(++nextSeed,field);
const sources={fbm:'Fractal noise',ridged:'Ridged turbulence',cells:'Voronoi cells',waves:'Waves',gyroid:'Gyroid',shapes:'Distance geometry',julia:'Julia fractal',reaction:'Reaction–diffusion seeds',fluid:'Fluid dye',growth:'Differential Curve Growth',branches:'Branching veins',fracture:'Stress fractures',flame:'Fractal flame',tiles:'Tile grammar',deposition:'Pigment deposition',gabor:'Gabor fibers',physarum:'Chemotactic networks',noise:'Single-octave noise',radial:'Circle bands',constant:'Constant'};
for(const [op,name] of Object.entries(sources))add('Generators & simulations',name,specimen(source(op==='noise'?'fbm':op,op==='noise'?{octaves:1}:op==='constant'?{value:.55}:op==='shapes'?{shape:'star',profile:'bands'}:{})));
for(const op of ['mix','multiply','difference','warp','fold','terrace','invert','ridge','threshold'])add(op==='fold'?'Legacy':'Field operations',op==='fold'?'Legacy · Fold':op[0].toUpperCase()+op.slice(1),specimen({op,amount:.45,a:source('cells'),...(['mix','multiply','difference','warp'].includes(op)?{b:source('waves')}:{})}));
const velocity={
 gradient:{op:'gradient',amount:.6,field:source('fbm')},
 curl:{op:'curl',amount:.6,field:source('cells')},
 vector:{op:'vector',amount:.6,x:source('waves'),y:source('radial')},
};
velocity.vectorMix={op:'mix',inputType:'velocity',amount:.5,a:velocity.gradient,b:velocity.curl};
velocity.vectorTransform={op:'transform',a:velocity.curl,symmetry:{mode:'rotate',count:5,angle:.3}};
velocity.vectorChannel={op:'vectorChannel',artwork:specimen(source('fluid'))};
for(const [op,flow] of Object.entries(velocity))add('Velocity fields',({vector:'Vector components',vectorMix:'Velocity blend',vectorTransform:'Transformed velocity',vectorChannel:'Artwork velocity'})[op]??op[0].toUpperCase()+op.slice(1),specimen({op:'advect',amount:.35,a:source('shapes',{shape:'star',profile:'bands'}),flow}));
add('Field operations','Saved artwork channel',specimen({op:'artworkChannel',artwork:specimen(source('cells')),channel:'edge'}));
for(const mode of ['mirrorX','mirrorY','mirrorXY','rotate','dihedral','kelvin','mobius','logPolar','wallpaper','hyperbolic','joukowski'])add('Spatial operations',({mirrorX:'Horizontal mirror',mirrorY:'Vertical mirror',mirrorXY:'Both mirrors',rotate:'Rotational symmetry',dihedral:'Dihedral symmetry',kelvin:'Kelvin transform',mobius:'Möbius mapping',logPolar:'Spiral repetition',wallpaper:'Wallpaper symmetry',hyperbolic:'Hyperbolic symmetry',joukowski:'Joukowski mapping'})[mode],specimen({op:['mirrorX','mirrorY','mirrorXY','rotate','dihedral'].includes(mode)?'symmetry':'transform',a:source('shapes',{shape:'star',profile:'bands'}),symmetry:{mode,count:5,angle:.3,zoom:1,radius:.25,boundary:'mirror',group:'p6m',frequency:3,ratio:2.3,sectors:3,spiral:.4,p:5,q:4,view:'disk'}}));
for(const type of ['twist','bend','taper','pinch','ripple','wave','noise','displace','curl','flow'])add('Coordinate deformations',type[0].toUpperCase()+type.slice(1)+' deformation',specimen({op:'deform',a:source('shapes',{shape:'box',profile:'bands'}),warps:[{type,amount:.45,frequency:.4,phase:.2,seed:45,...(['displace','curl'].includes(type)?{driver:source('fbm')}:{ }),...(type==='flow'?{flow:source('fluid')}:{})}]}));
for(const treatment of ['applyPalette','contours','relief','ink','filaments','stipple','iridescent','glaze']){const program=specimen(source('cells'));Object.assign(program.layers[0],{treatment,...(treatment==='filaments'?{flow:velocity.curl}:{})});add('Materials',treatment==='applyPalette'?'Apply Palette':treatment==='relief'?'Relief Lighting':treatment[0].toUpperCase()+treatment.slice(1),program);}
for(const op of ['bloom','soften','directional','chromaticDispersion','grain','vignette']){const program=specimen(source('gyroid'));program.effects=[{op,amount:.65,angle:.3}];add('Post-processing',op==='chromaticDispersion'?'Chromatic Dispersion':op[0].toUpperCase()+op.slice(1),program);}
const methods={mask:'Spatial mask',shade:'Shade',guided:'Field-guided filaments',advect:'Cross-advection',relief:'Emboss',multiscale:'Multiscale synthesis',coupled:'Coupled growth',effects:'Spatial effects',grow:'Guided structural growth',fracture:'Fracture and expose',deposit:'Pigment on substrate',recursive:'Recursive transformation',iridescent:'Thin-film material'};
function hybrid(a,b,method,extra={}){
 const seed=++nextSeed,root=`v3-${seed}`,importGraph=g=>g.version===3?structuredClone(g.graph):{root:`v2-${g.seed}`,nodes:{[`v2-${g.seed}`]:{kind:'source',genome:structuredClone(g)}}},ga=importGraph(a),gb=importGraph(b);
 return {version:3,seed,graph:{root,nodes:{...ga.nodes,...gb.nodes,[root]:{kind:'hybrid',a:ga.root,b:gb.root,method,seed,reverse:false,amount:.6,detail:.5,variant:1,structure:'branches',mask:{op:'channel',parent:'a',channel:'height'},materialChannel:'density',guideChannel:'edge',effect:'chromatic',stack:[],strength:.5,...extra}}},lineage:{kind:'hybrid',parents:[ga.root,gb.root],method}};
}
const parentA=specimen(source('cells')),parentB=specimen(source('waves'));
parentB.layers[0].palette=3;
for(const [method,name] of Object.entries(methods))add(['shade','relief','multiscale'].includes(method)?'Hybrids':'Legacy',(['shade','relief','multiscale'].includes(method)?'':'Legacy · ')+name,hybrid(parentA,parentB,method));
add('Legacy','Legacy · Hybrid of hybrids',hybrid(hybrid(parentA,parentB,'shade'),specimen(source('gyroid')),'mask',{mask:{op:'field',field:{op:'ridge',a:{op:'channel',parent:'b',channel:'height'}}}}));
add('Legacy','Legacy · Stacked hybrid materials',hybrid(parentA,parentB,'relief',{stack:['iridescent','effects']}));
const layered=specimen(source('growth',{driver:source('fbm'),flow:velocity.curl}));
layered.layers.push({...layer(source('gabor')),palette:3,blend:'screen',opacity:.6,mask:source('radial')});
layered.composition={mode:'island',x:.5,y:.5,radius:.35,softness:.15,strength:.7};
layered.pipeline=[{op:'deform',warps:[{type:'twist',amount:.25}]},{op:'transform',symmetry:{mode:'rotate',count:3}},{op:'glaze',amount:.4},{op:'relief',amount:.4},{op:'iridescent',amount:.3},{op:'bloom',amount:.3,mask:{op:'channel',parent:'self',channel:'height'}}];
add('Combinations','Layered growth & image pipeline',layered);

// New arithmetic examples use literal semantics. Older examples exercise migration.
examples.find(e=>e.name==='Multiply').program.fieldFormat='literal-v1';
const modern=field=>({...specimen(field),fieldFormat:'literal-v1'});
add('Field operations','Linear Remap',modern({op:'linearRemap',a:source('waves'),inputMin:0,inputMax:1,outputMin:.2,outputMax:.8}));
add('Field operations','Normalize',modern({op:'normalize',a:{op:'linearRemap',a:source('waves'),inputMin:0,inputMax:1,outputMin:.2,outputMax:.8}}));
for(const [name,shape,invert] of [['Soft circle','circle',false],['Circle cutout','circle',true],['Angled band','band',false],['Soft spots','spots',false]])add('Generators & simulations',name,modern({op:'shapes',profile:'soft',shape,invert,x:.35,y:.55,radius:.25,softness:.08,strength:1,angle:.7}));

add('Generators & simulations','Perlin fractal noise',specimen({op:'fbm',seed:61,basis:'perlin',frequency:7,octaves:5,lacunarity:2,persistence:.5}));

add('Generators & simulations','Curve growth · star contour',specimen(source('growth',{initialContours:{op:'isocontour',a:source('shapes',{shape:'star',profile:'fill'}),isoLevel:.5},bias:.3})));
add('Generators & simulations','Curve growth · multiple loops',specimen(source('growth',{initialContours:{op:'isocontour',a:source('shapes',{shape:'circle',profile:'bands',x:.5,y:.5,frequency:3,phase:0}),isoLevel:.6},bias:.3})));
add('Generators & simulations','Curve growth · open contours',specimen(source('growth',{initialContours:{op:'isocontour',a:source('waves',{scale:0,detail:0}),isoLevel:.5},bias:.3})));
add('Generators & simulations','Branches · spaced forks',specimen(source('branches',{maxChildren:2,minForkSpacing:.12})));
add('Generators & simulations','Branches · no forks',specimen(source('branches',{maxChildren:1})));

const distanceImage=a=>({op:'distanceTransform',a,threshold:.5});
const distanceBands=(a,range=.12)=>({op:'linearRemap',a:distanceImage(a),inputMin:0,inputMax:range,outputMin:0,outputMax:1});
add('Field operations','Isocontour',specimen({op:'isocontour',a:source('gyroid'),isoLevel:.5,width:.002}));
add('Field operations','Distance Transform',specimen(distanceImage(source('branches'))));
add('Combinations','Growth · terraced distance',specimen({op:'terrace',amount:.55,a:distanceBands(source('growth',{bias:.3}),.18)}));
add('Combinations','Branches · contour halos',specimen({op:'isocontour',isoLevel:.035,a:distanceImage(source('branches',{maxChildren:2,minForkSpacing:.06}))}));
add('Combinations','Fractures · raised plates',{...specimen(distanceBands(source('fracture'),.12)),layers:[{...layer(distanceBands(source('fracture'),.12)),treatment:'relief'}]});
add('Combinations','Tiles · distance-warped waves',specimen({op:'warp',amount:.55,a:source('waves'),b:distanceBands(source('tiles'),.15)}));
const branchRelief=specimen({op:'linearRemap',a:distanceImage(source('branches',{seed:17,attractorCount:150,maxPoints:320,maxChildren:2,minForkSpacing:.08})),inputMin:0,inputMax:.16,outputMin:1,outputMax:0});
Object.assign(branchRelief.layers[0],{treatment:'relief',colors:['#263b43','#527581','#7e9c9e','#a9b9b5','#e3d8b8'],frequency:0,light:.62});
add('Combinations','Branches · distance relief',branchRelief);

const coloredTrace=trace=>{const g=specimen({op:'patternChannel',source:trace,channel:'value'});g.layers[0].alpha={op:'patternChannel',source:trace,channel:'coverage'};return g;};
add('Field operations','Trace Flow · fluid',coloredTrace({op:'traceFlow',field:source('waves'),flow:source('fluid'),seed:301,strokeCount:500,steps:65,strokeOpacity:.4,strokeRadius:1,speedScale:1}));
add('Field operations','Trace Flow · gradient',coloredTrace({op:'traceFlow',field:source('gyroid'),flow:{op:'gradient',field:source('shapes',{shape:'circle',profile:'fill'}),amount:1},seed:302,strokeCount:400,steps:55,strokeOpacity:.5,strokeRadius:1,speedScale:1}));

add('Field operations','Add',specimen({op:'add',a:{op:'linearRemap',a:source('waves'),inputMin:0,inputMax:1,outputMin:0,outputMax:.5},b:{op:'linearRemap',a:source('cells'),inputMin:0,inputMax:1,outputMin:0,outputMax:.5}}));

const guidedDispersion=specimen(source('gyroid'));guidedDispersion.pipeline=[{op:'chromaticDispersion',channelShift:.008,guide:source('waves'),samplingDistance:.015}];add('Post-processing','Chromatic Dispersion · guided',guidedDispersion);


// Modular replacements for retired hybrid recipes. These use the ordinary
// language; the original examples above retain their exact legacy renderers.
const hybridFieldA=structuredClone(parentA.layers[0].field);
const hybridFieldB=structuredClone(parentB.layers[0].field);
const hybridPalette=(field,palette=7,extra={})=>({...layer(field),palette,...extra});
const modularExample=(name,layers,pipeline=[])=>add('Hybrids',name,{version:2,fieldFormat:'literal-v1',seed:++nextSeed,layers,effects:[],pipeline,lineage:{kind:'combination',parents:[]}});
const hybridFlow={op:'curl',field:hybridFieldA,amount:.4};
const blendMask={op:'threshold',a:hybridFieldA,amount:.5,sharpness:12};
modularExample('Spatial mask',[hybridPalette(hybridFieldB,3),hybridPalette(hybridFieldA,7,{alpha:blendMask})]);
const traces={op:'traceFlow',field:hybridFieldA,flow:{op:'mix',inputType:'velocity',amount:.25,a:hybridFlow,b:{op:'gradient',field:hybridFieldB,amount:.3}},seed:56,strokeCount:550,steps:85,strokeOpacity:.45,strokeRadius:1.2,speedScale:4};
modularExample('Field-guided filaments',[hybridPalette(hybridFieldB,3),hybridPalette({op:'patternChannel',source:traces,channel:'value'},7,{alpha:{op:'patternChannel',source:traces,channel:'coverage'}})]);
modularExample('Cross-advection',[hybridPalette({op:'advect',a:hybridFieldB,flow:hybridFlow,amount:.35,steps:14,stepSize:.6},3)]);
const reactionField=source('reaction',{seedField:hybridFieldA,feedField:hybridFieldB});
modularExample('Coupled growth',[hybridPalette(hybridFieldB,3),hybridPalette(reactionField,7,{alpha:reactionField})]);
modularExample('Spatial effects',[hybridPalette(hybridFieldB,3),hybridPalette(hybridFieldB,3,{alpha:blendMask,pipeline:[{op:'chromaticDispersion',channelShift:.018}]})]);
const branches=source('branches',{driver:hybridFieldA,flow:{op:'curl',field:hybridFieldB,amount:.2},attractorCount:180,maxPoints:400,maxChildren:2});
modularExample('Guided structural growth',[hybridPalette(hybridFieldB,3),hybridPalette(hybridFieldA,7,{alpha:branches})]);
const cracks=source('fracture',{driver:hybridFieldA,iterations:160,initialCracks:14});
modularExample('Fracture and expose',[hybridPalette(hybridFieldB,3),hybridPalette(hybridFieldA,7,{alpha:cracks})]);
const deposited=source('deposition',{driver:hybridFieldA,flow:{op:'curl',field:hybridFieldB,amount:.15},gpuResolution:384});
modularExample('Pigment on substrate',[hybridPalette(hybridFieldB,3),hybridPalette(deposited,7,{alpha:deposited,blend:'multiply',opacity:1,colors:['#e9e2d0','#b8bbc0','#647885','#244357','#102634']})]);
const flameField=source('flame',{driver:hybridFieldA});
modularExample('Guided fractal flame',[hybridPalette(hybridFieldB,3),hybridPalette(flameField,7,{alpha:flameField})]);
modularExample('Thin-film material',[hybridPalette(hybridFieldB,3)],[{op:'iridescent',field:hybridFieldA,amount:1,frequency:.6}]);
modularExample('Layered field blend',[hybridPalette({op:'mix',a:hybridFieldA,b:hybridFieldB,amount:.6},7),hybridPalette(source('gyroid'),3,{alpha:{op:'ridge',a:source('gyroid')}})]);
modularExample('Stacked materials',[hybridPalette(hybridFieldB,3)],[{op:'relief',field:hybridFieldA,amount:1,light:.3},{op:'iridescent',field:hybridFieldA,amount:.5,frequency:.6},{op:'chromaticDispersion',channelShift:.006}]);

// Keep compatibility examples available without putting them ahead of current recipes.
examples.sort((a,b)=>Number(a.group==='Legacy')-Number(b.group==='Legacy'));
