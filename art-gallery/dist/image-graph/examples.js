export const solid=(...color)=>({op:'solidColor',color});
export const constant=value=>({op:'constant',value});
export const paint=(field,palette,alpha=1)=>({op:'applyPalette',palette,field,alpha});
export const over=(foreground,background,mask=constant(1),blend='normal')=>({op:'composite',foreground,background,mask,opacity:1,blend});
export const art=image=>({version:2,fieldFormat:'literal-v1',seed:781,image});
export const waves={op:'waves',seed:88,frequency:4};
const gyroid={op:'gyroid',seed:38,frequency:12};
const cells={op:'cells',seed:89,siteCount:17,distanceMode:'nearest'};
const paper=solid(.94,.87,.68),ink=solid(.05,.09,.17);
const contour={op:'contours',palette:4,field:waves,frequency:.13,lineWidth:.16,lineSharpness:9};
const left=over(contour,ink);
const right=over(paint(gyroid,7),paper,cells);
const cut={op:'shapes',shape:'circle',x:.47,y:.48,radius:.32,softness:.006,profile:'soft'};
export const warps=['twist','bend','wave','pinch'].map(type=>({type,amount:.45,frequency:.35}));
const deform=n=>paint({op:'deform',a:gyroid,warps:warps.slice(0,n)},3);
export const examples=[
 ['Independent backgrounds',left,over(contour,paper),'The contour field stays fixed while the background changes from navy to sand.'],
 ['Composite branches',right,over(left,right,cut),'The circular mask composites two independent subgraphs. The exterior is unchanged.'],
 ['Literal masks',over(paint(gyroid,7),ink,constant(0)),over(paint(gyroid,7),ink,waves),'A zero mask reveals only the background. The second mask uses the scalar field directly.'],
 ['Coordinate maps',deform(3),deform(4),'The second program adds a fourth coordinate map before sampling the field.']
];
