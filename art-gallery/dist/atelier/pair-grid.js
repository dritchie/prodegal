const pad=i=>String(i).padStart(2,'0')
async function get(path){
 const r=await fetch('runs/'+path+'.json')
 if(!r.ok)throw Error('Missing '+path)
 return r.json()
}
function work(folder,i,label){
 const path='runs/'+folder+'/'+pad(i)
 return '<figure><a href="'+path+'.png"><img src="'+path+'.png" width="900" height="900" loading="lazy" alt="'+label+'"></a><figcaption>'+label+'<a href="'+path+'.json" download="'+folder+'-'+pad(i)+'.json">Graph</a></figcaption></figure>'
}
async function render([id,source,folders,names,example,examples]){
 const [pairs,votes]=await Promise.all([get(source+'/pairs'),get(source+'/votes')])
 const section=document.getElementById(id)
 const pair=i=>folders.map((f,k)=>work(f,i,pad(i)+' · '+names[k])).join('')
 section.querySelector('.hero').innerHTML=pair(example)
 const controls=document.createElement('div'),grid=document.createElement('div')
 controls.className='controls'
 grid.className='grid'
 controls.innerHTML='<label for="'+id+'-filter">Show</label><select id="'+id+'-filter"><option value="examples">Examples and weak spots</option><option value="all">All 64 pairs</option><option value="0">Both preferred '+names[0].toLowerCase()+'</option><option value="1">Both preferred '+names[1].toLowerCase()+'</option><option value="novel">Either awarded double credit</option><option value="other">Ties and disagreements</option></select><output></output>'
 section.append(controls,grid)
 const filter=controls.querySelector('select')
 function draw(){
  const cards=[]
  pairs.forEach(({first},i)=>{
   const sides=votes.map(v=>v.choices[i]==='-'?'-':v.choices[i]===first?'0':'1')
   const agree=sides[0]===sides[1]&&sides[0]!=='-'?sides[0]:'other'
   const credit=names.filter((_,k)=>votes.some(v=>v.novel.includes(pad(i)+(k?'AB'[Number(first==='A')]:first))))
   const mode=filter.value
   if(mode!=='all'&&mode!==agree&&!(mode==='examples'&&examples.includes(i))&&!(mode==='novel'&&credit.length))return
   const note=agree!=='other'?'Both preferred '+names[+agree].toLowerCase():sides.every(s=>s==='-')?'Two ties':'No shared preference'
   cards.push('<article><h3>'+pad(i)+'</h3><div class="pair">'+pair(i)+'</div><small>'+note+(credit.length?' · Double credit for '+credit.join(' and ').toLowerCase():'')+'</small></article>')
  })
  grid.innerHTML=cards.join('')
  controls.querySelector('output').textContent=cards.length+' pairs'
 }
 filter.onchange=draw
 draw()
}

export {render,work,get,pad}
