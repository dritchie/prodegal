import {TERMS,emptyModel} from '../art-gallery/dist/guided-generation.js';
export function effectiveModel(gallery=emptyModel(),overrides={}){return {...gallery,weights:{...gallery.weights,...overrides}};}
export function setOverride(overrides,id,value){if(!TERMS.some(t=>t.id===id)||!Number.isFinite(value)||Math.abs(value)>8)throw new Error('Enter a weight between -8 and 8.');return {...overrides,[id]:value};}
