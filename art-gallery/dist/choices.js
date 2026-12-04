import {id} from './hybrid-genome.js';
// Feedback and bookmarks are independent, including removal and session reset.
export function toggleVote(state,g,value){const key=id(g);if(state.votes[key]?.vote===value)delete state.votes[key];else state.votes[key]={g,vote:value}}
export function toggleFavorite(state,g){const key=id(g);if(state.favorites[key]){delete state.favorites[key];if(state.favoriteFolders)delete state.favoriteFolders[key]}else state.favorites[key]=g}
export function resetFeedback(state,firstBatch){state.votes={};state.rounds=[firstBatch];state.generation=1}
export function migrateChoices(state){return {...state,favorites:{}}}
