// At most one snapshot in flight. Subsequent ordinary saves can share
// the latest state. Imports and graph edits are isolated commit barriers.
export function sessionWriter(fallback,spawn=()=>new Worker(new URL('./session-worker.js',import.meta.url),{type:'module'})){
 let worker,busy=false,timer;
 const queue=[];
 function write(state){
  if(worker===undefined){
   try{worker=spawn();}catch{worker=null;}
  }
  if(!worker)return fallback(state);
  return new Promise((resolve,reject)=>{
   worker.onmessage=({data})=>data?reject(Object.assign(new Error(data.message),data)):resolve();
   worker.onerror=e=>{
    e.preventDefault();
    worker.terminate();
    worker=null;
    Promise.resolve().then(()=>fallback(state)).then(resolve,reject);
   };
   worker.postMessage(state);
  });
 }
 async function drain(){
  timer=undefined;
  busy=true;
  const job=queue.shift();
  try{await write(job.state);job.resolve();}
  catch(error){job.reject(error);}
  finally{
   busy=false;
   if(queue.length)schedule();
  }
 }
 function schedule(){
  // Leave the click frame free to paint before copying the session.
  if(!busy&&timer===undefined)timer=setTimeout(drain,40);
 }
 return function persist(state,exclusive=false){
  const last=queue.at(-1);
  if(!exclusive&&last?.state===state&&!last.exclusive)return last.promise;
  const job={state,exclusive};
  job.promise=new Promise((resolve,reject)=>Object.assign(job,{resolve,reject}));
  queue.push(job);
  schedule();
  return job.promise;
 };
}
