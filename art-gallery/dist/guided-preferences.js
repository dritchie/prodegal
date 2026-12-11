import {TERMS,emptyModel,features,utility} from './guided-generation.js';
import {id} from './hybrid-genome.js?v=warp-distance-1';
export function pairwiseRows(rows){const pairs=[];for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){if(rows[i].vote===rows[j].vote)continue;const [a,b]=rows[i].vote>rows[j].vote?[rows[i],rows[j]]:[rows[j],rows[i]];const x={};for(const k of new Set([...Object.keys(a.features),...Object.keys(b.features)])){const d=(a.features[k]??0)-(b.features[k]??0);if(d)x[k]=d;}pairs.push(x);}return pairs;}
export function fitPreferences(rounds,{iterations=240,regularization=.15}={}){
 const groups=rounds.map(r=>pairwiseRows(r.rows)).filter(p=>p.length),weights=Object.fromEntries(TERMS.map(t=>[t.id,0]));
 // Sum of per-gallery mean logistic losses + zero-centered quadratic prior.
 // The interaction has stronger shrinkage. Refit to make changed votes reversible.
 for(let epoch=0;epoch<iterations;epoch++){const grad=Object.fromEntries(TERMS.map(t=>[t.id,regularization*t.penalty*weights[t.id]]));for(const pairs of groups)for(const x of pairs){const z=utility(weights,x),error=-1/(1+Math.exp(Math.max(-40,Math.min(40,z))));for(const k in x)if(k in grad)grad[k]+=error*x[k]/pairs.length;}const rate=.2/(groups.length+3*regularization);for(const k in weights)weights[k]-=rate*grad[k];}
 return {version:1,weights,galleries:groups.length,pairs:groups.reduce((n,p)=>n+p.length,0),completedGalleries:rounds.length,regularization};
}
export function learningState(state){return state.guidedLearning??={version:1,rounds:[],model:emptyModel()};}
export function completeGallery(state,batch,renderedIds){const learning=learningState(state),rows=batch.filter(g=>g.generationTrace?.version===1&&(!renderedIds||renderedIds.has(id(g)))).map(g=>({id:id(g),features:features(g.generationTrace.choices),vote:state.votes[id(g)]?.vote??0}));if(!rows.length)return learning.model;const key=batch.map(id).join('|');const record={key,rows};const index=learning.rounds.findIndex(r=>r.key===key);if(index<0)learning.rounds.push(record);else learning.rounds[index]=record;learning.model=fitPreferences(learning.rounds);return learning.model;}
export function reviseCompletedVotes(state){const learning=learningState(state);for(const r of learning.rounds)for(const row of r.rows)row.vote=state.votes[row.id]?.vote??0;learning.model=fitPreferences(learning.rounds);return learning.model;}
