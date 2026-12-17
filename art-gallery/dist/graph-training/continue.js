const pct=(s)=> (100*s.rendered/s.n).toFixed(1)+'%';
const cell=(k)=>'<td>'+k+'</td>';
async function refresh(){
 const d=await fetch('continuation.json',{cache:'no-store'}).then(r=>r.json());
 document.querySelector('#more').innerHTML='<h2>Epoch '+d.epoch+' · '+d.status+'</h2><progress max="'+d.steps+'" value="'+d.step+'"></progress><p>Step '+d.step.toLocaleString()+' of '+d.steps.toLocaleString()+' · Latest validation probe '+d.probe.toFixed(5)+'</p><div class="scroll"><table><tr><th>Epoch</th><th>Validation</th><th>Non-numeric</th><th>Numbers</th><th>Operations</th><th>References</th><th>T = 1</th><th>T = 0.85</th></tr>'+
 d.history.map(r=>'<tr>'+[r.epoch,...[r.loss,r.structure,r.numbers,r.ops,r.refs].map(n=>n.toFixed(6)),...r.stats.map(pct)].map(cell).join('')+'</tr>').join('')+
 '</table></div><p>Each row uses the end-of-epoch model. Losses are nats per token on the full validation split. Non-numeric excludes the two number digit ranges. Percentages show the share of all unfiltered draws that rendered, using 1,024 at T = 1 and 512 at T = 0.85.</p>';
 if(!d.end)setTimeout(refresh,30000);
}
refresh();
