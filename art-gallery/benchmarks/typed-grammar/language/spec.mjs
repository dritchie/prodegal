// Executable specification. Nothing here reads a training example or port profile.
import {catalog,addedNode,newRecord} from '../../../dist/graph-editor/catalog.js'
import {parameterSchema} from '../../../dist/graph-editor/parameter-schema.js'
import {generatorDisabled} from '../../../dist/graph-editor/generator-controls.js'
import {operationDisabled,inspectorControls,mappingControls,mappingDisabled,warpControls} from '../../../dist/graph-editor/inspector-controls.js'
import {WARP_TYPES} from '../../../dist/coordinate-warps.js'
import {ACTIVE_HYBRID_METHODS,CHANNELS} from '../../../dist/hybrid-genome.js'
import {hybridSettings} from '../../../dist/operation-settings.js'
import {palettes} from '../../../dist/genetics.js'
export const forms=Object.create(null)
const real=(min=-Number.MAX_VALUE,max=Number.MAX_VALUE)=>({type:'number',min,max})
const int=(min,max)=>({...real(min,max),integer:true})
const choice=values=>({type:'enum',values})
const unit=real(0,1),seed=int(0,2147483647),colors={type:'colors'},boundary=choice(['repeat','mirror','clamp'])
export function domain(node,key,value){
 const s=parameterSchema(node,{edit:{key,value,path:[key]}})
 if(!s)throw Error('Undeclared control '+node.op+'.'+key)
 switch(s.type){
 case 'enum':return choice(s.options.filter(x=>!x.disabled).map(x=>x.value))
 case 'resolution':return int(16,2048)
 case 'palette':return int(0,palettes.length-1)
 case 'seed':return seed
 case 'boolean':return choice([false,true])
 case 'vector':return {type:'vector',size:2}
 case 'number':return {...real(Math.max(-Number.MAX_VALUE,s.min),Math.min(Number.MAX_VALUE,s.max)),integer:s.integer}
 default:throw Error(s.type)
 }
}
function domains(node,params,exclude=[]){
 return Object.fromEntries(Object.entries(params).filter(([k])=>!exclude.includes(k)).map(([k,v])=>[k,domain(node,k,v)]))
}
function add(name,kind,inputs,optional,outputs,params,extra={}){
 if(forms[name])throw Error(name)
 forms[name]={kind,inputs,optional,outputs,params,...extra}
}
const pattern=['contourBands','traceFlow','hatching','stipplePattern']
const field={field:'scalar'},image={color:'image'},program={art:'program'}
const stage=(op,params,ports={},optional=Object.keys(ports),extra={})=>
 add('stage/'+op,'stage',{base:'image',...ports},optional,image,params,{op,...extra})
for(const item of catalog){
 const {op,kind}=item,n=addedNode(newRecord(op,1,{}))
 if(['transform','symmetry','deform'].includes(op))continue
 const params=domains(n,inspectorControls(n))
 if(op==='distanceTransform')params.threshold=unit
 if(op==='growth')params.growthBias=real()
 if(op==='fracture')params.fractureBias=unit
 if(op==='branches')params.attractorDensity=unit
 if(op==='shapes')params.frequency=real(0)
 if(op==='warp')Object.assign(params,{maskOffsetX:real(),maskOffsetY:real(),maskDisplacementScale:real(0)})
 if(['growth','branches','tiles','fracture'].includes(op))params.channel=domain(n,'channel','density')
 const inputs={...n.types}
 let outputs=Object.fromEntries(n.outputs.map(k=>[k,n.fields[k].kind]))
 if(kind==='material'){
  outputs={...image,coverage:'scalar',luminance:'scalar'}
  Object.assign(params,{colors,palette:int(0,palettes.length-1)})
  if(op!=='applyPalette'){
   const {colors:_,palette:__,...rest}=params
   stage(op,{...rest,amount:unit},{field:'scalar',mask:'scalar'})
  }
 }
 if(kind==='post'){
  stage(op,params,{mask:'scalar',...op==='chromaticDispersion'?{guide:'scalar'}:{}})
  continue
 }
 if(op==='flame')params.transforms={type:'list',element:{angle:real(),scale:real(),x:real(),y:real(),variation:int(0,3)}}
 if(op==='shapes'){
  // The inspector disables band/spots for its default fill profile.
  const soft={...n,params:{...n.params,profile:'soft',shape:'band'}}
  params.shape=choice([...new Set([...params.shape.values,...domain(soft,'shape','band').values])])
  params.profile=choice(['bands','fill','outline','soft'])
 }
 if(op==='growth')Object.assign(params,{growthVelocity:{type:'vector',size:2},isoLevel:real(),channel:choice(['density','age','region','thickness','orientation'])})
 if(op==='branches')params.branchVelocity={type:'vector',size:2}
 if(op==='linearRemap')for(const key of ['inputMin','inputMax','outputMin','outputMax'])params[key]=real()
 add(op,pattern.includes(op)?'pattern':kind,inputs,item.optional,outputs,params,{op})
 if(n.generic)add(op+'/vector',kind,{a:'vector',b:'vector'},[],{field:'vector'},params,{op,vector:true})
}
const mapNode={op:'transform',params:{mode:'tile'},edit:{kind:'mapping'}}
export const modes=domain(mapNode,'mode','tile').values
for(const mode of modes){
 const p=mappingControls({mode,variation:'alternate'}),node={...mapNode,params:p}
 const controls=preview=>domains({...node,preview},Object.fromEntries(Object.entries(p).filter(([k])=>k!=='mode'&&!mappingDisabled({...node,preview},k))))
 for(const op of ['transform','symmetry']){
  for(const type of op==='transform'?['scalar','vector']:['scalar'])
   add(op+'/'+mode+'/'+type,'map',{a:type},[],{field:type},{...controls({type:'field'})},{op,mode,vector:type==='vector'})
 }
 const params=controls({type:'program'})
 if(params.variation)params.colors=colors
 stage('transform/'+mode,params,{},[],{op:'transform',mode})
}
for(const type of WARP_TYPES){
 const p=warpControls({type}),params={...domains({op:'deform',params:p,edit:{kind:'warp'}},p,['type']),boundary}
 const ports=type==='flow'?{flow:'vector'}:['curl','displace'].includes(type)?{driver:'scalar'}:{}
 add('deform/'+type,'warp',{a:'scalar',...ports},[],field,params,{op:'deform',warp:type})
 stage('deform/'+type,params,ports,[],{op:'deform',warp:type})
}
add('fold','operation',{a:'scalar'},[],field,{sectors:int(1,64)},{op:'fold'})
add('solidColor','solid',{},[],image,{color:{type:'vector',size:3}})
add('composite','composite',{foreground:'image',background:'image',mask:'scalar'},['mask'],image,{opacity:unit,blend:domain(mapNode,'blend','normal')})
add('art','root',{color:'image'},[],program,{seed})
add('artworkChannel','reader',{artwork:'program'},[],field,{channel:choice(CHANNELS)})
add('vectorChannel','reader',{artwork:'program'},[],{velocity:'vector'},{})
add('field','operation',{field:'scalar'},[],field,{},{op:'field'})
for(const method of ACTIVE_HYBRID_METHODS){
 const params={reverse:choice([false,true]),seed,amount:unit,detail:unit,variant:int(0,3),materialChannel:domain(mapNode,'materialChannel','height'),guideChannel:domain(mapNode,'guideChannel','height'),
 stack:choice([[],...ACTIVE_HYBRID_METHODS.flatMap(a=>[[a],...ACTIVE_HYBRID_METHODS.map(b=>[a,b])])])}
 for(const m of ACTIVE_HYBRID_METHODS)for(const [k,v] of Object.entries(hybridSettings({},m)))params[m+'.'+k]=domain(mapNode,k,v)
 add('hybrid/'+method,'hybrid',{a:'program',b:'program',mask:'scalar'},[],program,params,{method})
}
// The same pipeline operations can be applied after the whole artwork,
// including the root of a hybrid. Keep image-valued and program-valued ports distinct.
for(const [key,f] of Object.entries(forms)){
 if(f.kind==='stage')add(key.replace('stage/','post/'),'postProgram',{...f.inputs,base:'program'},f.optional,program,f.params,{op:f.op,mode:f.mode,warp:f.warp})
 if(f.warp)f.params.compose=choice([false,true])
}
for(const f of Object.values(forms)){
 const item=catalog.find(c=>c.op===f.op)
 f.defaults={}
 if(item&&!['transform','symmetry','deform'].includes(f.op)){
  const n=addedNode(newRecord(f.op,1,{}))
  for(const [k,v] of Object.entries({...n.params,...inspectorControls(n)}))
   if(f.params[k]&&!(typeof v==='string'&&f.params[k].type==='number'))f.defaults[k]=v
 }
 if(f.mode||f.warp){
  const all=f.mode?mappingControls({mode:f.mode}):{...warpControls({type:f.warp}),boundary:'repeat'}
  for(const k of Object.keys(f.params))if(k in all)f.defaults[k]=all[k]
 }
 if(['stage','postProgram'].includes(f.kind)&&f.params.amount)f.defaults.amount??=1
 if(f.op==='fold')f.defaults.sectors=4
 if(f.kind==='solid')f.defaults.color=[0,0,0]
 if(f.kind==='reader'&&f.params.channel)f.defaults.channel='height'
 if(f.kind==='hybrid')f.defaults={amount:.5,detail:.5,variant:0,seed:1,stack:[],materialChannel:'height',guideChannel:'height'}

}
export const specification={version:2,
 constraints:{compositionVisits:8192,compositionDepth:64,artworkDepth:8,output:'program',paletteStops:5,stageLimit:8,hybridDepth:8,hybridNodes:48,
  rangeInference:'graph-editor/field-types.js',finalValidation:'hybrid-genome.js#validateProgram',
  references:'prior node and named output',binding:{hybrid:['a','b'],stage:['self'],postProgram:['self']}},
 forms,modes,warps:WARP_TYPES,channels:CHANNELS,methods:ACTIVE_HYBRID_METHODS}

// Inactive parameters can be stored without being sampled. The same distinction
// matters when a graph is edited and a previously hidden setting becomes active.
export function activeParameters({form,params={},inputs={}}){
 const f=forms[form],p={...f.defaults,...params,...inputs,mode:f.mode,type:f.warp}
 const node={op:f.op,params:p,hybrid:f.kind==='hybrid',preview:{type:f.kind==='map'?'field':'program'}}
 return Object.keys(f.params).filter(k=>{
  if(f.kind==='hybrid'&&k.includes('.'))return [f.method,...p.stack].includes(k.split('.')[0])
  if(k==='alpha'&&inputs.alpha||k==='palette'&&p.colors)return false
  if(f.mode&&k==='colors')return p.variation==='alternate'
  if(k==='frequency'&&f.op==='shapes')return p.shape==='circle'&&p.profile==='bands'
  return !generatorDisabled(node,k)&&!operationDisabled(node,k)
 })
}
