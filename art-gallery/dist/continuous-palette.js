// Palette prior on a unit cube; no renderer, named palette catalog, or learned colors.
export const PALETTE_VERSION=1;
export const PALETTE_DIMENSIONS=['Base hue','Hue spread','Color intensity','Dark endpoint','Light endpoint','Background lightness','Background tint','Accent hue separation','Accent intensity','Accent lightness','Hue balance','Neutrality'];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),tau=2*Math.PI;
const hueNames=['Red','Orange','Yellow','Green','Cyan','Blue','Violet','Magenta'];
const groups=[
 ['background-lightness','Background lightness',['Dark','Midtone','Light'],'the background’s perceptual lightness'],
 ['background-chroma','Background saturation',['Neutral','Muted','Colorful'],'the background’s color intensity'],
 ['chroma','Palette saturation',['Muted','Moderate','Vivid'],'the average color intensity of the main palette'],
 ['contrast','Lightness contrast',['Soft','Moderate','Strong'],'the lightness range of the main palette'],
 ['hue-spread','Hue spread',['Narrow','Moderate','Broad'],'the separation of chromatic hues in the main palette'],
 ['accent-contrast','Accent contrast',['Subtle','Moderate','Strong'],'the accent’s lightness contrast with the background']
];
export const PALETTE_TERMS=[...groups.flatMap(([id,category,names,meaning])=>names.map((name,i)=>({id:`color:${id}-${i}`,label:`${category} / ${name}`,name,category:`Color · ${category}`,description:`Measures how strongly ${meaning} falls in the ${name.toLowerCase()} range. Smooth overlapping ranges allow a preference for intermediate values.`,penalty:1}))),...hueNames.map((name,i)=>({id:`color:hue-${i}`,label:`Palette hues / ${name}`,name:`${name} hues`,category:'Color · Hue',description:`Smooth preference for ${name.toLowerCase()} in the main and mark colors. Wraps around the hue circle and fades to zero for neutral palettes.`,penalty:1})),...[
 ['neutral','Monochrome','Low overall chroma across the main palette, including black, white and gray.'],
 ['dark-accent','Bright accent on dark ground','Interaction between a dark background and a light accent.'],
 ['light-ink','Dark ink on light ground','Interaction between a light background and a dark main-palette endpoint.']
].map(([id,name,description])=>({id:`color:${id}`,label:name,name,category:'Color · Relationships',description,penalty:id==='neutral'?1:3}))];
function linearRGB(L,C,h){const a=C*Math.cos(h*tau),b=C*Math.sin(h*tau),l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];}
function gamut(L,C,h){let rgb=linearRGB(L,C,h);if(rgb.every(x=>x>=-1e-7&&x<=1+1e-7))return [L,C,h];let lo=0,hi=C;for(let i=0;i<14;i++){const mid=(lo+hi)/2;if(linearRGB(L,mid,h).every(x=>x>=0&&x<=1))lo=mid;else hi=mid;}return [L,lo,h];}
function hex(lch){return '#'+linearRGB(...lch).map(x=>{x=clamp(x);return Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)).toString(16).padStart(2,'0');}).join('');}
export function hexLch(color){const [r,g,b]=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);const L=.2104542553*l+.793617785*m-.0040720468*s,a=1.9779984951*l-2.428592205*m+.4505937099*s,bb=.0259040371*l+.7827717662*m-.808675766*s;return [L,Math.hypot(a,bb),((Math.atan2(bb,a)/tau)%1+1)%1];}
export function paletteFromLatents(z){
 if(!Array.isArray(z)||z.length!==PALETTE_DIMENSIONS.length||z.some(v=>!Number.isFinite(v)||v<0||v>1))throw Error('Palette parameters must be twelve numbers in [0, 1].');
 const h=z[0],spread=.025+.48*z[1]**2,neutral=z[11]<.12?0:z[11]<.25?.2:1,C=(.045+.20*z[2]**.8)*neutral;
 const low=.12+.23*z[3],high=.78+.2*z[4],balance=z[10];
 const lch=Array.from({length:5},(_,i)=>{const t=i/4,L=low+(high-low)*t,hue=h+spread*(t-balance);return gamut(L,C*(.35+.65*Math.sin(Math.PI*t)),hue);});
 // A broad continuous support, biased toward dark ink and light paper grounds.
 const u=z[5],bgL=u<.5?.02+.28*(u/.5)**2:u<.9?.84+.16*((u-.5)/.4):.3+.5*((u-.9)/.1);
 const bgC=z[6]<.55?0:.055*((z[6]-.55)/.45)**1.5;
 const groundLch=gamut(bgL,bgC,h+.04*(balance-.5));
 const accentL=bgL<.55?.68+.30*z[9]:.12+.25*z[9],accentLch=gamut(accentL,C*(.65+.6*z[8]),h+.5*z[7]);
 const inkLch=lch.map(([L,c,hue],i)=>gamut(bgL<.55?Math.min(.96,bgL+.32)+(.97-Math.min(.96,bgL+.32))*i/4:.12+Math.max(.05,bgL-.42)*i/4,c,hue));
 inkLch[bgL<.55?4:0]=accentLch;
 return {version:PALETTE_VERSION,latents:[...z],ground:hex(groundLch),colors:lch.map(hex),inkColors:inkLch.map(hex),accent:hex(accentLch),lch,inkLch,groundLch,accentLch};
}
export const defaultPalette=()=>paletteFromLatents([.62,.4,.5,.3,.8,.7,.2,.1,.4,.7,.5,0]);
export function paletteFeatures(p){
 const cs=[...(p.lch??p.colors.map(hexLch)),...(p.inkLch??[])],bg=p.groundLch??hexLch(p.ground),ac=p.accentLch??hexLch(p.accent),f={};
 const avgC=cs.reduce((s,c)=>s+c[1],0)/cs.length,range=Math.max(...cs.map(c=>c[0]))-Math.min(...cs.map(c=>c[0]));
 const totalC=cs.reduce((s,c)=>s+c[1],0),x=cs.reduce((s,c)=>s+c[1]*Math.cos(c[2]*tau),0),y=cs.reduce((s,c)=>s+c[1]*Math.sin(c[2]*tau),0),spread=totalC>1e-6?1-Math.hypot(x,y)/totalC:0;
 const values=[bg[0],clamp(bg[1]/.055),clamp(avgC/.16),clamp(range),clamp(spread*2),Math.abs(ac[0]-bg[0])];
 groups.forEach(([id],j)=>{const v=clamp(values[j]);[ (1-v)**2,2*v*(1-v),v*v ].forEach((n,i)=>f[`color:${id}-${i}`]=n);});
 const bins=Array(8).fill(0);for(const [,C,h]of cs){const raw=bins.map((_,i)=>Math.exp(4*(Math.cos(tau*(h-i/8))-1))),sum=raw.reduce((s,v)=>s+v,0);raw.forEach((v,i)=>bins[i]+=C*v/sum);}
 bins.forEach((v,i)=>f[`color:hue-${i}`]=totalC>1e-6?v/totalC*clamp(avgC/.08):0);
 f['color:neutral']=Math.exp(-avgC/.025);f['color:dark-accent']=(1-bg[0])*ac[0];f['color:light-ink']=bg[0]*(1-Math.min(...cs.map(c=>c[0])));return f;
}
export function paletteUtility(p,weights={}){return Object.entries(paletteFeatures(p)).reduce((s,[k,v])=>s+(Number.isFinite(weights[k])?weights[k]:0)*v,0);}
const rand=seed=>{let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};};
const normalize=logs=>{const m=Math.max(...logs),w=logs.map(x=>Math.exp(x-m)),sum=w.reduce((s,x)=>s+x,0);return {weights:w.map(x=>x/sum),logMean:m+Math.log(sum/logs.length)};};
const ess=w=>1/w.reduce((s,x)=>s+x*x,0);
// Tempered sequential Monte Carlo. Approximate for nonzero weights; direct exact
// prior draw at beta=0 or zero color weights. Each rejuvenation is a symmetric MH
// move in the unit cube; target density there is exp(beta * palette utility).
export function samplePalette(seed,weights={},beta=1,{particles=96,moves=12}={}){
 if(!Number.isFinite(beta)||beta<0||beta>10)throw Error('Palette beta must be 0–10.');
 if(!Number.isInteger(particles)||particles<16||particles>1024||!Number.isInteger(moves)||moves<1||moves>100)throw Error('Invalid palette sampler budget.');
 const r=rand(seed),draw=()=>Array.from({length:12},()=>r());
 if(beta===0||PALETTE_TERMS.every(t=>!weights[t.id])){const p=paletteFromLatents(draw());return {palette:p,diagnostics:{method:'direct-prior',approximate:false,beta,stages:[],evaluations:1,logDensityRatio:0}};}
 let evaluations=0,accepted=0,attempts=0,logZ=0,temperature=0;
 const make=z=>{const p=paletteFromLatents(z);evaluations++;return {z,p,u:paletteUtility(p,weights)};};
 let cloud=Array.from({length:particles},()=>make(draw()));const stages=[];
 while(temperature<beta){
  const deltaWeights=d=>normalize(cloud.map(c=>d*c.u));let lo=0,hi=beta-temperature;
  if(ess(deltaWeights(hi).weights)<particles*.75){for(let j=0;j<24;j++){const mid=(lo+hi)/2;if(ess(deltaWeights(mid).weights)<particles*.75)hi=mid;else lo=mid;}hi=Math.max(lo,1e-8);}
  const delta=Math.min(hi,beta-temperature),norm=deltaWeights(delta);temperature+=delta;logZ+=norm.logMean;
  // Systematic resampling, then fresh continuous proposals (not a fixed catalog).
  let cumulative=norm.weights[0],index=0,offset=r()/particles;const resampled=[];
  for(let i=0;i<particles;i++){const target=offset+i/particles;while(target>cumulative&&index<particles-1)cumulative+=norm.weights[++index];resampled.push(cloud[index]);}cloud=resampled;
  const before=accepted;
  for(let i=0;i<particles;i++)for(let j=0;j<moves;j++){
   const old=cloud[i];let z;if(r()<.15)z=draw();else{z=[...old.z];const k=Math.floor(r()*12);z[k]=(z[k]+(r()-.5)*.45+1)%1;}
   const proposal=make(z);attempts++;if(Math.log(Math.max(r(),1e-300))<temperature*(proposal.u-old.u)){cloud[i]=proposal;accepted++;}
  }
  stages.push({beta:temperature,effectiveSamples:ess(norm.weights),acceptance:(accepted-before)/(particles*moves)});
  if(stages.length>256)throw Error('Palette sampler exceeded its tempering budget. Reduce preference strength.');
 }
 const chosen=cloud[Math.floor(r()*particles)],values=cloud.map(c=>c.u),mean=values.reduce((s,x)=>s+x,0)/particles;
 return {palette:chosen.p,diagnostics:{method:'tempered-smc',approximate:true,beta,particles,moves,stages,evaluations,acceptance:accepted/attempts,logNormalizerEstimate:logZ,utility:chosen.u,meanUtility:mean,logDensityRatio:beta*chosen.u-logZ}};
}

// Expose the same gamut mapping for alternative continuous palette designs.
export function oklchHex(L,C,h){return hex(gamut(L,C,h))}
