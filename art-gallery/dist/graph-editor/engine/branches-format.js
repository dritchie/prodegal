export const branchDefaults={attractorCount:260,startX:.5,startY:.85,attractionRadius:.28,removalDistance:.025,stepLength:.018,upwardBias:.1,iterations:100,maxPoints:650,baseWidth:.001,thicknessScale:.0007,attractorDensity:.5,branchVelocity:[0,0],minForkSpacing:0,maxChildren:0};
export function branchSettings(n){return {...branchDefaults,...Object.fromEntries(Object.entries(n).filter(([,v])=>v!==undefined)),flowInfluence:n.flowInfluence??n.bias??.5};}
export function migrateBranches(value){
 const seen=new WeakMap();function visit(item){if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;if(seen.has(item))return seen.get(item);let out=item;seen.set(item,item);
 for(const [k,v]of Object.entries(item)){if(['titles','collections','favoriteFolders','descriptors','audit','lineage'].includes(k))continue;const next=visit(v);if(next!==v){if(out===item)out=Array.isArray(item)?item.slice():{...item};out[k]=next;}}
 if(out.op==='branches'&&(['scale','detail','bias'].some(k=>k in out)||Object.keys(branchDefaults).some(k=>out[k]===undefined)||out.flowInfluence===undefined)){const {scale,detail,bias,...rest}=branchSettings(out);out=rest;}
 seen.set(item,out);return out;}return visit(value);
}
