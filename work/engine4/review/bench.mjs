// Batched microbenchmark. The only submitted workload in each sampled
// animation callback is a homogeneous batch of the real renderer pass.
// This complements (never replaces) the two continuous world routes.
import * as T from 'three'
import {makeMotion,makeOptics} from '../perf/index.mjs'
import {makeOptics as original} from '../../engine3/core/optics.mjs'

const next=()=>new Promise(requestAnimationFrame)
const pass=(_,fn)=>fn()
export function summarize(batches,repeat){
 const stats={}
 for(const {scope,version,elapsed} of batches){
  const key=scope+'-'+version
  if(!stats[key])stats[key]=[]
  stats[key].push(elapsed/repeat)
 }
 return Object.entries(stats).map(([key,x])=>{
  x.sort((a,b)=>a-b)
  const count=x.length
  return {key,count,median:(x[(count-1)>>1]+x[count>>1])/2,
   p95:x[Math.ceil(.95*count)-1]}
 })
}
export async function isolated(renderer,width,height,progress,stopped){
 const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
 if(!ext)throw Error('当前设备不提供 GPU 计时。请使用双路线对测查看帧间隔。')
 if(gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))throw Error('GPU 计时器正在使用')
 const old=renderer.getRenderTarget(),prior=renderer.getDrawingBufferSize(new T.Vector2())
 const hdr=renderer.extensions.has('EXT_color_buffer_float')
 const target=new T.WebGLRenderTarget(width,height,{type:hdr?T.HalfFloatType:T.UnsignedByteType,
  depthTexture:new T.DepthTexture(width,height,T.UnsignedIntType)})
 const input=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const tile=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  vertexShader:'varying vec2 tc;void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`
   varying vec2 tc;
   void main(){
    vec2 p=tc*vec2(1.77,1.)-vec2(.94,.55);
    float t=fract((p.x+.25*p.y)*18.);
    float edge=smoothstep(.45,.46,t)*(1.-smoothstep(.49,.50,t));
    vec3 c=mix(vec3(.09,.14,.11),vec3(2.8,2.1,1.32),tc.y*tc.y);
    float d=length(p);
    if(d<.29)c=vec3(.35,.13,.045)*(.3+2.*sqrt(max(0.,1.-d*d/.0841)));
    gl_FragColor=vec4(c*(1.-.78*edge),1.);
    gl_FragDepth=d<.29?.85+.2*d:.986;
   }`}))
 input.add(tile)
 const camera=new T.PerspectiveCamera(49,width/height,.1,500)
 camera.updateMatrixWorld(true)
 let fast=false
 const motion=makeMotion(renderer,hdr,{pass,enabled:()=>fast})
 const films=[original(renderer,hdr,pass),makeOptics(renderer,hdr,pass)]
 const settings={ev:0,clarity:.28,auto:true}
 const repeat=12,batches=[],passes=['时域','成像']
 const order=[false,true,true,false]
 let query
 function batch(scope,version){
  fast=version
  const film=films[Number(fast)]
  for(let i=0;i<repeat;i++){
   if(scope==='时域'){
    // Smooth subpixel camera orbit. Compare the moving four-depth-tap
    // reprojection in both versions, including the wrap across batches.
    camera.position.x=.015*Math.sin(i*Math.PI/6)
    camera.updateMatrixWorld(true)
    motion.jitter(camera,width,height,i%8)
    motion.resolve(target.texture,target.depthTexture,camera,width,height,true,false)
    camera.updateProjectionMatrix()
   }else film.render(target.texture,width,height,settings,1/60,false)
  }
 }
 const check=()=>{
  if(stopped()||document.hidden)throw Error('测试已中止，未将半程数据写入报告。')
  if(gl.isContextLost())throw Error('WebGL 上下文已失效')
 }
 try{
  renderer.setSize(width,height,false)
  renderer.setRenderTarget(target);renderer.render(input,ortho);renderer.setRenderTarget(null)
  // Prime all shader and framebuffer variants without recording queries.
  for(const scope of passes)for(const v of [false,true]){
   check();batch(scope,v);await next()
  }
  gl.getParameter(ext.GPU_DISJOINT_EXT)
  for(let round=0;round<10;round++)for(const scope of passes)for(const version of order){
   await next();check()
   query=gl.createQuery()
   if(!query)throw Error('无法创建 GPU 查询')
   gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
   try{batch(scope,version)}finally{gl.endQuery(ext.TIME_ELAPSED_EXT)}
   gl.flush()
   let ticks=0
   do{
    await next();check()
    if(gl.getParameter(ext.GPU_DISJOINT_EXT))throw Error('本次 GPU 读数失效，请重测。')
    if(++ticks>240)throw Error('GPU 查询超时')
   }while(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))
   const elapsed=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6
   gl.deleteQuery(query);query=null
   if(!Number.isFinite(elapsed)||elapsed<=0)throw Error('缺少有效的 GPU 读数')
   batches.push({round,scope,version:version?'04':'03',elapsed})
   progress(batches.length,80)
  }
  return {width,height,hdr,repeat,batches,stats:summarize(batches,repeat)}
 }finally{
  if(query)gl.deleteQuery(query)
  renderer.setRenderTarget(old);renderer.setSize(prior.x,prior.y,false)
  for(const item of [target,tile.geometry,tile.material,motion,...films])item.dispose()
 }
}
