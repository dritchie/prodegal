const leaf=(op,seed,extra={})=>({op,seed,scale:.44,detail:.58,bias:.6,...extra});
const layer=field=>({field,treatment:'pigment',palette:7,frequency:.22,light:.4,opacity:1,blend:'normal'});
const base=(seed,field)=>({version:2,seed,layers:[layer(field)],effects:[],lineage:{kind:'discovery',parents:[]}});
export const examples=[
 {name:'Warped cells',program:{...base(31,{op:'terrace',amount:.36,a:{op:'warp',amount:.48,a:leaf('cells',12),b:leaf('fbm',72)}}),effects:[{op:'bloom',amount:.36},{op:'vignette',amount:.22}]}},
 {name:'Reaction–diffusion',program:{...base(51,leaf('reaction',41,{seedField:leaf('shapes',12,{shape:'circle',profile:'fill'}),feedField:leaf('fbm',66)})),effects:[{op:'bloom',amount:.3}]}},
 {name:'Interference',program:{...base(81,{op:'fold',amount:.4,a:{op:'difference',amount:.5,a:leaf('waves',8),b:leaf('gyroid',13)}}),layers:[{...layer({op:'fold',amount:.4,a:{op:'difference',amount:.5,a:leaf('waves',8),b:leaf('gyroid',13)}}),treatment:'iridescent'}],effects:[{op:'soften',amount:.3}]}}
];
