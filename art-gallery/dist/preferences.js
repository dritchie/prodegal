import {spatialFeatures} from './spatial-transforms.js?v=spatial-gpu-6';
import {palettes} from './legacy-engine.js?v=spatial-gpu-6';
const sigmoid=x=>1/(1+Math.exp(-Math.max(-20,Math.min(20,x))));
export function colorFeatures(rgb){const f={};let total=0;for(const [r,g,b,weight=1] of rgb){const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;total+=weight;const add=(k,v)=>f[k]=(f[k]??0)+v*weight;add('color:light',max);add('color:saturation',delta/(max||1));if(delta<.06)add('color:neutral',1);else{let hue=max===r?((g-b)/delta+6)%6:max===g?(b-r)/delta+2:(r-g)/delta+4;const bin=Math.floor(hue*2)%12;add(`color:hue${bin}`,1)}}for(const k in f)f[k]/=total||1;return f}
export function pixelColors(pixels){const samples=[];const stride=Math.max(1,Math.floor(pixels.length/4/1024));for(let i=0;i<pixels.length;i+=4*stride)samples.push([pixels[i]/255,pixels[i+1]/255,pixels[i+2]/255]);return colorFeatures(samples)}
export function preferenceFeatures(g,descriptor){const f={},colors=[],seen=new Set();const add=(k,v=1)=>f[k]=Math.max(f[k]??0,v);const symmetry=s=>{if(!s)return;if(s.mode==='sequence'){for(const step of s.steps)symmetry(step);return;}spatialFeatures(s,add);if(s.variation==='alternate'){add('copy:alternate');add(`copy:${s.material}`);palette(s.paletteOffset??1)}};
 const palette=index=>{const p=palettes[index%palettes.length];if(!p)return;add(`palette:${index%palettes.length}`);for(const hex of p)colors.push([1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255))};
 const field=n=>{if(!n)return;add(`field:${n.op}`);if(n.shape)add(`shape:${n.shape}`);symmetry(n.symmetry);for(const w of n.warps??[]){add(`warp:${w.type}`);field(w.driver);field(w.flow)}if(n.channel)add(`structureChannel:${n.channel}`);field(n.driver);field(n.a);field(n.b);field(n.flow)};
 const source=s=>{if(s.composition)add(`composition:${s.composition.mode}`);symmetry(s.symmetry);for(const l of s.layers??[]){add(`treatment:${l.treatment}`);if(l.treatment==='relief')add('emboss');add(`blend:${l.blend}`);palette(l.palette);symmetry(l.symmetry);field(l.field);field(l.mask);if(l.treatment==='filaments')field(l.flow)}for(const e of s.effects??[])add(`effect:${e.op}`)};
 if(g.version===3){const visit=key=>{if(seen.has(key))return;seen.add(key);const n=g.graph.nodes[key];if(n.kind==='source')source(n.genome);else{for(const m of [n.method,...n.stack]){add(`method:${m}`);if(m==='relief')add('emboss')}if(n.method==='grow')add(`field:${n.structure??'branches'}`);if(n.method==='fracture')add('field:fracture');if(n.method==='deposit')add('field:deposition');if(n.method==='recursive')add('field:flame');if(n.method==='effects')add(`effect:${n.effect}`);symmetry(n.symmetry);visit(n.a);visit(n.b)}};visit(g.graph.root)}else source(g);
 // Actual rendered colors supersede palette estimates when feedback has pixels.
 Object.assign(f,descriptor?.[3]??colorFeatures(colors));return f;
}
export function feedbackWeights(feedback){const sorted=feedback.map((f,i)=>({f,i})).sort((a,b)=>(a.f.reviewedAt??a.i)-(b.f.reviewedAt??b.i));const weights=new Map();sorted.forEach(({f},i)=>weights.set(f,.12+.88*Math.pow(2,-(sorted.length-1-i)/12)));return weights}
export function parentWeights(feedback){const likes=feedback.filter(f=>f.vote>0);return feedbackWeights(likes)}
export function trainPreferences(feedback,descriptors={}){
 const usable=feedback.filter(f=>f.g.version===2||f.g.version===3),recency=feedbackWeights(usable),rows=usable.map(f=>({x:preferenceFeatures(f.g,descriptors[f.g.version===3?f.g.graph.root:`v2-${f.g.seed}`]),y:f.vote>0?1:0,w:recency.get(f)})),weights={};let bias=0;
 // Regularized logistic regression, refit from current feedback so toggled votes
 // and Start fresh do not leave stale training examples behind.
 for(let epoch=0;epoch<70;epoch++){const grad={},normal=rows.reduce((sum,row)=>sum+row.w,0)||1;let gb=0;for(const row of rows){let z=bias;for(const k in row.x)z+=(weights[k]??0)*row.x[k];const error=(sigmoid(z)-row.y)*row.w;gb+=error;for(const k in row.x)grad[k]=(grad[k]??0)+error*row.x[k]}bias-=.5*gb/normal;for(const k in grad)weights[k]=(weights[k]??0)-.5*(grad[k]/normal+.025*(weights[k]??0))}
 return {weights,bias,examples:rows.length};
}
export function featureScore(model,features){let z=model.bias;for(const k in features)z+=(model.weights[k]??0)*features[k];return z}
export function preferenceScore(model,g,descriptor){return featureScore(model,preferenceFeatures(g,descriptor))}
export function weightedPick(r,items,weights){let target=r()*weights.reduce((a,b)=>a+b,0);for(let i=0;i<items.length;i++){target-=weights[i];if(target<=0)return items[i]}return items.at(-1)}
export function choosePreferred(items,model,r){if(!model.examples)return items[Math.floor(r()*items.length)];const scores=items.map(g=>preferenceScore(model,g)),max=Math.max(...scores);return weightedPick(r,items,scores.map(s=>.06+.94*Math.exp(Math.max(-12,(s-max)*2))))}
