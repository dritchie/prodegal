// Serial, cancellable naming queue. No UI action waits for GPU inference.
export class NameService {
 constructor({createWorker=()=>new Worker('./name-worker.js?v=gpu-3',{type:'module'}),onResult,onStatus=()=>{},getRecent=()=>[],timeout=600000}){Object.assign(this,{createWorker,onResult,onStatus,getRecent,timeout});this.queue=[];this.serial=0;this.epoch=0;this.worker=null;this.active=null;this.unavailable=false;}
 enqueueAutomatic(job){if(this.active?.key===job.key&&this.active.epoch===this.epoch||this.queue.some(j=>j.key===job.key))return;this.queue.push({...job,epoch:this.epoch});this.pump();}
 enqueue(job){if(this.active?.key===job.key){const queued=this.queue;this.cancel();this.queue=queued.map(j=>({...j,epoch:this.epoch}));}this.queue=this.queue.filter(j=>j.key!==job.key);this.queue.unshift({...job,epoch:this.epoch});this.pump();}
 replace(jobs){this.cancel();this.queue=jobs.map(job=>({...job,epoch:this.epoch}));this.pump();}
 cancel(){this.epoch++;this.queue=[];if(this.active)this.worker?.postMessage({action:'cancel',job:this.active.job});this.onStatus('');}
 pump(){
  if(this.active||!this.queue.length)return;
  if(this.unavailable){const key=this.queue[0].key;this.queue=[];this.onStatus('Qwen naming is unavailable. Existing titles are kept; retry from Settings.',key);return;}
  this.active={...this.queue.shift(),job:++this.serial,recent:this.getRecent()};
  try{
   if(!this.worker){this.worker=this.createWorker();this.worker.onmessage=({data})=>this.receive(data);this.worker.onerror=e=>{e.preventDefault?.();this.fail(e.message)};}
   this.timer=setTimeout(()=>this.fail('Loading or naming timed out. Retry from Settings.'),this.timeout);
   this.onStatus('Naming artwork…',this.active.key);this.worker.postMessage(this.active);
  }catch(error){this.fail(error.message)}
 }
 receive(data){if(!this.active||data.job!==this.active.job)return;
  if(data.progress){if(this.active.epoch===this.epoch)this.onStatus(data.progress,this.active.key);return;}
  if(data.error){this.fail(data.error);return;}
  clearTimeout(this.timer);const job=this.active;this.active=null;
  if(!data.cancelled&&job.epoch===this.epoch)this.onResult(job.key,data.result);
  this.onStatus('');this.pump();
 }
 fail(reason='Qwen naming failed.'){
  const key=this.active?.epoch===this.epoch?this.active.key:null;
  clearTimeout(this.timer);this.active=null;this.queue=[];this.worker?.terminate();this.worker=null;this.unavailable=true;
  this.onStatus(`Qwen naming unavailable: ${reason} Existing titles are kept. Retry from Settings.`,key);
 }
 retry(){this.dispose();this.unavailable=false;}
 dispose(){this.cancel();clearTimeout(this.timer);this.worker?.terminate();this.worker=null;this.active=null;}
}
