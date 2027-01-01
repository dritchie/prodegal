// The first layer is the only paint. Count supported pixels on its
// orbit input, before the paper field, lighting or palette is applied.
import {field,context} from '../../dist/fields.js'
export function footprint(g){
 const f=g.images[0].field.b
 if(f.op!=='flame'||f.orbitGrid!==900||f.driver)throw Error('Expected independent native orbit')
 const pixels=field(f,{...context(900),nativeResolution:true})
 let count=0
 for(const x of pixels)if(x>.20)count++
 return count/pixels.length
}
