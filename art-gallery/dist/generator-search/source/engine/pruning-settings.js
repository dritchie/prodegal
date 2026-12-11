export const PRUNING_SETTINGS_KEY='prodegal-pruning-settings-v1';
export const DEFAULT_PRUNING_SETTINGS=Object.freeze({threshold:.01,ssimThreshold:.975,rmsCap:.02});
export function validatePruningSettings(value){
 const out={};
 for(const key of Object.keys(DEFAULT_PRUNING_SETTINGS)){
  if(typeof value?.[key]!=='number'||!Number.isFinite(value[key])||value[key]<0||value[key]>1)throw new Error('RMS limits must be 0–100% and SSIM must be 0–1.');
  out[key]=value[key];
 }
 if(out.rmsCap<out.threshold)throw new Error('The relaxed RMS limit must be at least the strict RMS limit.');
 return out;
}
export function loadPruningSettings(storage){try{return validatePruningSettings(JSON.parse(storage.getItem(PRUNING_SETTINGS_KEY)));}catch{return {...DEFAULT_PRUNING_SETTINGS};}}
export function savePruningSettings(storage,value){const valid=validatePruningSettings(value);storage.setItem(PRUNING_SETTINGS_KEY,JSON.stringify(valid));return valid;}
