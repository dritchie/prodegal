import {id} from './hybrid-genome.js?v=unified-dispersion-1';
// Feedback and bookmarks are independent, including removal and session reset.
export function toggleVote(state,g,value){const key=id(g);if(state.votes[key]?.vote===value)delete state.votes[key];else state.votes[key]={g,vote:value,reviewedAt:Math.max(Date.now(),...Object.values(state.votes).map(f=>(f.reviewedAt??0)+1))}}
export function toggleFavorite(state,g){const key=id(g);if(state.favorites[key]){delete state.favorites[key];if(state.favoriteFolders)delete state.favoriteFolders[key]}else state.favorites[key]=g}
export function resetFeedback(state,firstBatch){state.votes={};state.rounds=[firstBatch];state.generation=1}
export function migrateChoices(state){return {...state,favorites:{}}}
