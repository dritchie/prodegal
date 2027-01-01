// In the swept material, multiplying the light by local pigment can keep
// most strokes below the second color stop. Make the bend between the first
// and second stops, retaining the paper and the original lightness order.
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {wakeBatch} from './inlet-wake.mjs'
export function earlyHue(g){
 const palette=g.colorPalette,z=palette.latents
 if(g.lineage?.experiment!=='inlet'||g.lineage.mode!=='wake')throw Error('Expected a moving inlet')
 if(z[11]<.12)return g
 const colors=palette.colors.slice()
 const [L]=hexLch(colors[1])
 const light=z[5]>.76
 const h=z[0],turn=(z[6]>.5?1:-1)*(.23+.20*z[1])
 const tint=light?h+.025:h+turn
 colors[1]=oklchHex(L,.123+.059*z[2],tint)
 // Retain a second hue near the tips, even for a very dark ground.
 const [l]=hexLch(colors[2])
 colors[2]=oklchHex(l,.108+.071*z[8],light?h+turn:h+.026)
 g.images[0].colors=colors
 g.colorPalette={...palette,colors,design:'earlyHue',lch:colors.map(hexLch)}
 g.lineage.colorDesign='earlyHue'
 return g
}
export const coloredWakes=()=>wakeBatch().map(earlyHue)
