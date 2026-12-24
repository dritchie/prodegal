// ELK Layered handles ordering, long-edge lanes and obstacle-free routing together.
// Keep this input small: preview programs never need to cross the layout worker boundary.
export function layoutInput(model){
 return {id:'graph',layoutOptions:{
  'elk.algorithm':'layered','elk.direction':'RIGHT','elk.edgeRouting':'ORTHOGONAL',
  'elk.randomSeed':'1','elk.padding':'[top=24,left=24,bottom=24,right=24]',
  'elk.spacing.nodeNode':'54','elk.spacing.edgeNode':'24','elk.spacing.edgeEdge':'14',
  'elk.layered.spacing.nodeNodeBetweenLayers':'110',
  'elk.layered.spacing.edgeNodeBetweenLayers':'24',
  'elk.layered.spacing.edgeEdgeBetweenLayers':'14',
  'elk.layered.crossingMinimization.strategy':'LAYER_SWEEP',
  'elk.layered.nodePlacement.strategy':'BRANDES_KOEPF',
  'elk.layered.mergeEdges':'false'
 },children:model.nodes.map(n=>({id:n.id,width:n.width,height:n.height,
  layoutOptions:{'elk.portConstraints':'FIXED_POS'},
  ports:[{id:n.id+':in',x:0,y:n.height/2,width:0,height:0,layoutOptions:{'elk.port.side':'WEST'}},
   {id:n.id+':out',x:n.width,y:n.height/2,width:0,height:0,layoutOptions:{'elk.port.side':'EAST'}}]
 })),edges:model.connections.map((e,i)=>({id:'e'+i,sources:[e.source+':out'],targets:[e.target+':in']}))};
}
export function applyLayout(model,result){
 const nodes=new Map(result.children.map(n=>[n.id,n])),edges=new Map(result.edges.map(e=>[e.id,e]));
 for(const n of model.nodes){const p=nodes.get(n.id);if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))throw Error('Invalid node layout');}
 const routes=model.connections.map((e,i)=>{
  const sections=edges.get('e'+i)?.sections;
  if(sections?.length!==1)throw Error('Missing edge route');
  const s=sections[0],points=[s.startPoint,...(s.bendPoints??[]),s.endPoint];
  if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))throw Error('Invalid edge route');
  return points.map(p=>({...p}));
 });
 for(const n of model.nodes){const p=nodes.get(n.id);Object.assign(n,{x:p.x,y:p.y,initialPosition:{x:p.x,y:p.y}});}
 model.connections.forEach((e,i)=>e.route=routes[i]);
 model.width=result.width;model.height=result.height;
 return model;
}
// During manual dragging, preserve the established route and move its end legs
// with the ports. Auto-layout restores both nodes and their original routes.
export function connectionPoints(edge,lookup){
 const a=lookup.get(edge.source),b=lookup.get(edge.target),start={x:a.x+a.width,y:a.y+a.height/2},end={x:b.x,y:b.y+b.height/2};
 const original=edge.route;
 if(!original){
  // A newly inserted node may occupy a neighboring row. Leave from the
  // right and return to the left instead of drawing through both nodes.
  if(end.x<=start.x){
   const y=Math.abs(start.y-end.y)>(a.height+b.height)/2
    ?(start.y+end.y)/2+Math.sign(start.y-end.y)*Math.min(8,(Math.abs(start.y-end.y)-(a.height+b.height)/2)/4)
    :Math.min(a.y,b.y)-32;
   return [start,{x:start.x+24,y:start.y},{x:start.x+24,y},{x:end.x-24,y},{x:end.x-24,y:end.y},end];
  }
  return [start,end];
 }
 if(start.x===original[0].x&&start.y===original[0].y&&end.x===original.at(-1).x&&end.y===original.at(-1).y)return original;
 if(original.length===2){const mid=(start.x+end.x)/2;return [start,{x:mid,y:start.y},{x:mid,y:end.y},end];}
 const points=original.map(p=>({...p}));points[0]=start;points[1].y=start.y;points[points.length-2].y=end.y;points[points.length-1]=end;return points;
}
// A Bezier stays in its control-point hull. Subdivide ambiguous bounds rather
// than accepting a curve that could cut through a node between sample points.
function clearCurve(points,nodes,depth=0){
 const left=Math.min(...points.map(p=>p.x)),right=Math.max(...points.map(p=>p.x)),top=Math.min(...points.map(p=>p.y)),bottom=Math.max(...points.map(p=>p.y));
 const obstacles=nodes.filter(n=>right>n.x+1e-6&&left<n.x+n.width-1e-6&&bottom>n.y+1e-6&&top<n.y+n.height-1e-6);
 if(!obstacles.length)return true;
 if(depth===12)return false;
 const levels=[points];while(levels.at(-1).length>1){const row=levels.at(-1);levels.push(row.slice(1).map((p,i)=>({x:(p.x+row[i].x)/2,y:(p.y+row[i].y)/2})));}
 return clearCurve(levels.map(row=>row[0]),obstacles,depth+1)&&clearCurve(levels.map(row=>row.at(-1)).reverse(),obstacles,depth+1);
}
export function routeCommands(points,nodes=[]){
 const start=points[0],end=points.at(-1),commands=[{type:'M',points:[start]}];
 if(points.length===2&&start.y===end.y)return [...commands,{type:'L',points:[end]}];
 // Prefer the familiar smooth connector whenever it clears all intervening nodes.
 const reach=Math.min(100,Math.max(30,(end.x-start.x)/2));
 const controls=[start,{x:start.x+reach,y:start.y},{x:end.x-reach,y:end.y},end];
 if(end.x>start.x&&clearCurve(controls,nodes))return [...commands,{type:'C',points:controls.slice(1)}];
 // Otherwise follow ELK's reserved lanes, replacing each corner with a safe curve.
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1],before=Math.hypot(b.x-a.x,b.y-a.y),after=Math.hypot(c.x-b.x,c.y-b.y);
  if(!before||!after)continue;
  let radius=Math.min(100,before/2,after/2),entry,exit;
  do{
   entry={x:b.x+(a.x-b.x)*radius/before,y:b.y+(a.y-b.y)*radius/before};
   exit={x:b.x+(c.x-b.x)*radius/after,y:b.y+(c.y-b.y)*radius/after};
   if(clearCurve([entry,b,exit],nodes))break;
   radius/=2;
  }while(radius>.01);
  commands.push({type:'L',points:[entry]},{type:'Q',points:[b,exit]});
 }
 commands.push({type:'L',points:[end]});return commands;
}
export function routePath(points,nodes=[]){return routeCommands(points,nodes).map(c=>c.type+' '+c.points.map(p=>p.x+' '+p.y).join(', ')).join(' ');}
