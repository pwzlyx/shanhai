// Portable example. The entry point and Three.js are the only imports.
import * as T from 'three'
import {createEngine,fitPixels} from './shanhai-renderer.mjs'
const renderer=new T.WebGLRenderer({antialias:false})
document.body.append(renderer.domElement)
const camera=new T.PerspectiveCamera(39,1,.065,150)
const scene=new T.Scene()
scene.background=new T.Color(0xb9cdd0)
scene.fog=new T.FogExp2(0xc7d6d9,.02)
const sun=new T.DirectionalLight(0xffdfb1,4.3)
sun.position.set(-4,7,-4)
const hemi=new T.HemisphereLight(0xe3f2ff,0xb58861,1.38)
scene.add(sun,sun.target,hemi)
const slab=new T.Mesh(new T.BoxGeometry(14,.6,9,96,1,64),new T.MeshStandardMaterial({color:0x736e63}))
slab.position.y=-.3;scene.add(slab)
const samples=new T.Group()
const sphere=new T.SphereGeometry(.56,64,48)
for(let i=0;i<5;i++){
 const m=new T.MeshStandardMaterial({color:0xc0874d,metalness:.87,roughness:.09+i*.21})
 const sample=new T.Mesh(sphere,m);sample.position.set((i-2)*1.36,.57,0);samples.add(sample)
}
scene.add(samples)
for(const x of [-4.6,4.6]){
 const pier=new T.Mesh(new T.BoxGeometry(1,4,1.5),new T.MeshStandardMaterial({color:0x842f1d}))
 pier.position.set(x,2,-1.82);scene.add(pier)
}
const surfaces=new Map([[slab.material,{kind:'rock',tileMeters:1.32,wetness:.42}]])
const engine=createEngine(renderer,scene,{sun,hemi,sky:true,span:13,dynamic:[samples],surfaces,

 volumes:[{center:[0,1,0],extent:[5,3,5]}]})
function resize(){
 const {width,height}=fitPixels(innerWidth,innerHeight,{dpr:devicePixelRatio})
 renderer.setSize(width,height,false)
 camera.aspect=width/height;camera.updateProjectionMatrix()
 engine.resize()
}
resize()
addEventListener('resize',resize)
let last=0,frozen=false
addEventListener('keydown',e=>{
 if(e.code==='Space'&&!e.repeat){e.preventDefault();frozen=!frozen}
})
renderer.setAnimationLoop(now=>{
 const t=now*.001
 if(!frozen){
  const az=Math.sin(t*.39)*1.77
  sun.position.set(6*Math.sin(az),7,-6*Math.cos(az))
 }
 samples.position.y=.16*(1+Math.sin(1.3*t))
 camera.position.set(1.4*Math.sin(t*.5),2.44,8.9)
 camera.lookAt(0,.69,0)
 engine.draw(camera,{dt:last?(now-last)/1000:0})
 last=now
})
