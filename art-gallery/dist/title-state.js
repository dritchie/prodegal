import {id} from './hybrid-genome.js?v=warp-distance-1';
import {legacyPoeticName} from './names.js?v=warp-distance-1';
import {validTitle,validBrief,TITLE_VERSION} from './title-pipeline.js?v=warp-distance-1';
export function initTitles(state){state.titles??={};for(const [key,record] of Object.entries(state.titles)){if(!state.favorites[key]&&record?.version!==TITLE_VERSION)state.titles[key]={text:record?.text,source:'pending',version:TITLE_VERSION};}
 for(const g of Object.values(state.favorites)){const key=id(g),record=state.titles[key];if(!validTitle(record?.text))state.titles[key]={text:legacyPoeticName(g),source:'saved',version:1};else if(record.source!=='pending'||record.version!==TITLE_VERSION)record.source='saved';}}
export function titleFor(state,g){const key=id(g);if(!validTitle(state.titles[key]?.text))state.titles[key]={text:`Untitled ${g.seed}`,source:'pending',version:TITLE_VERSION};return state.titles[key].text;}
export function titleJobs(state,items){return items.filter(g=>{titleFor(state,g);return state.titles[id(g)].source==='pending'}).map(g=>({key:id(g)}));}
export function acceptTitle(state,key,record,manual=false){if(!manual&&state.titles[key]?.source!=='pending'||!validTitle(record?.text)||record.source!=='qwen')return false;state.titles[key]={text:record.text,source:state.favorites[key]?'saved':'qwen',version:TITLE_VERSION,...(validBrief(record.brief)?{brief:record.brief}:{})};return true;}
export function resetUnsavedTitles(state,items){for(const g of items){const key=id(g);if(!state.favorites[key])state.titles[key]={...state.titles[key],text:titleFor(state,g),source:'pending',version:TITLE_VERSION};}}
export function pruneTitles(state){const keep=new Set([...state.rounds.flat(),...(state.mixingBoard??[]).map(item=>item.g),...Object.values(state.favorites),...Object.values(state.votes).map(f=>f.g)].map(id));for(const key of Object.keys(state.titles))if(!keep.has(key))delete state.titles[key];}

export function automaticTitleJobs(state,items,mode){if(mode==='none')return [];return titleJobs(state,items.filter(g=>mode==='all'||(mode==='liked'&&state.votes[id(g)]?.vote===1)||(mode==='favorite'&&!!state.favorites[id(g)])));}
