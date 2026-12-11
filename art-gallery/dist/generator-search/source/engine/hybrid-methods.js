// Stable execution keys keep saved artworks intact. Retired recipes are never
// selected for new crossings, but remain available to the compatibility renderer.
export const ACTIVE_HYBRID_METHODS=['shade','relief','multiscale'];
export const HYBRID_METHOD_LABELS={mask:'Mask',shade:'Shade',guided:'Field-guided Filaments',advect:'Cross-advection',relief:'Emboss',multiscale:'Multiscale Synthesis',coupled:'Coupled Growth',effects:'Spatial Effects',grow:'Guided Structural Growth',fracture:'Fracture and Expose',deposit:'Pigment on Substrate',recursive:'Recursive Transformation',iridescent:'Thin-film Material'};
export const isLegacyHybrid=method=>Object.hasOwn(HYBRID_METHOD_LABELS,method)&&!ACTIVE_HYBRID_METHODS.includes(method);
export const hybridMethodLabel=method=>(isLegacyHybrid(method)?'Legacy ':'')+(HYBRID_METHOD_LABELS[method]??method);
