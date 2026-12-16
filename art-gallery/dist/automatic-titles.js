// Keep one decoder resident. Only the head of the queue can start inference.
export class AutomaticTitles {
 constructor(createWorker=()=>new Worker('./name-worker.js?automatic=5200',{type:'module'})){
  this.createWorker=createWorker;
  this.tail=Promise.resolve();
  this.serial=0;
 }
 write(titles,runtime,isCurrent,progress){
  const task=this.tail.then(()=>{
   if(!isCurrent()||this.failed===runtime)return null;
   if(this.runtime!==runtime){
    this.worker?.terminate();
    this.worker=null;
    this.runtime=runtime;
   }
   return new Promise((resolve,reject)=>{
    const worker=this.worker??=this.createWorker();
    const job=++this.serial;
    const timer=setTimeout(()=>reject(Error('Title generation timed out.')),120000);
    worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message||'Title worker failed.'));};
    worker.onmessage=({data})=>{
     if(data.job!==job)return;
     if(data.progress){if(isCurrent())progress(data.progress);return;}
     clearTimeout(timer);
     if(data.error)reject(Error(data.error));
     else resolve(data.result);
    };
    progress('Writing title…');
    worker.postMessage({job,sourceTitles:titles,runtime});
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
