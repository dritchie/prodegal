import fs from 'node:fs'
import {renderPixels} from '../../dist/engine.js'
import {png} from '../guided-review/png.mjs'
import {liveFields} from './live-fields.mjs'
import {audit} from './forest.mjs'
const root='../../dist/atelier/runs/'
const read=file=>JSON.parse(fs.readFileSync(root+file+'.json'))
for(const draw of read('live/inputs')){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const name=root+'live/'+draw.replace('/','-')
 if(fs.existsSync(name+'.png'))continue
 const g=liveFields(read(draw))
 audit(g.lineage.forms.map(form=>({form,inputs:{}})))
 console.log(draw,g.lineage.repairs??'unresolved')
 const pixels=renderPixels(g,900,undefined,null,{nativeResolution:true})
 fs.writeFileSync(name+'.json',JSON.stringify(g))
 fs.writeFileSync(name+'.tmp',png(900,900,pixels))
 fs.renameSync(name+'.tmp',name+'.png')
}
