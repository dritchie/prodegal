// Each noun has an explicit semantic type. Templates declare their slot types;
// no untyped noun can accidentally become a material, a place or a light source.
const vocabulary={
 water:{place:'estuary,delta,confluence,tributary',process:'tide,current,undertow,eddy'},
 growth:{living:'lichen,coral,mycelium,spore',place:'garden',process:'germination'},
 cloud:{material:'mist,vapor',place:'cloudbank',process:'weather,drift'},
 stone:{material:'basalt,granite,bedrock',place:'quarry,escarpment',form:'ridge,stratum'},
 cells:{form:'honeycomb,mosaic,chamber',place:'archipelago,province'},
 waves:{process:'resonance,interference,oscillation',form:'ripple,overtone,echo'},
 labyrinth:{place:'labyrinth,catacomb,corridor,maze',form:'knot'},
 fractal:{process:'recursion,bifurcation',living:'fern',form:'branch,spiral,arabesque'},
 geometry:{form:'scaffold,facet,diagram,framework,blueprint'},
 circle:{form:'orbit,moon,oculus,annulus',light:'halo,eclipse'},
 polygon:{material:'crystal',form:'prism,jewel,shard,diamond,keystone'},
 star:{light:'starlight,spark,corona',form:'star,constellation,compass'},
 heart:{living:'heart',process:'pulse',form:'keepsake,lobe'},
 crescent:{form:'crescent,sickle,arc,sliver',light:'moonlight'},
 cross:{place:'crossroad,junction',form:'axis,crossing,quadrant'},
 capsule:{living:'seed',form:'vessel,pod,capsule,spindle,boat'},
 ink:{material:'ink',form:'inscription,glyph,manuscript,letter',process:'calligraphy'},
 relief:{form:'cameo,relief,imprint,medallion,seal',process:'engraving,carving'},
 lines:{material:'thread,silk',form:'filament,contour,stitch,ribbon,skein'},
 dots:{material:'dust,pollen',form:'grain,point',process:'stippling'},
 glow:{light:'afterglow,radiance,firelight,glimmer',form:'lantern,ember'},
 blur:{material:'haze',form:'veil,apparition',process:'diffusion'},
 streak:{process:'slipstream,flight,wind',form:'wake,streak,trail,comet'},
 spectrum:{light:'rainbow,aurora,spectrum',material:'opal',process:'refraction,dispersion'},
 shadow:{light:'penumbra,shadow,twilight,dusk,umbra',form:'silhouette'},
 mirror:{form:'mirror,reflection,twin,likeness',process:'doubling'},
 tile:{form:'parquet,patchwork,quilt,frieze,lattice',process:'repetition'},
 radial:{form:'rosette,mandala,pinwheel,whorl,fan',living:'rose',process:'rotation'},
 fold:{material:'paper',form:'fold,pleat,crease,origami',process:'unfolding'},
 mask:{form:'veil,curtain,window,palimpsest,screen',place:'threshold'},
 earth:{material:'ochre,copper,amber,clay,bronze,rust'},
 sea:{place:'lagoon,shallows',material:'sea glass,turquoise,ice,seafoam'},
 violet:{material:'amethyst,velvet',living:'iris,lavender,wisteria,lilac,orchid'},
 green:{material:'jade,malachite',living:'moss,fern,leaf',place:'grove,canopy'},
 rose:{material:'carmine,vermilion,garnet',living:'rose,coral,petal'},
 blue:{material:'indigo,cobalt,sapphire,lapis,ultramarine',light:'blue hour'},
 monochrome:{material:'graphite,ivory,charcoal,silver,ash,chalk,pearl,porcelain'}
};
export const semanticVocabulary=Object.entries(vocabulary).flatMap(([theme,groups])=>Object.entries(groups).flatMap(([category,words])=>words.split(',').map(word=>({word,theme,category}))));
const all=['material','place','process','light','living','form'];
const concrete=['material','living','form'];
// Relationships are intentionally constrained; the neutral frames still allow
// evocative metaphors, without pretending every noun can be etched or bloom.
export const semanticTemplates=[
 {key:'cast',a:['form'],b:['material'],write:(a,b)=>`${a} Cast in ${b}`},
 {key:'etched',a:['form'],b:['material'],write:(a,b)=>`${a} Etched into ${b}`},
 {key:'woven',a:['form'],b:['material'],write:(a,b)=>`${a} Woven from ${b}`},
 {key:'growing',a:['living'],b:['place'],write:(a,b)=>`${a} Growing in the ${b}`},
 {key:'rooted',a:['living'],b:['material'],write:(a,b)=>`${a} Rooted in ${b}`},
 {key:'lit',a:[...concrete,'place'],b:['light'],write:(a,b)=>`${a} in ${b}`},
 {key:'illuminated',a:['place','form','living'],b:['light'],write:(a,b)=>`${a} Illuminated by ${b}`},
 {key:'light-place',a:['light'],b:['place'],write:(a,b)=>`${a} Across the ${b}`},
 {key:'light-material',a:['light'],b:['material'],write:(a,b)=>`${a} Through ${b}`},
 {key:'process-place',a:['process'],b:['place'],write:(a,b)=>`${a} Within the ${b}`},
 {key:'process-material',a:['process'],b:['material'],write:(a,b)=>`Traces of ${a} in ${b}`},
 {key:'place',a:['place'],b:['material','living','form'],write:(a,b)=>`The ${a} of ${b}`},
 {key:'edge',a:all,b:['place'],write:(a,b)=>`${a} at the Edge of the ${b}`},
 {key:'shelter',a:concrete,b:['form'],write:(a,b)=>`${a} Beneath the ${b}`},
 ...['Study','Nocturne','Cartography','Reverie','Atlas','Memory','Portrait','Field Notes','Sonata','Ballad','Meditation','Chronicle','Ode','Elegy','Fragment','Inventory'].map(frame=>({key:frame,a:all,b:all,write:(a,b)=>`${frame} of ${a} and ${b}`})),
 {key:'meeting',a:all,b:all,write:(a,b)=>`Where ${a} Meets ${b}`},
 {key:'between',a:all,b:all,write:(a,b)=>`Between ${a} and ${b}`},
 {key:'counterpoint',a:all,b:all,write:(a,b)=>`${a} and ${b} in Counterpoint`},
 {key:'memory',a:all,b:all,write:(a,b)=>`${a} with a Memory of ${b}`}
];
const modifiers={material:['weathered','layered','luminous','pale','scattered','burnished'],place:['hidden','silent','distant','mirrored','moonlit','forgotten'],process:['slow','restless','silent','interrupted','repeating','hidden'],light:['faint','scattered','borrowed','fractured','lingering','distant'],living:['branching','delicate','sleeping','wild','luminous','solitary'],form:['folded','delicate','mirrored','fragmented','drifting','luminous']};
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const titleCase=s=>s.split(' ').map((w,i)=>i&&['a','an','the','of','in','on','at','to','for','and','with','by','into','from'].includes(w.toLowerCase())?w.toLowerCase():w[0].toUpperCase()+w.slice(1)).join(' ');
export function grammarCandidates({themes,left=themes,right=themes},r,count=8){
 const pool=keys=>semanticVocabulary.filter(w=>keys.includes(w.theme));
 const aPool=pool(left),bPool=pool(right),result=[],seen=new Set();
 for(let attempt=0;result.length<count&&attempt<256;attempt++){
  const a=pick(r,aPool),b=pick(r,bPool);if(!a||!b||a.word===b.word)continue;
  const compatible=semanticTemplates.filter(t=>t.a.includes(a.category)&&t.b.includes(b.category));
  const template=pick(r,compatible),modifier=pick(r,modifiers[a.category]);
  const text=titleCase(template.write(r()<.6?`${modifier} ${a.word}`:a.word,b.word));
  if(seen.has(text))continue;seen.add(text);result.push({text,template:template.key,slots:[a,b]});
 }
 return result;
}
export function validTitle(text){return typeof text==='string'&&text.length>=3&&text.length<=110&&text.trim()===text&&text.split(/\s+/).length<=18&&/^[A-Za-z][A-Za-z ,:'’\-/]*[A-Za-z]$/.test(text)&&! /\b(undefined|null|NaN|title|artwork|candidate)\b/i.test(text)&&! /\b(\w+)\s+\1\b/i.test(text)}
