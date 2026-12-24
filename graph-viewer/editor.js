import {buildGraph} from './graph.js?v=warp-distance-1';
import {validateProgram} from '../art-gallery/dist/hybrid-genome.js';
import {encodePrograms} from '../art-gallery/dist/program-format.js';
import {hybridSettings} from '../art-gallery/dist/operation-settings.js';
export const at=(value,path)=>path.reduce((v,k)=>v?.[k],value);
export const nodeKey=n=>n.edit?JSON.stringify([n.edit.path,n.edit.kind??'',n.edit.method??'',n.op,n.id]):n.id;
function set(object,path,value){for(let i=0;i<path.length-1;i++){const key=path[i];object=object[key]??=(typeof path[i+1]==='number'?[]:{});}if(value===undefined)delete object[path.at(-1)];else object[path.at(-1)]=value;}
export function editProgram(program,node,changes){
 if(!node.edit)throw Error('This node is a read-only compatibility view.');
 if(node.sharedEdits?.length>1){
  // One displayed node represents every occurrence; edits apply to all of them.
  let next=program;
  for(const edit of node.sharedEdits)next=editProgram(next,{...node,edit,sharedEdits:undefined},changes);
  return next;
 }
 const next=structuredClone(program),target=at(next,node.edit.path);if(!target)throw Error('Parameter source no longer exists.');
 for(const {path,value}of changes){
  let dest=target,writePath=node.edit.kind==='mappingStep'&&path[0]==='symmetry'?path.slice(1):path;
  if(node.edit.kind==='coverage'){
   if(path[0]==='shape'){target.mode=value==='band'?'diagonal':value==='spots'?'clusters':node.params.invert?'void':'island';continue;}
   if(path[0]==='invert'){if(['island','void'].includes(target.mode))target.mode=value?'void':'island';continue;}
  }
  if(node.op==='shapes'&&path[0]==='shape'&&value==='legacyComposite'){delete target.shape;continue;}
  if(node.edit.kind==='pattern'&&path[0]==='seed')writePath=['patternSeed'];
  if(node.edit.kind==='patternDirection')writePath=['fieldInfluence'];
  if(node.edit.kind==='hybrid'){
   const method=node.edit.method,key=path[0];
   if(key==='simulation'||Object.hasOwn(hybridSettings(target,method),key))dest=(target.controls??={})[method]??={};
  }
  if(path[0]==='boundary'&&node.op==='deform'&&node.edit.parentPath)dest=at(next,node.edit.parentPath);
  set(dest,writePath,value);
  if(node.op==='shapes'&&path[0]==='shape'&&['band','spots'].includes(value))target.profile='soft';
  if(path.at(-1)==='palette')delete at(dest,writePath.slice(0,-1)).colors;
  if(path.at(-1)==='mode'){
   const obj=at(dest,writePath.slice(0,-1));if(value==='joukowski'&&typeof obj.direction!=='string')obj.direction='inverse';if(value==='mobius'&&typeof obj.direction!=='number')obj.direction=0;
  }
 }
 function check(v){if(!v||typeof v!=='object')return;
  for(const [a,b]of [['minDeposition','maxDeposition'],['startMinX','startMaxX'],['startMinY','startMaxY'],['initialAngleMin','initialAngleMax'],['branchAngleMin','branchAngleMax']])if(v[a]!==undefined&&v[b]!==undefined&&v[a]>v[b])throw Error('Minimum must not exceed maximum.');
  if(v.mode==='hyperbolic'&&1/(v.p??5)+1/(v.q??4)>=.5)throw Error('Hyperbolic P and Q must satisfy 1/P + 1/Q < ½.');
  if(v.op==='linearRemap'&&v.inputMin===v.inputMax)throw Error('Input minimum and maximum must differ.');
  for(const x of Object.values(v))check(x);
 }check(next);if(!node.added)validateProgram(next);return next;
}
export class EditorHistory{
 constructor(program,edits=[]){this.edits=edits;this.program=buildGraph(program).program;this.undoStack=[];this.redoStack=[];this.savedJSON=this.signature();}
 signature(){return JSON.stringify([this.program,this.edits]);}
 snapshot(){return {program:this.program,edits:this.edits};}
 commit(node,changes){
  if(node.added){
   const params=editProgram({[node.id]:node.params},node,changes)[node.id];
   if(JSON.stringify(params)===JSON.stringify(node.params))return false;
   return this.replace(this.program,this.edits.map(e=>e.add&&e.target===node.id?{...e,params}:e));
  }
  const next=editProgram(this.program,node,changes);if(JSON.stringify(next)===JSON.stringify(this.program))return false;const graph=buildGraph(next);
  const keys=new Set([...graph.nodes.map(nodeKey),...this.edits.filter(e=>e.add).map(e=>e.to)]);
  for(const e of this.edits)if(!keys.has(e.to)||e.source&&!keys.has(e.from))throw Error('This parameter would change the identity of a rewired node.');
  return this.replace(next,this.edits);}
 replace(next,edits){this.undoStack.push(this.snapshot());this.edits=edits;if(this.undoStack.length>100)this.undoStack.shift();this.redoStack=[];this.program=next;return true;}
 undo(){if(!this.undoStack.length)return false;this.redoStack.push(this.snapshot());Object.assign(this,this.undoStack.pop());return true;}
 redo(){if(!this.redoStack.length)return false;this.undoStack.push(this.snapshot());Object.assign(this,this.redoStack.pop());return true;}
 export(result=this.program){return encodePrograms(result);}
}
