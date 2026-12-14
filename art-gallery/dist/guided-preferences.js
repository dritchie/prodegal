import {fragmentLibrary,fragmentTerms} from './gallery/fragments.js';
import {TERMS,emptyModel,features,legacyPaletteFeatures} from './gallery-generator.js';
import {id} from './hybrid-genome.js?v=warp-distance-1';
export function pairwiseRows(rows){const pairs=[];for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){if(rows[i].vote===rows[j].vote)continue;const [a,b]=rows[i].vote>rows[j].vote?[rows[i],rows[j]]:[rows[j],rows[i]];const x={};for(const k of new Set([...Object.keys(a.features),...Object.keys(b.features)])){const d=(a.features[k]??0)-(b.features[k]??0);if(d)x[k]=d;}pairs.push(x);}return pairs;}
// Keep board intent stable. Merely displaying a variant provides no
// evidence about preference. Count the source vote only once.
function sourceWeights(state,library){
 const result={};
 for(const f of library){
  const votes=f.sources.map(k=>state.votes[k]?.vote??0).filter(Boolean);
  const vote=votes.length?votes.reduce((s,v)=>s+v,0)/votes.length:0;
  const strength=1.5+.8*vote;
  const group=f.components.length>1;
  if(group)result[f.key]=strength/2;
  for(const p of f.components){
   const value=group?strength/(2*f.components.length):strength;
   if(Math.abs(value)>Math.abs(result[p.key]??0))result[p.key]=value;
  }
 }
 return result;
}
export function fitPreferences(rounds,{iterations=240,regularization=.15,library=[],prior={}}={}){
 const terms=[...TERMS,...fragmentTerms(library)];
 // Keep past interaction terms as nuisance variables when a group is
 // dissolved. Otherwise refitting would attribute the entire interaction
 // to the remaining individual parts.
 const visible=terms.length;
 const known=new Set(terms.map(t=>t.id));
 for(const {rows} of rounds)for(const {features} of rows)for(const id in features){
  if(id.startsWith('fragment:')&&!known.has(id)){
   terms.push({id,penalty:id.startsWith('fragment:group:')?2:4});
   known.add(id);
  }
 }
 // Compile sparse feature differences once. The inner loop runs 240
 // times, so avoid rebuilding Object.entries and hashing every term there.
 const index=new Map(terms.map((t,i)=>[t.id,i]));
 const groups=rounds.map(r=>pairwiseRows(r.rows)).filter(p=>p.length).map(pairs=>
  pairs.map(x=>{
   const entries=Object.entries(x).filter(([k])=>index.has(k));
   return {indices:entries.map(([k])=>index.get(k)),values:entries.map(([,v])=>v)};
  }));
 const center=Float64Array.from(terms,t=>prior[t.id]??0);
 const w=center.slice(),grad=new Float64Array(terms.length);
 const rate=.2/(groups.length+3*regularization);
 for(let epoch=0;epoch<iterations;epoch++){
  for(let i=0;i<w.length;i++)grad[i]=regularization*terms[i].penalty*(w[i]-center[i]);
  for(const pairs of groups)for(const {indices,values} of pairs){
   let z=0;
   for(let i=0;i<indices.length;i++)z+=w[indices[i]]*values[i];
   const error=-1/(1+Math.exp(Math.max(-40,Math.min(40,z))));
   for(let i=0;i<indices.length;i++)grad[indices[i]]+=error*values[i]/pairs.length;
  }
  for(let i=0;i<w.length;i++)w[i]-=rate*grad[i];
 }
 const weights=Object.fromEntries(terms.slice(0,visible).map((t,i)=>[t.id,w[i]]));
 return {version:1,weights,galleries:groups.length,pairs:groups.reduce((n,p)=>n+p.length,0),completedGalleries:rounds.length,regularization};
}
export function learningState(state){const learning=state.guidedLearning??={version:1,featureVersion:2,rounds:[],model:emptyModel()};if((learning.featureVersion??1)<2){for(const round of learning.rounds)for(const row of round.rows){const choices={};for(const [key,value]of Object.entries(row.features))if(value&&/^(palette|ground):/.test(key)){const [category,choice]=key.split(':');choices[category]=choice;}row.features={...Object.fromEntries(Object.entries(row.features).filter(([key])=>!/^(palette|ground):/.test(key))),...legacyPaletteFeatures(choices)};}learning.model=fitPreferences(learning.rounds);learning.featureVersion=2;}return learning;}
// Rebuild the library from active Mixing Board entries, never from bookmarks or prior traces.
// Keep the actual graph payloads out of the persisted regression model.
export function sessionModel(state){
 const library=fragmentLibrary(state);
 const learning=learningState(state);
 // A newly recognized recipe may have no weight in a saved fit even
 // when the session already uses the current feedback format.
 const terms=fragmentTerms(library);
 if(library.length&&(learning.model.boardFeedback!==4||
    terms.some(t=>!Object.hasOwn(learning.model.weights,t.id))))return refit(state,learning,library);
 return {...learning.model,library,fragmentTerms:terms};
}
function refit(state,learning,library=fragmentLibrary(state)){
 learning.model=fitPreferences(learning.rounds,{library,prior:sourceWeights(state,library)});
 learning.model.boardFeedback=4;
 return {...learning.model,library,fragmentTerms:fragmentTerms(library)};
}
export function completeGallery(state,batch,renderedIds){const learning=learningState(state),rows=batch.filter(g=>g.generationTrace?.version===1&&(!renderedIds||renderedIds.has(id(g)))).map(g=>({id:id(g),features:features(g.generationTrace.choices,g.generationTrace.grammarVersion??1),vote:state.votes[id(g)]?.vote??0}));if(!rows.length)return sessionModel(state);const key=batch.map(id).join('|');const record={key,rows};const index=learning.rounds.findIndex(r=>r.key===key);if(index<0)learning.rounds.push(record);else learning.rounds[index]=record;return refit(state,learning);}
export function reviseCompletedVotes(state){const learning=learningState(state);for(const r of learning.rounds)for(const row of r.rows)row.vote=state.votes[row.id]?.vote??0;return refit(state,learning);}

// A vote in a new collection enters training only on completion. Historical
// revisions, including votes on repeated artworks, take effect immediately.
export function reviseVote(state,key){
 const learning=learningState(state);
 if(learning.rounds.some(r=>r.rows.some(row=>row.id===key)))reviseCompletedVotes(state);
 else if(state.mixingBoard?.some(entry=>entry.active&&id(entry.g)===key))refit(state,learning);
}
