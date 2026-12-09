import {SOURCES,TREATMENTS,EFFECTS,rng} from '../dist/genetics.js?v=polymorphic-transform-1';
import {SHAPES,SYMMETRIES} from '../dist/spatial.js?v=polymorphic-transform-1';
import {WARP_TYPES} from '../dist/coordinate-warps.js?v=polymorphic-transform-1';
import {makeHybrid,METHODS} from '../dist/hybrid-genome.js?v=polymorphic-transform-1';
export const leaf=op=>({op,seed:31,scale:.25,detail:.5,bias:.4});
export const source=(f=leaf('waves'),seed=43)=>({version:2,seed,layers:[{field:f,mask:null,flow:leaf('fluid'),treatment:'applyPalette',blend:'normal',opacity:1,palette:2,frequency:.3,light:.2}],effects:[]});
export function fixtures(){const out=[],add=(name,g)=>out.push({name,g});
 for(const op of SOURCES)add('source/'+op,source(leaf(op)));
 for(const shape of SHAPES)for(const profile of ['fill','outline','bands'])add('shape/'+shape+'/'+profile,source({...leaf('shapes'),shape,profile}));
 for(const type of WARP_TYPES)add('warp/'+type,source({...leaf('shapes'),shape:'star',profile:'fill',warps:[{type,amount:.3,frequency:.2,driver:leaf('waves'),flow:leaf('fluid')}]}));
 for(const op of ['mix','multiply','difference','warp','advect','fold','terrace','symmetry'])add('operator/'+op,source({op,amount:.4,a:leaf('waves'),b:leaf('gyroid'),flow:leaf('fluid'),symmetry:{mode:'rotate',count:5}}));
 for(const treatment of TREATMENTS){const g=source();g.layers[0].treatment=treatment;add('treatment/'+treatment,g);}
 for(const op of EFFECTS){const g=source();g.effects=[{op,amount:.4,angle:.3}];add('effect/'+op,g);}
 for(const mode of [...SYMMETRIES,'tile','brick','glide']){const g=source();g.symmetry={mode,count:4,rows:3,angle:.2,variation:'alternate',material:'invert'};add('symmetry/'+mode,g);}
 for(const material of ['none','invert','ink','glow']){const g=source();g.layers[0].symmetry={mode:'dihedral',count:4,variation:'alternate',material,paletteOffset:3,contrast:1.1};add('alternate/'+material,g);}
 for(const blend of ['normal','screen','multiply','difference','softlight']){const g=source();g.layers.push({...g.layers[0],field:leaf('gyroid'),blend,opacity:.6,palette:4});add('blend/'+blend,g);}
 for(const mode of ['island','void','diagonal','clusters']){const g=source();g.composition={mode,x:.4,y:.6,radius:.3,softness:.1,angle:.5,strength:.8};add('composition/'+mode,g);}
 for(const method of Object.keys(METHODS)){const g=makeHybrid(source(),source(leaf('gyroid'),44),method,rng(81));const root=g.graph.nodes[g.graph.root];root.stack=[];root.symmetry=null;root.structure='branches';root.guideChannel='height';add('hybrid/'+method,g);}
 for(const structure of ['growth','tiles','physarum']){const g=makeHybrid(source(),source(leaf('gyroid'),44),'grow',rng(81));const root=g.graph.nodes[g.graph.root];root.stack=[];root.symmetry=null;root.structure=structure;add('hybrid/grow/'+structure,g);}
 return out;
}
export function reduce(p,n,to=105){const out=new Float32Array(to*to*3);for(let y=0;y<to;y++)for(let x=0;x<to;x++){let count=0;for(let yy=Math.floor(y*n/to);yy<Math.floor((y+1)*n/to);yy++)for(let xx=Math.floor(x*n/to);xx<Math.floor((x+1)*n/to);xx++){for(let c=0;c<3;c++)out[(y*to+x)*3+c]+=p[(yy*n+xx)*4+c]/255;count++;}for(let c=0;c<3;c++)out[(y*to+x)*3+c]/=count;}return out;}
export function error(a,b){let sq=0,mae=0;for(let i=0;i<a.length;i++){const d=a[i]-b[i];sq+=d*d;mae+=Math.abs(d);}return {rms:Math.sqrt(sq/a.length),mae:mae/a.length};}
