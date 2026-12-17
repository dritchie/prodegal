const $=s=>document.querySelector(s);
const names=['Original','Typed','Earlier experiment'],dirs=['e10','typed','structured'];
const data=await Promise.all(dirs.map(async d=>(await fetch(d+'/review.json')).json()));
const pct=(a,b)=>(100*a/b).toFixed(1)+'%';
const table=(head,rows)=>'<div class="scroll"><table><tr>'+head.map(k=>'<th>'+k+'</th>').join('')+'</tr>'+rows.map(row=>'<tr>'+row.map(k=>'<td>'+k+'</td>').join('')+'</tr>').join('')+'</table></div>';
const stages=['context','syntax','root','ports','reachability','engine','render'];
for(const temp of [1,.85]){
 const groups=data.map(a=>a.filter(r=>r.temp===temp));
 const rows=groups.map((a,i)=>{
  const b=a.filter(r=>r.stage==='rendered'),long=a.filter(r=>r.length>=512);
  return [names[i],a.length,a.filter(r=>!['context','syntax'].includes(r.stage)).length,b.length,pct(b.length,a.length),Math.round(b.reduce((s,r)=>s+r.length,0)/b.length),b.filter(r=>r.length>=512).length+'/'+long.length,b.filter(r=>r.contrast<2.55).length];
 });
 $('#results').innerHTML+='<h2>Temperature '+temp+'</h2>'+table(['Sampler','Draws','Decoded','Rendered','Success','Mean tokens¹','≥512 rendered / drawn','Low contrast¹'],rows);
 $('#errors').innerHTML+='<h3>Temperature '+temp+'</h3>'+table(['Sampler',...stages],groups.map((a,i)=>[names[i],...stages.map(s=>a.filter(r=>r.stage===s).length)]));
}
$('#results').innerHTML+='<small>¹ Successful programs only. Low contrast uses luminance standard deviation below 1% of full scale.</small>';
let page=0;
function show(){
 const [lo,hi]=[[0,Infinity],[0,256],[256,512],[512,Infinity]][$('#len').selectedIndex];
 $('#examples').innerHTML=data.map((a,i)=>{
  const b=a.filter(r=>r.stage==='rendered'&&r.temp===Number($('#temp').value)&&r.length>=lo&&r.length<hi);
  let seed=7981+page;
  for(let j=b.length-1;j>0;j--){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   const k=Math.floor(seed/4294967296*(j+1));[b[j],b[k]]=[b[k],b[j]];
  }
  return '<h3><a href="'+dirs[i]+'/">'+names[i]+'</a> · '+b.length+'</h3><div class="strip">'+b.slice(0,12).map(r=>'<a href="'+dirs[i]+'/'+r.id+'.webp"><img src="'+dirs[i]+'/'+r.id+'.webp" alt="Draw '+(r.index+1)+'">#'+(r.index+1)+' · '+r.length+' tokens</a>').join('')+'</div>';
 }).join('');
}
$('#temp').onchange=$('#len').onchange=()=>{page=0;show()};
$('#next').onclick=()=>{page++;show()};
show();
