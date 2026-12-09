import {validTitle} from './name-grammar.js?v=unified-dispersion-1';
export const NAMING_VERSION=2;
// Calibrated on the development cases, then checked on separate held-out cases.
// This is a language-likelihood heuristic, not a proof of semantic meaning.
export const MAX_TITLE_NLL=6;
export function likelihoodPrefix(description){return `An abstract artwork shows ${description.toLowerCase()}. Its poetic title is "`;}
export async function scoreTitle(generator,description,title){
 const prefix=likelihoodPrefix(description),n=generator.tokenizer(prefix,{add_special_tokens:false}).input_ids.dims[1];
 const inputs=generator.tokenizer(prefix+title+'".',{add_special_tokens:false});
 const out=await generator.model(inputs);
 try{
  const [,seq,vocab]=out.logits.dims;let total=0,count=0;
  // Score only the continuation, normalized by token count. Stable log-sum-exp
  // avoids overflow. The final punctuation also tests phrase completeness.
  for(let i=n-1;i<seq-1;i++){
   const offset=i*vocab;let max=-Infinity,sum=0;
   for(let j=0;j<vocab;j++)max=Math.max(max,out.logits.data[offset+j]);
   for(let j=0;j<vocab;j++)sum+=Math.exp(out.logits.data[offset+j]-max);
   total+=max+Math.log(sum)-out.logits.data[offset+Number(inputs.input_ids.data[i+1])];count++;
  }
  return count?total/count:Infinity;
 }finally{for(const tensor of Object.values(out))tensor?.dispose?.();}
}
export async function reviewName({description,candidates,replacements=[],fallback},score){
 const safe=candidates.filter(validTitle).slice(0,8);
 for(const batch of [safe,replacements.filter(validTitle).slice(0,8)]){
  let best=null;
  for(const text of batch){const nll=await score(description,text);if(Number.isFinite(nll)&&nll<=MAX_TITLE_NLL&&(!best||nll<best.nll))best={text,nll};}
  if(best)return {text:best.text,source:'model-ranked',version:NAMING_VERSION};
 }
 return {text:validTitle(fallback)?fallback:safe[0]??'Study of Light',source:'grammar',version:NAMING_VERSION};
}
