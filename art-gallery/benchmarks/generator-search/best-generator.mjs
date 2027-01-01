// The review page and the ongoing studio use the same constructors.
// The revision chooses what is included. Each page has its own seed.
import {forest} from './forest.mjs'
import {portfolio} from './mass-plan.mjs'

const plans={
 1398:{depth:16,splice:.25,rarity:1.36},
 1401:{depth:19,splice:.24,rarity:1.38},
 1410:{depth:16,splice:.25,rarity:1.36},
 1419:{depth:16,splice:.25,rarity:1.36},
 1421:{depth:16,splice:.25,rarity:1.36},
 1427:{depth:16,splice:.25,rarity:1.36},
 1434:{depth:16,splice:.25,rarity:1.36},
 1438:{depth:16,splice:.25,rarity:1.36},
 1439:{depth:16,splice:.25,rarity:1.36},
 1446:{depth:16,splice:.25,rarity:1.36},
 1454:{depth:16,splice:.25,rarity:1.36},
 1464:{depth:16,splice:.25,rarity:1.36},
 1486:{depth:16,splice:.25,rarity:1.36},
 1475:{depth:16,splice:.25,rarity:1.36},
 1495:{depth:16,splice:.25,rarity:1.36},
 1506:{depth:16,splice:.25,rarity:1.36},
 1507:{depth:16,splice:.25,rarity:1.36},
 1513:{depth:16,splice:.25,rarity:1.36},
 1520:{depth:16,splice:.25,rarity:1.36},
 1521:{depth:16,splice:.25,rarity:1.36},
 1527:{depth:16,splice:.25,rarity:1.36},
 1530:{depth:16,splice:.25,rarity:1.36},
 1532:{depth:16,splice:.25,rarity:1.36},
 1543:{depth:16,splice:.25,rarity:1.36},
 1546:{depth:16,splice:.25,rarity:1.36},
 1556:{depth:16,splice:.25,rarity:1.36},
 1562:{depth:16,splice:.25,rarity:1.36},
 1570:{depth:16,splice:.25,rarity:1.36},
 1580:{depth:16,splice:.25,rarity:1.36},
 1582:{depth:16,splice:.25,rarity:1.36},
 1590:{depth:16,splice:.25,rarity:1.36},
 1591:{depth:16,splice:.25,rarity:1.36},
 1600:{depth:16,splice:.25,rarity:1.36},
 1610:{depth:16,splice:.25,rarity:1.36},
 1620:{depth:16,splice:.25,rarity:1.36},
 1630:{depth:16,splice:.25,rarity:1.36},
 1640:{depth:16,splice:.25,rarity:1.36},
 1650:{depth:16,splice:.25,rarity:1.36},
 1660:{depth:16,splice:.25,rarity:1.36},
 1670:{depth:16,splice:.25,rarity:1.36},
 1680:{depth:16,splice:.25,rarity:1.36},
 1690:{depth:16,splice:.25,rarity:1.36},
 1700:{depth:16,splice:.25,rarity:1.36},
 1710:{depth:16,splice:.25,rarity:1.36},
 1720:{depth:16,splice:.25,rarity:1.36},
 1730:{depth:16,splice:.25,rarity:1.36},
 1740:{depth:16,splice:.25,rarity:1.36},
 1750:{depth:16,splice:.25,rarity:1.36},
 1760:{depth:16,splice:.25,rarity:1.36}
}
export function bestBatch(revision,page){
 const plan=plans[revision]
 if(!plan||!Number.isInteger(page)||page<0||page>=64)throw Error('Unknown gallery batch')
 // A matched maintenance replay of the three fresh comparison pages.
 // Keep the source keys fixed to verify untouched images byte for byte.
 const source=page<3?({1421:1419,1438:1434,1439:1434,1507:1506,1513:1506,1521:1520,1530:1527,1532:1527,1546:1543,1562:1556,1582:1580,1591:1580}[revision]??revision):revision
 const key=revision>=1410?200000+(source-1400)*64+page:50000+revision*64+page
 const batch=portfolio(revision,forest(revision,plan,key),key)
 for(const [i,g] of batch.entries())g.lineage.gallery={revision,page,index:i,key,plan}
 return batch
}
