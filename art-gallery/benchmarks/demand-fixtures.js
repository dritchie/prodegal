const source=seed=>({version:2,seed,fieldFormat:'literal-v1',layers:[{field:{op:'waves',seed,scale:.3,detail:.4,bias:.5},treatment:'relief',palette:seed%8,opacity:1,blend:'normal',frequency:.4,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}});
function hybrid(method,seed,a=source(21),b=source(22),extra={}){
 const ga=a.graph??{root:'source-'+a.seed,nodes:{['source-'+a.seed]:{kind:'source',genome:a}}},gb=b.graph??{root:'source-'+b.seed,nodes:{['source-'+b.seed]:{kind:'source',genome:b}}},root='v3-'+seed;
 return {version:3,seed,fieldFormat:'literal-v1',graph:{root,nodes:{...ga.nodes,...gb.nodes,[root]:{kind:'hybrid',a:ga.root,b:gb.root,method,seed,amount:.6,detail:.5,variant:1,reverse:false,stack:[],structure:'branches',mask:{op:'channel',parent:'a',channel:'height'},guideChannel:'height',materialChannel:'density',effect:'bloom',...extra}}},lineage:{kind:'hybrid',parents:[ga.root,gb.root],method}};
}
export function demandFixtures(){
 const fixtures=[],methods=['mask','shade','advect','relief','multiscale','effects','chromaticDispersion','iridescent','guided','coupled','grow','fracture','deposit','recursive'];
 for(const [i,method] of methods.entries()){
  const g=hybrid(method,100+i);for(const n of [420,900])fixtures.push({name:method+' '+n,g,n,nativeResolution:n===900});
  const parent=hybrid('shade',200+i),nested=hybrid(method,300+i,parent,source(23),{reverse:i%2===1,stack:['multiscale'],symmetry:{mode:'mirrorX'},pipeline:[{op:'deform',warps:[{type:'bend',amount:.2}]},{op:'relief'}]});
  fixtures.push({name:'nested '+method,g:nested,n:420,nativeResolution:true});
 }
 for(const channel of ['chemA','chemB','orientation','coverage','normalX','distance','age']){
  const parent=hybrid('coupled',501),g=hybrid('shade',502,parent,source(24),{materialChannel:channel,pipeline:[{op:'glaze',mask:{op:'channel',parent:'a',channel:'density'}},{op:'deform',warps:[{type:'displace',amount:.1,driver:{op:'channel',parent:'b',channel:'height'}}]}]});
  fixtures.push({name:'channel '+channel,g,n:420,nativeResolution:true});
 }
 fixtures.push({name:'stacked simulations',g:hybrid('shade',600,source(21),source(22),{stack:['guided','coupled']}),n:420,nativeResolution:true});
 return fixtures;
}
