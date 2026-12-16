import {loadIndex} from './index-data.js';
import {rankEmbedding} from '../title-retrieval/features.js';
const button=document.querySelector('#run'),out=document.querySelector('#result');
button.onclick=async()=>{button.disabled=true;let worker;try{
 const cpu=document.querySelector('#runtime').value==='cpu',meta=await loadIndex(cpu),queries=await(await fetch(cpu?'cpu-search-queries.json':'search-queries.json')).json();
 worker=new Worker('../embedding-worker.js?v=4k',{type:'module'});let request=0;const call=data=>new Promise((resolve,reject)=>{worker.onmessage=({data})=>{if(data.progress){out.textContent=JSON.stringify(data.progress);return;}data.error?reject(Error(data.error)):resolve(data.result);};worker.onerror=e=>reject(Error(e.message));worker.postMessage({...data,request:++request});});
 await call({action:'init',runtime:document.querySelector('#runtime').value});const rows=[];
 for(const query of queries.rows.slice(0,Number(document.querySelector('#count').value))){out.textContent=`Checking ${rows.length+1} / ${queries.rows.length}`;const t=performance.now(),result=await call({action:'match',debug:true,image:new URL('../title-retrieval/images/'+query.seed+'.png',location.href).href}),reference=rankEmbedding(query.embedding,meta.rows)[0];rows.push({query:query.seed,retrieved:result.seed,reference:reference.seed,cosine:result.embedding.reduce((n,v,i)=>n+v*query.embedding[i],0),sample:result.embedding.slice(0,8),ms:performance.now()-t});}
 out.textContent=JSON.stringify({queries:rows.length,agree:rows.filter(r=>r.retrieved===r.reference).length,rows},null,2);
 }catch(e){out.textContent=e.stack;}finally{worker?.terminate();button.disabled=false;}};
