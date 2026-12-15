// 狰's shape, gait and action curves use the shared quadruped pose channels.
// This profile does not depend on the renderer, procedural mesh or materials.
import {track} from './motion-core.js'
const {sin,PI,max,min}=Math,tau=2*PI
const clip=x=>max(0,min(1,x)),smooth=x=>clip(x)**2*(3-2*clip(x))

// Physical timing is read from the duel. These scalar tracks only shape the
// visual motion inside those windows. They never move the collision root.
const clawTrack=track([
 // time, lifted forepaw, lateral rake, shoulder rotation, jaw effort
 [0,1,0,-.171,.44],[.12,1,.12,-.24,.53],[.26,.98,.73,-.043,.60],
 [.377,.79,1,.21,.54],[.525,.36,.85,.293,.39],[.72,0,.24,.13,.29],[1,0,0,.028,.21]
])
const leapTrack=track([
 // time, tucked paws, body pitch, landing compression, forward follow-through
 [0,0,.11,0,-.18],[.14,.61,-.245,0,.071],[.385,1,-.079,0,.09],
 [.58,.713,.217,0,.103],[.77,0,.112,0,.189],[.855,0,.175,.313,.267],
 [.944,0,.13,.196,.248],[1,0,.105,.11,.219]
])
const burstTrack=track([
 // time, turns, unweight, tail lash, spine lean
 [0,0,0,0,-.045],[.102,.021,.93,.29,-.075],[.253,.203,1,.878,-.15],
 [.461,.548,1,1,-.17],[.616,.797,1,.826,-.121],[.825,.997,.57,.29,.079],
 [.917,1.013,.19,.136,.033],[1,1,0,0,0]
])
export const zhengProfile={
 height:1.872,neck:.169,jaw:.159,trotSpeed:4.65,stride:2.94,turnRadius:1.48,stepHeight:.403,lead:1,
 gallop:s=>s.move!=='dash'?0:s.state==='wind'?smooth(((s.t??0)-.17)/.49):
  s.state==='attack'?1:s.state==='recover'?1-smooth((s.t??0)/.33):0,
 canStep:s=>s.state==='idle'||s.state==='chase'||s.state==='wind'||s.state==='recover'||
  (s.state==='attack'&&(s.move==='dash'||s.move==='claw')),
 fade:s=>s.state==='attack'?.068:s.state==='dead'?.58:s.state==='stun'?.239:s.state==='chase'?.204:.138,
 pawAction({tip,paw,side,front},{charge,claw,down,pounce},reach){
  tip.x+=side*.331*down+reach*(1.02*charge-.78*claw)
  tip.y+=reach*(.87+.627*charge)+pounce*(front?.41:.58)
  tip.z+=pounce*(front?.84:-.76)+reach*(1.62-.977*charge)+down*(front?.76:-.762)
  paw.rotation.set(paw.rotation.x+reach*.73*claw+pounce*.348,
   paw.rotation.y+reach*(.284*charge-.677*claw),reach*charge*.54)
 },
 sample(s,p,{hit,rage,scratch}){
  const {state='idle',move='dash',t=0}=s
  const f=clip(t),active=state==='attack',recover=state==='recover'
  const sweeping=move==='claw',burst=move==='burst',leap=move==='leap'
  const prep=state==='wind'?smooth(f*1.2):active?1-smooth(f/(sweeping?.35:.24)):0
  const rec=recover?1-smooth(f*1.26):0
  const strike=active?sin(PI*smooth(f)):0
  const release=active?smooth(f*3.4):rec,load=sweeping?prep:0,stagger=clip(hit)
  const death=+(state==='dead'),down=+(state==='stun'||death)
  p.charge=prep;p.flinch=stagger;p.fury=+rage;p.down=down;p.death=death
  p.shift=-.195*load+.334*down
  p.push=-.19*prep+.219*release-.121*stagger
  p.drop=down*1.014+.419*prep+.106*stagger+(leap?.11*rec:0)
  p.pitch=.105*prep+.057*down+.105*rec-.062*stagger
  p.twist=-.171*load
  p.roll=.119*load-.191*down-.766*death
  p.dip=-.143*down+.096*strike-.052*stagger
  p.nod=.119*down-.136*stagger+(burst?-.45*prep-.252*strike:.058*prep)
  p.look=.088*load-.288*down
  p.tilt=.191*down
  p.open=.127*p.fury+.416*prep+.418*strike+.213*rec+.083*down
  p.reach=load;p.claw=p.pounce=p.unweight=p.lash=0
  p.spin=burst?-.276*prep:0
  p.fan=burst?min(1,prep+.67*strike):prep*.31
  // Follow the incoming blow rather than snapping the whole animal backward.
  p.look+=.079*stagger;p.tilt-=.094*stagger
  if(active&&sweeping){
   const [reach,rake,twist,roar]=clawTrack(f,scratch)
   p.reach=reach;p.claw=rake;p.twist=twist
   p.roll-=.157*rake;p.push+=.165*rake;p.drop+=.139*rake
   p.look-=.083*rake;p.open=.127*p.fury+roar
  }else if(active&&leap){
   const [flight,pitch,land,push]=leapTrack(f,scratch)
   p.pounce=flight;p.pitch+=pitch-.105*prep;p.drop+=land;p.push+=push+.19*prep-.219*release
   p.nod-=.165*flight-.15*land
  }else if(active&&burst){
   const [spin,turn,lash,bank]=burstTrack(f,scratch)
   p.spin+=tau*spin;p.unweight=turn;p.lash=lash;p.roll+=bank;p.drop+=.117*lash
   p.look+=.241*lash
  }else if(active){
   p.pitch+=.079*strike;p.nod-=.098*strike
  }
  return state==='attack'||state==='wind'?state+move:state
 }
}
