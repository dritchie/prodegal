import {outputLabel} from './graph.js?v=warp-distance-1';

export const names={scalar:'Scalar field',vector:'Vector field',color:'Color field',unit:'Unit scalar field [0, 1]',binary:'Binary scalar field {0, 1}'};
export const portLabel=key=>key.split('.').map(outputLabel).join(' · ');
export const kind=key=>key==='color'?'color':key==='velocity'?'vector':'scalar';
const unit={kind:'scalar',lo:0,hi:1};
const bounded=(lo,hi,discrete=false)=>({kind:'scalar',lo:Math.fround(lo),hi:Math.fround(hi),binary:discrete||lo===hi&&(lo===0||lo===1)});
const normalized=new Set(['normalize','threshold','cells','fbm','waves','gyroid','reaction','growth','branches','fracture','flame','tiles','deposition','physarum','julia','ridged','gabor']);
export function accepts(t,expected){
 if(expected==='binary')return !!t.binary;
 if(expected==='unit')return t.kind==='scalar'&&t.lo>=0&&t.hi<=1;
 return t.kind===expected;
}
export function describe(t){
 if(t.kind!=='scalar'||t.lo===undefined)return names[t.kind];
 if(t.lo===t.hi)return 'Scalar field = '+t.lo;
 if(t.binary)return names.binary;
 if(t.lo===0&&t.hi===1)return names.unit;
 return 'Scalar field ['+t.lo+', '+t.hi+']';
}
function range(n,key,get){
 if(key==='coverage'||key==='speed'||n.op==='fluid'&&['dye','vorticity'].includes(key))return unit;
 if(key!=='field')return {kind:kind(key)};
 const p=n.params,a=get('a'),b=get('b');
 if(n.op==='constant')return bounded(p.value??.5,p.value??.5);
 if(normalized.has(n.op))return unit;
 if(a?.lo!==undefined){
  if(n.op==='invert')return bounded(1-a.hi,1-a.lo,a.binary);
  if(n.op==='ridge'&&accepts(a,'unit'))return unit;
  if(n.op==='linearRemap'){
   const f=x=>(p.outputMin??0)+(x-(p.inputMin??0))*((p.outputMax??1)-(p.outputMin??0))/((p.inputMax??1)-(p.inputMin??0));
   const ends=[f(a.lo),f(a.hi)];return bounded(Math.min(...ends),Math.max(...ends));
  }
  if(b?.lo!==undefined){
   if(n.op==='add')return bounded(a.lo+b.lo,a.hi+b.hi);
   if(n.op==='multiply'){
    const ends=[a.lo*b.lo,a.lo*b.hi,a.hi*b.lo,a.hi*b.hi];
    return bounded(Math.min(...ends),Math.max(...ends),a.binary&&b.binary);
   }
   if(n.op==='mix'&&(p.amount??.5)>=0&&(p.amount??.5)<=1&&accepts(a,'unit')&&accepts(b,'unit'))return unit;
  }
 }
 return {kind:'scalar'};
}

// Conversions are explicit user choices. Never insert a converter during inference.
const conversions=[
 ['scalar','unit','Normalize','Rescale the field to [0, 1].'],
 ['scalar','unit','Threshold','Use a soft cutoff if you want a mask.'],
 ['scalar','color','Apply Palette','Map values to RGB colors.'],
 ['scalar','vector','Gradient','Use the direction of steepest increase.'],
 ['scalar','vector','Curl','Follow the contours of the field.'],
 ['scalar','vector','Direction Field','Interpret values as angles.'],
 ['scalar','vector','Vector','Supply a second scalar field for the other component.']
];
export const channelLabel=(source,key)=>source.specialization?source.specialization==='vector'?'Velocity':'Field':outputLabel(key);
export function fixes(t,expected,source){
 const results=[];
 for(const [from,to,op,explain] of conversions){
  if(from===t.kind&&to===expected)results.push(op+' — '+explain);
 }
 // Prefer a semantic channel reader over an unrelated sibling output.
 const reader=t.kind==='color'?'luminance':t.kind==='vector'?'speed':null;
 if(reader&&source.fields[reader]){
  const start='Use '+source.label+' → '+outputLabel(reader);
  if(accepts(source.fields[reader],expected))results.push(start+'.');
  else for(const [from,to,op] of conversions){
   if(from==='scalar'&&to===expected)results.push(start+', then '+op+'.');
  }
 }
 return results;
}
const generic={add:['a','b'],mix:['a','b'],transform:['a']};
export function declare(n,original){
 n.generic=generic[n.op]?.every(k=>n.sockets.includes(k))?generic[n.op]:null;
 n.types={};n.fields={};
 for(const key of n.outputs)n.fields[key]={kind:kind(key)};
 for(const port of n.sockets){
  const channel=port.split('.')[1];
  n.types[port]=n.op==='output'?'color':n.op==='applyPalette'&&port==='alpha'?'unit':
   port==='flow'||port.endsWith('.flow')?'vector':channel&&['a','b','input'].includes(port.split('.')[0])?kind(channel):
   kind(original.find(e=>e.port===port)?.output);
 }
}
export function infer(n,byId){
 const rows=n.sockets.map(p=>n.incoming.find(e=>e.port===p)).filter(Boolean).map(e=>{
  const source=byId.get(e.source);
  return {...e,source,type:source.fields[e.output]};
 });
 const get=key=>rows.find(r=>r.port===key)?.type;
 const received=rows.map(r=>({label:portLabel(r.port),value:describe(r.type),source:r.source.label+' · '+channelLabel(r.source,r.output)}));
 let specialization;
 if(n.generic){
  const signatures=['scalar','vector'];
  const checks=signatures.map(k=>n.generic.map(p=>({
   label:portLabel(p),matches:accepts(get(p),k),expected:names[k]
  })));
  const candidates=signatures.filter((_,i)=>checks[i].every(input=>input.matches));
  if(!candidates.length){
   n.issue=n.generic.length===2?'Both inputs must be scalar fields or both must be vector fields.':'This input requires a scalar field or a vector field.';
   received.forEach((row,i)=>{row.refinedScalar=rows[i].type.kind==='scalar'&&rows[i].type.lo!==undefined;});
   n.diagnostic={received,checks,signatures:signatures.map(k=>n.generic.map(()=>names[k]).join(' × ')+' → '+names[k]),fixes:[]};
   for(const k of signatures){
    const changes=rows.filter(r=>n.generic.includes(r.port)&&!accepts(r.type,k))
     .map(r=>({port:portLabel(r.port),options:fixes(r.type,k,r.source)}));
    if(changes.some(c=>!c.options.length))continue;
    if(changes.length===1){
     for(const option of changes[0].options)n.diagnostic.fixes.push(changes[0].port+' · '+option);
    }else{
     n.diagnostic.fixes.push(names[k]+' signature — '+changes.map(c=>c.port+' · '+c.options[0]).join(' '));
    }
   }
   return;
  }
  specialization=candidates[0];
  for(const key of n.generic)n.types[key]=specialization;
  n.specialization=specialization;
 }
 const invalid=rows.filter(r=>!accepts(r.type,n.types[r.port]));
 if(invalid.length){
  const first=invalid[0],expected=names[n.types[first.port]];
  n.issue=invalid.length===1?portLabel(first.port)+' requires a '+expected.toLowerCase()+'. Received '+describe(first.type).toLowerCase()+'.':invalid.length+' incompatible inputs';
  n.diagnostic={
   expected:invalid.length===1?expected:null,
   received:invalid.map(r=>({...received[rows.indexOf(r)],expected:invalid.length>1?names[n.types[r.port]]:null})),
   fixes:invalid.flatMap(r=>fixes(r.type,n.types[r.port],r.source).map(s=>invalid.length>1?portLabel(r.port)+' · '+s:s))
  };
  return;
 }
 for(const key of n.outputs)n.fields[key]=specialization==='vector'?{kind:'vector'}:range(n,specialization?'field':key,get);
}
