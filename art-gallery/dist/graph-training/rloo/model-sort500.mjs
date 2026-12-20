export const scores=await fetch('dual500/model-scores.json').then(r=>r.json())
const names={early:'Early-stopped L-BFGS',rank:'Converged L-BFGS',fresh:'Binary · Recent',anchors:'Binary · Recent + repeats',mixed:'Binary · Mixed surveys',all:'Binary · All judgments',blend:'Early + recent',stack:'Early + recent (stacked)',earlyMixed:'Early + mixed',rankMixed:'Converged + mixed',rankFresh:'Converged + recent'}
export function setup(select){
 select.add(new Option('Step 500 training head','original'))
 for(const key of scores.labels)select.add(new Option(names[key],key))
 const key=new URLSearchParams(location.search).get('model')
 select.value=scores.labels.includes(key)?key:'original'
}
export function remember(select){
 const url=new URL(location.href)
 url.searchParams.set('model',select.value)
 history.replaceState(null,'',url)
}
export function format(value,idx){
 return idx<0?value.toFixed(3):(100/(1+Math.exp(-value))).toFixed(1)+'%'
}
