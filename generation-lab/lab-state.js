import {TERMS,emptyModel} from '../art-gallery/dist/gallery-generator.js';
export function effectiveModel(gallery=emptyModel(),overrides={}){return {...gallery,weights:{...gallery.weights,...overrides}};}
export function setOverride(overrides,id,value){if((!TERMS.some(t=>t.id===id)&&!/^fragment:(group|geometry|transform|mask|ink|palette|material|image):[a-f0-9]{16}$/.test(id))||!Number.isFinite(value)||Math.abs(value)>8)throw new Error('Enter a weight between -8 and 8.');return {...overrides,[id]:value};}
