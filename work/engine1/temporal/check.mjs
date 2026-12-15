// Called by check.py in a temporary recording directory. Only the final
// display pass expands the small source target to the ANGLE readback size.
import assert from 'node:assert/strict'
import * as T from 'three'
import record from '../../lab4/check/qa-log.cjs'
import {makeTemporal} from './index.mjs'

const {gl,save}=record
const canvas={width:1280,height:720,getContext:()=>gl,addEventListener(){},style:{}}
gl.canvas=canvas
const renderer=new T.WebGLRenderer({canvas,antialias:true})
const hdr=!!process.env.HDR
const temporal=makeTemporal(renderer,hdr)
const w=128,h=72
const camera=new T.PerspectiveCamera(50,w/h,.043,340)
const depth=new T.DepthTexture(w,h,T.UnsignedIntType)
const target=new T.WebGLRenderTarget(w,h,{depthTexture:depth,type:hdr?T.HalfFloatType:T.UnsignedByteType})
const source=new T.Scene(),display=new T.Scene(),orthographic=new T.OrthographicCamera(-1,1,1,-1,0,2)
const plane=new T.PlaneGeometry(2,2)
const screen='void main(){gl_Position=vec4(position.xy,0.,1.);}'
const u={value:{value:0},z:{value:0},marker:{value:false},flatField:{value:false}}
// The probe texel is x=68. Its neighbours span the legal colour interval.
// A marker ten pixels to the right distinguishes reprojection from a naive
// same-texel history blend. In HDR, blue also tests values above one.
const bands=new T.ShaderMaterial({vertexShader:screen,uniforms:u,fragmentShader:`
 uniform float value,z;
 uniform bool marker,flatField;
 void main(){
  gl_FragDepth=z;
  float notch=mod(gl_FragCoord.x,6.);
  float v=notch<2.?0.93:notch<3.?value:0.08;
  if(marker&&gl_FragCoord.x>72.)v=.72;
  if(flatField)v=value;
  gl_FragColor=vec4(v,v,${hdr?'2.':'1.'}*v,1.);
 }`})
const geometryPass=new T.ShaderMaterial({
 vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'void main(){gl_FragColor=vec4(1.);}'})
const probe=new T.Mesh(plane,bands)
probe.frustumCulled=false
source.add(probe)
const output=new T.ShaderMaterial({vertexShader:screen,uniforms:{image:{value:null}},fragmentShader:`
 uniform highp sampler2D image;
 void main(){
  vec4 c=texelFetch(image,ivec2(gl_FragCoord.xy*.1),0);
  gl_FragColor=vec4(c.r,min(c.a*.25,1.),c.b*.5,1.);
 }`})
display.add(new T.Mesh(plane,output))

const pixelAtTwoMetres=4*Math.tan(25*Math.PI/180)/h
const buffers=new Set()
let frame=0
function draw(index,x,moving){
 camera.position.x=x
 camera.updateMatrixWorld()
 camera.updateProjectionMatrix()
 const projection=camera.projectionMatrix.clone()
 temporal.jitter(camera,w,h,index)
 if(index===0)assert.ok(camera.projectionMatrix.equals(projection))
 const product=camera.projectionMatrix.clone().multiply(camera.projectionMatrixInverse)
 assert.ok(product.elements.every((v,i)=>Math.abs(v-Number(i%5===0))<1e-9))
 renderer.setRenderTarget(target)
 renderer.render(source,camera)
 const texture=temporal.resolve(target.texture,depth,camera,w,h,moving)
 assert.equal(renderer.getRenderTarget(),target)
 assert.equal(texture.type,target.texture.type)
 assert.notEqual(texture,output.uniforms.image.value)
 buffers.add(texture)
 output.uniforms.image.value=texture
 renderer.setRenderTarget(null)
 renderer.render(display,orthographic)
 save(frame++===0)
}
function sample(value,distance,{x=0,moving=false,marker=false,flat=false,reset=false}={}){
 if(reset)temporal.reset()
 u.value.value=value
 u.z.value=(new T.Vector3(0,0,-distance).applyMatrix4(camera.projectionMatrix).z+1)*.5
 u.marker.value=marker
 u.flatField.value=flat
 draw(frame%8,x,moving)
}
sample(.60,2)
sample(.40,2)
sample(.40,6)
sample(.65,6,{reset:true})
sample(.42,6,{moving:true})
sample(.62,6,{x:2})
sample(.55,2,{marker:true})
sample(.45,2,{x:10*pixelAtTwoMetres})
sample(.50,2,{reset:true})
sample(.26,2,{flat:true})

// A real depth silhouette passes just to the left of x=68.5. In the
// eight-sample cycle the coverage sequence must be 0,1,0,1,0,0,1,0.
temporal.reset()
probe.material=geometryPass
probe.position.set(-1+4.42*pixelAtTwoMetres,0,-2)
const sum=new T.Vector2()
for(let i=0;i<8;i++){
 draw(i,0,false)
 const p=camera.projectionMatrix.elements
 sum.x+=p[8];sum.y+=p[9]
}
assert.ok(sum.length()<1e-10)
assert.equal(buffers.size,2)
temporal.dispose()
