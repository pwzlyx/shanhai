// Synthetic probes replayed by check.py using the game's Three.js r180 code.
// One unit in XY corresponds to 32 pixels. All measurements use one texel
// of the 128x72 linear output. Scaling to the recorder's 720p is nearest.
import assert from 'node:assert/strict'
import * as T from 'three'
import record from '../../lab4/check/qa-log.cjs'
import {makeMotion} from './index.mjs'
import {createCanvas} from '@napi-rs/canvas'
import {makeHero} from '../../v10/Shanhai-X-src/hero.js'
import {SoloPractice} from '../../v10/Shanhai-X-src/sessions.js'

const {gl,save}=record
// Standalone ANGLE replay shares program IDs across matching shader sources
// and has no WebGL-style delete functions. Observe cleanup on the JS side;
// recorded GPU storage lasts to context teardown in this short-lived test.
let releases=0
for(const kind of ['VertexArray','Program','Texture','Buffer','Framebuffer','Renderbuffer'])
 gl['delete'+kind]=()=>{releases++}
globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}
const canvas={width:1280,height:720,getContext:()=>gl,addEventListener(){},style:{}}
gl.canvas=canvas
const renderer=new T.WebGLRenderer({canvas,antialias:true})
const hdr=!!process.env.HDR
const motion=makeMotion(renderer,hdr)
const w=128,h=72
const camera=new T.OrthographicCamera(-2,2,1.125,-1.125,.043,340)
const perspective=new T.PerspectiveCamera(2*Math.atan(1.125/2)*180/Math.PI,w/h,.043,340)
const depth=new T.DepthTexture(w,h,T.UnsignedIntType)
const target=new T.WebGLRenderTarget(w,h,{depthTexture:depth,type:hdr?T.HalfFloatType:T.UnsignedByteType})
const source=new T.Scene(),display=new T.Scene()
const plane=new T.PlaneGeometry(2,2)
const marker={value:false}
const bands=new T.ShaderMaterial({uniforms:{marker},vertexShader:`
 #include <skinning_pars_vertex>
 #include <morphtarget_pars_vertex>
 void main(){
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinbase_vertex>
  #include <skinning_vertex>
  gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
 }`,fragmentShader:`
 uniform bool marker;
 void main(){
  float val=gl_FragCoord.x<64.?.08:gl_FragCoord.x>65.?.93:.40;
  if(marker)val=abs(gl_FragCoord.x-74.5)<1.?.72:.54;
  gl_FragColor=vec4(vec3(val),1.);
 }`})
const blocker=new T.Mesh(plane,new T.MeshBasicMaterial({color:0xeeeeee}))
blocker.position.z=-1;blocker.visible=false
source.add(blocker)
const output=new T.ShaderMaterial({uniforms:{image:{value:null}},
 vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`
 uniform highp sampler2D image;
 void main(){gl_FragColor=vec4(texelFetch(image,ivec2(gl_FragCoord.xy*.1),0).rgb,1.);}
`})
display.add(new T.Mesh(plane,output))
const clear=new T.Color(.07,.04,.05)
renderer.setClearColor(clear,.48)
let frame=0
function sample(debug=false,jitter=0,view=camera){
 view.updateMatrixWorld()
 view.updateProjectionMatrix()
 motion.jitter(view,w,h,jitter)
 renderer.setRenderTarget(target);renderer.render(source,view)
 output.uniforms.image.value=motion.resolve(target.texture,depth,view,w,h,true,debug)
 assert.equal(renderer.getRenderTarget(),target)
 assert.equal(renderer.getClearAlpha(),.48)
 assert(renderer.getClearColor(new T.Color()).equals(clear))
 if(!debug)assert.equal(output.uniforms.image.value.type,target.texture.type)
 renderer.setRenderTarget(null)
 renderer.render(display,camera)
 save(frame++===0)
}
for(const kind of ['rigid','skin','morph','cloth','combined','untracked','reveal','occluded','new','cut','jitter','debug','camera','perspective','pan']){
 const g=plane.clone(),p=g.attributes.position
 const skin=kind==='skin'||kind==='combined',morph=kind==='morph'||kind==='combined'
 if(skin){
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(new Uint16Array(16),4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(Array(4).fill([1,0,0,0]).flat(),4))
 }
 if(morph){
  const v=new T.Float32BufferAttribute(new Float32Array(12),3)
  for(let i=0;i<p.count;i++)v.setX(i,10/32)
  g.morphTargetsRelative=true;g.morphAttributes.position=[v]
 }
 if(kind==='cloth')p.setUsage(T.DynamicDrawUsage)
 const actor=skin?new T.SkinnedMesh(g,bands):new T.Mesh(g,bands)
 const bone=new T.Bone()
 if(skin){
  actor.add(bone);actor.bind(new T.Skeleton([bone]))
 }
 source.add(actor)
 const release=kind==='untracked'||kind==='pan'?()=>{}:motion.track(actor)
 motion.reset()
 for(let i=0;i<2;i++){
  const first=i===0,x=first?(kind==='camera'?5:kind==='perspective'?9.5:kind==='pan'?0:10)/32:0
  camera.position.x=first?(kind==='camera'?-5:kind==='pan'?-10:0)/32:0
  marker.value=first
  actor.position.set(skin||morph||kind==='cloth'?0:x,0,kind==='untracked'||kind==='pan'||first?-2:-4)
  if(skin)bone.position.x=kind==='combined'?x*.4:x
  if(morph)actor.morphTargetInfluences[0]=first?(kind==='combined'?.6:1):0
  if(kind==='cloth'){
   for(let j=0;j<p.count;j++)p.setX(j,plane.attributes.position.getX(j)+x)
   p.needsUpdate=true
  }
  blocker.visible=kind==='reveal'&&first||kind==='occluded'&&!first
  actor.visible=kind!=='new'||!first
  if(!first&&kind==='cut')motion.reset()
  sample(!first&&(kind==='occluded'||kind==='debug'),kind==='jitter'?i+1:0,kind==='perspective'?perspective:camera)
  if(!first){
   assert.equal(motion.stats.skinned,+skin)
   assert.equal(motion.stats.morph,+morph)
   assert.equal(motion.stats.dynamic,+(kind==='cloth'))
   assert.equal(motion.stats.draws,+(kind!=='untracked'&&kind!=='pan'))
  }
 }
 release();assert.equal(motion.stats.tracked,0)
 source.remove(actor);g.dispose()
}
source.remove(blocker)
// The actual V10 character, held at a fixed origin and seen by a fixed
// camera. Any nonzero vector on the body comes from pose, not root travel.
const hero=makeHero(),d=new SoloPractice(()=>{},hero.weapon.rules)
const portrait=new T.PerspectiveCamera(42,w/h,.05,200)
portrait.position.set(3,1,0);portrait.lookAt(0,1,0)
source.add(hero.root,new T.HemisphereLight(0xffffff,0xdddddd,1.5))
const release=motion.track(hero.root)
motion.reset()
d.keys.y=1;d.keys.yaw=0
for(let j=0;j<9;j++){
 for(let i=0;i<4;i++)d.tick(1/120)
 hero.update({...d.p,time:j/30,dt:1/30,lookYaw:0})
 if(j<6)continue
 sample(true,j-6,portrait)
 assert.equal(motion.stats.skinned,1)
 assert.equal(motion.stats.morph,1)
}
console.log('V10 motion fixture',JSON.stringify(motion.stats))
release()
const count=releases
motion.dispose()
assert(releases>count)
