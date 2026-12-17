import {start,benchmark} from './bench.mjs'
import {preview} from './review.mjs'
const $=id=>document.getElementById(id)
const duration=ms=>ms==null?'—':(ms/1000).toFixed(2)+' s'
function download(id,name,data){
  URL.revokeObjectURL($(id).href)
  $(id).href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  $(id).download=name+'.json'
}
function report({info,rows,images},saved){
  $('report').hidden=false
  $('comparison').hidden=!saved
  $('heading').textContent=saved?'Local benchmark':'Your benchmark'
  $('hardware').textContent=[saved?'M1 Max · Headless Chrome 159':'This browser',info.adapter,'Step '+info.step].join('  /  ')
  const ok=rows.filter(r=>!r.error)
  const sum=k=>rows.reduce((s,r)=>s+(r[k]??0),0)
  $('metrics').replaceChildren()
  for(const [label,value] of [
    ['Rendered',ok.length+' / '+rows.length],['Tokens / sec',Math.round(sum('tokens')*1000/sum('sampleMs'))],
    ['Model startup',duration(info.loadMs)],['Images / min',(ok.length*60000/sum('totalMs')).toFixed(1)]
  ]){
    const el=document.createElement('div')
    el.innerHTML='<strong>'+value+'</strong><small>'+label+'</small>'
    $('metrics').append(el)
  }
  const table=document.querySelector('tbody')
  table.replaceChildren()
  for(const [label,key] of [['Token sampling','sampleMs'],['Gallery renderer','renderMs'],['End to end','totalMs']]){
    const sorted=ok.map(r=>r[key]).sort((a,b)=>a-b)
    const n=sorted.length
    const median=n?(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2:null
    const tr=table.insertRow()
    for(const value of [label,duration(median),duration(sorted[Math.ceil(.9*n)-1]),duration(sorted.at(-1))])
      tr.insertCell().textContent=value
  }
  $('method').textContent='Sequential, temperature 1, grammar constrained. Startup includes loading and one warm-up token. Stage timings cover successful images. Totals include graph decoding, validation and worker transfers. Throughput excludes startup and page updates.'
  $('runs').replaceChildren()
  $('grid').replaceChildren()
  for(const r of rows){
    const tr=$('runs').insertRow()
    for(const x of [r.seed,r.tokens,r.nodes,duration(r.sampleMs),duration(r.renderMs),r.error||duration(r.totalMs)])
      tr.insertCell().textContent=x??'—'
    const button=document.createElement('button')
    if(images[r.seed]){
      const img=new Image()
      img.src=images[r.seed]
      img.alt='Generated artwork '+r.seed
      button.append(img)
    }
    button.append('#'+r.seed+' · '+(r.error?'failed':duration(r.totalMs)))
    button.onclick=()=>{if(!busy){$('seed').value=r.seed;run(false);$('seed').scrollIntoView({block:'center'})}}
    $('grid').append(button)
  }
  download('raw','graph-timings',{info,rows})
}

let model,busy=false
function lock(value){
  busy=value
  $('one').disabled=$('many').disabled=$('seed').disabled=value
  $('stop').hidden=!value||!model
}
function show({row,graph,pixels}){
  if(row.error)throw Error(row.error)
  document.querySelector('canvas').getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels),420,420),0,0)
  $('detail').textContent='#'+row.seed+' · '+row.tokens+' tokens · '+row.nodes+' live nodes · '+duration(row.totalMs)
  download('save','graph-'+row.seed,graph)
  $('output').hidden=false
}
async function run(many){
  if(busy||!$('seed').reportValidity())return
  lock(true)
  try{
    $('status').textContent='Loading the transformer…'
    model??=await start()
    lock(true)
    if(many){
      const images={}
      $('status').textContent='Generating 1 of 32…'
      const stats=await benchmark(model,32,result=>{
        if(!result.row.error){
          show(result)
          images[result.row.seed]=preview(result)
        }
        $('status').textContent='Completed '+result.row.seed+' of 32'
      })
      report({...stats,images},false)
    }else{
      $('status').textContent='Generating and rendering…'
      const result=await model.generate(Number($('seed').value))
      show(result)
      $('status').textContent='Sampling '+duration(result.row.sampleMs)+' · Rendering '+duration(result.row.renderMs)
      $('seed').value=(result.row.seed+1)>>>0
    }
  }catch(e){$('status').textContent=e.message}
  finally{lock(false)}
}
$('one').onclick=()=>run(false)
$('many').onclick=()=>run(true)
$('stop').onclick=()=>{
  model.close()
  model=null
  lock(false)
  $('status').textContent='Stopped.'
}
const saved=await fetch('gallery.json')
if(saved.ok)report(await saved.json(),true)
