export const TITLE_VERSION=3;
export function validTitle(text){return typeof text==='string'&&text.trim()===text&&text.length>=1&&text.length<=110&&/[\p{L}\p{N}]/u.test(text)&&/^[\p{L}\p{N}\p{M} ,.'’“”"!?():;–—\-/]+$/u.test(text)&&!/[\r\n]/.test(text);}
export function parseTitles(raw){
 const clean=String(raw).replace(/<think>[\s\S]*?<\/think>/gi,'').trim();
 if(/<\/?think>/i.test(clean))return [];
 let lines=clean.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const labelled=lines.filter(s=>/^(?:\*{0,2})?title\s*:/i.test(s));if(labelled.length)lines=labelled;
 const titles=lines.map(s=>s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/,'').replace(/^\*{0,2}title\s*:\s*:?\s*/i,'').replace(/^\*+|\*+$/g,'').replace(/^["“]|["”]$/g,'').trim().replace(/[.;]$/,''));
 // Fail closed on prose or truncation; one bounded repair request can follow.
 if(titles.length<1||titles.length>5||titles.some(t=>!validTitle(t)||t.split(/\s+/).length>12||/^(here (are|is)|these titles|sure\b|observation:)/i.test(t)))return [];
 return [...new Set(titles)];
}
const words=s=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
export function chooseTitle(candidates,recent=[]){
 const prior=recent.map(words),score=t=>{const w=words(t),full=w.join(' ');let penalty=0;for(const old of prior){if(full===old.join(' '))penalty+=100;for(let i=0;i<w.length-1;i++)if(old.some((_,j)=>old[j]===w[i]&&old[j+1]===w[i+1]))penalty+=2;}return penalty;};
 return candidates.map((text,i)=>({text,i,score:score(text)})).sort((a,b)=>a.score-b.score||a.i-b.i)[0]?.text;
}
export async function generateTitle({image,prompts,recent=[]},generate,progress=()=>{},check=()=>{}){
 progress('Describing the artwork…');check();const observation=await generate(prompts.observation,{image,maxTokens:80});check();
 progress('Exploring poetic associations…');const associations=await generate(`${prompts.associations}\n\nImage description: ${observation}`,{maxTokens:160});check();
 progress('Writing a song title…');const titlePrompt=`${prompts.titles}\n\nCreative associations:\n${associations}`;
 let candidates=parseTitles(await generate(titlePrompt,{maxTokens:100}));check();
 if(!candidates.length){candidates=parseTitles(await generate(`${titlePrompt}\n\nReturn only three short title lines, without commentary, headings, or explanations.`,{maxTokens:100}));check();}
 if(!candidates.length)throw new Error('Qwen did not return usable title lines. Adjust the title prompt or retry.');
 return {text:chooseTitle(candidates,recent),source:'qwen',version:TITLE_VERSION,brief:{observation,associations,candidates,prompts:{...prompts}}};
}

export function validBrief(b){return !!b&&['observation','associations'].every(k=>typeof b[k]==='string'&&b[k].length<=12000)&&Array.isArray(b.candidates)&&b.candidates.length<=5&&b.candidates.every(validTitle)&&b.prompts&&['observation','associations','titles'].every(k=>typeof b.prompts[k]==='string'&&b.prompts[k].length<=4000);}

export async function generateVariant({sourceSeed,sourceTitles,currentTitle,recent=[]},generate,progress=()=>{},check=()=>{}){
 if(!Number.isInteger(sourceSeed)||!Array.isArray(sourceTitles)||!sourceTitles.length||!sourceTitles.every(validTitle))throw Error('The matched source and its titles are required.');
 const prompt=`Write one new title about the same underlying subject, conflict, or tension as the existing titles below. The new title should express a distinct implication or perspective within that theme. Use the examples as your guide to tone and phrasing. Use natural English. Avoid copying or lightly rewording an existing title.\n\nExisting titles:\n${sourceTitles.map(t=>'- '+t).join('\n')}\n\nReturn only the title on one line, without numbering, quotes, labels, or explanation.`;
 const key=t=>t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');const used=new Set(sourceTitles.map(key));
 progress('Writing a new title from the matched titles…');check();
 let candidates=[];
 for(let attempt=0;attempt<2&&!candidates.length;attempt++){
  const raw=await generate(prompt+(attempt?'\nYour previous response was unusable or repeated an existing title. Return one distinct title only.':''),{maxTokens:32});check();
  candidates=parseTitles(raw).filter(t=>!used.has(key(t)));
 }
 if(!candidates.length)throw Error('Qwen did not produce a distinct usable title. Try Generate New Title again.');
 return {text:chooseTitle(candidates,recent),source:'qwen',version:TITLE_VERSION,sourceSeed,variants:candidates,variantPrompt:prompt};
}
