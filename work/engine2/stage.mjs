// The demo hosts a plain Three world and an existing game. The SDK itself
// imports neither; both adapters submit to the same frame and history logic.
import * as T from 'three'
import {makeGate} from './gate/index.mjs'
import {makeStage as makeValley} from '../engine1/stage.mjs'
import {createEngine,defaults} from './core/index.mjs'
export const shots={gate:'雨后山门',court:'檐下',stone:'湿石阶',valley:'洄水滩',bank:'林下',path:'自由行走'}
export const atGate=name=>['gate','court','stone'].includes(name)
function makeArchitecture(renderer,metrics,engineFactory){
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 const g=makeGate()
 const reference={render(scene,camera){
  const tone=renderer.toneMapping
  renderer.toneMapping=T.ACESFilmicToneMapping
  try{renderer.setRenderTarget(null);renderer.render(scene,camera)}finally{renderer.toneMapping=tone}
 }}
 const engine=engineFactory(renderer,g.scene,{...g,reference,metrics,span:31,density:.93,sky:true,
  volumes:[{center:[0,1.5,7],extent:[7,5,6]},{center:[0,3,0],extent:[5,4,4]}]})
 function size(w,h,high){
  renderer.setPixelRatio(1);renderer.setSize(w,h,false)
  g.camera.aspect=w/h;g.camera.updateProjectionMatrix();engine.resize(high)
 }
 function frame(dt){g.update(dt);engine.draw(g.camera,{dt})}
 return {...g,engine,size,frame}
}
function makeGame(renderer,metrics,engineFactory){
 let roots,engine
 function factory(){
  return {prepareStatic(s){roots=s.children.slice()},connect({scene,reference}){
   const [sun,fill]=scene.children.filter(o=>o.isDirectionalLight)
   const hemi=scene.children.find(o=>o.isHemisphereLight)
   engine=engineFactory(renderer,scene,{reference,metrics,staticRoots:roots,sun,fill,hemi,span:43,
    lighting:{sun:5,hemi:1.6,fill:.48},density:.90,
    volumes:[{center:[-7,1.65,-11],extent:[9,6,9]},{center:[0,1.6,6],extent:[12,7,10]}]})
   return engine
  }}
 }
 const v=makeValley(renderer,false,factory)
 engine.track(v.view.hero.root)
 return {engine,camera:v.view.camera,select:v.select,frame:v.frame,game:v,
  size(w,h,high){
   const dpr=Math.min(window.devicePixelRatio||1,high?1.5:1)
   v.view.resize(w/dpr,h/dpr,high)
  }}
}
export function makeStage(renderer,{metrics=true,engineFactory=createEngine}={}){
 const worlds=new Map()
 let world,key,name,dimensions=''
 function select(which){
  if(!Object.hasOwn(shots,which))throw RangeError('Unknown camera')
  key=atGate(which)?'gate':'valley'
  if(!worlds.has(key)){
   worlds.set(key,(key==='gate'?makeArchitecture:makeGame)(renderer,metrics,engineFactory))
  }
  world=worlds.get(key);world.engine.meter.reset();world.engine.reset()
  world.select(which);name=which;dimensions=''
 }
 function size(w,h,high=true){
  const id=[w,h,high].join('/')
  if(dimensions!==id){world.size(w,h,high);dimensions=id}
 }
 function frame(dt=0,real=dt){world.frame(dt,real)}
 function draw({view='gate',version='B',width=1280,height=720,samples=1,debug='',fast=false,switches={},fresh=true}={}){
  if(fresh||name!==view)select(view)
  size(width,height,!fast)
  world.engine.set({...defaults,version,debug,...switches})
  const n=version==='A'||debug||!world.engine.config.taa?1:samples
  for(let i=0;i<n;i++)frame(0,!i&&view==='path'?.65:0)
 }
 return {select,size,frame,draw,get name(){return name},get game(){return world.game},
  get camera(){return world.camera},get stats(){return world.engine.stats},get engine(){return world.engine}}
}
