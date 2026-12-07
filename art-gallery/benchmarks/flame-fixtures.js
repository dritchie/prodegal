export const flameCases=[
 ...[1,17,96,420].map((n,i)=>({n,node:{seed:47+i,detail:i/3}})),
 ...[0,1,2,3,9].map(variation=>({n:96,node:{seed:2147483647,transforms:[{extra:'ignored',variation,y:.2,x:-.1,scale:.65,angle:.73}]}})),
 {n:192,node:{seed:4294967295,transforms:[{angle:0,scale:.9,x:4,y:-4,variation:0},{variation:2,scale:.5,angle:2,x:.1,y:-.2}]}}
];
export const flameGuide=(x,y)=>.5+.4*Math.sin(x*13)*Math.cos(y*17);
