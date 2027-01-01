// Publish progress only for the next numeric batch. Studies and gallery
// replays run concurrently and must never advance the studio's counters.
import fs from 'node:fs'
const root='../../dist/atelier/runs/'
export function publishProgress(revision){
 if(!/^\d+$/.test(revision))return
 try{
  const {revision:last}=JSON.parse(fs.readFileSync(root+'latest.json'))
  if(+revision!==last+1||fs.existsSync(root+'STOP'))return
  const count=fs.readdirSync(root+revision).filter(k=>/^\d\d\.png$/.test(k)).length
  const temp=root+'progress-'+process.pid+'.tmp'
  fs.writeFileSync(temp,JSON.stringify({batch:+revision,count,at:Date.now()}))
  fs.renameSync(temp,root+'progress.json')
 }catch(e){
  // Progress is optional. A missed update must not restart a valid render.
  console.warn('Progress unavailable',e.message)
 }
}
