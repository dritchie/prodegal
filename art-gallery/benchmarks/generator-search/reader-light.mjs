// The luminance of a translucent layer includes its low alpha. When the
// original constant coverage reader has already been replaced, put the
// useful luminance range through one outer ramp. Never edit the inner art.
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {auditGallery} from './flock-audit.mjs'

export function readerLight(g){
 const t=g.lineage,top=g.images?.[0]
 if(t?.kind!=='keeper-forest'||t.experiment||g.version!==2||g.images?.length!==1||g.pipeline?.length||g.effects?.length||
    top.kind!=='paint'||top.treatment!=='glaze'||top.pipeline?.length||top.mask||
    t.forms.includes('linearRemap')||!t.repairs?.some(r=>r.material==='applyPalette'&&r.channel==='luminance'))return g
 const a=top.field,reader=a?.a,inner=reader?.artwork,p=inner?.images?.[0]
 if(a?.op!=='deform'||a.type!=='twist'||reader?.op!=='artworkChannel'||reader.channel!=='luminance'||
    !inner||inner.images?.length!==1||inner.pipeline?.length||inner.effects?.length||p.kind!=='paint'||
    p.treatment!=='applyPalette'||typeof p.alpha!=='number'||!(p.alpha>0&&p.alpha<.24)||p.mask||p.pipeline?.length)return g
 const i=t.forms.indexOf('glaze'),j=t.edges.indexOf('deform/twist>field>glaze')
 if(i<1||j<0||!t.edges.includes('applyPalette>a>deform/twist'))return g
 const values=field(renderPrograms(g).images[0].field,{...context(192),nativeResolution:true}).slice().sort()
 const q=p=>values[Math.floor((values.length-1)*p)]
 const lower=q(.02),upper=q(.98),span=upper-lower
 if(!(span>1e-4&&span<.065&&span/p.alpha>.14&&upper<.152))return g
 const out=structuredClone(g),layer=out.images[0],record=out.lineage
 const pad=.14*span
 layer.field={op:'linearRemap',a:layer.field,inputMin:lower-pad,inputMax:upper+pad,outputMin:.06,outputMax:.94}
 record.readerLight={lower,upper,alpha:p.alpha}
 record.forms.splice(i,0,'linearRemap')
 record.edges.splice(j,1,'deform/twist>a>linearRemap','linearRemap>field>glaze')
 auditGallery(out)
 validateProgram(out);validateProgram(renderPrograms(out));assertDistinctBlends(out)
 return out
}
