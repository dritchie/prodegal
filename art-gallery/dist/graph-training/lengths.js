const data=await Promise.all(['','e2/','e3/','e4/','e5/','e6/','e7/','e8/','e9/','e10/','e11/','e12/'].map(async p=>(await fetch(p+'review.json')).json()));
const edges=[0,128,256,512,1024,Infinity];
const pct=n=>(100*n).toFixed(1)+'%';
const table=t=>{
 const rows=data.map(a=>a.filter(r=>r.temp===t));
 const groups=rows.map(a=>edges.slice(0,-1).map((lo,j)=>a.filter(r=>r.length>=lo&&r.length<edges[j+1])));
 return '<h3>Temperature '+t+'</h3><div class="scroll"><table><tr>'+['Epoch','Mean tokens','<128','128–255','256–511','512–1023','1024+','Adjusted','Actual'].map(k=>'<th>'+k+'</th>').join('')+'</tr>'+
 rows.map((a,i)=>{
  const rates=groups[i].map(g=>g.filter(r=>r.stage==='rendered').length/g.length);
  const adjusted=rates.reduce((s,v,j)=>s+v*groups[0][j].length,0)/a.length;
  return '<tr>'+[i+1,Math.round(a.reduce((s,r)=>s+r.length,0)/a.length),...rates.map((v,j)=>pct(v)+' ('+groups[i][j].length+')'),pct(adjusted),pct(a.filter(r=>r.stage==='rendered').length/a.length)].map(x=>'<td>'+x+'</td>').join('')+'</tr>';
 }).join('')+'</table></div>';
};
document.querySelector('#lengths').innerHTML='<h2>Render rate by generated length</h2><p>Counts in parentheses are all draws in that range. Adjusted rates use the first epoch’s mix of lengths. This is descriptive because a generation error can itself change the length.</p>'+table(1)+table(.85);
