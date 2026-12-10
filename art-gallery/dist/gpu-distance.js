// Exact non-periodic Euclidean distance to the opposite threshold class.
// Vertical prefix/suffix scans find the nearest site in each column. A min
// hierarchy over columns then prunes the horizontal search using a conservative
// lower bound (minimum vertical distance + distance to the column interval).
// No CPU readback, approximate jump flooding, or fixed search radius.
// Texture samples are Float32, but program thresholds are JS doubles. Round
// upward so >= classifies boundary values exactly as the CPU comparison does.
export function textureThreshold(value){
 const f=new Float32Array([value]);if(f[0]<value){const bits=new Uint32Array(f.buffer);bits[0]+=f[0]<0?-1:1;}return f[0];
}
export function textureDistanceTransform(gpu,source,threshold=.5){
 threshold=textureThreshold(threshold);
 const n=source.n,owned=[],allocate=(size,scalar=false)=>{const t=scalar?gpu.scalar(size):gpu.texture(size);owned.push(t);return t;};
 let columns=allocate(n);
 gpu.draw(`uniform sampler2D source;uniform float threshold;void main(){ivec2 p=ivec2(gl_FragCoord.xy);float y=float(p.y);bool hit=texelFetch(source,p,0).r>=threshold;result=hit?vec4(y,y,-1.e20,1.e20):vec4(-1.e20,1.e20,y,y);}`,columns,{source},{threshold});
 for(let step=1;step<n;step*=2){const next=allocate(n);gpu.draw(`uniform sampler2D source;uniform float stepSize;void main(){ivec2 p=ivec2(gl_FragCoord.xy);int step=int(stepSize),n=textureSize(source,0).x;vec4 v=texelFetch(source,p,0);if(p.y>=step){vec4 a=texelFetch(source,p-ivec2(0,step),0);v.rb=max(v.rb,a.rb);}if(p.y+step<n){vec4 b=texelFetch(source,p+ivec2(0,step),0);v.ga=min(v.ga,b.ga);}result=v;}`,next,{source:columns},{stepSize:step});gpu.free(columns);columns=next;}
 let width=1;while(width<n)width*=2;
 const levels=[],widths=[];
 let level=allocate(Math.ceil(Math.sqrt(width*n)));
 gpu.draw(`uniform sampler2D columns;uniform float width,size,n;void main(){int i=int(gl_FragCoord.y)*int(size)+int(gl_FragCoord.x),x=i%int(width),y=i/int(width);vec2 d=vec2(1.e20);if(x<int(n)&&y<int(n)){vec4 v=texelFetch(columns,ivec2(x,y),0);d=min(abs(vec2(float(y))-v.rb),abs(v.ga-vec2(float(y))));d=min(d*d,vec2(1.e20));}result=vec4(d,0,0);}`,level,{columns},{width,size:level.n,n});gpu.free(columns);
 levels.push(level);widths.push(width);
 while(width>1){const nextWidth=width/2,next=allocate(Math.ceil(Math.sqrt(nextWidth*n)));gpu.draw(`uniform sampler2D source;uniform float width,size,n;vec2 readAt(int i){int s=textureSize(source,0).x;return texelFetch(source,ivec2(i%s,i/s),0).rg;}void main(){int i=int(gl_FragCoord.y)*int(size)+int(gl_FragCoord.x),x=i%int(width),y=i/int(width);result=vec4(y<int(n)?min(readAt(y*int(width)*2+x*2),readAt(y*int(width)*2+x*2+1)):vec2(1.e20),0,0);}`,next,{source:level},{width:nextWidth,size:next.n,n});level=next;width=nextWidth;levels.push(level);widths.push(width);}
 const declarations=levels.map((_,i)=>`uniform sampler2D level${i};`).join(''),reads=levels.map((_,i)=>`${i?'else ':''}if(level==${i}){int k=y*${widths[i]}+x;return texelFetch(level${i},ivec2(k%${levels[i].n},k/${levels[i].n}),0).rg;}`).join('');
 const out=allocate(n,true),depth=levels.length-1;
 gpu.draw(`${declarations}uniform sampler2D source;uniform float threshold;
 vec2 readNode(int level,int x,int y){${reads}return vec2(1.e20);}
 void main(){ivec2 p=ivec2(gl_FragCoord.xy);int n=textureSize(source,0).x;bool inside=texelFetch(source,p,0).r>=threshold;int channel=inside?1:0;
 float best=readNode(0,p.x,p.y)[channel];
 int nodes[${depth+2}],depths[${depth+2}],top=1;nodes[0]=0;depths[0]=${depth};
 while(top>0){top--;int x=nodes[top],level=depths[top],span=1<<level,left=x*span,right=min(n-1,left+span-1);if(left>=n)continue;float dx=float(max(max(left-p.x,p.x-right),0));float bound=readNode(level,x,p.y)[channel]+dx*dx;if(bound>=best)continue;
 if(level==0){best=bound;continue;}
 int nearChild=p.x<left+span/2?x*2:x*2+1,farChild=nearChild==x*2?x*2+1:x*2;
 nodes[top]=farChild;depths[top]=level-1;top++;nodes[top]=nearChild;depths[top]=level-1;top++;
 }
 // CPU reference rounds unsigned distances to Float32 before subtracting half
 // a pixel. Float targets retain that convention to normal shader precision.
 float distance=best>=1.e20?1.4142135623730951:sqrt(best)/float(n);distance=max(0.,distance-.5/float(n));result=vec4(inside?-distance:distance,0,0,0);
 }`,out,{source,...Object.fromEntries(levels.map((t,i)=>['level'+i,t]))},{threshold});
 for(const t of owned)if(t!==out)gpu.free(t);return out;
}
