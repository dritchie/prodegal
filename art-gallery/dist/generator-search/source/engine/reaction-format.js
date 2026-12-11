const regimes=[[.0367,.0649],[.026,.055],[.042,.061],[.022,.051],[.03,.062],[.0545,.062]];
export function reactionRates(node){const [feed,kill]=regimes[Math.max(0,Math.min(5,Math.floor((node.detail??.5)*6)))];return {feedRate:node.feedRate??feed,killRate:node.killRate??kill};}
export function migrateReaction(value){
 const seen=new WeakMap();
 function visit(item){
  if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;
  if(seen.has(item))return seen.get(item);let out=item;seen.set(item,item);
  for(const [key,v] of Object.entries(item)){if(['titles','collections','favoriteFolders','descriptors','audit','lineage'].includes(key))continue;const next=visit(v);if(next!==v){if(out===item)out=Array.isArray(item)?item.slice():{...item};out[key]=next;}}
  if(out.op==='reaction'&&('detail'in out||out.feedRate===undefined||out.killRate===undefined)){const {detail,...rest}=out;out={...rest,...reactionRates(out)};}
  seen.set(item,out);return out;
 }
 return visit(value);
}
