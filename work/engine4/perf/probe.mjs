// Recorded in a scratch directory by check.py. All comparators consume
// identical source textures in one context, including depth discontinuities.
import * as T from 'three'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import recorder from '../../lab4/check/qa-log.cjs'
import {makeMotion,makeOptics,filter as legacyHook} from './index.mjs'
import {neighbors} from './history.mjs'
import {makeMotion as makePreviousMotion} from '../../engine2/motion/index.mjs'
import {makeOptics as makePreviousFilm} from '../../engine3/core/optics.mjs'
import {filter} from '../../engine3/core/history.mjs'

const {gl,save}=recorder
const hdr=!!process.env.HDR
const w=Number(process.env.WIDTH),h=Number(process.env.HEIGHT)
const canvas={width:w,height:h,getContext:()=>gl,addEventListener(){},style:{}}
gl.canvas=canvas
const renderer=new T.WebGLRenderer({canvas,antialias:true})
renderer.setSize(w,h,false)
const depth=new T.DepthTexture(w,h,T.UnsignedIntType)
const input=new T.WebGLRenderTarget(w,h,{depthTexture:depth,type:hdr?T.HalfFloatType:T.UnsignedByteType})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,w/h,.1,350)
const frames=[]
const pass=(label,fn)=>fn()
const paths=[
 {motion:makePreviousMotion(renderer,hdr,{filter,pass,enabled:()=>true}),film:makePreviousFilm(renderer,hdr,pass)},
 {motion:makeMotion(renderer,hdr,{pass,enabled:()=>false})},
 {motion:makeMotion(renderer,hdr,{pass,enabled:()=>true}),film:makeOptics(renderer,hdr,pass)},
 {motion:makePreviousMotion(renderer,hdr,{filter:legacyHook,pass,enabled:()=>true})}
]
function record(version,kind,n){
 save(!frames.length);frames.push({version,kind,n})
}
const quad=new T.Mesh(new T.PlaneGeometry(2,2))
quad.frustumCulled=false;scene.add(quad)
const u={image:{value:null},frame:{value:0}}
function material(body,z=false){
 return new T.ShaderMaterial({depthTest:z,depthWrite:z,uniforms:u,
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform highp sampler2D image; uniform float frame;\n'+body})
}
const source=material(`
 void main(){
  vec2 p=gl_FragCoord.xy;
  float x=frame>=3.?frame*1.65:0.;
  vec2 a=p-vec2(x,0.);
  bool fg=length(a-vec2(114.,72.))<44.;
  vec3 c=vec3(.016,.020,.014)+vec3(.25,.33,.16)*a.y/180.;
  c+=vec3(.65,.16,.05)*step(mod(floor(a.x)+floor(1.4*a.y),5.),.01);
  if(fg)c=vec3(.17,.30,.55)+.14*sin(a.x*2.45+a.y*1.22);
  if(mod(floor(a.x),31.)<2.&&mod(floor(a.y),31.)<2.)c=vec3(2.,4.,7.);
  if(a.x>234.&&a.y>106.)c=vec3(12.,1.5,.1);
  gl_FragColor=vec4(c,1.);
  gl_FragDepth=fg?.69:.91;
 }`,true)
const present=material(`
 void main(){
  vec4 c=texelFetch(image,ivec2(gl_FragCoord.xy),0);
  gl_FragColor=vec4(c.rgb/(1.+c.rgb),1.);
 }`)
const inspect=material(`
 void main(){
  ivec2 id=ivec2(gl_FragCoord.xy);
  vec3 now=texelFetch(image,id,0).rgb;
  ${neighbors}
  ivec2 stepPair=ivec2(1)-2*(id&ivec2(1));
  ivec2 hiPx=textureSize(image,0)-1;
  bool x=quadDx.w==float(stepPair.y)&&id.x+stepPair.x<=hiPx.x;
  bool y=quadDy.w==float(stepPair.x)&&id.y+stepPair.y<=hiPx.y;
  bool bad=false;
  if(x)bad=length(now+quadDx.rgb*float(stepPair.x)-texelFetch(image,id+ivec2(stepPair.x,0),0).rgb)>.00002;
  if(y)bad=bad||length(now+quadDy.rgb*float(stepPair.y)-texelFetch(image,id+ivec2(0,stepPair.y),0).rgb)>.00002;
  gl_FragColor=vec4(float(x),float(y),float(bad),1.);
 }`)
const forceVertex=makeOptics(renderer,hdr,pass,0)
for(let n=0;n<10;n++){
 u.frame.value=n;camera.position.x=n<3?0:n<9?(n-3)*.011:2
 camera.updateMatrixWorld();camera.updateProjectionMatrix()
 quad.material=source
 renderer.setRenderTarget(input);renderer.render(scene,camera)
 renderer.setRenderTarget(null)
 if(n===0){
  quad.material=inspect;u.image.value=input.texture;renderer.render(scene,camera);record(4,'derivatives',n)
 }
 for(const [i,{motion,film}] of paths.entries()){
  camera.updateProjectionMatrix()
  motion.jitter(camera,w,h,n)
  const tex=motion.resolve(input.texture,depth,camera,w,h,n>=3)
  assert.equal(renderer.getRenderTarget(),null)
  quad.material=present;u.image.value=tex
  renderer.render(scene,camera);record(i,'history',n)
  if(film){
   film.render(input.texture,w,h,{auto:n!==7,ev:-.07,clarity:.16},n?1/60:0,n===9)
   assert.equal(renderer.getRenderTarget(),null)
   record(i,'film',n)
   if(i===2){
    forceVertex.render(input.texture,w,h,{auto:n!==7,ev:-.07,clarity:.16},n?1/60:0,n===9)
    record(5,'film',n)
   }
  }
 }
}
fs.writeFileSync('probes.json',JSON.stringify(frames))
