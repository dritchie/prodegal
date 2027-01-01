// Keep the half-height contour and opacity on the contour fixed.
// Bound the opacity of unoccupied regions before the growth lines enter.
import {calyxSet} from './calyx.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {auditGallery} from './flock-audit.mjs'

export function hush(g){
 const t=g.images[2].mask.a
 if(g.lineage.experiment!=='calyx'||t.op!=='threshold'||!(t.amount>0))throw Error('Expected a calyx threshold')
 t.sharpness=Math.max(t.sharpness,5.5/t.amount)
 auditGallery(g)
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 return g
}
export function quietSet(){return calyxSet(true).map(hush)}
