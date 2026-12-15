// Both versions render one production world. Inspection reuses the exact
// simulation state, time and camera. No opponents in this lighting test.
import {makeView} from '../v10/Shanhai-X-src/view.js'
import {SoloPractice} from '../v10/Shanhai-X-src/sessions.js'
import {makeBackend} from './index.mjs'
export const shots={
 valley:{label:'全景',opening:true},
 bank:{label:'林下',inspect:4,az:.34,tilt:.053,range:1.27},
 water:{label:'湿岸',inspect:3,az:.13,tilt:-.092,range:1.83},
 path:{label:'跟拍',pos:[-7,-11],yaw:-.65},
 figure:{label:'人物',inspect:6,az:.12,tilt:.016,range:2.28},
}
export function makeStage(renderer,plain=false,factory=makeBackend){
 const backend=factory(),view=makeView(renderer,undefined,plain?undefined:backend)
 let d,viewKey,inspect,display='',opening=false
 function frame(dt=0,real=dt){
  view.draw(dt,real,d,opening||!!inspect,inspect,false,true)
 }
 function select(name){
  const shot=shots[name]
  if(!shot)throw Error('Unknown camera '+name)
  viewKey=name;view.reset();opening=!!shot.opening
  d=new SoloPractice(()=>{},view.hero.weapon.rules)
  d.p.a=Math.PI-(shot.yaw??.243)
  if(shot.pos)[d.p.x,d.p.z]=shot.pos
  if(shot.yaw!=null)view.look((shot.yaw-.243)/.00248,0,false)
  inspect=shot.inspect==null?null:{index:shot.inspect,x:shot.az,y:shot.tilt,range:shot.range}
 }
 function size(width,height,high=true){
  const key=width+'x'+height+'/'+high
  if(display!==key){view.resize(width,height,high);display=key}
 }
 function draw({version='B',view:name='valley',width=1280,height=720,fast=false,samples=1,debug='',switches={},fresh=true}={}){
  size(width,height,!fast)
  backend.set({...switches,version,debug})
  if(fresh||name!==viewKey)select(name)
  const samplesInfo=[]
  function sample(real){
   const info=renderer.info.render,prev=info.calls,n=info.triangles
   frame(0,real)
   samplesInfo.push({calls:info.calls-prev,triangles:info.triangles-n})
  }
  sample(name==='path'?.65:0)
  if(version==='B'&&!debug&&backend.config.taa)for(let k=1;k<samples;k++)sample(0)
  backend.stats.cost=samplesInfo
  return 0
 }
 return {draw,view,backend,frame,select,size,get simulation(){return d},get inspect(){return inspect},get name(){return viewKey}}
}
