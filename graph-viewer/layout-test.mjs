import test from 'node:test';
import assert from 'node:assert/strict';
import ELK from 'elkjs/lib/elk.bundled.js';
import {buildGraph} from './graph.js';
import {examples} from './examples.js';
import {layoutInput,applyLayout,connectionPoints,routePath,routeCommands} from './layout.js';
const elk=new ELK();
function intersects(a,b,n){
 if(a.x===b.x)return a.x>n.x&&a.x<n.x+n.width&&Math.max(a.y,b.y)>n.y&&Math.min(a.y,b.y)<n.y+n.height;
 if(a.y===b.y)return a.y>n.y&&a.y<n.y+n.height&&Math.max(a.x,b.x)>n.x&&Math.min(a.x,b.x)<n.x+n.width;
 throw Error('Non-orthogonal segment');
}
function verify(model){
 const lookup=new Map(model.nodes.map(n=>[n.id,n]));
 for(const [i,a] of model.nodes.entries())for(const b of model.nodes.slice(i+1))assert(!(a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y),'overlapping nodes');
 for(const e of model.connections){
  const points=connectionPoints(e,lookup),source=lookup.get(e.source),target=lookup.get(e.target);
  assert.deepEqual(points[0],{x:source.x+source.width,y:source.y+source.height/2});
  assert.deepEqual(points.at(-1),{x:target.x,y:target.y+target.height/2});
  let previous=points[0];
  for(const command of routeCommands(points,model.nodes)){
   if(command.type==='M'){previous=command.points[0];continue;}
   const controls=[previous,...command.points];
   for(let step=1;step<200;step++){
    const t=step/200;let row=controls;
    while(row.length>1)row=row.slice(1).map((p,i)=>({x:row[i].x*(1-t)+p.x*t,y:row[i].y*(1-t)+p.y*t}));
    const p=row[0];for(const n of model.nodes)assert(!(p.x>n.x+1e-6&&p.x<n.x+n.width-1e-6&&p.y>n.y+1e-6&&p.y<n.y+n.height-1e-6),'curve crosses '+n.id);
   }
   previous=command.points.at(-1);
  }
  for(let i=1;i<points.length;i++)for(const n of model.nodes)assert(!intersects(points[i-1],points[i],n),`${e.source} → ${e.target} crosses ${n.id}`);
 }
}
test('all example graphs route every edge outside every node',async()=>{
 for(const example of examples){const model=buildGraph(example.program);applyLayout(model,await elk.layout(layoutInput(model)));try{verify(model);}catch(error){throw new Error(example.name+': '+error.message);}}
});
test('long skip connections in a dense graph have clear routes and deterministic layout',async()=>{
 const nodes=Array.from({length:48},(_,i)=>({id:'n'+i,width:280,height:106+(i%3)*24})),connections=[];
 for(let i=1;i<nodes.length;i++){connections.push({source:'n'+(i-1),target:'n'+i});if(i>5)connections.push({source:'n'+(i%5),target:'n'+i});}
 const model={nodes,connections},input=layoutInput(model),first=await elk.layout(input);
 applyLayout(model,first);verify(model);
 const positions=model.nodes.map(n=>({x:n.x,y:n.y})),routes=model.connections.map(e=>e.route);
 const second=await elk.layout(layoutInput(model));applyLayout(model,second);assert.deepEqual(model.nodes.map(n=>({x:n.x,y:n.y})),positions);assert.deepEqual(model.connections.map(e=>e.route),routes);
});
test('straight connections stay straight; restoring positions restores routes',async()=>{
 const model={nodes:[{id:'a',width:280,height:106},{id:'b',width:280,height:106}],connections:[{source:'a',target:'b'}]};
 applyLayout(model,await elk.layout(layoutInput(model)));verify(model);
 const lookup=new Map(model.nodes.map(n=>[n.id,n])),e=model.connections[0],initial=routePath(connectionPoints(e,lookup));assert.equal(e.route.length,2);
 model.nodes[0].y+=123;assert.notEqual(routePath(connectionPoints(e,lookup)),initial);
 for(const n of model.nodes)Object.assign(n,n.initialPosition);
 assert.equal(routePath(connectionPoints(e,lookup)),initial);
});

test('clear connections use cubic curves; obstructed connections keep curved detours',()=>{
 const points=[{x:0,y:0},{x:100,y:0},{x:100,y:150},{x:200,y:150}];
 assert.match(routePath(points),/C /);
 const detour=[{x:0,y:0},{x:30,y:0},{x:30,y:-100},{x:170,y:-100},{x:170,y:150},{x:200,y:150}];
 const path=routePath(detour,[{x:50,y:0,width:100,height:150}]);assert.match(path,/Q /);assert(!path.includes('C '));
});
