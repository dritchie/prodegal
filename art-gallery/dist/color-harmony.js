// Classical hue-wheel harmonies, adapted to the digital HSL wheel.
// See COLOR-HARMONY.md for sources and the limits of these design heuristics.
export const HARMONIES={analogous:[-30,0,30],complementary:[0,180],splitComplementary:[0,150,210],triadic:[0,120,240]};
export const rgbColors=colors=>colors.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
function hexColor(h,s,l){
 const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return l-a*Math.max(-1,Math.min(k-3,9-k,1));};
 return '#'+[f(0),f(8),f(4)].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');
}
export function samplePalette(r=Math.random){
 // Favor neighboring hues; more contrasting harmonies remain available.
 const rules=['analogous','analogous','complementary','splitComplementary','triadic'];
 const rule=rules[Math.floor(r()*rules.length)],baseHue=r()*360,saturation=.42+r()*.26;
 const hues=HARMONIES[rule].map(offset=>(baseHue+offset+360)%360);
 const lightness=[.13+r()*.05,.32+r()*.04,.51+r()*.04,.70+r()*.04,.89+r()*.04];
 const colors=lightness.map((l,i)=>hexColor(hues[i===0||i===4?0:(i-1)%hues.length],saturation*(i===0||i===4?.5:1),l));
 return {version:1,rule,baseHue,hues,saturation,lightness,colors};
}
export function assignPalette(g,r=Math.random,palette=samplePalette(r)){
 g.colorPalette=palette;
 // Sample the palette first; assignments only reuse its five swatches. Keep
 // the dark/light endpoints so every material retains a useful tonal range.
 const ramp=()=>{const middle=palette.colors.slice(1,4);for(let i=middle.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[middle[i],middle[j]]=[middle[j],middle[i]];}return [palette.colors[0],...middle,palette.colors[4]];};
 const visit=value=>{if(!value||typeof value!=='object')return;
  if(value.layers){value.colorPalette=palette;for(const layer of value.layers)layer.colors=ramp();}
  if(value.variation==='alternate')value.colors=ramp();
  for(const [key,child] of Object.entries(value))if(!['colorPalette','colors','artwork'].includes(key))visit(child);
 };
 visit(g);
 // Recolored ancestors are new node values. Scope their identities to this
 // artwork so persistence cannot deduplicate them with differently colored
 // ancestors in other saved graphs. Keep the public root ID unchanged.
 if(g.graph){const root=g.graph.root,keys=Object.fromEntries(Object.keys(g.graph.nodes).map(key=>[key,key===root?key:`${key}@${root}`]));
  g.graph.nodes=Object.fromEntries(Object.entries(g.graph.nodes).map(([key,node])=>[keys[key],node.kind==='source'?node:{...node,a:keys[node.a],b:keys[node.b]}]));
 }
 return g;
}
