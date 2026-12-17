// Streaming counterpart of transformer/constraints.py (unstructured mode).
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i)
function bytes(x){
  const b=new Uint8Array(8)
  new DataView(b.buffer).setFloat64(0,x)
  return b
}
function* number(p){
  const t=yield p.digits
  if(t>=212&&t<277){
    const base=(t-211)*1000
    yield range(277+Math.max(0,Math.ceil(p.min)-base),277+Math.min(999,Math.floor(p.max)-base))
  }else if(t===3||t===4){
    const lo=bytes(p.min),hi=bytes(Math.min(1,p.max))
    let low=true,high=true
    for(let i=0;i<8;i++){
      const v=(yield range(277+(low?lo[i]:0),277+(high?hi[i]:255)))-277
      low &&= v===lo[i]
      high &&= v===hi[i]
    }
  }
}

export function compile({profile,schema,vocab}){
  const enums=new Map(vocab.enums.map((s,i)=>[s,i+1917]))
  const velocity='fluidChannel:velocity'
  const deform=k=>schema[k]?.fixed.op==='deform'
  const continuation=k=>deform(k)&&schema[k].fixed._compose
  function prepare(op,p){
    const refs=Object.keys(p.ref).map(k=>k==='fluidChannel' &&
      (p.key==='flow'||(op.startsWith('velocity_')&&['a','b'].includes(p.key)))?velocity:k)
    const sizes=p.length&&Object.keys(p.length).map(Number)
    const trie=new Map()
    for(const label of Object.keys(p.enum)){
      const seq=enums.has(label)?[enums.get(label)]:[5,277+label.length,...Array.from(label,c=>277+c.charCodeAt(0))]
      let node=trie
      for(const id of seq){
        if(!node.has(id))node.set(id,new Map())
        node=node.get(id)
      }
    }
    const digits=[]
    if('min' in p){
      const lo=Math.ceil(p.min),hi=Math.floor(p.max)
      digits.push(...range(277+lo,277+Math.min(999,hi)),...range(211+Math.max(1,Math.floor(lo/1000)),211+Math.floor(hi/1000)))
      if(p.real)digits.push(...({outputMin:[10,11],minForkSpacing:[12,13,14],angle:[3],isoLevel:[4]}[p.key]??[]))
      if(p.min===0)digits.push(9)
    }
    return {...p,refs,sizes,trie,digits}
  }
  const ops=vocab.ops.map(([op],i)=>{
    const ports=profile[op].map(p=>prepare(op,p))
    return {op,id:i+32,ports,needs:ports.filter(p=>p.refs.length&&!p.sizes?.includes(0))}
  })
  return function* grammar(){
    const types=[]
    let seeds=0
    while(true){
      const seen=new Set(types.slice(-512))
      const choices=ops.filter(o=>o.needs.every(p=>p.refs.some(k=>seen.has(k)))).map(o=>o.id)
      if(['art','hybrid'].includes(types.at(-1)))choices.push(2)
      const t=yield choices
      if(t===2)return
      const {op,ports}=ops[t-32]
      let output=op
      for(const p of ports){
        const type=r=>types[types.length+1276-r]
        const pipeline=p.key==='pipeline'
        let refs=[],single,end,chain,continuing=false
        if(p.refs.length){
          refs=range(1277,1276+Math.min(types.length,512)).filter(r=>p.refs.includes(type(r)))
          if(pipeline){
            single=refs.filter(r=>!continuation(type(r)))
            chain=refs.filter(r=>deform(type(r)))
            end=chain.filter(r=>!continuation(type(r)))
            if(!end.length)refs=single
          }
        }
        const sizes=p.refs.length&&!refs.length?[0]:p.sizes
        const count=p.sizes?(yield sizes.map(n=>16+n))-16:1
        for(let i=0;i<count;i++){
          if(p.refs.length){
            const last=i===count-1
            const legal=!pipeline?refs:continuing?(last?end:chain):(last?single:refs)
            const r=yield legal
            continuing=pipeline&&continuation(type(r))
          }else if(p.seed){
            if((yield range(1789,1789+Math.min(127,seeds)))===1789+seeds)seeds++
          }else if(p.trie.size){
            let node=p.trie
            while(node.size){
              const id=yield [...node.keys()]
              if(op==='fluidChannel'&&p.key==='channel'&&id===enums.get('velocity'))output=velocity
              node=node.get(id)
            }
          }else yield* number(p)
        }
      }
      types.push(output)
    }
  }
}
