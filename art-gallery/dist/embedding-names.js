import {validTitle,chooseTitle} from './title-pipeline.js';
export const RUNTIME_KEY='prodegal-encoder-runtime-v1';
export const titleKey=t=>t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function sourceTitles(source,additions={}){return [...new Map([...source.titles,...(additions[source.seed]??[])].filter(validTitle).map(t=>[titleKey(t),t])).values()];}
export function addVariants(additions,seed,titles){if(!Number.isInteger(seed)||seed<830001||seed>831000)throw Error('Invalid title source.');const current=additions[seed]??[];additions[seed]=[...new Map([...current,...titles].filter(validTitle).map(t=>[titleKey(t),t])).values()];}
export function pickSourceTitle(source,additions,seed,recent){const titles=sourceTitles(source,additions),offset=(Math.imul(seed^source.seed,2654435761)>>>0)%titles.length;const ordered=[...titles.slice(offset),...titles.slice(0,offset)],used=new Set(recent.map(titleKey)),unused=ordered.filter(t=>!used.has(titleKey(t)));return chooseTitle(unused.length?unused:ordered,recent);}
export class EmbeddingNames{
 constructor(onProgress=()=>{}){this.onProgress=onProgress;this.serial=0;this.pending=new Map();}
 async init(runtime='webgpu'){
  this.dispose();this.runtime=runtime;
  const response=await fetch('./title-bank/titles.json');if(!response.ok)throw Error('Could not load the title database.');const bank=await response.json();this.sources=new Map(bank.rows.map(r=>[r.seed,r]));
  this.worker=new Worker('./embedding-worker.js?v=cpu-index-1',{type:'module'});
  this.worker.onmessage=({data})=>{const pending=this.pending.get(data.request);if(!pending)return;if(data.progress){clearTimeout(pending.timer);pending.timer=setTimeout(()=>this.dispose(Error('Image encoder loading stalled. Please retry.')),600000);this.onProgress(data.progress);return;}clearTimeout(pending.timer);this.pending.delete(data.request);data.error?pending.reject(Error(data.error)):pending.resolve(data.result);};
  this.worker.onerror=e=>{e.preventDefault();this.dispose(Error(e.message||'Image encoder failed.'));};
  await this.request({action:'init',runtime});
 }
 request(data){return new Promise((resolve,reject)=>{const request=++this.serial,timer=setTimeout(()=>{this.dispose(Error('Image encoder timed out. Please retry.'));},600000);this.pending.set(request,{resolve,reject,timer});this.worker.postMessage({...data,request});});}
 match(canvas){return this.request({action:'match',image:canvas.toDataURL('image/png')});}
 dispose(error=Error('Image encoder restarted.')){this.worker?.terminate();this.worker=null;for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(error);}this.pending.clear();}
}
