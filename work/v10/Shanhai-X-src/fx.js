import * as T from 'three'
import {clamp} from './duel.js'
const {cos,sin,random,PI,min,max,hypot}=Math
function tex(size,fn){
 const c=document.createElement('canvas');c.width=c.height=size
 const ctx=c.getContext('2d')
 fn(ctx,size);const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;return m
}
// A short ring of world-space blade samples, measured in simulation seconds.
// Interpolate the grip and blade direction separately so a turn between two
// display frames cannot shorten the arc. The first column always touches the
// rendered weapon, even when the display runs faster than the sample clock.
const samplePeriod=1/120,trailLife=.115
const sampleCount=Math.ceil(trailLife/samplePeriod)+1,ribbonColumns=sampleCount+1
function motionTrail(ribbon){
 const g=ribbon.geometry,uv=g.attributes.uv,pos=g.attributes.position
 pos.setUsage(T.DynamicDrawUsage);uv.setUsage(T.DynamicDrawUsage)
 const ring=Array.from({length:sampleCount},()=>({t:0,tip:new T.Vector3(),base:new T.Vector3()}))
 const lastGrip=new T.Vector3(),lastAxis=new T.Vector3(),axis=new T.Vector3()
 let cursor=0,count=0,next=0,previous=-Infinity,active=false
 function clear(){cursor=count=0;active=false;ribbon.visible=false}
 function drawPoint(i,tip,grip,age){
  pos.setXYZ(i,tip.x,tip.y,tip.z)
  pos.setXYZ(i+ribbonColumns,grip.x,grip.y,grip.z)
  uv.setX(i,age);uv.setX(i+ribbonColumns,age)
 }
 function update(t,dt,show,tip,grip){
  if(dt<=0)return
  if(show){
   const length=axis.subVectors(tip,grip).length()
   axis.normalize()
   if(!active||t-previous>trailLife||t<=previous){
    // Never connect separate attacks or a discontinuity after a camera pause.
    clear();next=t;lastGrip.copy(grip);lastAxis.copy(axis);previous=t-dt
   }
   for(;next<=t+1e-8;next+=samplePeriod){
    const a=ring[cursor],w=clamp((next-previous)/(t-previous))
    a.t=next;a.base.lerpVectors(lastGrip,grip,w)
    a.tip.lerpVectors(lastAxis,axis,w).normalize().multiplyScalar(length).add(a.base)
    cursor=(cursor+1)%sampleCount;count=min(sampleCount,count+1)
   }
   lastGrip.copy(grip);lastAxis.copy(axis);previous=t
  }
  active=show
  let written=0
  if(show)drawPoint(written++,tip,grip,0)
  for(let i=0;i<count;i++){
   const point=ring[(cursor+sampleCount-1-i)%sampleCount]
   const age=(t-point.t)/trailLife
   if(age>1){count=i;break}
   if(show&&age<1e-5)continue
   drawPoint(written++,point.tip,point.base,age)
  }
  ribbon.visible=written>1
  if(ribbon.visible){
   g.setDrawRange(0,6*(written-1))
   pos.needsUpdate=uv.needsUpdate=true
  }
 }
 clear()
 return {update,clear}
}
export function effects(scene,hero,beast,water){
 const disk=tex(128,c=>{let g=c.createRadialGradient(64,64,0,64,64,64)
 for(const [r,a] of [[0,1],[.12,.84],[.39,.39],[.71,.1],[1,0]])g.addColorStop(r,'rgba(255,255,255,'+a+')')
 c.fillStyle=g;c.fillRect(0,0,128,128)})
 const shadow=(size,w)=>{
  const m=new T.Mesh(new T.PlaneGeometry(size,w),new T.MeshBasicMaterial({color:0x080707,transparent:true,map:disk,depthWrite:false}))
  m.rotation.x=-PI/2;scene.add(m);m.renderOrder=1;return m
 }
 const ps=shadow(1.86,1.36),bs=shadow(4,8.15)
 const sprite=(color,add=false)=>{
  const m=new T.Sprite(new T.SpriteMaterial({map:disk,color,transparent:true,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending}))
  m.renderOrder=add?8:2;scene.add(m);m.visible=false;return m
 }
 const plume=tex(128,(ctx,n)=>{
  const q=ctx.createImageData(n,n),f=new Float32Array(n*n)
  for(let amp=1,s=2;s<=64;s*=2,amp*=.71){
   const a=Float32Array.from({length:(s+1)**2},random)
   for(let i=0;i<n*n;i++){
    const x=i%n/n*s,y=(i/n|0)/n*s,k=(y|0)*(s+1)+(x|0),u=x%1,v=y%1
    f[i]+=((a[k]*(1-u)+a[k+1]*u)*(1-v)+(a[k+s+1]*(1-u)+a[k+s+2]*u)*v-.44)*amp
   }
  }
  for(let i=0;i<n*n;i++){
   q.data.fill(255,i*4,i*4+3)
   const d=hypot((i%n)/64-1,(i/n|0)/64-1)
   q.data[4*i+3]=255*clamp(f[i]*1.25+.13)*clamp(1-d)**1.65
  }ctx.putImageData(q,0,0)
 })
 const haze=Array.from({length:17},(_,i)=>{
  const m=sprite(0xc8d4d6);m.material.map=plume;m.visible=true
  let a=i*2.399; m.position.set(24*sin(a),.76+random()*2.17,24*cos(a));m.scale.set(11+random()*13,3+random()*4.6,1)
  m.material.opacity=.07+random()*.135;m.material.rotation=(random()-.5)*.14;return m
 })
 const dust=Array.from({length:46},()=>{const m=sprite(0xba9f80);m.material.map=plume;m.material.fog=false;return m})
 let head=0
 function puff(x,y,z,size,power=.7,c=0xa8947c){
  const m=dust[head++%dust.length];m.position.set(x,y,z);m.scale.setScalar(size*.45);m.material.rotation=random()*PI;m.material.color.setHex(c)
  const a=m.userData;m.visible=true;a.age=0;a.d=.41+random()*.48;a.size=size;a.power=power
  a.vx=(random()-.5)*.77;a.vy=.34+random()*.52
 }
 const shard=(count,add)=>{
  let m=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({transparent:true,depthWrite:!add,blending:add?T.AdditiveBlending:T.NormalBlending}),count)
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  m.frustumCulled=false;m.renderOrder=add?7:3;scene.add(m);m.count=0;return m
 }
 const sparks=shard(220,true),debris=shard(290,false),motes=shard(240,true)
 const fly=Array.from({length:124},()=>[random()*34-17,random()*9,random()*34-17,random()*.010+.003])
 motes.material.color.setHex(0xd5af6b);motes.material.opacity=.39;motes.count=fly.length
 const obj=new T.Object3D(),up=new T.Vector3(0,1,0),vel=new T.Vector3()
 const parts=[],color=new T.Color(),maxParts=sparks.instanceMatrix.count+debris.instanceMatrix.count
 let living=0
 function spray(x,y,z,n,col,speed=5,grav=16,d=.47,size=.022,lit=false){
  color.set(col)
  for(let i=0;i<n&&living<maxParts;i++){
   const a=random()*PI*2,u=speed*(.25+random()*.82)
   const particle=parts[living]??(parts[living]={v:new T.Vector3(),c:new T.Color()})
   living++
   particle.x=x;particle.y=y;particle.z=z;particle.grav=grav;particle.age=0;particle.lit=lit
   particle.v.set(cos(a)*u,speed*(random()-.36*(y>.58)),sin(a)*u)
   particle.d=d*(.45+random());particle.size=size*(random()+.21)
   particle.c.copy(color).multiplyScalar(.66+random()*.57)
  }
 }
 const flare=sprite(0xff962a,true),aura=sprite(0xffbb69,true)
 const landing=new T.Vector3()
 let flash=0,step=0,paw=0,footfall=0,dampStep=false
 // Contact positions are world-space. The ground stores the wave and
 // the particles get a short ballistic flight through the same point.
 function wet(x,z){return !!water?.submerged?.(x,z)}
 function droplets(x,z,k){
  water.disturb(x,z,k)
  spray(x,.042,z,Math.round(8*k),0xadcede,1.36*Math.sqrt(k),9.81,.37,.012)
  spray(x,.056,z,Math.round(4*k),0x8395a2,.84*Math.sqrt(k),9.81,.28,.006,true)
 }
 function footstep(pos,k){
  if(wet(pos.x,pos.z))droplets(pos.x,pos.z,k)
  else puff(pos.x,.058,pos.z,.83*k,.27*k,0x978671)
 }
 function splash(o,k=1){
  if(wet(o.x,o.z)){droplets(o.x,o.z,Math.min(2,k*1.6));return}
  puff(o.x,.19,o.z,k*2.1,.62);spray(o.x,.11,o.z,13*k,0x493629,3.18*k,15,.49,.024)
 }
 function strike(q){
  let {x,y,z,heavy,full}=q
  spray(x,y,z,full?52:heavy?34:13,0xffb752,heavy?7.6:5.7,9,.32,.019,true)
  spray(x,y,z,heavy?32:14,0x462312,4.9,14,.41,.026)
  puff(x,y,z,heavy?3.1:1.9,.85,0x8b6343)
  flare.position.set(x,y,z);flash=q.full?1:q.heavy?.8:.42
 }
 const g=new T.PlaneGeometry(1,1,ribbonColumns-1,1)
 const ribbon=new T.Mesh(g,new T.MeshBasicMaterial({map:tex(128,c=>{
  const g=c.createLinearGradient(0,0,0,128)
  for(let [x,v] of [[0,0],[.028,.9],[.053,.29],[.24,.09],[1,0]])g.addColorStop(x,'rgba(255,255,255,'+v+')')
  c.fillStyle=g;c.fillRect(0,0,128,128);c.globalCompositeOperation='destination-in'
  const h=c.createLinearGradient(0,0,128,0);h.addColorStop(0,'white');h.addColorStop(1,'transparent');c.fillStyle=h;c.fillRect(0,0,128,128)
 }),side:T.DoubleSide,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.47,color:0xffe2b4}))
 ribbon.frustumCulled=false;ribbon.renderOrder=5;scene.add(ribbon)
 const trail=motionTrail(ribbon),tip=new T.Vector3(),base=new T.Vector3()
 let rollDust=0,chargeDust=0
 function update(t,dt,d){
  const {p,b}=d
  ps.position.set(p.x,.028,p.z);ps.material.opacity=.77*clamp(1-.82*p.y)
  bs.visible=beast?.root.visible!==false
  if(bs.visible){
   bs.position.set(b.x,.029,b.z);bs.rotation.z=b.a
   bs.material.opacity=.72*clamp(1-b.y*.38)
  }
  for(let i=0;i<haze.length;i++)haze[i].position.x+=dt*.39*cos(i*2.84+t*.19)
  const matrices=motes.instanceMatrix.array
  for(let i=0;i<fly.length;i++){
   const a=fly[i],k=16*i,r=a[3]*clamp(.19+.73*sin(i*783+.81*t))
   // Instance matrices begin as identity. Only translation and size vary.
   matrices[k]=matrices[k+5]=matrices[k+10]=r
   matrices[k+12]=a[0]+3.2*sin(.31*t+i*17)
   matrices[k+13]=a[1]+sin(i+t*.74)*.59
   matrices[k+14]=a[2]+cos(.53*t+i)
  }
  motes.instanceMatrix.needsUpdate=true
  // Touchdown is emitted by the rig. Anchor dust where the foot actually
  // landed, not at the actor's centre a guessed half-stride later.
  if(Number.isFinite(hero.footfall)){
   if(dt>0&&hero.footfall>0&&hero.footfall!==footfall&&hero.landedFoot){
    hero.landedFoot.getWorldPosition(landing)
    dampStep=wet(landing.x,landing.z)
    footstep(landing,p.sprinting?1.23:p.walking?.67:1)
   }
   footfall=hero.footfall
  }else if(dt>0&&p.speed>.04&&t>step){
   step=t+(p.sprinting?.214:.32);footstep(p,1)
  }
  if(bs.visible&&dt>0&&t>paw&&b.y<.08){
   if(beast?.feet){
    for(const foot of beast.feet)if(foot.landed){
     foot.paw.getWorldPosition(landing)
     footstep(landing,1.5)
     paw=t+.09;break
    }
   }else if(b.speed>.15){
    paw=t+.22;footstep(b,1.5)
   }
  }
  // Preserve the original mean emission rate at 60 Hz on slower and faster displays.
  if(p.state==='roll'&&p.t<.63){
   rollDust+=dt*(wet(p.x,p.z)?8:24)
   for(;rollDust>=1;rollDust--)footstep(p,.80)
  }else rollDust=0
  const cutting=p.state==='slash'&&p.t>(hero.trailWindow?.[0]??.19)&&p.t<(hero.trailWindow?.[1]??.66)
  aura.visible=p.state==='charge'&&p.charge>.19
  if(cutting||aura.visible)hero.base.getWorldPosition(base)
  if(cutting)hero.tip.getWorldPosition(tip)
  trail.update(t,dt,cutting,tip,base)
  flash=max(0,flash-dt*6.7);flare.visible=flash>0;flare.scale.set(1.84*flash,1.21*flash,1);flare.material.opacity=flash*.69
  if(aura.visible){
   aura.position.copy(base);aura.scale.setScalar(.53+.63*p.charge);aura.material.opacity=p.charge*.54
   if(p.charge>.69){
    chargeDust+=dt*24.6
    for(;chargeDust>=1;chargeDust--)spray(base.x,base.y,base.z,1,0xff8a3a,.56,-1,.34,.013,true)
   }
  }else chargeDust=0
  for(const m of dust)if(m.visible){
   const a=m.userData;a.age+=dt/a.d;m.position.x+=a.vx*dt;m.position.y+=a.vy*dt;m.scale.setScalar((a.age+.58)*a.size);m.material.opacity=a.power*clamp(1-a.age)**1.41;m.visible=a.age<1
  }
  sparks.count=debris.count=0
  for(let i=living-1;i>=0;i--){
   const a=parts[i],m=a.lit?sparks:debris;a.age+=dt
   if(a.age>a.d||a.y<-.06||m.count>=m.instanceMatrix.count){
    parts[i]=parts[--living];parts[living]=a;continue
   }
   a.x+=a.v.x*dt;a.y+=(a.v.y-.5*a.grav*dt)*dt;a.z+=a.v.z*dt;a.v.y-=a.grav*dt
   const r=a.size*(1-a.age/a.d)
   obj.position.set(a.x,a.y,a.z);obj.quaternion.setFromUnitVectors(up,vel.copy(a.v).normalize());obj.scale.set(r,r*(a.lit?2+a.v.length()*.81:1.56),r)
   obj.updateMatrix();m.setMatrixAt(m.count,obj.matrix);m.setColorAt(m.count,a.c);m.count++
  }
  if(sparks.count)sparks.instanceMatrix.needsUpdate=sparks.instanceColor.needsUpdate=true
  if(debris.count)debris.instanceMatrix.needsUpdate=debris.instanceColor.needsUpdate=true
 }
 function clear(){
  dampStep=false
  living=head=step=paw=footfall=rollDust=chargeDust=flash=0
  sparks.count=debris.count=0;flare.visible=aura.visible=false
  for(const m of dust)m.visible=false
  trail.clear()
 }
 return {update,clear,strike,spray,splash,puff,footstep,wet,get dampStep(){return dampStep}}
}
