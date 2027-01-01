// Compare the two complete ways of building a window on the same 64
// continuous palettes. The fracture layouts and chip selection may differ.
import {panes} from './panes.mjs'
import {opal} from './opal.mjs'
export function cabinet(inlaid){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  const seed=1092100000+8*i
  return inlaid?opal(seed,used,i%2===1):panes(seed,used,true)
 })
}
