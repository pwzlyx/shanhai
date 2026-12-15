import * as T from 'three'
import {yard,p} from './build.mjs'
import {makeMaterials} from './materials.mjs'
import {architecture} from './structure.mjs'
import {path,height} from './path.mjs'
import {peaks} from './peaks.mjs'
import {grove} from './pines.mjs'
import {weather} from './aging.mjs'

export function makeGate(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,16/9,.05,200)
 scene.name='雨后山门'
 scene.fog=new T.FogExp2(0xb6c6c5,.024)
 scene.background=new T.Color(0xd3dfde)
 const sun=new T.DirectionalLight(0xffdda8,5.05)
 sun.position.set(-.13,.34,-1).normalize().multiplyScalar(54)
 sun.castShadow=true
 sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-23,right:23,top:19,bottom:-19,near:6,far:113})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.00015;sun.shadow.normalBias=.012;sun.shadow.radius=1.7
 const hemi=new T.HemisphereLight(0xe1efff,0xab8c67,1.38)
 const fill=new T.DirectionalLight(0xffede1,.896)
 fill.position.set(7,8,6)
 scene.add(sun,sun.target,hemi,fill)
 for(const [x,y,z,intensity] of [[-3.18,1.74,8.28,4.6],[3.008,1.024,8.264,3.26]]){
  const fire=new T.PointLight(0xff952e,intensity,3.06,1.55)
  fire.position.set(x,y,z+.04);scene.add(fire)
 }
 const materials=makeMaterials()
 materials.wet=materials.water.clone()
 materials.wet.name='山门 · 石面潮痕'
 materials.wet.roughness=1.73
 materials.wick=new T.MeshStandardMaterial({color:0xffd887,emissive:0xff912e,emissiveIntensity:2.9,vertexColors:true})
 materials.far=materials.stone.clone()
 materials.far.name='山门 · 峦壑'
 materials.far.roughness=.94
 materials.far.normalScale.set(.58,.58)
 const B=yard(scene,materials,0x21d06b1)
 architecture(B);path(B);peaks(B);grove(B,height);weather(B)
 B.finish()
 const shots={gate:'山门',court:'檐下',stone:'石阶'}
 const cameras={
  gate:[[2.52,1.48,18.36],[0,3.485,0],35],
  court:[[-1.73,2.305,5.81],[1.236,4.758,.02],50],
  stone:[[-1.413,.606,12.62],[.451,1.26,5.23],34]
 }
 function select(name){
  if(!Object.hasOwn(cameras,name))throw Error('Unknown gate camera')
  const [eye,target,fov]=cameras[name]
  camera.position.set(...eye);camera.lookAt(...target);camera.fov=fov
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 function update(dt){}
 function dispose(){
  const textures=new Set()
  scene.traverse(o=>o.geometry?.dispose())
  for(const m of Object.values(materials)){
   for(const value of Object.values(m))if(value?.isTexture)textures.add(value)
   m.dispose()
  }
  for(const t of textures)t.dispose()
  sun.shadow.dispose()
 }
 select('gate');scene.updateMatrixWorld(true)
 return {scene,camera,sun,hemi,fill,shots,select,update,dispose}
}
