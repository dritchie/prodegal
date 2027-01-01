import {mallow} from './mallow.mjs'
export function burdockSet(cut){
 const used=new Set()
 return Array.from({length:64},(_,i)=>mallow(2073200000+719*i,used,true,cut?'cut':'screen'))
}
