// River acceptance run. Coordinates describe the starting pose only.
// The practice simulation owns all subsequent movement and foot contacts.
const HZ=120, SAMPLES=180, SUBSTEPS=4
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const bearing=t=>1.84-2.18*smooth((t-1.78)/1.61)+.19*smooth((t-4.1)/1.4)
const yaw=t=>2.39-3.18*smooth((t-.68)/3.24)+1.046*smooth((t-3.96)/2.17)
const pitch=t=>.117+.09*smooth((t-.6)/1.43)-.086*smooth((t-3.53)/1.56)
const initial=new WeakMap()

export function makeRiver(game){
 if(!game?.view?.lens||game.name!=='path')throw Error("Select 'path' before creating the river run")
 const view=game.view
 if(!initial.has(view)){
  const mist=[]
  let surface
  view.scene.traverse(obj=>{
   if(obj.userData.water?.wake)surface=obj.userData.water
   // The legacy mist advances incrementally, unlike time-sampled foliage.
   if(obj.isSprite&&obj.visible&&obj.material.fog)mist.push([obj,obj.position.clone()])
  })
  if(!surface)throw Error('Missing river surface')
  initial.set(view,{mist,surface})
 }
 const {mist,surface}=initial.get(view)
 let expected=-1,sim
 function reset(){
  view.lens.choose(0)
  game.select('path')
  sim=game.simulation
  for(const [obj,pos] of mist)obj.position.copy(pos)
  for(const ring of surface.wake.value)ring.set(0,0,0,0)
  surface.passTime.value=0
  // Cancel the host's default path bearing via the normal recenter control.
  Object.assign(sim.p,{x:-9.2,z:5.37,a:Math.PI-bearing(0)})
  view.lens.recenter(sim.p)
  view.look((yaw(0)-bearing(0))/.00248,(pitch(0)-.158)/.002,false)
  view.zoomBy(-.43)
  expected=0
 }
 function step(index){
  if(!sim||game.simulation!==sim)throw Error('Reset the river run before stepping')
  if(index!==expected||index>SAMPLES)throw RangeError('River frames must be consecutive from 0 through 180')
  expected++
  if(!index)return
  const t=index/30
  view.look((yaw(t)-yaw(t-1/30))/.00248,(pitch(t)-pitch(t-1/30))/.002,false)
  for(let i=1;i<=SUBSTEPS;i++){
   const tick=(index-1)*SUBSTEPS+i,time=tick/HZ
   const relative=bearing(time)-view.yaw
   Object.assign(sim.keys,{yaw:view.yaw,x:Math.sin(relative),y:Math.cos(relative),
    lock:false,walk:false,sprint:tick>=437&&tick<586})
   sim.tick(1/HZ)
  }
 }
 return {reset,step}
}
