fetch('tradeoff.json').then(r=>r.json()).then(rows=>{
 const f=x=>x.toFixed(2),pct=x=>(100*x).toFixed(1)+'%'
 const target=document.getElementById('quality')
 target.innerHTML='<h2>Iteration 64 · fresh comparison</h2><p>Across 192 paired seeds, mean ArtiCLIP rose from 50.83 to 54.28 and the number scoring 60 or above rose from 23 to 48. Mean nodes rose from 5.32 to 8.73 with 124 options in both libraries. All three variety measures held up. The new sampler chooses a rendering family before ranking, reduces the node penalty and scales hue, chroma and neutral weights to 35%.</p><p><button data-iteration="62">View baseline</button> <button data-iteration="67">View candidate</button> <a download href="quality-candidate.zip">Download iteration 64</a></p><h2>When is more complexity worth it?</h2><p>Each doubling of mean nodes costs 2 ArtiCLIP points. Each doubling of discrete library options costs 1 point. Costs scale logarithmically and add together. Smaller graphs and libraries incur no charge. These are provisional values based on the original score standard deviation of 7.82.</p><p>Color, image and graph distances use the same definitions as the earlier audit. Each variety measure must retain at least 95% of its matched baseline. A positive margin means the score gain exceeds the cost. The interval uses 10,000 paired bootstrap samples, recalculating the cost each time. Half and double show sensitivity to both prices.</p>'
 for(const base of new Set(rows.map(r=>r.baseline))){
 target.innerHTML+='<h3>'+(base===81?'Expanded development · compared with iteration 81 (512 seeds)':base===77?'Fresh audit · 78 vs 77 (192 seeds)':base===31?'Development · compared with iteration 31':base===64?'Further development · compared with iteration 64':base===62?'Fresh seeds · compared with the balanced generator':'New audit · compared with iteration 64')+'</h3><div class="table-scroll"><table><thead><tr>'+['Iteration','Score','60+','Nodes','Options','Gain','Cost','Margin [95% interval]','Half cost','Double cost','Color retained','Image retained','Graph retained','Pass'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.filter(r=>r.baseline===base).map(r=>'<tr><td><button data-iteration="'+r.iteration+'">'+r.iteration+'</button></td>'+[f(r.score),pct(r.over60),f(r.nodes),r.options,f(r.gain),f(r.cost),f(r.net)+' ['+r.interval.map(f).join(', ')+']',f(r.half),f(r.double),...r.retention.map(pct),r.passes?'Yes':'No'].map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 }
})

async function pairedReview(){
 const ids=await (await fetch('changed-pairs.json')).json()
 const panel=document.createElement('section')
 panel.innerHTML=`<h2>Iteration 76 · 192 fresh seeds</h2>
 <p>Mean ArtiCLIP rose from 54.17 to 55.25. The number scoring 60 or higher rose from 49 to 58. Mean graph size rose from 9.17 to 9.83 nodes. Both libraries have 124 options.</p>
 <p>After costs, the gain was 0.88 points (95% interval 0.42 to 1.42). Color, image and graph separation retained 99.1%, 95.5% and 98.2%. Image separation is close to the 95% floor and uses only the first 48 draws.</p>
 <p>Of 22 gradient or atmospheric draws, 15 used flow strokes and seven retained soft shading with a curved deformation. The other 170 images were identical. The audit grids include every changed pair. Select an image to inspect its graph.</p>
 <p><a href="mixed-candidate.zip" download>Download iteration 76</a> · <a href="tradeoff.json" download>Comparison data</a></p>
 <details><summary>Compare all 22 changed pairs</summary><div class="paired-review"></div></details>`
 document.getElementById('quality').before(panel)
 const grid=panel.querySelector('.paired-review')
 grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:24px'
 for(const j of ids){
  const pair=document.createElement('div')
  pair.style.cssText='display:flex;gap:6px'
  for(const i of [77,78]){
   const row=window.GENERATOR_SEARCH.iterations.find(x=>x.config.iteration===i).rows[j]
   const button=document.createElement('button')
   button.style.cssText='width:50%;height:auto;padding:4px;white-space:normal'
   button.innerHTML=`<img loading="lazy" width="512" height="512" style="width:100%;height:auto" src="iterations/${i}/${row.image}" alt="Seed ${row.seed}"><br>${i===77?'Before':'After'} · ${row.artclip.toFixed(1)} · ${row.nodes} nodes`
   button.onclick=async()=>{document.getElementById('iteration').value=String(i);await selectIteration();await inspect(row.id)}
   pair.append(button)
  }
  grid.append(pair)
 }
}
pairedReview()

function expandedReview(){
 const runs=[81,82,83,84].map(i=>window.GENERATOR_SEARCH.iterations.find(r=>r.config.iteration===i))
 if(runs.some(r=>!r))return
 const panel=document.createElement('section')
 panel.innerHTML=`<h2>Expanded development · 512 paired seeds</h2>
 <p>Iteration 82 repeated recipe 76 and raised mean ArtiCLIP from 54.06 to 54.97. Graphs grew from 8.92 to 9.44 nodes, and scores of 60 or higher rose from 130 to 148. After costs the gain was 0.75 points (95% interval 0.44 to 1.10). It retained 98.6% of color separation, 98.0% of image separation and 100% of graph separation. The three recipes are close. Iteration 84 preserves more sparse line work.</p>
 <p>All 512 seeds count toward score, cost and variety. The soft-field rule applies to 44 of them. The other 468 share the control render and score. Compare separation within this group because earlier nearest-neighbor estimates used 48 draws.</p>
 <details><summary>Compare all 44 eligible seeds across four recipes</summary>
 <p>From left to right, the control (81), two-thirds flow (82), flow and contours (83), and half flow (84). The remaining soft fields in each variant use curl. Select an image to inspect its graph.</p>
 <div class="expanded-grid"></div></details>`
 document.getElementById('quality').before(panel)
 const grid=panel.querySelector('.expanded-grid')
 grid.style.cssText='display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px 4px;max-width:950px'
 for(const [j,ref] of runs[0].rows.entries()){
  if(!['gradient','atmosphere'].includes(ref.choices.appearance))continue
  for(const run of runs){
   const i=run.config.iteration,row=run.rows[j]
   const button=document.createElement('button')
   button.style.cssText='width:100%;height:auto;padding:3px;white-space:normal'
   button.innerHTML=`<small>#${i} · ${row.seed}</small><img loading="lazy" width="224" height="224" style="width:100%;height:auto" src="iterations/${i}/${row.image}" alt="Seed ${row.seed}"><br>${row.artclip.toFixed(2)} · ${row.nodes} nodes`
   button.onclick=async()=>{document.getElementById('iteration').value=String(i);await selectIteration();await inspect(row.id)}
   grid.append(button)
  }
 }
}
expandedReview()
