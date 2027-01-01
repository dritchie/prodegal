// One source, one optional envelope, one serial displacement, one finish.
export const initial={layouts:['delta','orbit','rift','tide'],finishes:['plain','ink','ridge','plain'],radius:.22,drift:.48,cycles:3.2,scale:1}
export function arrange(layer,warp,map,seed,r,plan){
 const pick=items=>items[Math.floor(r()*items.length)]
 const layout=pick(plan.layouts),finish=pick(plan.finishes)
 const angle=r()*Math.PI*2,x=.5+.21*Math.cos(angle),y=.5+.21*Math.sin(angle)
 const envelope={op:'shapes',profile:'soft',shape:'spots',x,y,angle,radius:plan.radius*(.68+.64*r()),softness:.012+r()*.065}
 let source=warp.a.op==='multiply'?warp.a.a:warp.a
 if(source.op==='ridge'&&r()<.6)source=source.a
 if(source.frequency)source.frequency*=plan.scale
 if(source.planeFrequency)source.planeFrequency*=plan.scale
 warp.amount=plan.drift*(.6+.8*r())
 const lens=mode=>({mode,variant:'plane',strength:.55,direction:mode==='joukowski'?'forward':angle,angle:angle*.4,cx:x-.5,cy:y-.5,zoom:.84+.38*r(),radius:.11+.15*r(),boundary:'mirror'})
 let symmetry=null
 switch(layout){
  case 'rosette':
   symmetry={mode:'dihedral',count:5+Math.floor(6*r()),angle:0,variation:'none'}
   envelope.shape='circle';envelope.x=.76;envelope.y=.5;envelope.radius*=.76
   warp.amount*=.48
   break
  case 'lattice':
   symmetry={mode:'wallpaper',group:pick(['p4g','p3m1','p6m']),frequency:1.6+r()*2.5,angle,zoom:1,boundary:'mirror'}
   warp.amount*=.32
   break
  case 'grain':
   source={op:'fbm',seed,basis:'perlin',frequency:10+26*r(),octaves:5,persistence:.55,lacunarity:2.03}
   break
  case 'delta': envelope.x=.14+r()*.22;envelope.y=r()<.5?.22:.78;break
  case 'orbit':symmetry=lens('kelvin');break
  case 'rift':envelope.shape='band';envelope.invert=true;envelope.radius*=.6;break
  case 'tide':envelope.shape='band';symmetry=lens('mobius');break
  case 'eclipse':envelope.shape='circle';envelope.invert=true;symmetry=lens('joukowski');break
  case 'fan':envelope.shape='band';symmetry=lens('joukowski');break
  case 'pool':envelope.shape='circle';envelope.radius*=1.45;break
  case 'allover':symmetry=lens('mobius');break
  default:throw Error(layout)
 }
 warp.a=['orbit','allover','lattice','grain'].includes(layout)?source:{op:'multiply',a:source,b:envelope}
 layer.field=finish==='ridge'?{op:'ridge',a:warp}:finish==='cut'?{op:'threshold',a:warp,amount:.32,sharpness:14}:warp
 layer.treatment=finish==='ink'?'ink':'applyPalette'
 if(finish==='relief'){
  layer.treatment='relief'
  Object.assign(layer,{slopeStrength:4+r()*4,ambient:.54,diffuse:.52,specular:.16,shininess:16})
 }
 if(finish==='ink')Object.assign(layer,{lineFrequency:plan.cycles*(.8+.4*r()),hatchSlope:0,lineWidth:.32,lineSharpness:5,baseCoverage:.98})
 return {symmetry,layout,finish}
}

// Reserve one quarter for underrepresented structures. Spread both across
// matched and fresh seeds without making them depend on palette or field type.
export function structureStudy(layer,warp,seed,r,plan,revision){
 const slot=(seed%16)
 if(slot>=4)return undefined
 const angle=2*Math.PI*r()
 const branch=slot<2
 if(branch){
  warp.a={op:'branches',seed,startX:.5+.3*Math.cos(angle),startY:.5+.3*Math.sin(angle),
   attractorCount:220+Math.floor(400*r()),attractionRadius:.38,removalDistance:.024,
   baseWidth:.0016,thicknessScale:.0013,upwardBias:.03,maxPoints:1050,
   stepLength:.016,iterations:155,attractorDensity:.72,flowInfluence:0}
  if(revision>=1193){
   Object.assign(warp.a,{baseWidth:.00048,thicknessScale:.00064,attractorCount:820,
    stepLength:.011,removalDistance:.015,iterations:210,maxPoints:1900})
   // Avoid the high-contrast outline of the default five-stop ramps.
   const legacyChoice=r()
   if(revision<1212)layer.colors=legacyChoice<.5?['#111724','#37415b','#6d7e91','#99bdc6','#e4ebde']:['#26141b','#603339','#af6648','#ebab6d','#ffe9b9']
  }
  warp.amount=.06*plan.drift
  layer.treatment='applyPalette'
 }else{
  warp.a={op:'cells',seed,siteCount:10+Math.floor(36*r()),distanceMode:'boundaries'}
  warp.amount=plan.drift*(.02+.09*r())
  Object.assign(layer,{treatment:'relief',light:angle,slopeStrength:7,ambient:.56,diffuse:.6,specular:.22,shininess:10})
 }
 layer.field=warp
 // Sample inside the relief stencil to exclude opposite-edge neighbors.
 if(revision>=1193&&!branch)return {mode:'mobius',variant:'plane',strength:0,zoom:1.025,angle:0,boundary:'mirror'}
 return slot===1?{mode:'dihedral',count:3+Math.floor(r()*4),angle:0,variation:'none'}:null
}

// Give the silhouette one continuous deformation, including its interruptions.
export function brokenForms(layer,warp,seed,r,plan){
 const angle=r()*Math.PI*2,reach=.06+.13*r()
 const x=.5+reach*Math.cos(angle),y=.5+reach*Math.sin(angle)
 const region={op:'shapes',profile:'soft',shape:'circle',x,y,radius:.17+r()*.15,softness:.027+r()*.048}
 const slot=seed%16
 if(slot===0||slot===1){
  const tree=warp.a
  Object.assign(tree,{startX:x+.13*Math.cos(angle+1),startY:y+.13*Math.sin(angle+1),
    baseWidth:.00034,thicknessScale:.00054,attractorCount:1100})
  region.softness=.014+.024*r()
  if(slot===1)Object.assign(region,{shape:'band',angle,radius:.08+.085*r()})
  warp.a={op:'multiply',a:tree,b:region}
  warp.amount=.11*plan.drift
  layer.treatment='applyPalette'
 }else{
  // One crown gated by uncorrelated turbulence, distinct from its warp driver.
  const crown={op:'ridge',a:region}
  const breaks={op:'fbm',basis:'perlin',seed:seed+97,frequency:2+r()*5,octaves:4,lacunarity:2.07,persistence:.49}
  warp.a={op:'multiply',a:crown,b:{op:'threshold',a:breaks,amount:.43+.09*r(),sharpness:19}}
  warp.amount=plan.drift*(.26+.35*r())
  warp.displacementScale=.19
  layer.treatment=slot===3?'applyPalette':'ink'
  if(slot===7)Object.assign(layer,{lineFrequency:3+r()*3,hatchSlope:0,lineWidth:.3,lineSharpness:6,baseCoverage:1})
 }
 layer.field=warp
 return null
}

// Three serial paths overrepresented in the keeper atlas. Each draw gets
// one material, and each pattern reads a single source of mark coverage.
export function keeperStudy(layer,seed,r,plan,revision){
 const slot=seed%8, variant=seed%16>=8
 const angle=r()*2*Math.PI
 const field={op:'gabor',seed,cellFrequency:3+8*r(),carrierFrequency:2+5*r(),
  orientation:angle,guideInfluence:1.3,envelopeFalloff:2.7+2*r()}
 if(revision>=1216){
  // Modulate orientation using a smooth scalar, avoiding the angle wrap of
  // a velocity vector. The carrier sets the spacing within each cell.
  Object.assign(field,{cellFrequency:6+r()*6,carrierFrequency:15+r()*13,
   driver:{op:'shapes',shape:'band',profile:'soft',angle:angle+.6,x:.24+.5*r(),y:.28+.4*r(),
    radius:.11+.15*r(),softness:.06+.07*r()},guideInfluence:variant?1.8:.56})
 }
 if(slot===4){
  const source=variant?field:layer.field
  layer.field={op:'fold',a:source,sectors:3+Math.floor(7*r())}
 }else if(slot===5){
  const driver={op:'fbm',seed:seed+163,basis:'perlin',frequency:1+2*r(),octaves:3,persistence:.36,lacunarity:2}
  const guide={op:'shapes',profile:'soft',shape:variant?'band':'spots',
   x:.24+.4*r(),y:.24+.4*r(),angle,radius:.13+plan.radius*.44,softness:.06}
  const source={op:'traceFlow',seed,field:guide,flow:{op:'curl',field:driver,amount:.55},
   strokeCount:variant?340:1150,steps:65+Math.floor(65*r()),strokeOpacity:.52,
   strokeRadius:variant?1.85:.82,speedScale:.7+.55*r()}
  layer.field={op:'patternChannel',source,channel:'coverage'}
  if(revision>=1216&&variant){
   // One band controls the stream direction. One distinct circular opening
   // bounds its coverage, with no duplicate field or parallel transform.
   source.field={op:'constant',value:.85}
   source.flow.field=guide
   layer.field={op:'multiply',a:layer.field,b:{op:'shapes',shape:'circle',profile:'soft',
    x:guide.x,y:guide.y,radius:.16+.12*r(),softness:.025,invert:true}}
  }
 }else if(slot===6){
  if(variant&&revision<1216)field.flow={op:'fluid',seed:seed+203,vortexCount:7,iterations:18,viscosity:.08,timeStep:.54}
  layer.field=field
 }else throw Error('Unexpected keeper study slot')
 Object.assign(layer,{treatment:'relief',light:angle,ambient:.60,diffuse:.46,
  slopeStrength:slot===5?2.5:4+r()*4,specular:.14,shininess:12})
 // Keep folded sampling within the source's inscribed disk.
 const zoom=revision>=1216&&slot===4?1.46:1.025
 return {mode:'mobius',variant:'plane',strength:0,zoom,angle:0,boundary:'mirror'}
}

// Trace the gaps between neighboring cells. Fold the network before
// enclosing it, so the crop cannot remove the motif before repetition.
export function filigree(layer,seed,r,plan){
 const slot=seed%16,angle=r()*2*Math.PI
 const cells={op:'cells',seed,siteCount:38+Math.floor(r()*95),distanceMode:'boundaries'}
 const wire={op:'invert',a:{op:'threshold',a:cells,amount:.042+.055*r(),sharpness:42}}
 let field=wire
 if(slot===4)field={op:'fold',a:wire,sectors:4+Math.floor(6*r())}
 if(slot!==2){
  const off=slot===4?0:.09+.1*r()
  const boundary={op:'shapes',shape:'circle',profile:'soft',x:.5+off*Math.cos(angle),y:.5+off*Math.sin(angle),
   radius:.2+.12*r(),softness:.012+.02*r()}
  field={op:'multiply',a:field,b:slot===4?{op:'ridge',a:boundary}:boundary}
 }
 layer.field={op:'warp',a:field,b:{op:'fbm',basis:'perlin',seed:seed+131,frequency:1.3+2*r(),octaves:3,lacunarity:2,persistence:.39},
  amount:plan.drift*(slot===4?.09:.28),displacementScale:.18,offsetX:.14,offsetY:-.08,boundary:'mirror'}
 layer.treatment=slot===2?'relief':'applyPalette'
 if(slot===2)Object.assign(layer,{light:angle,slopeStrength:2.8,ambient:.66,diffuse:.42,specular:.12})
 return {mode:'mobius',variant:'plane',strength:0,zoom:slot===2?1.03:1.08,angle:0,boundary:'mirror'}
}

// Broad folds and colored turbulence share a single low-frequency bend.
// Each has one source. No displaced/unmodified pair survives the mapping.
export function drapery(layer,seed,r,plan){
 const slot=seed%16,angle=r()*2*Math.PI
 const wave={op:'waves',seed,frequency:1.7+1.6*r(),planeFrequency:3+5*r(),
  planeAmplitude:.49,radialAmplitude:0,radialFrequency:0,modulation:.25+.68*r()}
 const fine={op:'ridged',seed:seed+43,frequency:4+9*r(),basis:'perlin',octaves:6,
  lacunarity:2.12,persistence:.6}
 const broad=slot!==7
 const source=broad?wave:fine
 layer.field={op:'deform',a:source,boundary:'mirror',warps:[{
  type:'bend',seed:seed+37,amount:.16+plan.drift*.28,frequency:.46,angle,
  phase:r()*6.28,cx:.16*(r()-.5),cy:.16*(r()-.5)}]}
 if(!broad){
  layer.field={op:'warp',a:layer.field,b:wave,amount:.52,displacementScale:.22,
   offsetX:.12,offsetY:-.18,boundary:'mirror'}
  layer.treatment='applyPalette'
 }else{
  Object.assign(layer,{treatment:'relief',light:angle,lightElevation:.45,slopeStrength:14,
   ambient:.55,diffuse:.45,specular:.4,shininess:slot===4?10:22})
  if(slot===13)wave.planeFrequency*=1.9
 }
 return {mode:'mobius',variant:'plane',strength:.12+.24*r(),direction:angle,zoom:1.45,angle:0,boundary:'mirror'}
}

// Broad currents of fine pigment. The local compression of one noise
// field varies along a single low-frequency displacement.
export function pigment(layer,seed,r,plan,revision){
 const frequency=28+55*r()
 const grains={op:'fbm',seed,basis:'perlin',frequency,octaves:4,persistence:.58,lacunarity:1.95}
 const wave={op:'waves',seed:seed+431,frequency:2.1+1.8*r(),planeFrequency:2+3*r(),
  planeAmplitude:.42,radialAmplitude:.08,radialFrequency:3.2,modulation:.8}
 if(revision>=1279){
  // Carry a single continuous envelope and its granular interior together.
  // A quiet ground survives outside the narrow band or offset cloud.
  const angle=2*Math.PI*r()
  const envelope={op:'shapes',profile:'soft',shape:seed%32===13?'band':'circle',
   angle,x:.5+.23*Math.cos(angle),y:.5+.23*Math.sin(angle),
   radius:.105+r()*.17,softness:.04+.065*r()}
  const pigment={op:'linearRemap',a:grains,outputMin:.13,outputMax:1}
  layer.field={op:'warp',a:{op:'multiply',a:pigment,b:envelope},b:wave,
   amount:.28+plan.drift*.46,displacementScale:.24,offsetX:.12,offsetY:-.1,boundary:'mirror'}
  layer.treatment='applyPalette'
  return null
 }
 layer.field={op:'threshold',amount:.46+.08*r(),sharpness:8+6*r(),
  a:{op:'warp',a:grains,b:wave,amount:.16+plan.drift*.3,displacementScale:.21,
   offsetX:.08,offsetY:-.14,boundary:'mirror'}}
 layer.treatment='applyPalette'
 return null
}

// A displaced center makes neighboring arcs run at different angles.
// The single bend changes spacing before normals are computed.
export function polishedArc(layer,seed,r,plan){
 const angle=r()*2*Math.PI, distance=.35+.58*r()
 const rings={op:'shapes',profile:'bands',shape:'circle',x:.5+distance*Math.cos(angle),
  y:.5+distance*Math.sin(angle),frequency:3.4+3.8*r(),phase:r()*Math.PI*2}
 layer.field={op:'deform',a:rings,boundary:'mirror',warps:[{type:'bend',seed,
  angle:angle+.7,amount:.12+.18*plan.drift,frequency:.5,phase:r()*6.28,cx:0,cy:0}]}
 Object.assign(layer,{treatment:'relief',light:(angle/(2*Math.PI)+.38)%1,
  lightElevation:.55,slopeStrength:6+5*r(),ambient:.47,diffuse:.54,specular:.46,shininess:6+23*r()})
 return {mode:'mobius',variant:'plane',strength:.1+.22*r(),direction:angle,zoom:1.49,angle:0,boundary:'mirror'}
}

// Keep half the specialized slots. Rotate which matched seeds are released
// in four-batch blocks so that adjacent plans still share controls.
export function allocation(seed,revision){
 if(revision<1294)return 'legacy'
 const slot=seed%16
 if(![0,1,2,3,5,7,12,13].includes(slot))return 'legacy'
 if((Math.floor(seed/16)+slot+Math.floor((revision-1294)/4))%2)return 'legacy'
 return [3,12].includes(slot)?'arc':'open'
}

// Continuous noise gives unequal interlocking areas. Quantize only after
// the whole field bends, keeping the boundary shared by adjacent pigments.
export function marquetry(layer,seed,r,plan){
 const broad=seed%16===3
 const field={op:'fbm',seed,basis:'perlin',frequency:broad?1.9+2*r():4+5*r(),
  octaves:broad?4:6,lacunarity:2.1,persistence:broad?.37:.52}
 const driver={op:'waves',seed:seed+71,frequency:1.7+r()*2.1,planeFrequency:2+2*r(),
  planeAmplitude:.39,radialAmplitude:.11,radialFrequency:2.7,modulation:.52}
 const warped={op:'warp',a:field,b:driver,amount:.23+.34*plan.drift,
  displacementScale:.22,offsetX:.18,offsetY:-.13,boundary:'mirror'}
 layer.field={op:'terrace',a:warped,levels:broad?5:8}
 layer.treatment='applyPalette'
 return null
}

// A single soft band sets the local contour spacing. Remap both tails
// between contour levels so the flat areas don't fill with solid ink.
export function pleats(layer,seed,r,plan){
 const angle=r()*Math.PI*2,wide=seed%16===3
 const band={op:'shapes',profile:'soft',shape:'band',angle,x:.31+.38*r(),y:.31+.38*r(),
  radius:wide?.19:.105,softness:wide?.09:.052}
 const guide={op:'waves',seed:seed+233,frequency:1.7+1.6*r(),planeFrequency:2.3+2*r(),
  radialFrequency:3,planeAmplitude:.33,radialAmplitude:.16,modulation:.49}
 const bent={op:'warp',a:band,b:guide,amount:.29+.48*plan.drift,
  displacementScale:.25,offsetX:.13,offsetY:-.18,boundary:'mirror'}
 const cycles=5+Math.round(plan.cycles*(wide?2:1))
 layer.field={op:'linearRemap',a:bent,outputMin:.5/cycles,outputMax:1-.5/cycles}
 Object.assign(layer,{treatment:'contours',lineFrequency:cycles,lineWidth:.36+r()*.38,lineSharpness:6})
 return {mode:'mobius',variant:'plane',direction:angle+1.2,strength:.16+.25*r(),zoom:1.46,angle:0,boundary:'mirror'}
}
