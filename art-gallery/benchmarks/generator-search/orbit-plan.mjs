import {orbit} from './contour-orbit.mjs'
import {resolveOrbit} from './orbit-detail.mjs'
import {compatibleOrbit,weight} from './orbit-weight.mjs'
import {footprint} from './orbit-footprint.mjs'

export function orbitDrawing(seed,seen,loose){
 const g=resolveOrbit(orbit(seed,seen,loose))
 const area=footprint(g)
 g.lineage.occupied=area
 if(area<.03&&compatibleOrbit(g))weight(g)
 return g
}
