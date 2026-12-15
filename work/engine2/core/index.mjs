// Shanhai renderer. Only the host knows the game world and its camera controller.
// The portable ESM build has a single peer dependency: three@0.180.0.
import * as T from 'three'
import {makeSunCache} from '../../engine1/sun.mjs'
import {makeIrradiance} from '../../engine1/irradiance/index.mjs'
import {makeIndirect} from '../../engine1/indirect/index.mjs'
import {makeAtmosphere} from '../../engine1/atmosphere.mjs'
import {makePlanar} from './planar.mjs'
import {makeProbes} from './probes.mjs'
import {makeMotion} from '../motion/index.mjs'
import {makeSky} from './sky.mjs'
import {makeFilm} from './film.mjs'
import {makeMeter} from '../perf/index.mjs'
export {makeScaler,fitPixels} from '../perf/index.mjs'
export const defaults=Object.freeze({version:'B',sun:true,gi:true,ibl:true,ao:true,air:true,taa:true,
 auto:true,ev:0,clarity:.28,debug:''})

function variants(scene,layers){
 const table=new Map()
 let installed=true
 function register(root){
  root.traverse(node=>{
   const m=node.material
   for(const mat of Array.isArray(m)?m:[m]){
    if(!mat||table.has(mat)||!(mat.isMeshStandardMaterial||mat.isMeshLambertMaterial))continue
    const before=mat.onBeforeCompile,key=mat.customProgramCacheKey,oldKey=key.call(mat)
    for(const layer of layers)layer.install(mat)
    const after=mat.onBeforeCompile,newKey=mat.customProgramCacheKey()
    // r180 caches binaries per key but keeps the latest uniform dictionary
    // per material. Carry custom bindings across both orders of compilation.
    const custom=new Map()
    function variant(fn,k){
     return [function(s,r){
      const base=new Set(Object.keys(s.uniforms))
      fn.call(this,s,r)
      for(const [id,v] of Object.entries(s.uniforms))if(!base.has(id))custom.set(id,v)
      for(const [id,v] of custom)if(!(id in s.uniforms))s.uniforms[id]=v
     },()=>k]
    }
    const pair=[variant(before,oldKey),variant(after,newKey),[before,key]]
    table.set(mat,pair);assign(mat,pair[+installed])
   }
  })
 }
 function assign(m,[cb,key]){m.onBeforeCompile=cb;m.customProgramCacheKey=key;m.needsUpdate=true}
 function apply(on){
  if(on===installed)return
  for(const [m,pair] of table)assign(m,pair[+on])
  installed=on
 }
 register(scene)
 return {register,apply,dispose(){apply(2);table.clear()}}
}

export function createEngine(renderer,scene,options={},plugin=null){
 if(!scene?.isScene||!renderer?.isWebGLRenderer)throw TypeError('Expected WebGLRenderer and Scene')
 const {staticRoots=scene.children,volumes=[],dynamic=[],reference,metrics=true,lighting={},span=40,center=[0,0,0],density=1}=options
 const sun=options.sun??scene.children.find(o=>o.isDirectionalLight)
 if(!sun?.isDirectionalLight)throw TypeError('Supply a primary directional light')
 const dir=sun.getWorldPosition(new T.Vector3()).sub(sun.target.getWorldPosition(new T.Vector3())).normalize()
 if(dir.lengthSq()<.9||!Number.isFinite(span)||span<=0||span>70)throw RangeError('Invalid light or capture volume')
 const schema=plugin?.defaults??defaults
 const cfg={...schema},size=new T.Vector2(),sceneCopy=Object.create(scene)
 sceneCopy.children=staticRoots.filter(o=>!dynamic.includes(o))
 const light=plugin?.makeLighting?.({renderer,scene,sceneCopy,dir,sun,span,center,options})
 const solar=light?.solar??makeSunCache(sceneCopy,dir,{soft:true,span,center})
 const gi=light?.gi??makeIrradiance(sceneCopy),ibl=makeProbes(sceneCopy,dir,volumes)
 const hdr=renderer.extensions.has('EXT_color_buffer_float')
 const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
 const source=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthTexture:depth})
 const meter=(plugin?.makeMeter??makeMeter)(renderer,{enabled:metrics,separate:!!plugin?.separateTimers})
 const ext=plugin?.connect({renderer,scene,hdr,dir,solar,density,options,cfg,meter})
 const ao=makeIndirect(renderer,hdr),air=ext?.air??makeAtmosphere(renderer,hdr,solar,dir,density)
 const motion=ext?.motion??makeMotion(renderer,hdr),film=ext?.film??makeFilm(renderer,hdr)
 const stats={...ext?.stats,hdr,sun:solar.stats,irradiance:gi.stats,probes:ibl.stats,motion:motion.stats,samples:0}
 const sky=options.sky?makeSky(dir):null
 if(sky)scene.add(sky.mesh)
 // Estimate the variation of the final shading normal, including procedural
 // and triplanar perturbations. No texture-layout or mesh-name heuristic.
 const surface={install(m){
  if(!m.isMeshStandardMaterial)return
  const prev=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|sh-microfacet'
  m.onBeforeCompile=function(s,r){
   prev.call(this,s,r)
   s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',`
    vec3 shDx=dFdx(normal),shDy=dFdy(normal);
    float shVar=min(.018,.045*(dot(shDx,shDx)+dot(shDy,shDy)));
    roughnessFactor=sqrt(sqrt(pow(max(0.,roughnessFactor),4.)+shVar));
    #include <lights_physical_fragment>`)
  }
 }}
 const plane=makePlanar(scene,hdr)
 const materials=variants(scene,[...(ext?.first??[]),gi,ibl,plane,surface,solar,...(ext?.layers??[])])
 for(const obj of dynamic){motion.track(obj);ext?.track(obj)}
 const lights=[['sun',sun],['hemi',options.hemi],['fill',options.fill]].filter(([,l])=>l)
  .map(([name,l])=>[l,l.intensity,lighting[name]??l.intensity])
 const fog=scene.fog,originalDensity=fog?.density
 let high=true,index=0,dt=0,disposed=false,begun=false,previousAuto
 function reset(phase=0){
  motion.reset();film.reset();index=phase&7;stats.samples=0
 }
 function resize(detail=true){
  high=detail;reference?.resize?.(high)
  renderer.getDrawingBufferSize(size);source.setSize(size.x,size.y);reset()
 }
 function set(settings){
  for(const [k,v] of Object.entries(settings)){
   if(!Object.hasOwn(schema,k)||typeof v!==typeof schema[k])throw TypeError('Invalid render option '+k)
   if((k==='version'&&!['A','B'].includes(v))||(k==='debug'&&!['','sun','ao','velocity'].includes(v))||
    (typeof v==='number'&&!Number.isFinite(v)))throw RangeError('Invalid '+k)
  }
  const changed=Object.keys(settings).some(k=>cfg[k]!==settings[k])
  Object.assign(cfg,settings)
  if(changed)reset()
 }
 function finish(){
  if(!begun)return
  meter.end();renderer.info.autoReset=previousAuto;begun=false
 }
 function bind(on){
  materials.apply(on)
  if(sky)sky.mesh.visible=on
  for(const m of solar.casters)m.castShadow=!(on&&cfg.sun)
  gi.setEnabled(on&&cfg.gi);ibl.setEnabled(on&&cfg.ibl)
  if(fog?.isFogExp2)fog.density=on&&cfg.air?0:originalDensity
  for(const [l,old,strength] of lights)l.intensity=on?strength:old
 }
 // Hooks for hosts which draw additional views (for example planar water)
 // between preparing the world and drawing its main camera.
 function prepare(camera,frame={}){
  if(disposed)throw Error('Renderer was disposed')
  finish()
  previousAuto=renderer.info.autoReset;renderer.info.autoReset=false
  begun=true;dt=frame.dt??0
  meter.begin()
  try{
   const on=cfg.version==='B'
   if(light)light.update(on,cfg,dt)
   ext?.beforeView?.(camera,size.y,on)
   bind(on)
   if(on)meter.pass('日照缓存',()=>solar.prepare(renderer,cfg.sun||cfg.debug==='sun',true))
   ext?.prepare(on)
  }catch(error){finish();throw error}
 }
 function render(world,camera,...args){
  if(!begun)throw Error('Call prepare before render, or use draw(camera)')
  const prior=renderer.getRenderTarget(),debug=cfg.debug
  const temporal=cfg.version==='B'&&((cfg.taa&&!debug)||debug==='velocity')
  const stable=temporal?camera.projectionMatrix.clone():null
  try{
   if(cfg.version==='A'){
    meter.pass('基础画面',()=>{if(reference)reference.render(world,camera,...args)
     else {renderer.setRenderTarget(null);renderer.render(world,camera)}})
    return
   }
   const w=size.x,h=size.y
   if(plane.surfaces)meter.pass('局部倒影',()=>plane.render(renderer,camera,w,h,cfg.ibl&&!debug))
   if(temporal)motion.jitter(camera,w,h,index)
   meter.pass('场景着色',()=>{renderer.setRenderTarget(source);renderer.render(world,camera)})
   let rgb=source.texture
   if((cfg.ao&&!debug)||debug==='ao')rgb=meter.pass('近场遮蔽',()=>ao.render(rgb,depth,camera,w,h,high,debug==='ao'))
   if((cfg.air&&!debug)||debug==='sun')rgb=meter.pass('大气散射',()=>air.render(rgb,depth,camera,w,h,high,temporal?index:0,debug==='sun'))
   if(temporal){
    const resolve=()=>motion.resolve(rgb,depth,camera,w,h,dt>0,debug==='velocity')
    rgb=ext?.motion?resolve():meter.pass('运动与时域',resolve)
    index=(index+1)%8;stats.samples=motion.stats.history
   }else stats.samples=1
   const print=()=>film.render(rgb,w,h,cfg,dt,!!debug)
   if(ext?.film)print();else meter.pass('曝光与成像',print)
  }finally{
   if(stable){camera.projectionMatrix.copy(stable);camera.projectionMatrixInverse.copy(stable).invert()}
   renderer.setRenderTarget(prior);finish()
  }
 }
 function draw(camera,frame={}){
  if(!size.x||size.x!==renderer.domElement.width||size.y!==renderer.domElement.height)resize(high)
  prepare(camera,frame);render(scene,camera)
 }
 function track(root){
  materials.register(root);reset()
  const off=motion.track(root),unhook=ext?.track(root)
  return ()=>{off();unhook?.()}
 }
 function dispose(){
  if(disposed)return
  finish();bind(false);disposed=true
  if(sky){scene.remove(sky.mesh);sky.dispose()}
  for(const item of [materials,plane,ao,air,motion,film,source,ibl,meter])item.dispose()
  if(light)light.dispose()
  else {solar.dispose();gi.dispose()}
  ext?.dispose()
 }
 return {set,config:cfg,stats,draw,prepare,render,resize,reset,track,meter,dispose}
}
