// A single sequential stream, with the same rendering worker as the gallery.
export async function start(){
  const t=performance.now()
  const worker=new Worker('./worker.mjs',{type:'module'})
  function receive(){
    return new Promise((resolve,reject)=>{
      worker.onerror=e=>reject(Error(e.message||'Worker failed to load'))
      worker.onmessage=e=>resolve(e.data)
    })
  }
  const info=await receive()
  if(info.error)throw Error(info.error)
  info.loadMs=performance.now()-t
  const renderer=new Worker('../render-worker.js',{type:'module'})
  function render(g,size){
    return new Promise((resolve,reject)=>{
      renderer.onerror=e=>reject(Error(e.message))
      renderer.onmessage=({data})=>{
        if(data.error)reject(Error(data.error))
        if(data.pixels)resolve(data)
      }
      renderer.postMessage({g,size,job:1})
    })
  }
  async function generate(seed,size=420){
    const t=performance.now()
    const wait=receive()
    worker.postMessage(seed)
    const {graph,...row}=await wait
    const ready=performance.now()
    let pixels
    if(graph){
      try{
        const result=await render(graph,size)
        pixels=result.pixels
        row.backend=result.backend.render.backend
        if(pixels.length!==4*size*size)throw Error('Invalid pixel buffer')
        row.renderMs=performance.now()-ready
      }catch(e){row.error=String(e)}
    }
    row.totalMs=performance.now()-t
    return {row,pixels,graph}
  }
  return {info,generate,close:()=>{worker.terminate();renderer.terminate()}}
}
export async function benchmark(model,count=64,display=()=>{}){
  const rows=[]
  for(let seed=1;seed<=count;seed++){
    const result=await model.generate(seed)
    rows.push(result.row)
    display(result)
  }
  return {info:model.info,rows}
}
