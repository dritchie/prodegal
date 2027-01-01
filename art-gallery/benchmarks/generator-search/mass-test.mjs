import {periodicSource} from './whorl.mjs'
import {auditFlock} from './flock-audit.mjs'
import assert from 'node:assert/strict'
import {groups,portfolio,frameLights} from './mass-plan.mjs'
import {forest,audit} from './forest.mjs'
import {forms} from '../typed-grammar/language/spec.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {canPlace} from './quiet-lines.mjs'
import {edgeChange} from './edge-study.mjs'
const mask=Array.from({length:3600},(_,i)=>(i%60<8&&i<600)||(i%60>=48&&i>=2400)?1:0)
assert.deepEqual(groups(mask,.5).parts.map(x=>Math.round(x.size*3600)),[240,80])
const a=form=>({form,inputs:{}})
for(const collision of [
 ['waves','transform/dihedral/scalar','waves','multiply'],
 ['traceFlow','field','traceFlow','threshold','composite'],
 ['fluid','deform/displace','fluid','add','glaze'],
 ['relief','art','post/relief','hybrid/shade']
])assert.throws(()=>audit(collision.map(a)),/duplicate/)
const plan={depth:19,splice:.14,rarity:1.75}
for(const form of ['ridge','threshold','applyPalette','constant','hybrid/multiscale'])
 assert.equal(canPlace({lineage:{parents:[],forms:[form]}}),false)
const paintFixture=()=>({kind:'paint',treatment:'relief',field:{op:'artworkChannel',artwork:{images:[{treatment:'relief'}]}}})
const litFixture={version:2,lineage:{kind:'keeper-forest'},images:[paintFixture()]}
const turned=structuredClone(litFixture)
turned.pipeline=[{op:'transform'},{op:'iridescent'}]
frameLights(turned)
assert.deepEqual(turned.images,litFixture.images)
assert.equal(turned.pipeline[1].normalBoundary,'frame')
const original=structuredClone(litFixture)
delete original.lineage
assert.deepEqual(frameLights(structuredClone(original)),original)
assert.equal(frameLights(litFixture).images[0].normalBoundary,'frame')
assert.deepEqual(litFixture.images[0].field,original.images[0].field)
for(const v of [1351,1354,1355,1359,1368,1369,1370,1371,1372,1373,1378,1379,1380,1388,1389,1390,1397,1398,1399,1401,1402,1403,1409,1410,1411,1412,1418,1419,1420,1421,1426,1427,1428,1433,1434,1435,1439,1445,1446,1447,1448,1449,1453,1454,1455,1456,1457,1463,1464,1465,1466,1467,1474,1475,1476,1477,1485,1486,1487,1488,1494,1495,1496,1497,1505,1506,1507,1508,1509,1512,1513,1514,1515,1519,1520,1521,1522,1523,1526,1527,1528,1529,1530,1532,1542,1543,1544,1545,1546,1547,1548,1555,1556,1557,1558,1561,1562,1563,1569,1570,1571,1577,1579,1580,1581,1582,1583,1587,1589,1590,1591,1592,1598,1599,1600,1601,1602,1608,1609,1610,1611,1612,1613,1614,1618,1619,1620,1621,1622,1623,1624,1625,1626,1627,1628,1629,1630,1631,1632,1633,1634,1635,1636,1637,1638,1639,1640,1641,1642,1643,1644,1645,1646,1647,1648,1649,1650,1651,1652,1653,1654,1655,1656,1657,1658,1659,1660,1661,1662,1663,1664,1665,1666,1667,1668,1669,1670,1671,1672,1673,1674,1675,1676,1677,1678,1679,1680,1681,1682,1683,1684,1685,1686,1687,1688,1689,1690,1691,1692,1693,1694,1695,1696,1697,1698,1699,1700,1701,1702,1703,1704,1705,1706,1707,1708,1709,1710,1711,1712,1713,1714,1715,1716,1717,1718,1719,1720,1721,1722,1723,1724,1725,1726,1727,1728,1729,1730,1731,1732,1733,1734,1735,1736,1737,1738,1739,1740,1741,1742,1743,1744,1745,1746,1747,1748,1749,1750,1751,1752,1753,1754,1755,1756,1757,1758,1759,1760,1761,1762,1763,1764,1765,1766,1767,1768,1769]){
 if(v<Number(process.argv[2]??0))continue
 const key=v===1760?223040:v===1750?222401:v===1740?221761:v===1730?221120:v===1720?220481:v===1710?219840:v===1700?219201:v===1690?218560:v===1680?217921:v===1670?217280:v===1660?216640:v===1640?215360:v===1630?214720:v
 const gs=portfolio(v,forest(v,plan,key),key)
 assert.equal(new Set(gs.map(g=>g.colorPalette.latents.join())).size,64)
 const planned=gs.filter(g=>g.lineage.experiment==='groups')
 assert.equal(planned.length,v>=1378?0:v>=1368?4:v>1354?14:24)
 const grounds=gs.filter(g=>g.lineage.experiment==='quiet-base')
 assert.equal(grounds.length,v>=1368&&v<1371?10:0)
 assert(grounds.every(canPlace))
 const prints=gs.filter(g=>g.lineage.experiment==='counterchange')
 assert.equal(prints.length,v>=1570?6:v>=1556?7:v>=1401?8:v>=1378?6:v>=1371?10:0)
 const casts=gs.filter(g=>g.lineage.experiment==='cast')
 assert.equal(casts.length,v>=1464?0:v>=1446?1:v>=1410?2:v>=1388?4:v>=1378?8:0)
 const facets=gs.filter(g=>g.lineage.experiment==='facets')
 const reeds=gs.filter(g=>g.lineage.experiment==='millet')
 const harbor=v>=1690&&key%2===0
 const apertures=gs.filter(g=>g.lineage.experiment==='islets')
 assert.equal(apertures.length,Number(harbor))
 for(const g of apertures){
  const t=g.lineage
  assert.equal(t.linked,t.single.cuts<268||(t.single.cuts<512&&key%4===0))
  assert.equal(t.parents.length,2)
  audit(t.forms.map(a))
 }
 const brushSwap=v>=1680&&key%2===1
 const brush=gs.filter(g=>g.lineage.experiment==='flint')
 assert.equal(brush.length,Number(brushSwap))
 for(const g of brush){
  assert.equal(g.lineage.kind,'keeper-forest')
  assert.equal(g.lineage.mode,g.lineage.area>.5?'slide':'turn')
  assert.equal(g.lineage.opposite,false)
  assert.equal(g.lineage.parents.length,4)
 }
 const facetSwap=v===1650&&key>=200000&&key%2===1
 const foldSwap=v===1660&&key>=200000&&key%2===0
 assert.equal(reeds.length,Number(facetSwap||foldSwap))
 const fallow=v===1760&&key>=200000&&key%2===0
 const fields=gs.filter(g=>g.lineage.experiment==='sorrel')
 assert.equal(fields.length,Number(fallow))
 for(const g of fields){
  assert.equal(g.lineage.mode,'regional')
  assert.equal(g.lineage.parents.length,1)
  assert.equal(g.lineage.colorDesign,'sorrel')
  assert.deepEqual(g.images[0].field,g.images[1].field.a)
  assert.deepEqual(g.images[0].field,g.images[2].mask.a.source.flow.field)
  audit(g.lineage.forms.map(a))
 }
 const river=v>=1750&&key%2===1
 const outruns=gs.filter(g=>g.lineage.experiment==='oxbow')
 assert.equal(outruns.length,Number(river))
 for(const g of outruns){
  assert.equal(g.lineage.mode,'outline')
  assert.equal(g.lineage.parents.length,3)
  assert.equal(g.images[2].mask.initialContours.op,'isocontour')
  assert.deepEqual(g.images[2].mask.flow,g.images[0].field.b.source.flow)
  audit(g.lineage.forms.map(a))
 }
 const cutlight=v>=1740&&key%2===1
 const openings=gs.filter(g=>g.lineage.experiment==='penumbra')
 assert.equal(openings.length,Number(cutlight))
 for(const g of openings){
  assert.equal(g.lineage.mode,'opening')
  assert.equal(g.lineage.parents.length,2)
  assert.deepEqual(g.images[1].field.source.field,g.images[0].field)
  audit(g.lineage.forms.map(a))
 }
 assert.equal(facets.length,v>=1410?5-Number(cutlight)-Number(facetSwap)-Number(brushSwap):v>=1388?4:0)
 for(const g of facets){
  audit(g.lineage.forms.map(a))
  const paint=g.images[0]
  assert.equal((g.lineage.mode==='light'?paint.pipeline[0]:paint).normalBoundary,v>=1398?'frame':undefined)
  if(g.lineage.mode==='light')assert.deepEqual(paint.field,paint.pipeline[0].mask)
  else assert.equal(paint.treatment,'relief')
 }
 for(const g of casts){
  audit(g.lineage.forms.map(a))
  assert.equal(g.images[0].field.op,'multiply')
  assert(g.lineage.forms.includes('distanceTransform'))
 }
 for(const g of prints){
  const {field,colors}=g.images[0]
  if(g.lineage.edge==='difference'){
   assert(v>=1380)
   assert.equal(field.op,'difference')
   assert.equal(field.b.source.baseCoverage,.25)
   assert.throws(()=>edgeChange(structuredClone(g)),/Incompatible/)
  }else{
   assert.equal(field.op,'mix')
   assert.equal(field.amount,.25)
   if(v>=1380)assert(g.lineage.forms.includes('difference'))
  }
  assert.equal(field.a.op,'threshold')
  assert.equal(field.b.source.op,'hatching')
  assert.deepEqual(colors,g.colorPalette.colors)
  audit(g.lineage.forms.map(a))
 }
 const ids=gs.filter(g=>['quiet-base','counterchange','cast','facets','routing','bough','tiling','tides','currents','orbit','fibers','basin','crossing','inlet','veins','panes','strata','halo','threads','ore','shoal','openArc','cinder','plumage','frond','estuary','shale','embers','tension','nacre','tug','lantern','lens','continent','tidal','whorl','spool','leading','undertow','flock','trail-weave','millet','casement','flint','islets','soundings','tessera','damask','penumbra','oxbow','sorrel'].includes(g.lineage.experiment)).flatMap(g=>g.lineage.signals.map(s=>s.id))
 assert.equal(ids.length,new Set(ids).size)
 const joints=v>=1670&&key%2===0
 const pieces=gs.filter(g=>g.lineage.experiment==='casement')
 assert.equal(pieces.length,Number(joints))
 for(const g of pieces){
  assert.equal(g.lineage.parents.length,4)
  assert.equal(g.lineage.mode,['boundary','cells','reaction'][(key/2)%3])
  assert.equal(g.images[0].kind,'paint')
 }
 const newCurrents=gs.filter(g=>g.lineage.experiment==='undertow')
 assert.equal(newCurrents.length,v>=1620&&key%2===0?1:0)
 if(v>=1610)assert.equal(gs.filter(g=>g.lineage.experiment==='routing'&&g.lineage.mode==='hyperbolic').length,3-newCurrents.length)
 for(const g of newCurrents){
  audit(g.lineage.forms.map(a))
  assert.deepEqual(g.images[2].mask.a,g.images[0].field.b.source.flow.b.field.a)
  assert.equal(g.images[2].mask.a.orbitGrid,900)
 }
 const radial=v===1710&&key>=200000&&key%2===0
 const roses=gs.filter(g=>g.lineage.experiment==='tessera')
 assert.equal(roses.length,Number(radial))
 for(const g of roses){
  assert.equal(g.lineage.mode,key%4===0?'axial':'paint')
  assert.equal(g.lineage.parents.length,2)
  audit(g.lineage.forms.map(a))
 }
 assert.equal(gs.filter(g=>g.lineage.experiment==='routing').length,v>=1520?7-newCurrents.length-Number(joints)-Number(radial)-Number(river&&key%4===1):v>=1506?9:v>=1495?11:v>=1486?13:v>=1454?14:v>=1410?16:v>=1401?20:12)
 for(const [kind,mode] of [['openArc','curl'],['cinder','edge']]){
  const found=gs.filter(g=>g.lineage.experiment===kind)
  assert.equal(found.length,v>=1495?1:0)
  for(const g of found){
   assert.equal(g.lineage.mode,mode)
   assert.equal(new Set(g.lineage.parents).size,3)
   audit(g.lineage.forms.map(a))
  }
 }
 for(const name of ['embers','tension']){
  const bank=gs.filter(g=>g.lineage.experiment===name)
  assert.equal(bank.length,v>=1527?1:0)
  for(const g of bank){
   audit(g.lineage.forms.map(a))
   assert.equal(new Set(g.lineage.parents).size,name==='embers'?3:4)
   if(name==='embers'){
    const gate=g.images[2].mask.source.field
    const src=g.colorPalette.pale?gate.a.a:gate.a
    assert.deepEqual(src.artwork.images,[g.images[0]])
    assert.deepEqual(g.images[0].field,g.images[1].field)
   }else{
    const growth=g.images[1].field
    assert.equal(growth.channel,'age')
    assert.deepEqual(g.images[2].mask.a,growth)
    assert.deepEqual(growth.flow.field,growth.driver)
   }
  }
 }
 const motion=gs.filter(g=>g.lineage.experiment==='flock')
 assert.equal(motion.length,v===1630&&key>=200000&&key%2===0?1:0)
 for(const g of motion)auditFlock(g)
 const silk=gs.filter(g=>g.lineage.experiment==='trail-weave')
 assert.equal(silk.length,(v>1640||v===1640&&key>=200000)&&key%2===0?1:0)
 for(const g of silk){
  audit(g.lineage.forms.map(a))
  assert.equal(g.images[1].field.b.op,'growth')
  assert.deepEqual(g.images[1].field.b.initialContours.a,g.images[2].mask.a)
 }
 const rocks=gs.filter(g=>g.lineage.experiment==='shale')
 const coils=gs.filter(g=>g.lineage.experiment==='spool')
 assert.equal(coils.length,v===1600&&v%3!==0?1:0)
 assert.equal(rocks.length,v>=1543?1-coils.length-motion.length-silk.length:v>=1520?2:0)
 for(const g of coils){
  audit(g.lineage.forms.map(a))
  const mask=g.images[2].mask
  assert.equal(mask.symmetry.mode,'kelvin')
  assert.equal(mask.a.source.op,'hatching')
  assert.equal(mask.a.source.field.op,'shapes')
  assert.equal(g.lineage.parents.length,4)
 }
 for(const name of ['nacre','tug']){
  const found=gs.filter(g=>g.lineage.experiment===name)
  assert.equal(found.length,v>=1543?1:0)
  for(const g of found){
   audit(g.lineage.forms.map(a))
   assert.equal(new Set(g.lineage.parents).size,name==='nacre'?3:2)
   const [base,ink,{mask}]=g.images
   if(name==='nacre'){
    assert.equal(g.lineage.mode,'cut')
    assert.deepEqual(base.field.b.a,mask.a.a)
    assert.deepEqual(base.field.a.a.b,ink.field)
   }else{
    assert.equal(g.lineage.mode,'chromatic')
    assert.deepEqual(mask.source.flow.a.field,base.field)
    assert.deepEqual(mask.source.flow.b.field,ink.field.b)
   }
  }
 }
 for(const g of rocks){
  audit(g.lineage.forms.map(a))
  assert.equal(new Set(g.lineage.parents).size,4)
  assert.deepEqual(g.images[0].field.b,g.images[1].field.a)
  assert.deepEqual(g.images[2].mask.a.a.b.a,g.images[1].field)
  assert.equal(g.images[1].normalBoundary,'frame')
 }
 if(v>=1506){
  for(const k of ['logPolar','shade'])assert.equal(gs.filter(g=>g.lineage.experiment==='routing'&&g.lineage.mode===k).length,1-Number((joints||(river&&key%4===1))&&k==='shade'))
  const plumes=gs.filter(g=>g.lineage.experiment==='plumage')
  const leaves=gs.filter(g=>['frond','estuary'].includes(g.lineage.experiment))
  assert.equal(plumes.length,1);assert.equal(leaves.length,1)
  const plume=plumes[0],leaf=leaves[0]
  assert.notEqual(plume.lineage.style,'rotate')
  const t=plume.images[2].mask
  const mirror=t.op==='deform'?t.a:t
  assert.equal(mirror.op,'transform')
  const outside=mirror.symmetry.mode.startsWith('mirror')&&mirror.symmetry.angle>0
  assert.equal(mirror.symmetry.scalarBoundary,v>=1513&&outside?'mirror':undefined)
  for(const m of [mirror.a,leaf.images[2].mask.a]){
   assert.equal(m.channel,'coverage')
   assert.equal(m.source.flow.flowBoundary,'frame')
   assert.equal(m.source.flow.op,'gradient')
  }
  for(const g of [plume,leaf]){
   audit(g.lineage.forms.map(a))
   assert.equal(new Set(g.lineage.parents).size,g.lineage.experiment==='estuary'?3:2)
  }
 }
 const paths=gs.filter(g=>g.lineage.experiment==='bough')
 const filaments=gs.filter(g=>g.lineage.experiment==='leading')
 assert.equal(filaments.length,v>=1610&&key%4===1?1:0)
 for(const g of filaments){
  assert.equal(g.images[1].field.b.source.flow.b.op,'curl')
  assert.equal(g.lineage.parents.length,5)
  assert.deepEqual(g.images[2].mask,g.images[1].field.a)
  assert.deepEqual(g.images[2].mask,g.images[1].field.b.source.field)
  assert.deepEqual(g.images[2].mask.a.a.b,g.images[1].field.b.source.flow.b.field)
  assert(g.lineage.coverage>.14&&g.lineage.coverage<.61)
  audit(g.lineage.forms.map(a))
 }
 assert.equal(paths.length,v>=1570?key%2-filaments.length-Number(river&&key%4===3):v>=1446?1:v>=1419?2:v>=1410?3:0)
 const curves=gs.filter(g=>['tides','currents'].includes(g.lineage.experiment))
 assert.equal(curves.length,v>=1454?6-Number(foldSwap)-Number(harbor):v>=1419?5:0)
 for(const g of curves){
  assert.equal(g.images[0].field.b.channel,'age')
  assert.equal(g.images[0].field.b.initialContours.op,'isocontour')
  if(g.lineage.experiment==='currents')assert(g.images[0].field.b.flowInfluence>0)
  audit(g.lineage.forms.map(a))
 }
 const orbits=gs.filter(g=>g.lineage.experiment==='orbit')
 const edge=v>=1700&&key%2===1
 const shore=gs.filter(g=>g.lineage.experiment==='soundings')
 assert.equal(shore.length,Number(edge))
 for(const g of shore){
  assert.equal(g.lineage.mode,'shore')
  assert.equal(g.lineage.parents.length,2)
  const cyclic=v===1720&&key>=200000
  assert.equal(g.lineage.deal.seat,Math.floor(key/2)%(cyclic?130:64))
  assert.equal(g.lineage.deal.cycle,cyclic?130:undefined)
  audit(g.lineage.forms.map(a))
 }
 assert.equal(orbits.length,v>=1434?1-Number(edge):v>=1427?3:0)
 const fabric=gs.filter(g=>g.lineage.experiment==='fibers')
 assert.equal(fabric.length,v>=1580?3:v>=1434?4:0)
 const whorls=gs.filter(g=>g.lineage.experiment==='whorl')
 assert.equal(whorls.length,v>=1580?1:0)
 for(const g of whorls){
  audit(g.lineage.forms.map(a))
  assert.equal(g.lineage.mode,v>=1582?'short':'local')
  if(v>=1590&&periodicSource(g.lineage.seed))assert.equal(g.lineage.type,periodicSource(g.lineage.seed))
  assert.equal(g.lineage.parents.length,3)
  assert.deepEqual(g.images[0].field.b.flow.field,g.images[0].field.a)
  if(v>=1582)assert(g.images[0].field.b.repulsionRadius<g.images[0].field.b.subdivisionSpacing)
 }
 for(const g of fabric){
  audit(g.lineage.forms.map(a))
  assert.equal(g.images[0].field.b.guideBoundary,'clamp')
  assert.equal(g.lineage.parents.length,3)
 }
 if(v>=1434)assert.equal(gs.filter(g=>'current' in g.lineage).length,v>=1527?14:v>=1464?16:v>=1446?18:20)
 for(const [kind,mode] of [['ore','plane'],['shoal','profile']]){
  const group=gs.filter(g=>g.lineage.experiment===kind)
  assert.equal(group.length,v>=1486?1-Number(fallow&&kind==='ore'):0)
  for(const g of group){
   assert.equal(g.lineage.mode,mode)
   assert.equal(new Set(g.lineage.parents).size,4)
   audit(g.lineage.forms.map(a))
  }
 }
 const panes=gs.filter(g=>g.lineage.experiment==='panes')
 const strata=gs.filter(g=>g.lineage.experiment==='strata')
 assert.equal(panes.length,v>=1570?1-key%2:v>=1543?1:v>=1475&&v<1486?1:v>=1464?2:0)
 assert.equal(strata.length,v>=1464&&v<1475?1:0)
 for(const kind of ['threads','halo']){
  const draws=gs.filter(g=>g.lineage.experiment===kind)
  assert.equal(draws.length,v>=1475&&v<1486?1:0)
  for(const g of draws){
   audit(g.lineage.forms.map(a))
   assert.equal(g.lineage.symmetry==='none',kind==='halo')
   const paint=g.images.find(t=>t.kind==='paint'),source=g.images[2].mask.source
   assert.equal(source.flow.flowBoundary,'frame')
   assert.deepEqual(source.field,paint.field)
   assert.deepEqual(source.flow.field,paint.field)
   assert.equal(g.lineage.parents.length,2)
  }
 }
 for(const g of [...panes,...strata]){
  audit(g.lineage.forms.map(a))
  const f=g.images[0].field
  const s=g.pipeline?.[0]
  if(g.lineage.experiment==='panes'){
   assert.equal(f.channel,'region')
   assert.deepEqual(s.mask.a,f)
   assert.equal(g.lineage.parents.length,4)
  }else{
   assert.equal(f.a.op,'multiply')
   assert.deepEqual(f.b.source.field,f.a)
   const [large,small]=g.lineage.site.areas
   assert(large>=1.38*small)
   if(s){
    assert.deepEqual(s.field,f.a)
    assert.deepEqual(s.mask,f.a.a)
   }
  }
  if(s)assert.equal(s.normalBoundary,'frame')
 }
 const branches=gs.filter(g=>g.lineage.experiment==='basin')
 const crosses=gs.filter(g=>g.lineage.experiment==='crossing')
 assert.equal(branches.length,v>=1446?1:0)
 assert.equal(crosses.length,v>=1454?0:v>=1446?3:0)
 assert.equal(crosses.filter(g=>g.lineage.mode==='stepped').length,v>=1454?0:v>=1446?2:0)
 for(const kind of ['continent','tidal']){
  const found=gs.filter(g=>g.lineage.experiment===kind)
  assert.equal(found.length,v>=1570?1:0)
  for(const g of found){
   audit(g.lineage.forms.map(a))
   assert.equal(g.lineage.parents.length,kind==='continent'?4:5)
   assert.equal(g.lineage.mode,kind==='continent'?'floor':'scatter')
   if(kind==='continent')assert.deepEqual(g.images[0].field.a.b,g.images[2].mask.source.field.b)
   else assert.deepEqual(g.images[1].field,g.images[2].mask.source.field.a)
  }
 }
 for(const kind of ['lantern','lens']){
  const found=gs.filter(g=>g.lineage.experiment===kind)
  assert.equal(found.length,v>=1556?1:0)
  for(const g of found){
   audit(g.lineage.forms.map(a))
   assert.equal(new Set(g.lineage.parents).size,2)
   assert.equal(g.lineage.mode,kind==='lantern'?'middle':'copy')
   if(kind==='lantern')assert.deepEqual(g.images[2].mask.a,g.images[1].field)
   else assert.equal(g.images[1].field.symmetry.mode,'kelvin')
  }
 }
 const inlets=gs.filter(g=>g.lineage.experiment==='inlet')
 const veins=gs.filter(g=>g.lineage.experiment==='veins')
 assert.equal(inlets.length,v>=1556?1:v>=1454?2:0)
 assert.equal(veins.length,v>=1454?1:0)
 if(inlets.length){
  const moving=inlets.find(g=>g.lineage.mode==='wake')
  assert.equal(moving.images[0].field.a.initialContours.a.b.a.op,'julia')
  if(v<1556)assert(inlets.some(g=>g.lineage.mode===(v%2?'opposite':'fit')))
  const t=veins[0].images[0].field
  assert.equal(t.channel,'value')
  assert.equal(t.source.field.seedField.a.a.a.op,'fracture')
  assert.equal(t.source.flow.field.op,'linearRemap')
 }
 for(const g of [...branches,...crosses,...inlets,...veins]){
  audit(g.lineage.forms.map(a))
  assert.equal(new Set(g.lineage.parents).size,3)
 }
 for(const g of branches){
  assert.equal(g.lineage.mode,'sweep')
  assert.equal(g.images[0].field.b.initialContours.a.a.op,'branches')
 }
 assert.equal(curves.filter(g=>g.lineage.mode==='finer').length,v>=1454?3-Number(foldSwap):v>=1427?2:0)
 for(const g of orbits){
  audit(g.lineage.forms.map(a))
  assert(g.lineage.occupied>0)
  if(g.lineage.weight)assert(g.lineage.occupied<.03)
 }
 assert(paths.every(g=>g.lineage.radius<=.0301))
 const crossingTile=v>=1730&&key%2===0
 const damasks=gs.filter(g=>g.lineage.experiment==='damask')
 assert.equal(damasks.length,Number(crossingTile))
 for(const g of damasks){
  assert.equal(g.lineage.mode,'opening')
  audit(g.lineage.forms.map(a))
 }
 assert.equal(gs.filter(g=>g.lineage.experiment==='tiling'&&g.lineage.mode==='across').length,v>=1454?2-Number(crossingTile):v>=1410?1:0)
 assert.equal(new Set(planned.map(g=>g.lineage.parents[0])).size,planned.length)
 for(const g of gs){
  assertDistinctBlends(g)
  assert(g.lineage.forms.every(k=>forms[k]))
  const p=g.lineage.parts
  if(!p)continue
  assert([2,3].includes(p.length))
  assert(p[0].size/p[1].size>=1.22)
  assert(Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)>=.24)
  assert.equal(new Set(g.lineage.parents).size,3)
 }
 console.log(v,'checked 64 graphs')
}
