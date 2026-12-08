// Classic worker: ELK's browser bundle is self-hosted, never loaded from a CDN.
importScripts('./vendor/elk.bundled.js');
const elk=new ELK();
self.onmessage=async({data})=>{
 try{self.postMessage({result:await elk.layout(data)});}
 catch(error){self.postMessage({error:error.message??String(error)});}
};
