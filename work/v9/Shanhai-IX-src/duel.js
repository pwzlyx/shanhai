import {duanyueRules,attackFor,advanceFor} from './weapon.js'
import {defineMovement,movementProfile,groundRate,driveGround,driveAir,jumpPhase} from './movement.js'
// Local +Z is forward for both rigs; camera yaw zero looks down world -Z.
const {sin,cos,atan2,hypot,PI,abs,max,min,sqrt}=Math
export const clamp=(v,a=0,b=1)=>min(b,max(a,v))
export const angle=a=>atan2(sin(a),cos(a))
const ease=t=>clamp(t)**2*(3-2*clamp(t))
function limit(o,r){const k=max(1,hypot(o.x,o.z)/r);o.x/=k;o.z/=k}
function travel(o,a,r){o.x+=r*sin(a);o.z+=r*cos(a)}
function turn(o,a,v){o.a=angle(o.a+clamp(angle(a-o.a),-v,v))}
function state(o,name,d=1){o.state=name;o.t=0;o.d=d}
function free(p){return p.state==='idle'||p.state==='run'}
function canAct(p){return free(p)||p.state==='guard'&&p.t>.18}
const moves={
 // Anticipation, active animation, recovery, HP pressure, guard pressure.
 claw:[.91,.71,1.21,17,23],
 dash:[1.04,.72,1.65,23,34],
 burst:[1.23,.83,1.78,24,36],
 leap:[1.02,.98,1.76,28,44]
}
export const names={claw:'裂爪',dash:'穿林',burst:'五尾震',leap:'坠山'}

// Local X, Y, Z, half extents, damage scale. Separate leg volumes let
// a low side cut catch the leg even with the chest outside the sweep.
const anatomy=[
 ['head',0,2.05,2.05,.75,.74,.84,1.34],
 ['chest',0,1.79,1.05,1,.88,1.03,1],
 ['flank',0,1.70,0,.84,.76,.94,.91],
 ['rump',0,1.65,-1.27,.89,.75,.99,.85],
 ...[-1,1].flatMap(k=>[
  ['leg',k*.66,.84,1.49,.39,.84,.55,1.02],
  ['leg',k*.64,.89,-1.41,.42,.89,.56,.97]
 ])
]
// A two-handed chop traces an arc through the vertical plane. For a sweep,
// test short consecutive radial slices instead. Intersect each segment in
// normalized ellipsoid coordinates and use the FIRST point of entry.
function contact(p,b){
 if(b.y>1.53)return null
 const sweep=p.combo===1,heavy=p.combo===2,down=b.state==='stun'
 const sx=sin(b.a),sz=cos(b.a),dx=p.x-b.x,dz=p.z-b.z
 const ox=dx*sz-dz*sx,oz=dx*sx+dz*sz
 const strikeHeight=sweep?1.22:1.31
 let best=null,bestScore=Infinity
 if(hypot(dx,dz)>6.7)return null
 for(const [part,x,y,z,width,height,length,scale] of anatomy){
  const head=part==='head',leg=part==='leg'
  const low=down?(leg?.18:.81):b.state==='wind'?ease(b.t)*(head?.52:.18):0
  const reach=head&&b.state==='attack'&&b.move==='claw'?.24:0
  const ey=y+b.y-low,ez=z+reach
  const vertical=clamp((ey-strikeHeight)/(sweep?.29:1.17),-1,1)
  const targetY=strikeHeight+vertical*(sweep?.29:1.17)
  const h=(targetY-ey)/(height+.14)
  if(abs(h)>1)continue
  const r=width+.14,l=length+.14
  const nx=(ox-x)/r,nz=(oz-ez)/l
  const c=nx*nx+nz*nz+h*h-1
  const span=(sweep?2.93:2.89)-.21*vertical**2
  for(let k=sweep?-5:0;k<=(sweep?5:0);k++){
   const a=angle(p.a-b.a)+k*.218,u=sin(a)/r,v=cos(a)/l
   const m=u*u+v*v,d=nx*u+nz*v,disc=d*d-m*c
   if(disc<0)continue
   const root=sqrt(disc)
   const t=max(.32,(-d-root)/m)
   if(t>span||(-d+root)/m<.32)continue
   // Bias contact close to the blade centre line and prefer exposed paws
   // over the shielded body if both surfaces are almost coincident.
   const score=t+abs(k)*.19-(head?.16:leg?.055:0)
   if(score>=bestScore)continue
   bestScore=score
   const reachPoint=min(span,t+.15)
   best={x:p.x+sin(p.a+k*.218)*reachPoint,y:targetY,z:p.z+cos(p.a+k*.218)*reachPoint,part,scale,head}
  }
 }
 return best
}

export class Duel {
 constructor(emit=()=>{},hard=false,weapon=duanyueRules,movement=movementProfile){
  this.movement=defineMovement(movement);this.interruptedJump=null
  this.weapon=weapon
  this.emit=emit;this.hard=hard;this.clock=0;this.result='';this.comboWindow=0;this.counter=0;this.sequence=0;this.next=0
  this.p={jumpProfile:this.movement.jump,x:-.85,z:5.8,y:0,a:PI-.28,hp:100,sp:100,flasks:hard?1:3,speed:0,charge:0,stage:0,combo:0,chain:0,inv:0,regen:0,flash:0,
   sheathed:true,sprinting:false,walking:false,exhausted:false,vx:0,vz:0,power:false,block:0}
  this.b={x:2.1,z:-4.5,y:0,a:-.28,hp:1,total:hard?3400:2450,stagger:0,move:'dash',rage:false,hit:0,speed:0,
   broken:false,horn:1,sidestep:0,stalk:0,slam:false}
  this.stats={dodges:0,hits:0,peak:0,breaks:0,parries:0,blocked:0}
  state(this.p,'idle');state(this.b,'idle',2.35)
  this.keys={x:0,y:0,yaw:0,lock:false,sprint:false,walk:false};this.clearInput()
 }
 get dist(){return hypot(this.b.x-this.p.x,this.b.z-this.p.z)}
 clearInput(){
  this.held=this.guarding=this.jumpRequested=false
  this.quick=this.roll=this.sweep=this.guard=this.sheathe=this.heal=0
 }
 press(action){
  if(this.result)return
  if(action==='attack'){this.held=true;this.quick=.35;this.sweep=0}
  if(action==='guard'){this.guarding=true;this.guard=.28}
  if(action==='sweep'){this.sweep=.37;this.quick=0}
  if(action==='roll')this.roll=.26
  // Edge triggered, unlike buffered attack inputs. Never chain from midair.
  if(action==='jump'&&free(this.p)&&this.p.y===0)this.jumpRequested=true
  if(action==='heal')this.heal=.28
  if(action==='sheathe')this.sheathe=.32
 }
 release(){this.held=false}
 releaseGuard(){this.guarding=false}
 hitBoss(){
  const p=this.p,b=this.b
  if(this.result)return
  const hit=contact(p,b)
  p.connected=!!hit
  if(!hit){this.emit('miss');return}
  const {part,head,scale}=hit,heavy=p.combo===2,full=p.charge>=.999
  const stun=b.state==='stun'
  const dmg=Math.round((heavy?(full?145:51+74*p.charge):p.combo===1?38:41)*scale*
   [1,1.16,1.59][p.chain]*(p.power?1.26:1)*(stun?1.22:1)*(head&&b.broken?1.08:1))
  b.hp=max(0,b.hp-dmg/b.total);b.hit=1
  this.stats.hits++;this.stats.peak=max(this.stats.peak,dmg)
  this.emit('strike',{...hit,dmg,heavy,full,power:p.power,chain:p.chain})
  const hornDamage=head&&!b.broken
  if(hornDamage)b.horn=max(0,b.horn-dmg/(this.hard?535:362))
  const cracked=hornDamage&&b.horn===0
  if(cracked){b.broken=true;this.emit('horn',hit)}
  if(!b.hp){b.y=0;state(b,'dead',1.65);this.result='win';this.emit('end','win');return}
  if(!stun){
   b.stagger+=(heavy?18+p.charge*13:7)*(part==='leg'?1.74:head?1.20:1)*(p.chain===2?1.32:1)/(this.hard?1.25:1)
   if(cracked||b.stagger>=100){
    b.stagger=100;state(b,'stun',this.hard?3.42:4.27);b.y=0;b.speed=0;this.stats.breaks++;this.emit('break')
   }
  }
  this.enrage()
 }
 enrage(){
  const b=this.b
  if(!b.rage&&b.hp<=.5&&b.state!=='stun'){b.rage=true;this.emit('rage')}
 }
 hurt(){
  const p=this.p,b=this.b
  if(this.connected||this.result)return
  this.connected=true
  if(p.inv>0){
   if(p.state==='roll'&&p.t<.5){this.counter=2.85;p.sp=min(100,p.sp+16);this.stats.dodges++;this.emit('perfect')}
   return
  }
  const v=moves[b.move],fac=(b.rage?1.14:1)*(this.hard?1.28:1)*(b.move==='dash'&&b.broken?.68:1)
  let dmg=Math.round(v[3]*fac)
  const toward=atan2(b.x-p.x,b.z-p.z),front=abs(angle(p.a-toward))<1.28
  const brace=p.state==='brace'&&p.t>=.055&&p.t<=.68
  if(front&&(brace||p.state==='guard'&&p.t*p.d>=.045)){
   const perfect=brace?p.t<.46:p.t*p.d<=.24
   const cost=brace?0:perfect?6:Math.ceil(v[4]*fac)
   if(p.sp>=cost){
    p.sp-=cost;p.regen=.61;p.block=1;p.inv=.41
    this.stats.blocked++
    if(perfect){
     this.counter=2.9;this.stats.parries++
     if(!brace){this.next=max(1,this.next);this.comboWindow=1.17}
     this.emit('parry')
    }else{
     // Guarded damage cannot finish off the player.
     p.hp=max(1,p.hp-Math.round(dmg*.12));this.emit('block')
    }
    travel(p,toward,perfect?-.1:-.42)
    return
   }
   p.sp=0;p.regen=.83;this.emit('guardbreak')
  }
  p.hp=max(0,p.hp-dmg);p.flash=1;p.inv=1.22;p.charge=p.stage=0
  p.recoil=toward+PI;this.held=false;this.quick=this.sweep=this.guard=0;this.comboWindow=0;p.chain=0;p.sprinting=false
  p.vx=p.vz=0;p.speed=0;p.walking=false;this.jumpRequested=false
  if(p.state==='jump'){
   const phase=jumpPhase(p.t,this.movement.jump)
   if(phase.anticipation===1&&phase.flight<1)this.interruptedJump=p.t
  }
  state(p,p.hp?'hurt':'dead',p.hp?(dmg>=25?.89:.65):1.13);this.emit('wound',dmg)
  if(!p.hp){this.result='lose';this.emit('end','lose')}
 }
 target(){
  const {b}=this
  b.len=b.move==='dash'?clamp(this.dist+3.15,6.2,15.6):clamp(this.dist-1.62,1.24,12.8)
  const end={x:b.ox,z:b.oz};travel(end,b.a,b.len);limit(end,15.5)
  b.tx=end.x;b.tz=end.z
 }
 wind(move){
  const {p,b}=this
  b.slam=false;b.move=move;b.speed=0;b.a=atan2(p.x-b.x,p.z-b.z)
  const v=moves[move];b.fast=(b.rage?.86:1)*(this.hard?.9:1)
  state(b,'wind',v[0]*b.fast);b.ox=b.x;b.oz=b.z
  this.target();this.connected=false;this.emit('warn',move)
 }
 stalk(){
  const b=this.b
  state(b,'chase')
  // A prowling half-step before committing. Never snap-turn to the hunter.
  b.stalk=[.67,.95,.46,.73,1.20,.40,.89][this.sequence%7]*(b.rage?.7:1)
  b.sidestep=this.sequence%3===0?1:-1
 }
 ai(dt){
  const {b,p}=this
  const d=this.dist,aim=atan2(p.x-b.x,p.z-b.z)
  b.t+=dt/b.d;b.hit=max(0,b.hit-dt*6.8);b.speed=0
  if(b.state==='stun'){
   b.stagger=100*(1-clamp(b.t))
   if(b.t>=1){this.stalk();this.enrage()}
  }else if(b.state==='idle'){
   turn(b,aim,dt*1.05)
   if(b.t>=1||b.hp<1||d<5.65)this.stalk()
  }else if(b.state==='chase'){
   const circle=b.t<b.stalk&&d<7.6&&this.sequence>0
   turn(b,aim+(circle?.47*b.sidestep:0),dt*(b.rage?3.82:2.94))
   if((d>11.2||b.t<b.stalk&&d>4.16)&&abs(angle(b.a-aim))<1.12){
    b.speed=clamp(b.t*3.6,.26,b.rage?1:.84)
    travel(b,b.a,dt*b.speed*5.7)
   }else if(circle){
    b.speed=.36;travel(b,aim+1.48*b.sidestep,dt*1.92)
   }else if(b.t>=b.stalk&&abs(angle(b.a-aim))<.14){
    const n=this.sequence++
    let choice
    if(d>5.35)choice=b.move==='dash'||d>9.8?'leap':'dash'
    else if(n%4===3&&p.hp>=51)choice='dash'
    else if(n%6===5&&d>2.6)choice='leap'
    else if(b.move==='claw')choice=d>4.3?'dash':'burst'
    else choice=['claw','burst','claw','dash','claw','leap','burst'][n%7]
    if(choice===b.move)choice=b.move==='claw'?'burst':'claw'
    this.wind(choice)
   }
  }else if(b.state==='wind'){
   if(b.t<.4){turn(b,aim,dt*1.52*(1-b.t/.4));this.target()}
   if(b.t>=1){state(b,'attack',moves[b.move][1]);this.emit('action',b.move)}
  }else if(b.state==='attack'){
   const t=clamp(b.t),m=b.move
   if(m==='dash'||m==='leap'){
    let k=ease(t/.95)
    if(m==='leap'){k=ease(t/.8);b.y=sin(clamp(t/.8)*PI)*2.82}
    b.x=b.ox+(b.tx-b.ox)*k;b.z=b.oz+(b.tz-b.oz)*k
    const dx=p.x-b.x,dz=p.z-b.z
    const forward=dx*sin(b.a)+dz*cos(b.a),side=dx*cos(b.a)-dz*sin(b.a)
    if(m==='dash'&&t>.08&&t<.89&&abs(side)<1.41&&forward>-.31&&forward<3.12)this.hurt()
    if(m==='leap'&&t>=.79&&t<=.96&&hypot(side,forward-1.15)<=3.33)this.hurt()
   }
   if(m==='claw'){
    const reach=.57*ease(t/.36)
    b.x=b.ox+sin(b.a)*reach;b.z=b.oz+cos(b.a)*reach
    if(t>.223&&t<.53&&d<=4.46&&abs(angle(aim-b.a))<1.19)this.hurt()
   }
   if(m==='burst'&&t>.23&&t<.62&&d<=5.88)this.hurt()
   const beat=m==='leap'?.79:.23
   if(t>=beat&&!b.slam){this.emit('slam',m);b.slam=true}
   if(t>=1){b.y=0;state(b,'recover',moves[m][2]*b.fast)}
  }else if(b.state==='recover'){
   if(b.t>.71)turn(b,aim,dt*.94)
   if(b.t>=1)this.stalk()
  }
  limit(b,15.5)
 }
 // Actions have separate entry, committed and recovery windows. A short
 // directional buffer makes the next swing responsive without cutting off
 // the part of the animation that carries the weight.
 startCharge(aim){
  const p=this.p
  p.chain=this.comboWindow>0?this.next:0
  p.draw=p.sheathed;p.sheathed=false;p.charge=p.stage=0
  p.startAngle=aim;p.drawSpeed=hypot(p.vx,p.vz)
  this.quick=0;this.comboWindow=0
  state(p,'charge',p.chain===2?this.weapon.finalChargeTime:this.weapon.chargeTime)
 }
 slash(combo){
  const p=this.p
  p.combo=combo;p.struck=false;p.connected=false
  p.power=this.counter>0;this.counter=0
  state(p,'slash',attackFor(p,this.weapon).seconds)
  this.emit('swing',combo)
 }
 endSlash(){
  const p=this.p
  if(p.chain<2){this.next=p.chain+1;this.comboWindow=.93}
  else{this.next=0;this.comboWindow=0}
  p.charge=p.stage=0;p.draw=false;state(p,'idle')
 }
 sheatheAction(){
  const p=this.p
  this.sheathe=0;this.comboWindow=0
  p.chain=p.stage=p.charge=0
  state(p,'sheathe',.55);this.emit('sheathe',!p.sheathed)
 }
 run(dt,dir,strength,rate){
  driveGround(this.p,dt,dir,strength,rate,this.movement)
 }
 player(dt){
  const {p,b,keys}=this
  this.counter=max(0,this.counter-dt);this.comboWindow-=dt
  p.inv=max(0,p.inv-dt);p.flash=max(0,p.flash-dt*3.3);p.block=max(0,p.block-dt*5.5)
  p.regen-=dt;p.t+=dt/p.d;p.speed=0;p.sprinting=p.walking=false
  const strength=clamp(hypot(keys.x,keys.y)),moving=strength>.12
  // The locked shoulder camera looks off-axis at close range. Use the
  // target bearing here so W approaches directly, A/D orbit without drifting.
  const forward=keys.lock?atan2(b.x-p.x,b.z-p.z):PI-keys.yaw
  const dir=moving?forward-atan2(keys.x,keys.y):forward
  const aim=keys.lock?forward:dir
  const sprint=keys.sprint&&!keys.walk&&moving&&!p.exhausted&&p.sp>0
  const rate=groundRate(this.movement,p.sheathed,keys.walk,sprint)
  const clip=attackFor(p,this.weapon)
  const followup=p.state==='slash'&&p.t>(p.connected?clip.follow:clip.missFollow)
  const canRoll=free(p)||p.state==='charge'||p.state==='guard'||
    (p.state==='slash'&&p.t>(p.connected?clip.roll:clip.missRoll))||
    (p.state==='heal'&&p.t>.72)
  let tookAction=false
  if(this.roll>0&&canRoll){
   if(p.sp>=24){
    this.roll=0;state(p,'roll',p.sheathed?.58:.67);p.inv=.298;p.sp-=24;p.regen=.42;p.charge=0
    p.dive=moving?dir:keys.lock?aim-PI/2:forward;p.a=p.dive;p.vx=p.vz=0
    p.stage=0;this.quick=this.sweep=this.guard=0;this.held=false;this.comboWindow=0
    this.emit('roll');tookAction=true
   }else{this.emit('tired');this.roll=0}
  }
  if(!tookAction&&p.state==='charge'&&this.guard>0){
   this.guard=0
   if(p.sp>=16){
    p.sp-=16;p.regen=.48;p.retained=p.charge;p.chargeTime=p.d
    state(p,'brace',.62);this.emit('brace')
   }else this.emit('tired')
  }
  if(followup&&!tookAction&&(this.sweep>0||this.held||this.quick>0||this.guard>0||this.guarding))this.endSlash()
  if(canAct(p)){
   if(this.heal>0){
    if(p.flasks&&p.hp<100){
     p.sheathed=true;this.comboWindow=0;p.drunk=false;state(p,'heal',1.29)
    }else this.emit(p.flasks?'healthy':'empty')
    this.heal=0
   }else if(this.sheathe>0){
    this.sheatheAction()
   }else if(this.sweep>0){
    this.startCharge(aim);this.sweep=0;this.slash(1)
   }else if(this.quick>0||this.held){
    this.startCharge(aim)
   }else if(p.state!=='guard'&&(this.guarding||this.guard>0)){
    p.sheathed=false;this.guard=0
    state(p,'guard')
   }else if(this.jumpRequested&&free(p)&&p.y===0){
    this.comboWindow=0;p.chain=p.charge=p.stage=0
    state(p,'jump',this.movement.jump.seconds)
   }else if(sprint&&!p.sheathed&&p.state!=='guard'){
    this.sheatheAction()
   }
  }
  this.jumpRequested=false
  for(const k of ['roll','quick','sweep','heal','sheathe','guard'])this[k]=max(0,this[k]-dt)
  if(free(p)||p.state==='jump'){
   const profile=this.movement,phase=p.state==='jump'?jumpPhase(p.t,profile.jump):null
   const air=phase&&phase.flight>0&&phase.landing===0
   p.sprinting=sprint&&p.sheathed
   // Releasing the stick on the jump press should not brake away the
   // running start before takeoff.
   if(air||(phase&&!moving&&phase.flight===0))driveAir(p,dt,dir,moving?strength:0,rate,profile)
   else this.run(dt,dir,moving?strength:0,rate)
   if(p.sprinting){p.sp=max(0,p.sp-10.3*dt);p.regen=.43;if(!p.sp)p.exhausted=true}
   if(moving||keys.lock)turn(p,p.sprinting?dir:aim,dt*(air?profile.airTurn:p.sheathed?11:8.9))
   if(phase){
    const prev=jumpPhase(p.t-dt/p.d,profile.jump)
    p.y=phase.height
    if(phase.anticipation===1&&prev.anticipation<1)this.emit('jump')
    if(phase.flight===1&&prev.flight<1)this.emit('land')
   }
   if(!phase||phase.landing===1){
    p.state=p.speed>.053?'run':'idle'
    if(phase){p.t=0;p.d=1}
    p.walking=!!keys.walk&&moving&&p.state==='run'
   }
   if(this.comboWindow<=0)p.chain=0
  }else if(p.state==='sheathe'){
   this.run(dt,dir,moving?strength:0,2.04)
   if(moving)turn(p,dir,dt*8)
   if(p.t>=1){p.sheathed=!p.sheathed;state(p,'idle')}
  }else if(p.state==='charge'){
   // Plant feet after absorbing the momentum of a running draw.
   this.run(dt,dir,0,0);p.speed=0
   const rate=p.t<.17?12:2.1
   turn(p,aim,rate*dt)
   p.charge=clamp(p.t)
   const stage=p.charge>=1?3:p.charge>=.66?2:p.charge>=.32?1:0
   if(stage>p.stage){p.stage=stage;this.emit('charging',stage)}
   if(!this.held)this.slash(p.charge>=this.weapon.chargedAt||p.chain===2?2:0)
  }else if(p.state==='brace'){
   p.vx=p.vz=0
   travel(p,p.a,.72*(ease(p.t/.5)-ease((p.t-dt/p.d)/.5)))
   if(p.t>=1){
    state(p,'charge',p.chargeTime)
    p.t=p.charge=p.retained
    if(!this.held)this.slash(2)
   }
  }else if(p.state==='guard'){
   p.vx=p.vz=0
   turn(p,aim,dt*8.6)
   if(!this.guarding&&p.t>.25)state(p,'idle')
  }else if(p.state==='slash'){
   const t=p.t,before=t-dt/p.d
   // Resolve only the direction selected at press time for a quick cut.
   // The player's aim cannot home in on a moving monster once committed.
   if(t<clip.aimUntil&&p.charge<this.weapon.chargedAt)turn(p,p.startAngle,dt*16)
   const step=advanceFor(p,this.weapon)
   const stride=u=>ease((u-clip.stepStart)/(clip.stepEnd-clip.stepStart))
   p.vx=p.vz=0
   travel(p,p.a,step*(stride(t)-stride(before)))
   if(t>=clip.contact&&!p.struck){p.struck=true;this.hitBoss()}
   if(p.struck&&!p.connected){
    const miss=u=>ease((u-clip.contact)/(clip.missEnd-clip.contact))
    travel(p,p.a,clip.missTravel*(miss(t)-miss(before)))
   }
   if(t>=1)this.endSlash()
  }else if(p.state==='roll'){
   const motion=u=>.43*clamp(u)+.57*ease(u/.76)
   travel(p,p.dive,(p.sheathed?3.96:3.19)*(motion(p.t)-motion(p.t-dt/p.d)))
   if(p.t>=1)state(p,'idle')
  }else if(p.state==='heal'){
   this.run(dt,dir,moving?strength:0,1.36)
   if(p.t>=.62&&!p.drunk){
    p.drunk=true;p.flasks--;const amount=min(100-p.hp,46);p.hp+=amount;this.emit('drink',amount)
   }
   if(p.t>=1)state(p,'idle')
  }else if(p.state==='hurt'){
   travel(p,p.recoil,dt*6.24*(1-clamp(p.t))**2)
   if(p.t>=1&&this.interruptedJump===null)state(p,'idle')
  }
  if(p.regen<=0&&p.state!=='roll')p.sp=min(100,p.sp+dt*(p.state==='guard'?6:21.6))
  if(p.exhausted&&p.sp>22)p.exhausted=false
 }
 separate(dt){
  const {p,b}=this
  if(b.y>1.16)return
  const sx=sin(b.a),sz=cos(b.a),dx=p.x-b.x,dz=p.z-b.z
  let x=dx*sz-dz*sx,z=dx*sx+dz*sz
  const burst=b.state==='attack'&&b.move==='burst'
  const dash=b.state==='attack'&&b.move==='dash'
  const roll=p.state==='roll'
  // Resolve against the body and neck instead of a broad circle. During a
  // dash the shoulder glances off the player, never dragging them along.
  let ox=x,oz=z
  const push=(localZ,r)=>{
   const k=z-localZ,d=hypot(k,x)
   if(d>=r)return
   if(dash||d<.0001){x=(x<0?-1:1)*sqrt(max(0,r*r-k*k));return}
   x*=r/d;z=localZ+k*r/d
  }
  push(clamp(z,-1.25,1.35),roll?1:1.41)
  if(!burst&&!roll&&!dash)push(1.99,1.01)
  const f=min(1,dt*18/max(.0001,hypot(x-ox,z-oz)))
  p.x+=((x-ox)*sz+(z-oz)*sx)*f;p.z+=((z-oz)*sz-(x-ox)*sx)*f
 }
 tick(dt){
  const {p,b}=this
  // A hit may replace the body pose while airborne. Continue its root arc
  // through both hurt and the defeat scene instead of snapping to the floor.
  if(this.interruptedJump!==null){
   const jump=this.movement.jump
   this.interruptedJump+=dt/jump.seconds
   const fall=jumpPhase(this.interruptedJump,jump)
   p.y=fall.height
   if(fall.flight===1){this.interruptedJump=null;this.emit('land')}
  }
  if(this.result){
   const o=this.result==='win'?b:p;o.t=min(1,o.t+dt/o.d)
   b.hit=max(0,b.hit-dt*6);p.flash=max(0,p.flash-dt*3);p.speed=b.speed=0
   if(this.result==='win'&&p.state==='slash')p.t=min(1,p.t+dt/p.d)
   return
  }
  this.clock+=dt
  this.player(dt)
  if(!this.result){this.ai(dt);this.separate(dt)}
  limit(p,16.85)
 }
}

// Input-level demonstration. Uses the same stamina, hit tests, guard,
// charge and recovery as human players, never writes actor state.
export function watch(g){
 const {p,b,keys}=g
 const freeNow=free(p),d=g.dist
 keys.lock=true;keys.yaw=atan2(b.x-p.x,p.z-b.z);keys.x=0;keys.y=d>3.78?1:0
 keys.sprint=p.sheathed&&d>7
 const active=b.state==='attack'&&!g.connected
 const ready=b.state==='wind'?b.d*(1-b.t):active?-b.d*b.t:Infinity
 let impact={leap:.79,burst:.23,claw:.223,dash:.14}[b.move]
 if(b.move==='dash'&&Number.isFinite(ready)){
  const dist=hypot(b.tx-b.ox,b.tz-b.oz)
  const pace=clamp((d-3.1)/max(1,dist))
  if(active)impact=max(.08,b.t+clamp((d-3.1)/max(1,dist*1.35)))
  else impact=max(.08,.95*(.5-sin(Math.asin(1-2*pace)/3)))
 }
 const eta=ready+impact*moves[b.move][1]
 if(g.guarding&&(eta<-.15||eta>.52))g.releaseGuard()
 if(eta<=.157&&eta>-.05&&!g.guarding&&p.state!=='roll'&&p.state!=='brace'){
  if(p.state==='charge'||g.sequence%2===0||p.sheathed)g.press('guard')
  else {keys.x=1;keys.y=.29;g.press('roll')}
 }else if(freeNow&&p.flasks&&p.hp<=51&&eta>1.55&&b.state==='recover')g.press('heal')
 else if(g.held&&p.charge>=1&&eta>.96)g.release()
 else if(freeNow&&!g.guarding&&d<=4.32&&eta>1.11){
  if(g.sequence%3===1&&b.state==='stun'&&b.t>.51&&p.chain<1)g.press('sweep')
  else g.press('attack')
 }
}
