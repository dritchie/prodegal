// Authored color/value progressions: dark ground, body, accent, light, highlight.
// These are generation priors, not changes to the rendering of saved artworks.
export const PALETTE_DESIGNS=[
 ['ink-gold',['#101719','#303d3c','#80704b','#c5ae74','#eee6cc']],
 ['porcelain',['#111d2b','#294359','#607e91','#bdced2','#f4eee2']],
 ['ember',['#140f1c','#432032','#9c3d36','#e58b52','#ffe2ad']],
 ['amethyst',['#100f1c','#30263f','#655378','#ab94b2','#e9dce5']],
 ['copper',['#131d20','#30484a','#96715a','#d2aa7d','#f1e2c6']],
 ['verdigris',['#102326','#28534f','#588779','#b0c2a0','#ede8cf']],
 ['wine-paper',['#1f1422','#592b43','#a55b68','#d8a4a1','#f1e0d1']],
 ['deep-sea',['#0c1729','#173b57','#247c8b','#8bc2c2','#e3ecdc']],
 ['ochre',['#201c19','#524333','#a67c3e','#d4b572','#f0e2b8']],
 ['slate',['#151a24','#374151','#6c7888','#b4c0c8','#eeeae1']],
 ['indigo-saffron',['#14182b','#343b64','#797e97','#c9b37e','#f3dfb0']],
 ['rust-ice',['#161d2a','#364c61','#8b7f7c','#d3a78b','#f4e4cf']],
 ['moss',['#161e1b','#394b3e','#788568','#bdbb8e','#eee4c5']],
 ['night-rose',['#141a2b','#394363','#85798e','#c9a4ae','#f0dfe1']],
 ['charcoal-vermilion',['#1c1d20','#4b3d3c','#a95042','#da9a77','#f2ddbd']],
 ['violet-celadon',['#181625','#40384e','#7d7185','#b8c6b1','#e9ecda']]
].map(([name,colors])=>({name,colors,category:'tonal'}));
export const MULTIHUE_DESIGNS=[
 ['tide-and-ember',['#142333','#246a77','#ca7768','#e5bd78','#f5edcf']],
 ['orchid-and-jade',['#241c35','#565080','#519d91','#d5bd8c','#f4e9d4']],
 ['cobalt-coral',['#171e3c','#345f9b','#c57589','#e5bb92','#f7ebd6']],
 ['peacock-copper',['#182c34','#347d7c','#b88163','#d5c19a','#f4eedc']],
 ['plum-citron',['#271d34','#784267','#aa9155','#c2ce9a','#f0edd5']],
 ['marine-poppy',['#192839','#3c7180','#c67556','#dbb987','#f5e9ca']],
 ['iris-apricot',['#24223d','#6c5598','#ba849c','#e7b990','#f8ebd3']],
 ['pine-rose',['#1b2c31','#386d68','#ae7c92','#d9b6a4','#f3e8d5']],
 ['ultramarine-gold',['#162443','#365f9d','#a88666','#e2c36d','#f6edca']],
 ['aubergine-turquoise',['#271c34','#724e72','#579ea1','#c0c79b','#f1ead1']],
 ['terracotta-sage',['#30252e','#95574d','#9a9f7b','#dac898','#f4ebd3']],
 ['lagoon-rose-gold',['#132d3a','#26798a','#ba8596','#dbbd7d','#f3ecd2']]
].map(([name,colors])=>({name,colors,category:'multihue'}));
export const MONOCHROME_DESIGNS=[
 ['graphite',['#080808','#303030','#707070','#b0b0b0','#eeeeee']],
 ['silver',['#181818','#505050','#909090','#cccccc','#ffffff']],
 ['charcoal',['#000000','#242424','#626262','#a2a2a2','#dedede']],
 ['newsprint',['#161616','#444444','#808080','#bcbcbc','#fafafa']]
].map(([name,colors])=>({name,colors,category:'monochrome'}));
export const NEUTRAL_COLOR_DESIGNS=[
 ['black-cobalt-gold',['#000000','#254b78','#6c9a9a','#e0bb68','#ffffff']],
 ['black-vermilion',['#000000','#67343e','#cc6851','#d6bf94','#f5f5f5']],
 ['graphite-turquoise',['#080808','#414141','#278f99','#b8c2a0','#ffffff']],
 ['silver-rose',['#000000','#494949','#aa748b','#d9baaa','#f5f5f5']],
 ['ink-jade-coral',['#000000','#315d59','#b77d6d','#e1c49d','#ffffff']],
 ['black-violet-amber',['#000000','#5a477a','#bd8178','#e7c179','#ffffff']],
 ['charcoal-cyan',['#101010','#334a62','#559dab','#cacaca','#ffffff']],
 ['black-scarlet-cream',['#000000','#713b3b','#c87b62','#c9c9c9','#ffffff']]
].map(([name,colors])=>({name,colors,category:'neutral-color'}));
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const gamma=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;
export function toLab(hex){const [r,g,b]=[1,3,5].map(i=>linear(parseInt(hex.slice(i,i+2),16)/255));const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];}
function fromLab([L,a,b]){const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;return '#'+[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s].map(v=>Math.round(Math.max(0,Math.min(1,gamma(v)))*255).toString(16).padStart(2,'0')).join('');}
export function designedPalette(r){
 const choice=r(),collection=choice<.05?MONOCHROME_DESIGNS:choice<.35?NEUTRAL_COLOR_DESIGNS:choice<.7?MULTIHUE_DESIGNS:PALETTE_DESIGNS;
 const design=collection[Math.floor(r()*collection.length)],angle=(r()-.5)*.14,chroma=.88+r()*.24,lift=(r()-.5)*.025;
 const colors=design.colors.map(hex=>{let [L,a,b]=toLab(hex);if(design.category==='monochrome'||hex.slice(1,3)===hex.slice(3,5)&&hex.slice(3,5)===hex.slice(5,7)){if(hex==='#000000'||hex==='#ffffff')return hex;a=0;b=0;}return fromLab([L+lift,(a*Math.cos(angle)-b*Math.sin(angle))*chroma,(a*Math.sin(angle)+b*Math.cos(angle))*chroma]);});
 return {version:2,model:'authored-perceptual',design:design.name,category:design.category,colors,lightness:colors.map(c=>toLab(c)[0])};
}
