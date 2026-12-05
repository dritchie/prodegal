import {validTitle,semanticVocabulary} from '../dist/name-grammar.js';
export const NAMING_VERSION=2;
export function rankMessages(description,candidates){return [
 {role:'system',content:'You select titles for abstract art. Allow understandable poetic metaphors. Reject broken grammar and unrelated titles. Reply with only the number of the best title, or 0 if none fit.'},
 {role:'user',content:'Artwork: Golden stars\n1. Invoice Report\n2. A Constellation in Amber\n3. Of the Stars a\nBest title number:'},
 {role:'assistant',content:'2'},
 {role:'user',content:'Artwork: Flowing blue water\n1. Payroll Schedule\n2. Of a the\nBest title number:'},
 {role:'assistant',content:'0'},
 {role:'user',content:`Artwork: ${description}\n${candidates.map((c,i)=>`${i+1}. ${c}`).join('\n')}\nBest title number:`}
]}
export function parseRank(text,count){const match=String(text).trim().match(/^([0-8])\s*[.)]?$/);return match&&Number(match[1])<=count?Number(match[1]):null}
export function parseRewrite(text,themes){const title=String(text).trim().replace(/^["“]|["”]$/g,'');if(!validTitle(title)||!semanticVocabulary.some(w=>themes.includes(w.theme)&&new RegExp(`\\b${w.word}\\b`,'i').test(title)))return null;return title}
export async function reviewName({description,candidates,themes},generate){
 const choices=candidates.filter(validTitle).slice(0,8),fallback=choices[0]??'Study of Light';
 const choice=parseRank(await generate(rankMessages(description,choices),8),choices.length);
 if(choice>0)return {text:choices[choice-1],source:'model-ranked',version:NAMING_VERSION};
 // Invalid protocol responses do not trigger expensive retries. Only an explicit
 // rejection of every candidate gets one bounded rewrite attempt.
 if(choice===0){const text=parseRewrite(await generate([
  {role:'system',content:'Write one coherent poetic title for an abstract artwork. Use 2 to 8 words. Reply with only the title.'},
  {role:'user',content:description}
 ],24),themes);if(text)return {text,source:'model-rewrite',version:NAMING_VERSION};}
 return {text:fallback,source:'grammar',version:NAMING_VERSION};
}
