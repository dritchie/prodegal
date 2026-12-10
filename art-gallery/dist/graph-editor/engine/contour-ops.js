// Convert a segment graph to paths. Junctions end paths rather than inventing
// connections between unrelated branches. Exact generated geometry is retained.
export function segmentContours(segments){
 const points=new Map(),adj=new Map(),edges=[],unique=new Set(),key=p=>p.map(v=>v.toFixed(9)).join(',');
 for(const s of segments){const a=key(s.a),b=key(s.b),pair=[a,b].sort().join('|');if(a===b||unique.has(pair))continue;unique.add(pair);points.set(a,s.a);points.set(b,s.b);const i=edges.length;edges.push([a,b]);for(const k of [a,b]){if(!adj.has(k))adj.set(k,[]);adj.get(k).push(i);}}
 const used=new Set(),out=[];
 function trace(start,first){let at=start,e=first,closed=false;const path=[points.get(at)];while(e!==undefined&&!used.has(e)){used.add(e);const [a,b]=edges[e];at=a===at?b:a;if(at===start){closed=true;break;}path.push(points.get(at));if(adj.get(at).length!==2)break;e=adj.get(at).find(i=>!used.has(i));}if(path.length>=(closed?3:2))out.push({points:path,closed});}
 for(const [k,es]of adj)if(es.length!==2)for(const i of es)if(!used.has(i))trace(k,i);
 for(let i=0;i<edges.length;i++)if(!used.has(i))trace(edges[i][0],i);return out;
}
export function contourSegments(curves,width=.002){return curves.flatMap((c,region)=>c.points.slice(0,c.points.length-(c.closed?0:1)).map((a,i)=>({a,b:c.points[(i+1)%c.points.length],age:0,region,width})));}
// Zhang–Suen thinning preserves line centerlines and junctions in raster inputs.
export function imageContours(values,n,threshold=.25){
 const size=n+2,pixels=new Uint8Array(size*size);for(let y=0;y<n;y++)for(let x=0;x<n;x++)pixels[(y+1)*size+x+1]=values[y*n+x]>=threshold?1:0;
 let changed=true;while(changed){changed=false;for(let pass=0;pass<2;pass++){const remove=[];for(let y=1;y<=n;y++)for(let x=1;x<=n;x++){const i=y*size+x;if(!pixels[i])continue;const p=[pixels[i-size],pixels[i-size+1],pixels[i+1],pixels[i+size+1],pixels[i+size],pixels[i+size-1],pixels[i-1],pixels[i-size-1]],count=p.reduce((a,b)=>a+b,0);if(count<2||count>6)continue;let changes=0;for(let k=0;k<8;k++)if(!p[k]&&p[(k+1)%8])changes++;if(changes!==1)continue;if(pass===0?(p[0]*p[2]*p[4]||p[2]*p[4]*p[6]):(p[0]*p[2]*p[6]||p[0]*p[4]*p[6]))continue;remove.push(i);}for(const i of remove)pixels[i]=0;if(remove.length)changed=true;}}
 const segments=[];for(let y=1;y<=n;y++)for(let x=1;x<=n;x++){const i=y*size+x;if(!pixels[i])continue;for(const [dx,dy]of [[1,0],[0,1],[1,1],[-1,1]]){if(!pixels[i+dy*size+dx])continue;if(dx&&dy&&(pixels[i+dx]||pixels[i+dy*size]))continue;segments.push({a:[(x-1)/n,(y-1)/n],b:[(x+dx-1)/n,(y+dy-1)/n]});}}return segmentContours(segments);
}
// Exact squared Euclidean distance transform via lower envelopes of parabolas.
// O(width * height), with no wraparound at image boundaries.
function unsignedDistance(values,n,threshold=.5){
 const far=1e20,tmp=new Float64Array(n*n),out=new Float32Array(n*n),f=new Float64Array(n),d=new Float64Array(n),v=new Int32Array(n),z=new Float64Array(n+1);let any=false;
 function line(){let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;for(let q=1;q<n;q++){let s;do{s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*q-2*v[k]);if(s<=z[k])k--;else break;}while(k>=0);k++;v[k]=q;z[k]=s;z[k+1]=Infinity;}k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;d[q]=(q-v[k])**2+f[v[k]];}}
 for(let x=0;x<n;x++){for(let y=0;y<n;y++){const hit=values[y*n+x]>=threshold;any||=hit;f[y]=hit?0:far;}line();for(let y=0;y<n;y++)tmp[y*n+x]=d[y];}if(!any)return out.fill(Math.SQRT2);
 for(let y=0;y<n;y++){for(let x=0;x<n;x++)f[x]=tmp[y*n+x];line();for(let x=0;x<n;x++)out[y*n+x]=Math.sqrt(d[x])/n;}return out;
}

// Signed distance to a thresholded image: bright pixels are the interior.
// Half a pixel locates the zero crossing between opposite-class pixel centers.
export function distanceTransform(values,n,threshold=.5){
 const mask=Float32Array.from(values,v=>v>=threshold?1:0),inverse=Float32Array.from(mask,v=>1-v);
 const outside=unsignedDistance(mask,n,.5),inside=unsignedDistance(inverse,n,.5),half=.5/n;
 return Float32Array.from(mask,(v,i)=>v?-Math.max(0,inside[i]-half):Math.max(0,outside[i]-half));
}
