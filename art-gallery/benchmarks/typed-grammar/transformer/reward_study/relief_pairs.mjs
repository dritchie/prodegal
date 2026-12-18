import fs from 'node:fs'
import {renderPixels} from '../../../../dist/engine.js'
const dest=process.argv[2]
const graphs=Object.values(JSON.parse(fs.readFileSync(dest+'/todo.json')))
for(const [i,g] of graphs.entries()){
 try{
  const flat=structuredClone(g)
  for(const l of flat.layers)if(l.treatment==='relief')l.treatment='applyPalette'
  for(const [j,art] of [g,flat].entries())fs.writeFileSync(dest+'/'+i+'-'+j+'.rgb',renderPixels(art,192))
 }catch(e){console.error(i,e.message)}
}
