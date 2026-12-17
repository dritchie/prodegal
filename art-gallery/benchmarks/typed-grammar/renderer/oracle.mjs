// Test-only entry point. Never imported by the program decoder.
import {renderPixels} from '../../../dist/engine.js';
import {renderHybrid} from '../../../dist/hybrid-renderer.js';
import {field,context,getFlow} from '../../../dist/fields.js';
export function reference(action,graphs){
  if(action==='field'||action==='velocity'){
   const [spec,n]=graphs,ctx=context(n);
   const arrays=action==='field'?[field(spec,ctx)]:(flow=>[flow.u,flow.v])(getFlow(spec,ctx));
   console.log(JSON.stringify(Buffer.concat(arrays.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))).toString('base64')));
  }else if(action==='render'){
   const [g]=graphs;
   const bytes=(g.version===3?renderHybrid:renderPixels)(g,192);
   console.log(JSON.stringify(Buffer.from(bytes).toString('base64')));
  }else throw Error('unknown oracle request');
}
