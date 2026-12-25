import {setOverride} from './generation-lab/lab-state.js';
export const GUIDED_SETTINGS_KEY='prodegal-guided-settings-v1';
export const DEFAULT_GUIDED_SETTINGS=Object.freeze({beta:1});
export function validateGuidedSettings(value){const beta=value?.beta;if(typeof beta!=='number'||!Number.isFinite(beta)||beta<0||beta>10)throw new Error('Preference strength (beta) must be between 0 and 10.');
 let overrides={};
 for(const [id,weight] of Object.entries(value.overrides??{}))overrides=setOverride(overrides,id,weight);
 return {beta,overrides};
}
export function loadGuidedSettings(storage){try{return validateGuidedSettings(JSON.parse((storage??globalThis.localStorage).getItem(GUIDED_SETTINGS_KEY)));}catch{return {...DEFAULT_GUIDED_SETTINGS};}}
export function saveGuidedSettings(storage,value){const valid=validateGuidedSettings(value);storage.setItem(GUIDED_SETTINGS_KEY,JSON.stringify(valid));return valid;}
