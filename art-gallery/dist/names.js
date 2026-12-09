import {grammarCandidates} from './name-grammar.js?v=unified-dispersion-1';
// Ingredient vocabulary and deterministic candidate generation. The old grammar
// remains solely to preserve the displayed titles of existing saved favorites.
const lexicon={
 water:['tidal,liquid,estuarine,drifting,undertow,brackish','tide,current,estuary,whirlpool,tributary,undertow,delta,confluence'],
 growth:['germinating,coralline,cellular,fermenting,lichenous,spreading','lichen,coral,colony,spore,garden,membrane,mycelium,bloom'],
 cloud:['mistbound,vaporous,weathered,cloudborne,veiled,wandering','mist,weather,cloudbank,haze,atmosphere,drift,stormfront,vapor'],
 stone:['cragged,mineral,tectonic,fractured,sedimentary,weatherworn','basalt,escarpment,faultline,stratum,quarry,geode,bedrock,ridge'],
 cells:['tessellated,honeycombed,cellular,fractured,partitioned,mosaic','honeycomb,mosaic,archipelago,chamber,cell,crackle,atlas,province'],
 waves:['resonant,oscillating,harmonic,rippling,interfering,sonorous','resonance,ripple,chorus,overtone,echo,frequency,cadence,interference'],
 labyrinth:['labyrinthine,interwoven,porous,perforated,continuous,knotted','labyrinth,passage,vault,catacomb,knot,maze,threshold,corridor'],
 fractal:['recursive,selfsimilar,branching,infinite,unfolding,ramifying','recursion,branch,infinity,fern,abyss,arabesque,spiral,bifurcation'],
 geometry:['angular,measured,faceted,architectural,geometric,precise','scaffold,blueprint,construction,facet,diagram,framework,figure,architecture'],
 circle:['orbital,annular,lunar,concentric,circular,rounded','orbit,moon,halo,oculus,aperture,annulus,disc,eclipse'],
 polygon:['prismatic,faceted,angular,crystalline,cut,polygonal','prism,crystal,facet,jewel,shard,keystone,diamond,cutwork'],
 star:['stellar,radiant,astral,stellate,celestial,pointed','star,aster,beacon,constellation,spark,compass,corona,asterisk'],
 heart:['cordate,tender,heartshaped,pulsing,folded,embracing','heart,pulse,vow,embrace,keepsake,affection,lobe,valentine'],
 crescent:['crescent,waning,waxing,lunar,sickle,curved','crescent,sickle,new moon,eclipse,horn,arc,sliver,cusp'],
 cross:['intersecting,cruciform,crossed,axial,quartered,joined','crossing,junction,axis,crossroad,intersection,sign,quadrant,join'],
 capsule:['elongated,rounded,seedlike,oblong,streamlined,smooth','seed,vessel,pod,capsule,lozenge,pebble,spindle,boat'],
 ink:['inkwashed,etched,calligraphic,engraved,scripted,stained','ink,inscription,glyph,manuscript,calligraphy,notation,script,letter'],
 relief:['embossed,chiseled,carved,raised,intaglio,sculpted','cameo,relief,imprint,carving,medallion,cast,seal,engraving'],
 lines:['filamentous,threaded,contoured,linear,hairline,drawn','filament,thread,contour,stitch,hairline,trace,ribbon,skein'],
 dots:['stippled,pointillist,granular,speckled,dappled,scattered','constellation,grain,pollen,dust,stippling,spray,seedbed,point'],
 glow:['luminous,incandescent,phosphorescent,backlit,glowing,kindled','afterglow,ember,aureole,lantern,radiance,phosphor,firelight,glimmer'],
 blur:['diffused,softened,unfocused,hushed,smudged,diaphanous','veil,dream,haze,breath,softness,apparition,blur,whisper'],
 streak:['swept,windborne,stretched,trailing,streaming,combed','wake,streak,slipstream,comet,wind,trail,passage,flight'],
 spectrum:['iridescent,chromatic,split,prismatic,opaline,diffracted','spectrum,prism,rainbow,opal,fringe,refraction,dispersion,aurora'],
 shadow:['shadowed,penumbral,eclipsed,dimmed,nocturnal,shaded','penumbra,shadow,nightfall,shade,umbra,dusk,silhouette,twilight'],
 mirror:['mirrored,reflected,bilateral,doubled,reversible,lookingglass','reflection,twin,looking glass,counterpart,double,echo,mirror,likeness'],
 tile:['tiled,checkered,alternating,periodic,gridded,repeating','parquet,patchwork,tessellation,quilt,frieze,lattice,pavement,repeat'],
 radial:['radial,whorled,rosette,rotating,kaleidoscopic,mandalic','rosette,mandala,pinwheel,rose,whorl,fan, kaleidoscope,gyre'],
 fold:['folded,pleated,creased,concertina,unfurling,origami','fold,pleat,crease,fan,paper,hinge,unfolding,origami'],
 mask:['veiled,interleaved,concealed,parted,layered,revealed','veil,curtain,window,threshold,palimpsest,screen,aperture,revelation'],
 earth:['ochre,bronzed,umber,earthen,amber,burnished','ochre,copper,amber,clay,bronze,honey,rust,saffron'],
 sea:['cerulean,teal,glacial,marine,aquamarine,lagoon','lagoon,sea glass,glacier,turquoise,cyan,shallows,ice,seafoam'],
 violet:['violet,amethyst,lavender,plum,twilit,lilac','amethyst,iris,lavender,wisteria,lilac,orchid,velvet,mauve'],
 green:['verdant,mossy,olive,botanical,jade,fernlike','moss,jade,olive,fern,grove,leaf,canopy,malachite'],
 rose:['carmine,roseate,blushing,coral,vermilion,garnet','rose,carmine,coral,vermilion,garnet,blush,petal,rouge'],
 blue:['indigo,cobalt,ultramarine,azure,midnight,sapphire','indigo,cobalt,sapphire,azure,blue hour,lapis,depth,ultramarine'],
 monochrome:['ashen,graphite,ivory,charcoal,silver,pearl','graphite,ivory,charcoal,silver,ash,chalk,pearl,porcelain']
};
for(const key in lexicon)lexicon[key]=lexicon[key].map(list=>list.split(',').map(s=>s.trim()));
const fieldThemes={growth:'fold',branches:'fractal',fracture:'stone',flame:'fractal',tiles:'labyrinth',deposition:'ink',gabor:'lines',physarum:'growth',fluid:'water',reaction:'growth',fbm:'cloud',ridged:'stone',cells:'cells',waves:'waves',gyroid:'labyrinth',julia:'fractal',shapes:'geometry',advect:'water',fold:'fold',warp:'waves',terrace:'stone'};
const shapeThemes={circle:'circle',ring:'circle',box:'geometry',roundedBox:'geometry',triangle:'polygon',pentagon:'polygon',hexagon:'polygon',octagon:'polygon',diamond:'polygon',star:'star',heart:'heart',crescent:'crescent',cross:'cross',capsule:'capsule'};
const treatmentThemes={applyPalette:'spectrum',contours:'lines',filaments:'lines',ink:'ink',relief:'relief',stipple:'dots'};
const effectThemes={bloom:'glow',soften:'blur',directional:'streak',chromatic:'spectrum',chromaticDispersion:'spectrum',grain:'dots',vignette:'shadow'};
const paletteThemes=['sea','violet','green','rose','blue','monochrome','violet','earth'];
const methodThemes={mask:'mask',shade:'geometry',guided:'lines',advect:'water',relief:'relief',multiscale:'fractal',coupled:'growth',effects:'glow'};
function collect(g,root=null){const themes=new Map(),seen=new Set();const add=(key,w=1)=>{if(key)themes.set(key,(themes.get(key)??0)+w)};
 const sym=s=>{if(!s)return;if(s.mode==='sequence'){for(const step of s.steps)sym(step);return;}const theme={kelvin:'circle',mobius:'water',logPolar:'fractal',wallpaper:'tile',hyperbolic:'fractal',joukowski:'lines'}[s.mode];if(theme){add(theme,2);return;}add(s.mode?.startsWith('mirror')?'mirror':['rotate','dihedral'].includes(s.mode)?'radial':'tile',2);if(s.variation==='alternate')add('spectrum',.8)};
 const field=n=>{if(!n)return;add(fieldThemes[n.op],n.shape?.length ? .5 : 1.6);add(shapeThemes[n.shape],3);sym(n.symmetry);field(n.driver);field(n.a);field(n.b);field(n.flow)};
 const source=s=>{sym(s.symmetry);if(!s.layers){add(['water','lines','cells','waves','circle','lines'][s.family]??'geometry',3);add(paletteThemes[s.palette],.8);return}for(const l of s.layers){field(l.field);if(l.mask){add('mask',.6);field(l.mask)}if(l.treatment==='filaments')field(l.flow);add(treatmentThemes[l.treatment],l.treatment==='applyPalette'?.3:2);add(paletteThemes[l.palette],.65);sym(l.symmetry)}for(const e of s.effects??[])add(effectThemes[e.op],.5+1.5*(e.amount??.5))};
 if(g.version===3){const visit=key=>{if(seen.has(key))return;seen.add(key);const node=g.graph.nodes[key];if(!node)return;if(node.kind==='source')source(node.genome);else{add(methodThemes[node.method],1.5);for(const m of node.stack??[])add(methodThemes[m],1);if(node.method==='effects')add(effectThemes[node.effect],2);sym(node.symmetry);visit(node.a);visit(node.b)}};visit(root??g.graph.root)}else source(g);
 if(!themes.size)add('geometry');return [...themes].sort(([a],[b])=>a.localeCompare(b));
}
export function namingThemes(g){return collect(g).map(([key])=>key)}
function hash(text){let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return h>>>0}
function random(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
function weighted(r,themes,exclude){const choices=themes.filter(([k])=>k!==exclude);if(!choices.length)return themes[0][0];let v=r()*choices.reduce((s,[,w])=>s+Math.sqrt(w),0);for(const [key,w] of choices){v-=Math.sqrt(w);if(v<=0)return key}return choices.at(-1)[0]}
const pick=(r,items)=>items[Math.floor(r()*items.length)];
const frames=['study','nocturne','cartography','lullaby','reliquary','fugue','almanac','reverie','atlas','canticle','memory','portrait','ritual','letter','field notes','dream','sonata','parable','weather report','small mythology','ballad','inventory','meditation','chronicle','epilogue','ode','constellation','secret','elegy','fragment','conversation','blueprint'];
const actions={mask:['behind','beneath','through','within'],shade:['clothed in','cast in','wearing','made of'],guided:['traced through','threaded into','written in','stitched through'],advect:['carried by','adrift in','flowing through','swept into'],relief:['etched into','carved from','pressed into','embossed in'],multiscale:['nested in','echoing through','hidden within','unfolding inside'],coupled:['growing through','rooted in','blooming inside','taking root in'],effects:['illuminated by','refracted through','dissolving into','glimmering beneath']};
function titleCase(text){return text.split(' ').map((word,i)=>i&&['a','an','the','of','in','on','at','to','for','and','with','by','into','from','as','or'].includes(word)?word:word[0].toUpperCase()+word.slice(1)).join(' ')}
export function legacyPoeticName(g){
 const themes=collect(g),root=g.version===3?g.graph.nodes[g.graph.root]:null;
 const r=random(hash(JSON.stringify([g.seed,themes,root?.method,root?.stack,root?.variant,root?.symmetry]))),hybrid=!!root&&root.kind!=='source';
 const left=hybrid?collect(g,root.a):themes,right=hybrid?collect(g,root.b):themes;
 const ta=weighted(r,left),tb=weighted(r,right,ta),a=pick(r,lexicon[ta][1]);let b=pick(r,lexicon[tb][1]);if(a===b)b=lexicon[tb][1][(lexicon[tb][1].indexOf(b)+1)%lexicon[tb][1].length];
 const adjective=pick(r,lexicon[weighted(r,themes)][0]),frame=pick(r,frames);
 const templates=hybrid?[
 ()=>`${a} ${pick(r,actions[root.method]??actions.mask)} ${b}`,
 ()=>`${frame} for ${a} and ${b}`,
 ()=>`where ${a} meets ${b}`,
 ()=>`${adjective} ${a}, borrowed ${b}`,
 ()=>`${a} / ${b}: ${frame}`,
 ()=>`between ${a} and ${b}`,
 ()=>`${b} in the language of ${a}`,
 ()=>`${a} dreaming of ${b}`,
 ()=>`the ${adjective} marriage of ${a} and ${b}`,
 ()=>`${frame}: ${a} becomes ${b}`,
 ()=>`${a}, translated into ${b}`,
 ()=>`two histories: ${a} and ${b}`,
 ()=>`${adjective} ${a} ${pick(r,actions[root.method]??actions.mask)} ${b}`,
 ()=>`${a} remembers ${b}`,
 ()=>`the place where ${a} becomes ${b}`,
 ()=>`${b} beneath a sky of ${a}`,
 ()=>`${a} and ${b}, in counterpoint`,
 ()=>`${frame} at the meeting of ${a} and ${b}`,
 ()=>`${b} with the memory of ${a}`,
 ()=>`${a} takes the shape of ${b}`
 ]:[
 ()=>`${adjective} ${a}`,
 ()=>`${a} of ${b}`,
 ()=>`${frame} for ${a}`,
 ()=>`${a} after ${b}`,
 ()=>`the ${adjective} ${a}`,
 ()=>`${a}, almost ${b}`,
 ()=>`${frame} in ${a} and ${b}`,
 ()=>`where ${a} gathers`,
 ()=>`${a} beneath the ${b}`,
 ()=>`${adjective} ${a}: ${frame}`,
 ()=>`the quiet of ${a}`,
 ()=>`${/^[aeiou]/.test(frame)?'an':'a'} ${frame} of ${adjective} ${a}`,
 ()=>`${a} without a shore`,
 ()=>`${b} at the edge of ${a}`,
 ()=>`the last ${adjective} ${a}`,
 ()=>`${a} in a borrowed light`,
 ()=>`${frame} from the ${a}`,
 ()=>`${a}, held in ${b}`,
 ()=>`${adjective} ${a} and the ${b}`,
 ()=>`in the country of ${a}`,
 ()=>`${a} before the ${b}`,
 ()=>`${frame}: ${adjective} ${b}`,
 ()=>`a season of ${a}`,
 ()=>`${a} in the house of ${b}`,
 ()=>`${adjective} ${a}, unfinished`,
 ()=>`what the ${a} remembers`,
 ()=>`${a} at an unnamed hour`,
 ()=>`${b} written in ${a}`,
 ()=>`the ${a} variations`,
 ()=>`${frame} of the ${adjective} ${a}`
 ];
 return titleCase(pick(r,templates)());
}

export function namingContext(g){
 const themes=namingThemes(g),root=g.version===3?g.graph.nodes[g.graph.root]:null;
 const hybrid=root&&root.kind!=='source';
 const ordered=rootKey=>collect(g,rootKey).sort((a,b)=>b[1]-a[1]).map(([k])=>k);
 const left=hybrid?ordered(root.a):ordered(null);
 const right=hybrid?ordered(root.b):left;
 return {themes,left,right,description:hybrid?`Abstract art combining ${left.slice(0,8).join(', ')} with ${right.slice(0,8).join(', ')} using ${root.method}.`:`Abstract art with ${left.slice(0,12).join(', ')}.`};
}
export function namingCandidates(g,attempt=0){const context=namingContext(g);return grammarCandidates(context,random(hash(JSON.stringify([g.seed,context,attempt]))));}
export function poeticName(g){return namingCandidates(g)[0]?.text??'Study of Light';}
