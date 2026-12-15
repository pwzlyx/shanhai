import * as T from 'three'
import {makeIndirect} from './index.mjs'
export function makeStage(renderer){
 const width=1280,height=720
 const camera=new T.PerspectiveCamera(37,1280/720,.06,120)
 camera.position.set(2.2,1.6,3.9);camera.lookAt(0,.42,0)
 const ortho=new T.OrthographicCamera(-2.3,2.3,1.29375,-1.29375,.05,65)
 ortho.position.copy(camera.position);ortho.lookAt(0,.42,0)
 const scene=new T.Scene(),flat=new T.Scene()
 const mat=c=>new T.MeshBasicMaterial({color:new T.Color(...c)})
 function piece(s,geom,xyz,c){
  const m=new T.Mesh(geom,mat(c));s.add(m);m.position.set(...xyz)
 }
 piece(scene,new T.BoxGeometry(10,.02,12),[0,-.01,0],[.48,.48,.48])
 piece(scene,new T.BoxGeometry(.82,1.02,.72),[-.57,.51,.04],[.88,.019,.012])
 piece(scene,new T.SphereGeometry(.42,72,48),[.68,.42,.16],[.009,.16,.95])
 piece(flat,new T.PlaneGeometry(100,100),[0,0,-10],[.45,.45,.45])
 piece(flat,new T.PlaneGeometry(.82,.86),[0,0,0],[.99,.045,.012])
 const face=new T.PerspectiveCamera(48,1280/720,.06,120);face.position.z=3
 const lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const depth=new T.DepthTexture(width,height,T.UnsignedIntType)
 const hdr=!!renderer.extensions.has('EXT_color_buffer_float')
 const rt=new T.WebGLRenderTarget(width,height,{depthTexture:depth,type:hdr?T.HalfFloatType:T.UnsignedByteType})
 const fx=makeIndirect(renderer,hdr)
 const post=new T.Scene(),copy=new T.ShaderMaterial({uniforms:{c:{value:null}},depthWrite:false,depthTest:false,toneMapped:false,
 vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:'uniform sampler2D c;varying vec2 p;void main(){gl_FragColor=texture2D(c,p);}'})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),copy);quad.frustumCulled=false;post.add(quad)
 return {draw({view}){
  const cam=view==='gap'?face:view==='ortho'?ortho:camera
  renderer.setSize(width,height,false);renderer.setRenderTarget(rt)
  renderer.render(view==='gap'?flat:scene,cam)
  const tex=view==='base'?rt.texture:fx.render(rt.texture,depth,cam,width,height,view!=='low',view!=='colour')
  if(renderer.getRenderTarget()!==rt||tex.image.width!==width||tex.image.height!==height)throw Error('state')
  copy.uniforms.c.value=tex
  renderer.setRenderTarget(null);renderer.render(post,lens)
  return 0
 }}
}
