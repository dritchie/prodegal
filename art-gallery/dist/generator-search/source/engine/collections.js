// Membership references saved artwork IDs; organizing never rewrites artwork.
export function initCollections(state){state.collections??={};state.favoriteFolders??={}}
export function moveFavorite(state,key,folder){initCollections(state);if(!state.favorites[key])return;if(folder&&!state.collections[folder])throw new Error('Collection not found');if(folder)state.favoriteFolders[key]=folder;else delete state.favoriteFolders[key]}
export function deleteCollection(state,folder){delete state.collections[folder];for(const [key,value] of Object.entries(state.favoriteFolders))if(value===folder)delete state.favoriteFolders[key]}
export function collectionItems(state,folder){return Object.entries(state.favorites).filter(([key])=>folder==='all'||(state.favoriteFolders[key]??'')===folder).map(([,g])=>g)}
