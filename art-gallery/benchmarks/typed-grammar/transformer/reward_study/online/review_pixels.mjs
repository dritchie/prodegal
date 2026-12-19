import {readFileSync} from 'node:fs'
import {renderPixels} from '../../../../../dist/engine.js'
import {renderHybrid} from '../../../../../dist/hybrid-renderer.js'
const g=JSON.parse(readFileSync(0,'utf8'))
const size=Number(process.argv[2]||900)
const opts={nativeResolution:true}
const pixels=g.version===3?renderHybrid(g,size,undefined,opts):renderPixels(g,size,undefined,null,opts)
if(pixels.length!==4*size*size)throw Error('Unexpected pixel count '+pixels.length)
process.stdout.write(Buffer.from(pixels))
