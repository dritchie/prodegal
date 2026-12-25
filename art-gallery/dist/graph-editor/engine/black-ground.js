// A first masked layer already composites over constant zero. Keep an explicit
// ground while building branches: their coverage and averaged height are inputs.
export function compactBlackGround(g){
 if(g.version!==2||g.composition||!g.layers||g.layers.length<2)return g;
 const [base,paint]=g.layers;
 if(base.treatment!=='applyPalette'||base.field?.op!=='constant'||base.field.value!==0||
    !base.colors?.length||!base.colors.every(color=>color==='#000000')||
    base.mask||base.symmetry||base.pipeline?.length||base.opacity!==1||
    (base.alpha!==undefined&&base.alpha!==1))return g;
 // Contours and non-normal blends have different first-layer behavior.
 if(paint.blend!=='normal'||paint.treatment==='contours')return g;
 if(readsSurface(g.pipeline)||readsSurface(g.effects))return g;
 return {...g,layers:g.layers.slice(1)};
}

function readsSurface(value){
 if(!value||typeof value!=='object')return false;
 if(value.channel==='height'||value.channel==='coverage')return true;
 return Object.values(value).some(readsSurface);
}
