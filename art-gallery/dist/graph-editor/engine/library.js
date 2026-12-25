import {addVariants} from './embedding-names.js?v=4k';
import {packState,unpackState} from './exploration.js?v=embedding-names-2';
import {validTitle,validBrief} from './title-pipeline.js?v=embedding-names-2';
import {id,isProgram,validateProgram} from './hybrid-genome.js?v=warp-distance-1';
export function exportLibrary(state){return {format:'prodegal-library',version:1,exportedAt:new Date().toISOString(),library:packState({generation:1,rounds:[],votes:{},favorites:state.favorites,collections:state.collections??{},favoriteFolders:state.favoriteFolders??{},descriptors:{},titleAdditions:state.titleAdditions??{},titles:Object.fromEntries(Object.entries(state.titles??{}).filter(([key])=>Object.hasOwn(state.favorites,key)))})}}
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
export function importLibrary(state,text){
 const data=JSON.parse(text,(key,value)=>{if(['__proto__','constructor','prototype'].includes(key))throw new Error('Invalid backup key.');return value});
 if(data?.format!=='prodegal-library'||data.version!==1)throw new Error('Choose a ProDeGal library backup (version 1).');
 const raw=data.library;
 if(raw?.format!==3||!Array.isArray(raw.favorites)||!object(raw.catalog)||!object(raw.nodes)||!object(raw.collections)||!object(raw.favoriteFolders))throw new Error('Incomplete library backup.');
 // Ignore exploration/feedback fields: backups restore the saved library only.
 const incoming=unpackState({...raw,rounds:[],votes:[]});
 for(const [key,g] of Object.entries(incoming.favorites)){
  if(!object(g)||!Number.isFinite(g.seed)||id(g)!==key)throw new Error('Invalid artwork in backup.');
  if(isProgram(g))validateProgram(g);else if(!Number.isInteger(g.family)||!Number.isInteger(g.palette))throw new Error('Invalid legacy artwork.');
 }
 for(const [key,folder] of Object.entries(incoming.collections))if(!key||['all'].includes(key)||!object(folder)||typeof folder.name!=='string'||!folder.name.trim()||folder.name.length>80)throw new Error('Invalid collection in backup.');
 for(const [key,folder] of Object.entries(incoming.favoriteFolders))if(!Object.hasOwn(incoming.favorites,key)||typeof folder!=='string'||!Object.hasOwn(incoming.collections,folder))throw new Error('Invalid collection membership.');
 if(raw.titles!==undefined&&(!object(raw.titles)||Object.entries(raw.titles).some(([key,record])=>!Object.hasOwn(incoming.favorites,key)||!object(record)||!validTitle(record.text))))throw new Error('Invalid saved title.');
 const next={...state,titleAdditions:structuredClone(state.titleAdditions??{}),titles:{...state.titles},favorites:{...state.favorites},collections:{...state.collections},favoriteFolders:{...state.favoriteFolders}},folderMap={};let added=0;
 if(incoming.titleAdditions!==undefined){
  if(!object(incoming.titleAdditions))throw Error('Invalid title additions.');
  for(const [seed,titles] of Object.entries(incoming.titleAdditions)){
   if(!Array.isArray(titles)||!titles.every(validTitle))throw Error('Invalid title additions.');
   addVariants(next.titleAdditions,Number(seed),titles);
  }
 }
 for(const [key,folder] of Object.entries(incoming.collections)){
  let target=key,n=1;while(Object.hasOwn(next.collections,target)&&next.collections[target].name!==folder.name)target=`${key}-import-${n++}`;
  next.collections[target]={name:folder.name};folderMap[key]=target;
 }
 for(const [key,g] of Object.entries(incoming.favorites)){
  // Existing favorites and their current organization always win on duplicates.
  if(Object.hasOwn(next.favorites,key))continue;
  next.favorites[key]=g;if(incoming.titles?.[key])next.titles[key]={text:incoming.titles[key].text,source:'saved',version:incoming.titles[key].version??2,...(Number.isInteger(incoming.titles[key].sourceSeed)?{sourceSeed:incoming.titles[key].sourceSeed}:{}),...(validBrief(incoming.titles[key].brief)?{brief:incoming.titles[key].brief}:{})};added++;const folder=incoming.favoriteFolders[key];if(folder)next.favoriteFolders[key]=folderMap[folder];
 }
 return {state:next,added,duplicates:Object.keys(incoming.favorites).length-added};
}
