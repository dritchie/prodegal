// Keep one decoder resident. Only the head of the queue can start inference.
export class AutomaticTitles {
 constructor(createWorker=()=>new Worker('./name-worker.js?automatic=3600&v=preload1',{type:'module'})){
  this.createWorker=createWorker;
  this.tail=Promise.resolve();
  this.serial=0;
 }
 write(titles,runtime,isCurrent,progress){
  return this.enqueue({sourceTitles:titles},runtime,isCurrent,progress);
 }
 init(runtime,progress){
  return this.enqueue({action:'init'},runtime,()=>true,progress);
 }
 enqueue(request,runtime,isCurrent,progress){
  const loading=request.action==='init';
  const task=this.tail.then(()=>{
   if(loading)this.failed=null;
   if(!isCurrent()||this.failed===runtime)return null;
   if(this.runtime!==runtime){
    this.worker?.terminate();
    this.worker=null;
    this.runtime=runtime;
   }
   return new Promise((resolve,reject)=>{
    const worker=this.worker??=this.createWorker();
    const job=++this.serial;
    const timeout=()=>setTimeout(()=>reject(Error(loading?'Title model loading stalled.':'Title generation timed out.')),loading?600000:120000);
    let timer=timeout();
    worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message||'Title worker failed.'));};
    worker.onmessage=({data})=>{
     if(data.job!==job)return;
     if(data.progress){if(loading){clearTimeout(timer);timer=timeout();}if(isCurrent())progress(data.progress,data.value);return;}
     clearTimeout(timer);
     if(data.error)reject(Error(data.error));
     else resolve(data.result);
    };
    progress(loading?'Loading title model weights…':'Writing title…');
    worker.postMessage({job,...request,runtime});
   });
  });
  this.tail=task.catch(()=>{
   this.worker?.terminate();
   this.worker=null;
   this.failed=runtime;
  });
  return task;
 }
}
