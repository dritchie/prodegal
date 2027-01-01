import {publishProgress} from './atelier-progress.mjs'
import {cross,crossSlots} from './atelier-cross.mjs'
import {renderHybrid} from '../../dist/hybrid-renderer.js'
import {arrange,initial,structureStudy,brokenForms,keeperStudy,filigree,drapery,pigment,polishedArc,allocation,marquetry,pleats} from './studio.mjs'
import {samplePalette} from '../../dist/continuous-palette.js'
import {rng,renderPixels,palettes} from '../../dist/engine.js'
import {renderPixels as old} from '../../dist/generator-search/source/engine/engine.js'
import {png} from '../guided-review/png.mjs'
import fs from 'node:fs'
const base='../../dist/generator-search/iterations/1174/'
const read=p=>JSON.parse(fs.readFileSync(p))
const rows=read(base+'manifest.json').rows
export function compose(seed,revision,plan=initial){
 const r=rng(seed), pick=a=>a[Math.floor(r()*a.length)]
 const route=allocation(seed,revision)
 const kind=seed%4, f=1+r()*5, radial=kind===0?.88:kind===1?.15:r()
 const noise=(frequency,offset)=>({op:'fbm',seed:seed+offset,basis:'perlin',frequency,octaves:4,persistence:.45,lacunarity:2.03})
 let a=kind===2?{op:'cells',seed,siteCount:5+Math.floor(25*r()),distanceMode:'nearest'}:
 kind===3?noise(f,0):{op:'waves',seed,frequency:f,planeFrequency:f,radialFrequency:f*1.4,modulation:r(),planeAmplitude:.5*(1-radial),radialAmplitude:.5*radial}
 if(r()<.55)a={op:'ridge',a}
 a={op:'warp',a,b:noise(1+r()*3,31),amount:.2+r()*.65,displacementScale:.29,offsetX:.11,offsetY:-.08,boundary:'mirror'}
 let symmetry={mode:pick(['mobius','joukowski','kelvin','logPolar']),variant:'plane',angle:r()*6.28,cx:(r()-.5)*.76,cy:(r()-.5)*.76,zoom:.7+r()*.7,radius:.17+r()*.19,strength:.5+r()*.35,direction:r()*6,ratio:2+r()*2,sectors:1+Math.floor(r()*4),spiral:r()*.45,boundary:'mirror'}
 if(symmetry.mode==='joukowski')symmetry.direction='forward'
 // Preserve the historical random stream for structural replay.
 const paletteDraw=r()
 const layer={field:a,palette:revision<1212?Math.floor(paletteDraw*palettes.length):0,treatment:pick(['applyPalette','relief','relief','ink']),opacity:1,blend:'normal',light:r()*6,slopeStrength:1.6,ambient:.67,diffuse:.5,specular:.15,shininess:12}
 if(revision>=1176){
  layer.treatment='applyPalette'
  if(symmetry.mode!=='kelvin'){
   // Confine the field to one soft region, then bend its silhouette with the field.
   const shape=pick(['band','spots','circle'])
   const region={op:'shapes',shape,profile:'soft',x:.18+r()*.64,y:.18+r()*.64,
    angle:r()*Math.PI,radius:.1+r()*.19,softness:.016+r()*.075,invert:r()<.23}
   a.a={op:'multiply',a:a.a,b:region}
   if(symmetry.mode==='logPolar')symmetry=null
   else symmetry.radius*=.66
  }
 }
 if(revision>=1177){
  if(a.a.op==='multiply'){
   const m=a.a.b
   m.x=.23+.27*r()
   m.y=.22+.56*r()
   m.radius=.16+.16*r()
   m.softness=.025+.04*r()
   if(kind!==1)m.shape='spots'
   if(symmetry){symmetry.cx*=.36;symmetry.cy*=.36}
  }
  if(kind!==3){
   layer.treatment='ink'
   Object.assign(layer,{baseCoverage:.96,lineWidth:.48,lineSharpness:4,hatchSlope:.23,frequency:6})
  }
 }
 if(revision>=1178){
  if(layer.treatment==='ink'){
   delete layer.frequency
   Object.assign(layer,{lineFrequency:2+r()*3,lineWidth:.24+r()*.21,lineSharpness:6,hatchSlope:0})
   if(kind===1 || r()<.3){
    layer.treatment='applyPalette'
    layer.field={op:'ridge',a}
   }
  }
 }
 if(revision>=1179){
  const result=arrange(layer,a,symmetry,seed,r,plan)
  symmetry=result.symmetry
  if(route==='arc')symmetry=(revision>=1308?marquetry:polishedArc)(layer,seed,r,plan)
  if(route==='legacy'){
  if(revision>=1192&&seed%16<4)symmetry=structureStudy(layer,a,seed,r,plan,revision)
  if(revision>=1207&&[0,1,3,7].includes(seed%16))symmetry=brokenForms(layer,a,seed,r,plan)
  if(revision>=1214&&!(revision>=1265&&[4,13].includes(seed%16))&&[4,5,6].includes(seed%8)&&!(revision>=1223&&seed%8===6))symmetry=keeperStudy(layer,seed,r,plan,revision)
  if(revision>=1237&&(revision<1265?[1,2,4]:[1,2]).includes(seed%16))symmetry=filigree(layer,seed,r,plan)
  if(revision>=1251&&(revision<1265?[4,7,13]:[7]).includes(seed%16))symmetry=drapery(layer,seed,r,plan)
  if(revision>=1265&&seed%16===13)symmetry=pigment(layer,seed,r,plan,revision)
  }
 }
 const pleated=revision>=1323&&[3,13].includes((seed-702000)%32)
 if(pleated)symmetry=pleats(layer,seed,r,plan)
 const g={version:2,fieldFormat:'literal-v1',seed,layers:[layer],symmetry,effects:[]}
 if(revision>=1212){
  // Color is independent of structural choices. Assign after every specialization.
  const {palette}=samplePalette((seed^0x53a9c271)>>>0)
  g.colorPalette=palette
  if(pleated||layer.treatment==='ink'||(route==='legacy'&&seed%16<2)){
   const ink=[...palette.inkColors]
   if(palette.groundLch[0]>=.55)ink.reverse()
   layer.colors=[palette.ground,...ink.slice(1)]
  }else layer.colors=[...palette.colors]
  if(!pleated&&revision>=1308&&route==='arc'){
   // Preserve both endpoints and place the accent on its own side of midtone.
   layer.colors[palette.accentLch[0]>.5?3:1]=palette.accent
  }
  if(revision>=1265&&revision<1279&&seed%16===13){
   // Keep the full prior, including neutral draws. Put its independent
   // accent in the midrange where the pigment field has most support.
   layer.colors[2]=palette.accent
  }
 }
 if(revision>=1220&&(revision>=1223?[11,15]:crossSlots).includes(seed%16))return cross(g,compose,plan,r,revision)
 return g
}
const [v,start]=process.argv.slice(2),dir='../../dist/atelier/runs/'+v+'/'
function saveControl(i,tag,graph,pixels){
 const dest=dir+'controls/'
 fs.mkdirSync(dest,{recursive:true})
 const q=dest+String(i).padStart(2,'0')+'-'+tag
 fs.writeFileSync(q+'.json',JSON.stringify(graph))
 fs.writeFileSync(q+'.tmp',png(900,900,pixels))
 fs.renameSync(q+'.tmp',q+'.png')
}
if(v){ fs.mkdirSync(dir,{recursive:true})
publishProgress(v)
const galleryPage=/^best-(\d+)-(\d+)$/.exec(v)
const revision=v==='boughStudy'?1398:galleryPage?Number(galleryPage[1]):+v
const refs=v==='gallery'?(await import('../../dist/gallery-generator.js')):null
const facetMode={facetPlain:'plain',facetBody:'body',facetLight:'light'}[v]
const facets=facetMode?(await import('./facet-study.mjs')).facetStudy():null
const contextTest=v==='contextBroad'||v==='contextFine'
const placementTest=v==='placeAligned'||v==='placeTurned'
const tilingTest=v==='tileAlong'||v==='tileAcross'
const chains=tilingTest?(await import('./tiling.mjs')).tilingPairs():placementTest?(await import('./placement.mjs')).placements():contextTest?(await import('./contexts.mjs')).contextPairs():null
const tintTest=v==='tintStudy'?(await import('./tint-study.mjs')):null
const tides=v==='tideAge'||v==='tideDensity'?(await import('./tides.mjs')).tideBatch(v==='tideAge'?'age':'density'):null
const spacing=v==='lineTrial'?await import('./contour-fit.mjs'):null
const isoTrial=v==='isoTrial'?await import('./iso-level.mjs'):null
const selected=isoTrial?isoTrial.levelStudy().map(x=>x.g):spacing?spacing.contourStudy().map(x=>x.g):tintTest?tintTest.candidates().map(x=>x.g):v==='boughStudy'?(await import('./boughs.mjs')).boughs():galleryPage?(await import('./best-generator.mjs')).bestBatch(revision,Number(galleryPage[2])):null
const driftStudy=v==='currentStill'||v==='currentMoving'||v==='currentFine'?(await import('./current-paths.mjs')).currentBatch(v!=='currentStill'):null
const orbits=['orbitJoin','orbitTurn'].includes(v)?(await import('./contour-orbit.mjs')).orbitBatch(v==='orbitTurn'):null
const orbitDetail=['orbitLow','orbitHigh'].includes(v)?(await import('./orbit-detail.mjs')).detailBatch(v==='orbitHigh'):null
const orbitWeight=['orbitThin','orbitSoft'].includes(v)?(await import('./orbit-weight.mjs')).weightBatch(v==='orbitSoft'):null
const orbitGround=v==='orbitGround'?(await import('./orbit-ground.mjs')).groundBatch():null
const fibers=['fibersLocal','fibersAcross'].includes(v)?(await import('./fibers.mjs')).fiberBatch(v==='fibersLocal'):null
const distance=v==='distanceTrial'?await import('./reachable-distance.mjs'):null
const finished=v==='fibersFrame'?(await import('./fiber-frame.mjs')).framedBatch():null
const material=v==='paintSpan'?await import('./material-span.mjs'):null
const axial=v==='fibersAxial'?(await import('./fiber-cut.mjs')).axialBatch():null
const pockets=['pocketBodies','pocketShells'].includes(v)?(await import('./pockets.mjs')).pocketBatch(v==='pocketShells'):null
const reactionTime=v==='reactionTime'?await import('./reaction-time.mjs'):null
const crossings=['crossSoft','crossCut'].includes(v)?(await import('./crossings.mjs')).crossingBatch(v==='crossCut'):null
const basins=['basinBody','basinLines'].includes(v)?(await import('./basins.mjs')).basinBatch(v==='basinLines'):null
const swept=v==='basinSweep'?(await import('./basin-sweep.mjs')).sweepBatch():null
const inlets=['inletOther','inletFit'].includes(v)?(await import('./inlets.mjs')).inletBatch(v==='inletFit'):null
const wakes=v==='inletWake'?(await import('./inlet-wake.mjs')).wakeBatch():null
const veins=['veinLines','veinBloom'].includes(v)?(await import('./veins.mjs')).veinBatch(v==='veinBloom'):null
const coloredWakes=v==='wakeColors'?(await import('./wake-color.mjs')).coloredWakes():null
const plumes=v==='veinPlume'?(await import('./plumes.mjs')).plumeBatch():null
const finishPairs=['finishCarve','finishLight'].includes(v)?(await import('./keeper-finish.mjs')).studies().map(t=>v==='finishCarve'?t.carve:t.light):null
const windows=['paneAll','panePart'].includes(v)?(await import('./panes.mjs')).panesBatch(v==='panePart'):null
const peaks=['strataFlat','strataLit'].includes(v)?(await import('./strata.mjs')).strataBatch(v==='strataLit'):null
const triples=['nestForm','nestInk'].includes(v)?(await import('./nested.mjs')).nestedBatch(v==='nestInk'):null
const filaments=['threadsAll','threadsField'].includes(v)?(await import('./threads.mjs')).threadBatch(v==='threadsAll'):null
const halos=['haloFollow','haloCross'].includes(v)?(await import('./halo.mjs')).haloBatch(v==='haloCross'):null
const framedThreads=v==='threadsFinite'?(await import('./thread-frame.mjs')).frameBatch():null
const prisms=['prismRib','prismPane'].includes(v)?(await import('./prisms.mjs')).prismBatch(v==='prismPane'):null
const offsets=v==='prismAligned'?(await import('./prism-offset.mjs')).prismOffset():null
const ores=['orePlane','oreGrain'].includes(v)?(await import('./ore.mjs')).oreBatch(v==='oreGrain'):null
const shoals=['shoalCarry','shoalCut'].includes(v)?(await import('./shoals.mjs')).shoalBatch(v==='shoalCut'):null
const profiles=v==='shoalProfile'?(await import('./shoals.mjs')).shoalBatch(false,true):null
const lacework=['laceStill','laceFlow'].includes(v)?(await import('./lace.mjs')).laceBatch(v==='laceFlow'):null
const dyeTest=v==='dyeFit'?(await import('./dye.mjs')).dyeStudy(+start):null
const eclipses=['eclipseRay','eclipseArc'].includes(v)?(await import('./eclipse.mjs')).eclipseBatch(v==='eclipseArc'):null
const cinders=['cinderLine','cinderTone'].includes(v)?(await import('./cinders.mjs')).cinderBatch(v==='cinderTone'):null
const opened=v==='eclipseOpen'?(await import('./eclipse.mjs')).eclipseBatch(true,true):null
const walls=v==='wallGuard'?(await import('./wallpaper-fit.mjs')).wallBatch(+start):null
const feathers=['featherLate','featherEarly'].includes(v)?(await import('./plumage.mjs')).featherSet(v==='featherEarly'):null
const shifted=v==='hueAloneFit'?(await import('./hue-shift.mjs')).shadeStudy(+start):null
const fronds=['frondFree','frondLean'].includes(v)?(await import('./frond.mjs')).frondSet(v==='frondLean'):null
const contained=v==='featherInside'?(await import('./plumage.mjs')).featherSet(false,true):null
const estuary=v==='estuary'?(await import('./frond.mjs')).frondSet(true,true):null
const foldedMask=['turnClamp','turnMirror'].includes(v)?(await import('./plumage.mjs')).mirrorSet(v==='turnMirror'):null
const stoneBody=['shaleCore','shaleCut'].includes(v)?(await import('./shale.mjs')).shaleSet(v==='shaleCut'):null
const directMask=v==='turnDirect'?(await import('./plumage.mjs')).mirrorSet('direct'):null
const echoPlane=v==='shaleBed'?(await import('./shale.mjs')).shaleSet(true,true):null
const easedStone=v==='shaleSlope'?(await import('./shale.mjs')).shaleSet(true,true,true):null
const aaEmbers=['emberDust','emberLight'].includes(v)?(await import('./embers.mjs')).emberSet(v==='emberLight',start):null
const aaTension=['tenseWind','tenseTurn'].includes(v)?(await import('./tension.mjs')).tensionSet(v==='tenseTurn'):null
const aaSpan=v==='tenseSpan'?(await import('./tension.mjs')).tensionSet(true,true):null
const aaPaper=v==='tensePaper'?(await import('./tension.mjs')).tensionSet(true,false,true):null
const aaSeal=['sealGrid','sealLens'].includes(v)?(await import('./seals.mjs')).sealSet(v==='sealLens'):null
const aaEnamel=v==='sealDye'?(await import('./seals.mjs')).sealSet(true,true):null
const abNacre=['nacreLoose','nacreSet'].includes(v)?(await import('./nacre.mjs')).nacreSet(v==='nacreSet'?'fitted':'loose'):null
const abTug=['tugPull','tugCross'].includes(v)?(await import('./tug.mjs')).tugSet(v==='tugCross'):null
const abCut=v==='nacreCut'?(await import('./nacre.mjs')).nacreSet('cut'):null
const abInk=v==='tugInk'?(await import('./tug.mjs')).tugSet(true,true):null
const abSpine=['spinePull','spineTurn'].includes(v)?(await import('./tug.mjs')).tugSet(v==='spineTurn',false,true):null
const abSpineInk=v==='spineInk'?(await import('./tug.mjs')).tugSet(true,true,true):null
const abSlate=['slateDeep','slateThin'].includes(v)?(await import('./slate.mjs')).slateSet(v==='slateThin'):null
const lampStudy={lampMiddle:'middle',lampSide:'offset'}[v]
const abLamp=lampStudy?(await import('./lantern.mjs')).lanternSet(lampStudy):null
const gardenStudy={gardenCopy:'copy',gardenLocal:'local'}[v]
const abGarden=gardenStudy?(await import('./garden.mjs')).gardenSet(gardenStudy):null
const lensStudy={lensCopy:'copy',lensLocal:'local'}[v]
const abLens=lensStudy?(await import('./garden.mjs')).lensSet(lensStudy):null
const continentStudy={isleFlat:'raw',isleDepth:'depth'}[v]
const shelfStudy={shelfFloor:'floor',shelfCarve:'carve'}[v]
const abContinent=continentStudy?(await import('./continent.mjs')).continentSet(continentStudy):shelfStudy?(await import('./continent.mjs')).shelfSet(shelfStudy):null
const horizonStudy={horizonWhole:'whole',horizonSurface:'surface'}[v]
const abHorizon=horizonStudy?(await import('./horizon.mjs')).horizonSet(horizonStudy):null
const abTidal=['tidalFree','tidalCoast','tidalScatter'].includes(v)?(await import('./tidal-lines.mjs')).tidalSet(v==='tidalCoast',v==='tidalScatter'):null
const abGear=['gearWhole','gearLight'].includes(v)?(await import('./gear.mjs')).gearSet(v==='gearLight'?'light':'whole'):null
const abWhorl=['whorlSteady','whorlLocal'].includes(v)?(await import('./whorl.mjs')).whorlSet(v==='whorlLocal'):null
const abShort=v==='whorlShort'?(await import('./whorl.mjs')).whorlSet(true).map((await import('./whorl-spacing.mjs')).shorterRest):null
const abWinds=['windGrain','windWave'].includes(v)?(await import('./wind-study.mjs')).winds().map(row=>row[Number(v==='windWave')]):null
const abWood=['woodAcross','woodAlong'].includes(v)?(await import('./cambium.mjs')).cambiumSet(v==='woodAlong'):null
const abTrellis=['wickerOpen','wickerBand'].includes(v)?(await import('./trellis.mjs')).trellisSet(v==='wickerBand'):null
const abThreadLight=['seamDark','seamPale'].includes(v)?(await import('./seam-light.mjs')).seamSet(v==='seamPale'):null
const abSpool=['spoolAfter','spoolBefore'].includes(v)?(await import('./spool.mjs')).spoolSet(v==='spoolBefore'):null
const abOpal=['opalHigh','opalLow'].includes(v)?(await import('./opal.mjs')).opalSet(v==='opalLow'):null
const abCabinetPane=["cabinetPane","cabinetGlass"].includes(v)?(await import('./cabinet.mjs')).cabinet(v==='cabinetGlass'):null
const abShoreAcross=["shoreAcross","shoreAlong"].includes(v)?(await import('./foreshore.mjs')).shoreSet(v==='shoreAlong'):null
const abFoilAcross=["foilAcross","foilAlong"].includes(v)?(await import('./leading.mjs')).leadSet(v==='foilAlong'):null
const abCoastStill=['burdockScreen','burdockCut'].includes(v)?(await import('./burdock.mjs')).burdockSet(v==='burdockCut'):
 ['mallowFixed','mallowMoving'].includes(v)?(await import('./mallow.mjs')).mallowSet(v==='mallowMoving'):
 ['sorrelLayers','sorrelRegions'].includes(v)?(await import('./sorrel.mjs')).sorrelSet(v==='sorrelRegions'):
 ['swaleFlat','swaleTint'].includes(v)?(await import('./swale.mjs')).swaleSet(v==='swaleTint'):
 ['oxbowLine','oxbowLoop'].includes(v)?(await import('./oxbow.mjs')).oxbowSet(v==='oxbowLoop'):
 ['dendriteOrigin','dendriteFeed'].includes(v)?(await import('./dendrites.mjs')).dendriteSet(v==='dendriteFeed'):
 ['watershedTree','watershedGap'].includes(v)?(await import('./watershed.mjs')).watershedSet(v==='watershedGap'):
 ['firstlinesOld','firstlinesNew'].includes(v)?(await import('./firstlines-study.mjs')).firstSet(v==='firstlinesNew'):
 ['penumbraOpen','penumbraLit'].includes(v)?(await import('./penumbra.mjs')).penumbraSet(v==='penumbraLit'):
 ['damaskTile','damaskOpen'].includes(v)?(await import('./damask.mjs')).damaskSet(v==='damaskTile'):
 ['brocadeAll','brocadeCut'].includes(v)?(await import('./brocade.mjs')).brocadeSet(v==='brocadeAll'):
 ['radiiNear','radiiFar'].includes(v)?(await import('./radii.mjs')).roleSet(v==='radiiFar'?'far':'near'):
 ['parterreAxial','parterreSide'].includes(v)?(await import('./parterre.mjs')).parterreSet(v==='parterreSide'):
 ['radiiField','radiiPaint'].includes(v)?(await import('./radii.mjs')).radiiSet(v==='radiiPaint'):
 ['soundingsShore','soundingsTree'].includes(v)?(await import('./soundings.mjs')).soundingSet(v==='soundingsTree'):
 ['readerLightOld','readerLightNew'].includes(v)?(await import('./reader-study.mjs')).readerSet(v==='readerLightNew'):
 ['isletAlone','isletJoint'].includes(v)?(await import('./islets.mjs')).isletSet(v==='isletJoint'):
 ['stippleDry','stippleWet'].includes(v)?(await import('./stipple-study.mjs')).stippleSet(v==='stippleWet'):
 ['breaksReverse','breaksFit'].includes(v)?(await import('./flint.mjs')).flintSet(v==='breaksReverse'):
 ['coppiceSingle','coppiceMany'].includes(v)?(await import('./coppice.mjs')).coppiceSet(v==='coppiceMany'):
 ['cleaveTurn','cleaveSlide'].includes(v)?(await import('./cleave.mjs')).cleaveSet(v==='cleaveTurn'):
 ['briarAcross','briarAlong'].includes(v)?(await import('./briar.mjs')).briarSet(v==='briarAlong'):
 ['muntinCut','muntinRound'].includes(v)?(await import('./muntin.mjs')).muntinSet(v==='muntinRound'):
 ['inlayOpen','inlayJoint'].includes(v)?(await import('./inlay.mjs')).inlaySet(v==='inlayJoint'):
 ['stemOld','stemNew'].includes(v)?(await import('./retrace-study.mjs')).stemSet(v==='stemNew'):
 v==='sedgeTape'?(await import('./burin.mjs')).burinSet():
 v==='riverStone'?(await import('./brook.mjs')).brookSet():
 v==='fossilClear'?(await import('./hush.mjs')).quietSet():
 ['calyxPush','calyxSpin'].includes(v)?(await import('./calyx.mjs')).calyxSet(v==='calyxSpin'):
 ['sectorOld','sectorNew'].includes(v)?(await import('./sector-study.mjs')).sectorSet(v==='sectorNew'):
 v==='reedZone'?(await import('./pigment-trails.mjs')).zoneSet():
 ["reedGrain","reedCross"].includes(v)?(await import('./millet.mjs')).reedSet(v==='reedGrain'):
 v==='silkLine'?(await import('./trail-weave.mjs')).silkSet():
 v==='flightBed'?(await import('./underlight.mjs')).underSet():
 ["starFree","starBound"].includes(v)?(await import('./lodestar.mjs')).starSet(v==='starBound'):
 v==='flightArc'?(await import('./prismatic-tide.mjs')).nightSet():
 ["quillPale","quillSoft"].includes(v)?(await import('./murmuration.mjs')).paleSet(v==='quillSoft'):
 ["flockSlope","flockFringe"].includes(v)?(await import('./murmuration.mjs')).flockSet(v==='flockSlope'?'slope':'fringe'):
 ["plumeLevel","plumeGuide"].includes(v)?(await import('./murmuration.mjs')).plumeSet(v==='plumeGuide'):
 ["weftSpoke","weftTurn","weftAxis"].includes(v)?(await import('./golden.mjs')).goldSet(v!=='weftSpoke',v==='weftAxis'):
 ["bedEven","bedOpen"].includes(v)?(await import('./bed.mjs')).bedSet(v==='bedOpen'):
 ["foldPlain","foldHalo"].includes(v)?(await import('./plankton.mjs')).planktonSet(v==='foldHalo'):
 ["coastStill","coastFlow","coastDeep"].includes(v)?(await import('./foreshore.mjs')).currentSet(v!=='coastStill'):null
const batch=abCoastStill??abFoilAcross??abShoreAcross??abCabinetPane??abOpal??abSpool??abThreadLight??abTrellis??abWood??abWinds??abShort??abWhorl??abGear??abTidal??abHorizon??abContinent??abLens??abGarden??abLamp??abSlate??abSpineInk??abSpine??abInk??abCut??abTug??abNacre??aaEnamel??aaSeal??aaPaper??aaSpan??aaTension??aaEmbers??easedStone??echoPlane??directMask??stoneBody??foldedMask??estuary??contained??fronds??shifted??feathers??walls??opened??cinders??eclipses??dyeTest??lacework??profiles??shoals??ores??offsets??prisms??framedThreads??halos??filaments??triples??peaks??windows??finishPairs??plumes??coloredWakes??veins??wakes??inlets??swept??basins??crossings??reactionTime?.timeStudy().map(x=>x.g)??pockets??axial??material?.materialStudy().map(x=>x.g)??finished??distance?.distanceStudy().map(x=>x.g)??fibers??orbitGround??orbitWeight??orbitDetail??orbits??driftStudy??tides??selected??chains?.map(t=>t[Number(v==='contextFine'||v==='placeTurned'||v==='tileAcross')])??facets?.map(t=>t[facetMode])??(v==='edgeTrial'?(await import('./edge-study.mjs')).matched():refs?.guidedBatch(undefined,refs.seededRandom(4319),64))
const plan=+v>1179?read(dir+'plan.json'):initial
const intervention=v==='signalA'||v==='signalB'
const forestBatch=intervention?(await import('./signal-study.mjs')).pairs().map(pair=>pair[Number(v==='signalB')]):plan.splice!==undefined&&typeof plan.splice==="number"?(await import("./forest.mjs")).forest(+v,plan):null
if(+v>=1351&&forestBatch)(await import('./mass-plan.mjs')).portfolio(+v,forestBatch)
// A misspelled study must not fall through to the pre-1212 renderer.
if(!/^\d+$/.test(v)&&!['rl','hueAccent','hueTrial'].includes(v)&&!forestBatch&&!batch)
 throw Error('Unregistered atelier study '+v)
for(let i=+start;i<(v==='1174'?rows.length:64);i+=3){
 const p=dir+String(i).padStart(2,'0')
 if(fs.existsSync(dir+'../STOP'))process.exit(2)
 if(fs.existsSync(p+'.png'))continue
 let g=v==='hueAccent'?(await import('./color-balance.mjs')).balance(read(dir+'../1356/'+String(i).padStart(2,'0')+'.json')):v==='hueTrial'?(await import('./atelier-color.mjs')).colorTrial(read(dir+'../1356/'+String(i).padStart(2,'0')+'.json')):forestBatch?.[i]??batch?.[i]??(v==='rl'?read('../../dist/graph-training/rloo/keeper-e10/continuous9/6000/'+i+'.json'):v==='1174'?read(base+rows[i].program).genome:compose(702000+i+(+v>=1179&&i>=32?(+v-1178)*64:0),+v,plan))
 if(v==='coastDeep')(await import('./lagoon.mjs')).lagoon(g)
 if(v==='currentFine')(await import('./phase-test.mjs')).finer(g)
 if(reactionTime)reactionTime.fitTime(g)
 if(material)material.fitMaterial(g)
 if(distance)distance.fitDistance(g)
 if(isoTrial)isoTrial.fitLevel(g)
 if(spacing)spacing.fitContours(g)
 if(tintTest)g=tintTest.tint(g)
 if(facetMode||chains){
  // Fit once per set, to the height variant for facets and alternating
  // broad and fine inputs for the keeper chains. Hold the ramp fixed.
  const reference=(await import('./color-balance.mjs')).colorPortfolio(chains?chains[i][i%2]:facets[i].body)
  g.images[0].colors=reference.images[0].colors
  g.colorPalette=reference.colorPalette
  if(reference.lineage.colorDesign)g.lineage.colorDesign=reference.lineage.colorDesign
 }
 if(revision>=1376)(await import('./live-fields.mjs')).liveFields(g,revision)
 if(g.lineage?.experiment==='cast')(await import('./casts.mjs')).fitCast(g)
 if(g.lineage?.experiment==='counterchange'){
  // Preserve the four assigned colors. A hue split fitted to frequency
  // alone would collapse the distinction between regions and marks.
  if(+v===1371){
   for(const [tag,branch] of [['base','a'],['detail','b'],['reverse',null]]){
    const test=structuredClone(g),paint=test.images[0]
    if(branch){
     paint.field=paint.field[branch]
     const lo=paint.colors[0],hi=paint.colors[branch==='a'?3:1]
     const byte=(hex,c)=>parseInt(hex.slice(c,c+2),16)
     paint.colors=Array.from({length:5},(_,j)=>'#'+[1,3,5].map(c=>
      Math.round((byte(lo,c)*(4-j)+byte(hi,c)*j)/4).toString(16).padStart(2,'0')).join(''))
     delete test.lineage
     delete test.colorPalette
    }else{
     paint.field.amount=.75
     test.lineage.experiment='counterchange-reversed'
    }
    saveControl(i,tag,test,renderPixels(test,900,undefined,null,{nativeResolution:true}))
   }
  }
 }else if(revision>=1361)(await import("./color-balance.mjs")).colorPortfolio(g)
 // Decide the direction from the final visible pigment ramp.
 if(revision>=1562)(await import('./wash.mjs')).descendingWash(g)
 // Fit the geometry while keeping the palette identical to the matched trials.
 if(revision>=1419)(await import('./contour-fit.mjs')).fitContours(g)
 if(+v===1378&&g.lineage?.experiment==='cast'){
  const plain=structuredClone(g)
  delete plain.lineage
  const paint=plain.images[0]
  if(paint.field.op!=='multiply')throw Error('Unexpected relief surface')
  paint.field=paint.field.a
  saveControl(i,'smooth',plain,renderPixels(plain,900,undefined,null,{nativeResolution:true}))
 }
 if(g.lineage?.experiment==='quiet-base'){
  const result=(await import('./quiet-lines.mjs')).place(g)
  g=result.g
  if(+v===1368){
   saveControl(i,'base',g.graph.nodes.b.genome,result.body)
   saveControl(i,'detail',result.detail,renderPixels(result.detail,900,undefined,null,{nativeResolution:true}))
   const flip=structuredClone(g)
   flip.graph.nodes.root.reverse=true
   flip.lineage.experiment='quiet-reversed'
   saveControl(i,'reverse',flip,renderHybrid(flip,900,undefined,{nativeResolution:true}))
  }
 }
 if((+v===1220||+v===1223)&&g.lineage?.kind==='atelier-cross'){
  const {partnerSeed,partnerRevision}=g.lineage
  const partner=compose(partnerSeed,partnerRevision,plan)
  const folder=dir+'partners/'
  fs.mkdirSync(folder,{recursive:true})
  const path=folder+String(i).padStart(2,'0')
  fs.writeFileSync(path+'.json',JSON.stringify(partner))
  fs.writeFileSync(path+'.tmp',png(900,900,renderPixels(partner,900,undefined,null,{nativeResolution:true})))
  fs.renameSync(path+'.tmp',path+'.png')
 }
 // Reuse only native images with identical full serialized programs.
 // A gallery maintenance run still constructs and audits all 192 graphs.
 const replay={1439:1434,1507:1506,1521:1520,1562:1556,1582:1580}[revision]
 if(galleryPage&&replay&&Number(galleryPage[2])<3){
  const previous=dir+'../best-'+replay+'-'+galleryPage[2]+'/'+String(i).padStart(2,'0')
  const before=read(previous+'.json')
  before.lineage.gallery.revision=revision
  if(JSON.stringify(g)===JSON.stringify(before)){
   fs.writeFileSync(p+'.json',JSON.stringify(g))
   fs.linkSync(previous+'.png',p+'.png')
   continue
  }
 }
 const pixels=g.version===3?renderHybrid(g,900,undefined,{nativeResolution:true}):(v==='1174'?old:renderPixels)(g,900,undefined,null,{nativeResolution:true})
 fs.writeFileSync(p+'.json',JSON.stringify(g))
 fs.writeFileSync(p+'.tmp',png(900,900,pixels))
 fs.renameSync(p+'.tmp',p+'.png')
 publishProgress(v)
}
}
