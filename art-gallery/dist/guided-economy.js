// Construction costs are explicit prior preferences, not estimates of beauty.
// Preserve the symmetry distribution: complexity is not a proxy for symmetry.
export const ECONOMY_STRENGTH=.65;
export function constructionCost(id,choice){
 const costs={rewrite:{none:0,erode:2,ridge:1,contour:2,distance:2,advect:3,arithmetic:3,image:4,shade:5,relief:5,multiscale:5},deformation:{none:0},composition:{allover:0,islands:2,sweep:2,medallion:2},region:{none:0,center:2,offset:2},tonality:{smooth:0,terraced:1},accent:{none:0,contours:2},finish:{none:0},detailWeave:{none:0,etched:2,folded:3,fibrous:3},imageBlend:{none:0,shade:5,multiscale:5},selective:{none:0,detail:1,light:1},branchAlignment:{shared:0,deform:2}};
 if(!(id in costs))return 0;
 return costs[id][choice]??2;
}
export function applyEconomyPrior(abstractions){
 for(const a of abstractions){
  if(!a.options.length)continue;
  let total=0;
  for(const o of a.options){o.basePrior=o.prior;o.cost=constructionCost(a.id,o.id);o.prior*=Math.exp(-ECONOMY_STRENGTH*o.cost);total+=o.prior;}
  for(const o of a.options)o.prior/=total;
 }
}
export const ECONOMY_TERM={id:'economy:construction',label:'Additional construction',name:'Additional construction',category:'Graph economy',description:'Sum of the displayed construction costs. Positive weight favors extra construction; negative weight favors simpler graphs. The prior already discounts additions by exp(−0.65 × cost). This is not a beauty score or an exact node count.',penalty:2};
export const economyFeatures=choices=>({'economy:construction':Object.entries(choices).reduce((sum,[id,choice])=>sum+constructionCost(id,choice),0)});
