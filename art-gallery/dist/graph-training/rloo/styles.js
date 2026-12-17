const get=id=>document.getElementById(id);
const area=get('area'),colors=['#72b7e8','#e29970','#b59bda','#e6ca67','#60b6a1'];
const pct=x=>(100*x).toFixed(1)+'%';
const signed=x=>(x>0?'+':'')+x.toFixed(1);
const swatch=i=>'<i style="background:'+colors[i]+'"></i>';
const num=n=>n.toLocaleString('en-US');
let group='all',summary,points=[],selected=null,positions=[];
function detail(index){
 const p=points[index],b=points[0];
 get('selection').textContent=(index?'Updates '+num(p.first)+'–'+num(p.step):'Epoch 10')+' · '+num(p.n)+' renders · '+num(p.topN)+' in the top fifth';
 get('styleRows').innerHTML=summary.names.map((name,i)=>{
  const pair=k=>'<td>'+pct(p[k].share[i])+'</td><td>'+signed(100*(p[k].share[i]-b[k].share[i]))+'</td>';
  return '<tr><td>'+swatch(i)+name+'</td>'+pair('all')+pair('top')+'<td>'+p.mean[i].toFixed(2)+'</td><td>'+signed(p.mean[i]-b.mean[i])+'</td></tr>';
 }).join('');
 const entropy=k=>b[k].entropy.toFixed(3)+' → <b>'+p[k].entropy.toFixed(3)+'</b>';
 get('entropy').innerHTML='Style entropy from epoch 10 to selection · All '+entropy('all')+' &nbsp; · &nbsp; Top fifth '+entropy('top');
 get('cursor').setAttribute('transform','translate('+positions[index]+' 0)');
 area.setAttribute('aria-valuenow',index);
 area.setAttribute('aria-valuetext',get('selection').textContent+' '+summary.names.map((n,i)=>n+' '+pct(p[group].share[i])).join(', '));
}
function draw(){
 if(!points.length)return;
 const w=area.clientWidth,h=area.clientHeight,bottom=h-32,top=8;
 const left=w<550?111:138,right=w-23,base=68;
 const min=points[1].step,max=points.at(-1).step;
 positions=points.map((p,i)=>i?left+(right-left)*(p.step-min)/(max-min||1):base);
 const y=value=>bottom-value*(bottom-top);
 const height=(p,i)=>y(p[group].share.slice(0,i).reduce((sum,x)=>sum+x,0));
 const label=(x,y,text,anchor='middle')=>'<text x="'+x+'" y="'+y+'" fill="#c1c5ce" font-size="12" text-anchor="'+anchor+'">'+text+'</text>';
 let svg='';
 for(let i=0;i<colors.length;i++){
  const edge=k=>points.slice(1).map((p,j)=>positions[j+1]+','+height(p,k));
  const polygon=edge(i).concat(edge(i+1).reverse()).join(' ');
  svg+='<rect x="'+(base-17)+'" width="34" y="'+height(points[0],i+1)+'" height="'+(height(points[0],i)-height(points[0],i+1))+'" fill="'+colors[i]+'"/><polygon points="'+polygon+'" fill="'+colors[i]+'"/>';
 }
 for(const t of [0,.25,.5,.75,1]){
  svg+=label(43,y(t)+4,100*t+'%','end')+'<path stroke="#131619" stroke-opacity=".22" d="M51 '+y(t)+'H'+right+'"/>';
 }
 svg+=label(base,bottom+19,'Base')+label(left,bottom+19,min);
 const spacing=w<550?62:78;
 let prior=left;
 for(let j=2;j<points.length-1;j++){
  const x=positions[j];
  if(x-prior>=spacing&&right-x>=spacing){svg+=label(x,bottom+19,points[j].step);prior=x}
 }
 svg+=label(right,bottom+19,max);
 svg+='<g id="cursor"><path stroke="#121519" stroke-width="3" d="M0 7V'+bottom+'"/><path stroke="white" d="M0 7V'+bottom+'"/><circle cy="7" r="4" fill="white"/></g>';
 area.innerHTML=svg;
 area.setAttribute('aria-valuemax',points.length-1);
 detail(selected??points.length-1);
}
function pick(index){selected=index;detail(index??points.length-1)}
function point(e){
 if(!points.length)return;
 const x=e.clientX-area.getBoundingClientRect().left;
 pick(positions.reduce((a,v,i)=>Math.abs(x-v)<Math.abs(x-positions[a])?i:a,0));
}
area.onpointerdown=point;
area.onpointermove=e=>{if(e.pointerType==='mouse')point(e)};
area.onkeydown=e=>{
 if(!points.length)return;
 const i=selected??points.length-1;
 const actions={ArrowLeft:Math.max(0,i-1),ArrowRight:Math.min(points.length-1,i+1),Home:0,End:null};
 if(Object.hasOwn(actions,e.key)){e.preventDefault();pick(actions[e.key])}
};
get('latestStyle').onclick=()=>{if(points.length)pick(null)};
for(const k of ['all','top'])get(k+'Styles').onclick=()=>{
 group=k;
 for(const choice of ['all','top'])get(choice+'Styles').setAttribute('aria-pressed',choice===group);
 draw();
};
new ResizeObserver(draw).observe(area);
async function refresh(){
 try{
  const response=await fetch('styles.json',{cache:'no-store'});
  if(!response.ok)throw Error();
  summary=await response.json();
  points=[summary.baseline,...summary.windows];
  get('legend').innerHTML=summary.names.map((name,i)=>'<span>'+swatch(i)+name+'</span>').join('');
  const last=points.at(-1);
  const i=last.all.share.map((x,i)=>x-points[0].all.share[i]).reduce((best,v,i,a)=>v>a[best]?i:best,0);
  get('styleStatus').innerHTML='Through update '+num(last.step)+' · '+summary.names[i]+' has the largest share increase, from <b>'+pct(points[0].all.share[i])+'</b> to <b>'+pct(last.all.share[i])+'</b> of all renders and from <b>'+pct(points[0].top.share[i])+'</b> to <b>'+pct(last.top.share[i])+'</b> of top scorers.';
  draw();
 }catch{get('styleStatus').textContent='Waiting for style statistics.'}
}
refresh();setInterval(refresh,20000);
