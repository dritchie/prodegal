// This schema describes consumed recipe fields, not the generic discovery record.
const structural=new Set(['growth','branches','fracture','tiles','flame','physarum','deposition','gabor']);
const catalog=new Set(['fbm','noise','ridged','constant','cells','waves','gyroid','shapes','julia','reaction','fluid',...structural]);
export function generatorInputs(op){return ({growth:['initialContours','driver','flow'],branches:['driver','flow'],fracture:['driver'],tiles:['driver'],flame:['driver'],physarum:['driver','flow'],deposition:['driver','flow'],gabor:['driver','flow'],reaction:['seedField','feedField']}[op]??(catalog.has(op)?[]:null));}
export function generatorControls(node){
 if(node.hybrid||!catalog.has(node.op))return null;
 const p=node.params,mask=node.preview?.type==='mask';let keys=[],defaults={};
 switch(node.op){
 case 'noise':case 'fbm':case 'ridged':keys=['seed','basis','frequency','octaves',...((p.octaves??5)>1?['lacunarity','persistence']:[])];defaults={basis:'value',frequency:p.frequency??(mask?p.scale:2+p.scale*12),octaves:5,lacunarity:2.03,persistence:.5};break;
 case 'constant':keys=['value'];defaults={value:.5};break;
 case 'cells':keys=mask?['scale']:['seed','detail','bias'];break;
 case 'waves':keys=mask?['seed','scale']:['seed','scale','detail'];break;
 case 'gyroid':keys=['seed','scale'];break;
 case 'julia':keys=['seed','detail','bias'];break;
 case 'reaction':keys=['seed','scale','feedRate','killRate','bias'];break;
 case 'fluid':keys=['seed','vortexCount','dyeFrequencyX','dyeFrequencyY','viscosity','symmetry'];break;
 case 'growth':keys=['seed','scale','detail','bias','channel'];break;
 case 'branches':keys=['seed','attractorCount','startX','startY','attractionRadius','removalDistance','stepLength','upwardBias','flowInfluence','minForkSpacing','maxChildren','iterations','maxPoints','baseWidth','thicknessScale','channel'];break;
 case 'fracture':keys=['seed','scale','detail',...(p.driver?['bias']:[]),'channel'];break;
 case 'tiles':keys=['seed','scale','detail','channel'];break;
 case 'physarum':keys=['seed'];break;
 case 'deposition':keys=['seed','detail','bias'];break;
 case 'gabor':keys=['seed','scale','detail','bias'];break;
 case 'flame':keys=['seed',...(p.transforms?['transforms']:['detail'])];break;
 case 'shapes':
  if(p.profile==='soft'){keys=['shape','profile','x','y','radius','softness','strength','invert',...(p.shape==='band'?['angle']:[])];defaults={x:.5,y:.5,radius:.3,softness:.1,strength:1,invert:false,...(p.shape==='band'?{angle:0}:{})};}
  else if(p.shape==='circle'&&p.profile==='bands'&&p.frequency!==undefined){keys=['shape','profile','x','y','frequency','phase'];defaults={x:.5,y:.5,phase:0};}
  else keys=[...(!['circle','ring'].includes(p.shape)?['seed']:[]),'shape',...(p.shape?['profile']:[]),'scale',...(p.shape&&(p.profile==='outline'||p.shape==='star')?['detail']:[])];
  break;
 }
 if(structural.has(node.op))Object.assign(defaults,{scale:.5,detail:.5,bias:.5});
 return Object.fromEntries(keys.filter(k=>p[k]!==undefined||defaults[k]!==undefined).map(k=>[k,p[k]??defaults[k]]));
}
const entry=(label,help,value=v=>v)=>({label,help,value});
const specs={
 fbm:{basis:entry('Basis','Underlying noise algorithm: interpolated lattice values or Perlin gradients.',v=>v==='perlin'?'Perlin':'Value noise'),frequency:entry('Frequency','Base noise frequency before octave scaling.'),octaves:entry('Octaves','Number of noise layers, from 1 to 12. One gives ordinary noise.'),lacunarity:entry('Lacunarity','Frequency multiplier between consecutive octaves.'),persistence:entry('Persistence','Amplitude multiplier between consecutive octaves.')},
 cells:{detail:entry('Site count','Number of randomly placed Voronoi sites.',v=>14+Math.floor(v*24)),bias:entry('Distance mode','Uses distance to the nearest site or the gap between the nearest two sites.',v=>v>.5?'Cell boundaries':'Nearest site')},
 waves:{scale:entry('Frequency','Base frequency shared by the wave components.',v=>2+v*12),detail:entry('Wave modulation','Strength of the cross-wave modulation.')},
 gyroid:{scale:entry('Frequency','Frequency of the gyroid slice.',v=>2+v*12)},
 julia:{detail:entry('Julia constant · Real','Real component of the Julia iteration constant.',v=>-.8+v*.5),bias:entry('Julia constant · Imaginary','Imaginary component of the Julia iteration constant.',v=>.1+v*.45)},
 reaction:{seed:entry('Random Seed','Seed for random initial chemical spots; unused when an initial chemical pattern is connected.'),scale:entry('Num Random Initial Spots','Number of randomly seeded spots; unused when a seed field is connected.',v=>Math.ceil(25+v*60)),feedRate:entry('Feed rate','Rate at which chemical A is replenished.'),killRate:entry('Kill rate','Additional removal rate for chemical B, beyond the feed rate.'),bias:entry('Feed variation','Signed amplitude of the horizontal sinusoidal feed-rate variation.',v=>(v-.5)*.003)},
 fluid:{vortexCount:entry('Vortex count','Number of vortices used to initialize the velocity field.'),dyeFrequencyX:entry('Horizontal dye frequency','Angular frequency of the initial horizontal dye pattern, in radians per image width.'),dyeFrequencyY:entry('Vertical dye frequency','Angular frequency of the initial vertical dye pattern, in radians per image height.'),viscosity:entry('Viscosity','Diffuses velocity during the fluid simulation; higher values smooth the flow more strongly.'),output:entry('Output','Scalar field returned by this node. Changing it does not change the simulation or its velocity output.',v=>({dye:'Dye',vorticity:'Vorticity',speed:'Speed'}[v]??v))},
 growth:{scale:entry('Subdivision spacing','Edge length threshold for inserting a vertex.',v=>.012+v*.01),detail:entry('Spacing / stroke width','Controls preferred neighbor spacing and the stroke width together.'),bias:entry('Growth history','Whether intermediate growth outlines are retained.',v=>v>.5?'Retain intermediate outlines':'Final outline only')},
 branches:{attractorCount:entry('Candidate attractors','Number of random candidate attractors before density filtering.'),startX:entry('Start X','Horizontal starting position in image coordinates.'),startY:entry('Start Y','Vertical starting position in image coordinates.'),attractionRadius:entry('Attraction radius','Maximum distance at which an attractor influences a growth point.'),removalDistance:entry('Attractor removal distance','Attractors are removed when a growth point comes within this distance.'),stepLength:entry('Growth step length','Length of each new branch segment, in image coordinates.'),upwardBias:entry('Upward bias','Constant upward directional force; negative values favor downward growth.'),flowInfluence:entry('Flow influence','Strength of the branch-direction field or constant velocity.'),minForkSpacing:entry('Minimum fork spacing','Minimum distance along the tree between fork points. Zero imposes no restriction.'),maxChildren:entry('Maximum children per point','Maximum outgoing branches from each point. One prevents forks; zero means unlimited.',v=>v===0?'Unlimited':v),iterations:entry('Maximum iterations','Maximum number of growth rounds.'),maxPoints:entry('Maximum points','Total growth-point budget, including the starting point.'),baseWidth:entry('Base branch width','Minimum branch width in image coordinates.'),thicknessScale:entry('Thickness scaling','Additional width multiplied by the square root of the downstream point count.')},
 fracture:{scale:entry('Crack width','Width of the crack strokes.',v=>.001+v*.002),detail:entry('Initial cracks','Number of initial crack tips.',v=>5+Math.floor(v*12)),bias:entry('Guide influence','Strength of steering from the guide gradient.')},
 tiles:{scale:entry('Grid size','Number of tiles along each axis.',v=>4+Math.floor(v*12)),detail:entry('Stroke width','Width of the tile strokes.',v=>.002+v*.006)},
 deposition:{detail:entry('Absorption','Controls absorption into the substrate.'),bias:entry('Edge deposition','Controls how strongly pigment deposits at wet-region boundaries.')},
 gabor:{scale:entry('Cell frequency','Frequency of the grid of local Gabor kernels.',v=>6+v*35),detail:entry('Carrier frequency','Oscillation frequency within each kernel.',v=>5+v*16),bias:entry('Orientation','Base orientation, before guide and flow offsets.',v=>`${Number((v*360).toFixed(2))}°`)},
 flame:{detail:entry('Transform count','Number of generated orbit transforms when no explicit list is supplied.',v=>3+Math.floor(v*3))},
 shapes:{scale:entry('Shape scale','Scales shape coordinates; band profiles also change band frequency.'),detail:entry('Shape detail','Controls star indentation and/or outline sharpness, depending on shape and profile.')}
};
export function generatorSpec(node,key){
 if(node.op==='shapes'&&key==='detail'){const star=node.params?.shape==='star',outline=node.params?.profile==='outline';return entry(star&&outline?'Indentation / sharpness':star?'Star indentation':'Outline sharpness',star&&outline?'Controls star indentation and outline sharpness together.':star?'Controls the inner radius of the star.':'Controls how tightly the outline follows the shape boundary.');}
 if(node.hybrid||!catalog.has(node.op))return null;
 if(node.preview?.type==='mask'&&['cells','waves'].includes(node.op))return key==='scale'?entry('Frequency','Frequency of the legacy mask pattern.'):null;
 return specs[['noise','ridged'].includes(node.op)?'fbm':node.op]?.[key]??null;
}
