import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const out=process.argv[2]||'art-gallery/dist/aesthetic-review';
const read=async name=>JSON.parse(await readFile(`${out}/${name}`,'utf8'));
const manifest=await read('manifest.json'),models=Object.fromEntries(await Promise.all(['artclip','v25','nima','musiq','topiq'].map(async k=>[k,await read(k+'-scores.json')])));
assert.equal(manifest.count,manifest.rows.length);assert.equal(new Set(manifest.rows.map(r=>r.id)).size,manifest.count);
const ranks=values=>{
 const order=values.map((value,i)=>({value,i})).sort((a,b)=>b.value-a.value),result=[];
 for(let i=0;i<order.length;){let j=i+1;while(j<order.length&&order[j].value===order[i].value)j++;for(let k=i;k<j;k++)result[order[k].i]=(i+1+j)/2;i=j;}return result;
};
const validation={};
for(const [key,m]of Object.entries(models)){
 assert.equal(m.results.length,manifest.count);assert.equal(new Set(m.results.map(r=>r.id)).size,manifest.count);
 const scores=new Map(m.results.map(r=>[r.id,r.score]));
 for(const r of manifest.rows){assert.ok(scores.has(r.id));assert.ok(Number.isFinite(scores.get(r.id)));r[key]=scores.get(r.id);}
 const ranked=ranks(manifest.rows.map(r=>r[key]));
 manifest.rows.forEach((r,i)=>{r[key+'Rank']=ranked[i];r[key+'Percentile']=100*(manifest.count-ranked[i])/(manifest.count-1);});
 const maxDiff=xs=>Math.max(...xs.map(r=>Math.abs(r.score-scores.get(r.id))));
 validation[key]={cpuMaxDifference:maxDiff(m.validation.cpu),repeatMaxDifference:maxDiff(m.validation.repeat)};
 assert.ok(validation[key].cpuMaxDifference<.01,`${key} CPU/GPU mismatch`);
 assert.ok(validation[key].repeatMaxDifference<.001,`${key} unstable GPU scores`);
}
// Eight approximately equal-count bins (30 samples each here). Keep tied sizes
// together; minimize squared count deviations across contiguous size groups.
const ordered=[...manifest.rows].sort((a,b)=>a.nodes-b.nodes);
const boundaries=[0];
for(let i=1;i<ordered.length;i++)if(ordered[i].nodes!==ordered[i-1].nodes)boundaries.push(i);
boundaries.push(ordered.length);
const groups=boundaries.length-1,binCount=Math.min(8,groups),target=ordered.length/binCount;
const dp=Array.from({length:binCount+1},()=>Array(groups+1).fill(Infinity));
const previous=Array.from({length:binCount+1},()=>[]);dp[0][0]=0;
for(let k=1;k<=binCount;k++)for(let end=k;end<=groups;end++)for(let start=k-1;start<end;start++){
 const cost=dp[k-1][start]+(boundaries[end]-boundaries[start]-target)**2;
 if(cost<dp[k][end]){dp[k][end]=cost;previous[k][end]=start;}
}
const bins=[];
for(let k=binCount,end=groups;k>0;k--){const start=previous[k][end];bins.unshift(ordered.slice(boundaries[start],boundaries[end]));end=start;}
bins.forEach((peers,index)=>{
 const means=Object.fromEntries(Object.keys(models).map(k=>[k,peers.reduce((sum,x)=>sum+x[k],0)/peers.length]));
 for(const r of peers){
  for(const k of Object.keys(models)){r[k+'SizeMean']=means[k];r[k+'SizeDifference']=r[k]-means[k];}
  r.sizeBin=index+1;r.sizePeers=peers.length;r.sizeMin=peers[0].nodes;r.sizeMax=peers.at(-1).nodes;
 }
});
for(const r of manifest.rows){const bytes=await readFile(`${out}/${r.image}`);assert.equal(createHash('sha256').update(bytes).digest('hex'),r.sha256);assert.ok(JSON.parse(await readFile(`${out}/${r.program}`)).genome);}
const x=manifest.rows.map(r=>r.artclipRank),y=manifest.rows.map(r=>r.v25Rank),avg=xs=>xs.reduce((s,v)=>s+v,0)/xs.length,mx=avg(x),my=avg(y);
const spearman=x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/Math.sqrt(x.reduce((s,v)=>s+(v-mx)**2,0)*y.reduce((s,v)=>s+(v-my)**2,0));
const topN=Math.round(manifest.count*.1),topA=new Set([...manifest.rows].sort((a,b)=>b.artclip-a.artclip).slice(0,topN).map(r=>r.id)),topOverlap=[...manifest.rows].sort((a,b)=>b.v25-a.v25).slice(0,topN).filter(r=>topA.has(r.id)).length;
const report={...manifest,models,validation,spearman,topOverlap};
await writeFile(`${out}/data.js`,`window.AESTHETIC_REPORT=${JSON.stringify(report).replaceAll('<','\\u003c')};\n`);
console.log(JSON.stringify({count:manifest.count,spearman,topOverlap,validation},null,2));
