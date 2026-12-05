const clamp=x=>Math.max(0,Math.min(1,x));
// Three-wavelength thin-film approximation: optical path difference varies
// with film thickness and the refracted incidence angle (not RGB offsets).
export function thinFilm(color,height,dx,dy,amount=.5){const cos=1/Math.sqrt(1+dx*dx+dy*dy),eta=1.4,inside=Math.sqrt(1-(1-cos*cos)/(eta*eta)),thickness=120+height*(350+amount*800),fresnel=.04+.96*(1-cos)**5;return color.map((c,k)=>{const wave=[650,510,440][k],interference=.5+.5*Math.cos(4*Math.PI*eta*thickness*inside/wave);return clamp(c*(.35+.45*cos)+(.15+.55*interference)*(.35+fresnel*.65));});}
export function pigmentGlaze(color,concentration){return color.map(c=>Math.exp(-(1-c)*(.5+concentration*3))*(.65+.35*c));}
export function compositionMask(c,u,v){if(!c)return 1;const dx=u-c.x,dy=v-c.y;let d=Math.hypot(dx,dy);if(c.mode==='diagonal')d=Math.abs(dx*Math.cos(c.angle)+dy*Math.sin(c.angle));if(c.mode==='clusters')d=Math.min(d,Math.hypot(u-(1-c.x),v-(1-c.y))*.8,Math.hypot(u-.5,v-.5)*1.4);let m=1/(1+Math.exp((d-c.radius)/c.softness));if(c.mode==='void')m=1-m;return 1-c.strength+c.strength*m;}
