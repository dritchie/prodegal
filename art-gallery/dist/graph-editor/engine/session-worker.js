import {createStorage} from './storage.js?v=warp-distance-1';
import {packState} from './exploration.js?v=warp-distance-1';

const storage=createStorage();
self.onmessage=async ({data})=>{
 try{
  await storage.save(packState(data));
  self.postMessage(null);
 }catch({name,message}){
  self.postMessage({name,message});
 }
};
