export async function measureSimulations({geometry,simulateStructure,flame,sample,guidedPositions},hash,onProgress=()=>{}){
const n=420,density=Float32Array.from({length:n*n},(_,i)=>.5+.4*Math.sin(i%n*.021)*Math.cos(Math.floor(i/n)*.017)),u=Float32Array.from(density,x=>x-.5),v=Float32Array.from(density,x=>.3-x),packed=new Float32Array(n*n*4);for(let i=0;i<n*n;i++){packed[i*4]=u[i]*.04;packed[i*4+1]=v[i]*.03;packed[i*4+2]=u[i];packed[i*4+3]=v[i];}
const guide=(x,y)=>sample(density,n,x*n,y*n),velocity=(x,y)=>[sample(u,n,x*n,y*n),sample(v,n,x*n,y*n)],results=[];
for(const op of ['growth','physarum','deposition','flame','guided']){const times=[],hashes=[];for(let i=0;i<6;i++){onProgress(op+' '+(i+1)+'/6');const node={op,seed:123+i,scale:.5,detail:.6,bias:.7,amount:.65,variant:i%2},start=performance.now(),out=op==='growth'?geometry(node,guide,velocity):op==='flame'?flame(node,420,guide):op==='guided'?guidedPositions(node,n,false,density,packed):simulateStructure(node,guide,velocity);times.push(performance.now()-start);hashes.push(await hash(out));}results.push({op,times,hashes});}
return results;
}
export const simulationCases=[
 {op:'growth',seed:11,detail:0,scale:0,bias:0,n:96,strength:0},
 {op:'growth',seed:29,detail:1,scale:1,bias:1,n:96,strength:8},
 {op:'growth',seed:4294967295,detail:.5,scale:0,bias:1,n:96,strength:2},
 ...[1,17,96].map((n,i)=>({op:'physarum',seed:31+i,detail:i/2,scale:.5,bias:i/2,n,strength:n===1?.2:5})),
 ...[1,17,96,129].map((n,i)=>({op:'deposition',seed:41+i,detail:i/3,scale:.5,bias:1-i/3,n,strength:12}))
];
export function simulationFixture({geometry,simulateStructure,sample},spec){
 const n=37,density=Float32Array.from({length:n*n},(_,i)=>.5+.4*Math.sin(i%n*.21)*Math.cos(Math.floor(i/n)*.17)),u=Float32Array.from(density,x=>(x-.5)*spec.strength),v=Float32Array.from(density,x=>(.3-x)*spec.strength),guide=(x,y)=>sample(density,n,x*n,y*n),velocity=(x,y)=>[sample(u,n,x*n,y*n),sample(v,n,x*n,y*n)];
 return spec.op==='growth'?geometry(spec,guide,velocity):simulateStructure(spec,guide,velocity,spec.n);
}
