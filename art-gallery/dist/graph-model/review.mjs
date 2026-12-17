import {start,benchmark} from './bench.mjs'

export function preview({pixels,row},size=180){
  const frame=document.createElement('canvas')
  frame.width=frame.height=420
  frame.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels),420,420),0,0)
  const thumb=document.createElement('canvas')
  thumb.width=thumb.height=size
  thumb.getContext('2d').drawImage(frame,0,0,size,size)
  return thumb.toDataURL('image/webp',0.9)
}
export async function review(count=32){
  const model=await start()
  const images={}
  try{
    const stats=await benchmark(model,count,result=>{
      const {row,pixels}=result
      if(pixels&&!row.error)images[row.seed]=preview(result)
      if(row.seed<=2||row.seed%4===0||row.error)console.log(JSON.stringify(row))
    })
    return {...stats,images}
  }finally{model.close()}
}
