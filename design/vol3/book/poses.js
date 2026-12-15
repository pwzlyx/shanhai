// Drawing rig for the field guide only. Coordinates in metres, not V10 joints.
// Local axes +X animal's right, +Y up, +Z ahead. World Z = local Z + root.
function zhengPose(action, phase, override) {
  const {sin,cos,PI,sqrt,min,max,hypot,abs}=Math, tau=2*PI
  const t=max(0,min(1,phase)), walk=action==='walk', run=action==='run'
  const gait=walk||run, reach=1.225, stride=walk?1.8:run?5.4:0
  const wrap=x=>x-Math.floor(x)
  const vadd=(a,b,s=1)=>a.map((n,i)=>n+s*b[i])
  const mul=(a,s)=>a.map(n=>n*s)
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const unit=v=>mul(v,1/max(1e-10,hypot(...v)))
  const blend=(a,b,w)=>vadd(a,vadd(b,a,-1),w)
  // Monotone Hermite. Shared tangents at knots, zero speed at extrema.
  // Gait swing endpoints can specify ground-relative velocity in m/cycle.
  function sample(keys,p=t,first=0,last=0){
    const k=keys.length-1
    if(p<=keys[0][0])return keys[0][1]
    if(p>=keys[k][0])return keys[k][1]
    let j=0
    while(p>keys[j+1][0])j++
    const slope=i=>(keys[i+1][1]-keys[i][1])/(keys[i+1][0]-keys[i][0])
    function tangent(i){
      if(i===0)return first
      if(i===k)return last
      const a=slope(i-1),b=slope(i)
      return a*b<=0?0:2*a*b/(a+b)
    }
    const dx=keys[j+1][0]-keys[j][0],u=(p-keys[j][0])/dx
    const w=u*u*(3-2*u)
    return keys[j][1]*(1-w)+keys[j+1][1]*w+
        dx*u*(1-u)*((1-u)*tangent(j)-u*tangent(j+1))
  }
  const sw=action==='swipe', slam=action==='slam', bite=action==='bite'
  if(!gait&&!sw&&!slam&&!bite)throw new RangeError('Unknown Zheng pose')
  const stamps=sw?[0,.18,.38,.60,.82,1]:slam?[0,.20,.40,.58,.72,1]:[0,.20,.36,.62,.82,1]
  const curve=(a,p=t)=>sample(stamps.map((v,i)=>[v,a[i]]),p)
  const off=walk ? {LH:0,LF:.25,RH:.50,RF:.75} : {LH:0,RH:.10,RF:.50,LF:.60}
  const contact=walk?.78:.2
  function paw(label,front,s){
    const home=[s*(front?.54:.49),0,front?reach:-reach]
    if(!gait){
      if(bite||label!=='RF')return home
      if(sw)return vadd(home,[
        curve([0,0,.68,-.62,0,0]),
        curve([0,0,1.15,.70,0,0]),
        curve([0,0,.66,1.08,0,0])
      ])
      return vadd(home,[curve([0,0,.15,0,0,0]),curve([0,0,1.36,0,0,0]),curve([0,0,.15,0,0,0])])
    }
    const a=wrap(t-off[label])
    const half=stride*contact/2
    if(a<=contact+1e-12)return vadd(home,[0,0,half-stride*a])
    const u=(a-contact)/(1-contact)
    // The paw moves backward locally throughout support. Its world velocity
    // vanishes on departure and at the next print. Lift and tuck are offset.
    if(walk){
      const z=stride*((u*u*(3-2*u))-(a-contact))-half
      return vadd(home,[s*.052*sin(PI*u)**2,(front?.25:.21)*sin(PI*u)**2,z])
    }
    const flight=front?
      [[.2,-half],[.355,-.96],[.57,-.22],[.80,1.51],[1,half]]:
      [[.2,-half],[.40,-1.63],[.62,-.28],[.85,.91],[1,half]]
    const y=sample(front?[[.2,0],[.39,.545],[.58,.775],[.82,.40],[1,0]]:
                         [[.2,0],[.41,.52],[.65,.86],[.86,.41],[1,0]],a)
    return vadd(home,[s*.085*sin(PI*u)**2,y,sample(flight,a,-stride,-stride)])
  }
  // A lateral shift before lift puts the breast over the remaining forepaw.
  // At a stamp the paw stops first, then the shoulder and finally the muzzle.
  let chest=[0,2,reach],hip=[0,1.93,-reach],tilt=0,turn=0,gap=.09,pitch=.19
  let jaw=[0,1.88,3.07]
  if(walk){
    chest=[.071*cos(tau*(t-.21)),2-.048*cos(2*tau*(t-.34)),reach+.025*sin(2*tau*t)]
    hip=[.074*cos(tau*(t+.045)),1.93-.046*cos(2*tau*(t-.085)),-reach+.031*sin(2*tau*(t-.13))]
    jaw=vadd(chest,[-.045*sin(tau*t),-.12+.023*cos(2*tau*(t-.36)),1.845])
  }else if(run){
    const stretch=cos(tau*(t-.40))
    chest=[.037*cos(tau*(t-.52)),1.96-.184*cos(tau*(t-.64))-.053*cos(2*tau*(t-.64)),reach+.15*stretch]
    hip=[.052*cos(tau*(t-.16)),1.86-.189*cos(tau*(t-.14))-.048*cos(2*tau*(t-.14)),-reach-.16*stretch]
    jaw=vadd(chest,[-.037*sin(tau*t),-.14+.084*cos(tau*(t-.56)),1.79+.12*stretch])
    pitch+=.058*sin(tau*(t-.11))
  }else if(sw||slam){
    const q=k=>curve(k)
    chest=sw?[q([0,-.23,-.27,-.065,-.03,0]),q([2,1.89,2.07,1.81,1.76,2]),q([reach,1.10,1.14,1.39,1.34,reach])]:
              [q([0,-.25,-.28,-.11,.025,0]),q([2,1.83,2.16,1.94,1.53,2]),q([reach,1.07,1.01,1.28,1.42,reach])]
    hip=vadd(hip,[q([0,-.08,-.105,-.02,.02,0]),q([0,-.12,-.06,.036,.025,0]),q([0,-.13,-.11,.02,.045,0])])
    tilt=q(sw?[0,.085,.20,.045,-.075,0]:[0,.10,.205,-.05,-.135,0])
    turn=q(sw?[0,-.075,.17,.39,.06,0]:[0,-.07,.065,.12,.06,0])
    const look=sw?q([0,.045,.23,-.205,-.095,0]):q([0,.06,.17,.10,.015,0])
    jaw=vadd(chest,[look,q(sw?[-.12,-.14,-.17,-.235,-.29,-.12]:[-.12,-.21,-.07,-.32,-.46,-.12]),1.845-.39*look*look])
    pitch+=q([0,.065,-.032,.14,.24,0])
  }else{
    chest=[0,curve([2,1.74,1.38,1.49,1.72,2]),curve([reach,1.31,1.54,1.31,1.15,reach])]
    hip=vadd(hip,[0,curve([0,-.08,-.11,-.22,-.155,0]),curve([0,.055,.19,-.03,-.10,0])])
    jaw=[0,curve([1.88,1.25,.24,.24,.71,1.88]),curve([3.07,3.14,3.17,2.75,2.82,3.07])]
    gap=curve([.09,.45,.09,.09,.385,.09])
    pitch=curve([.19,.42,.85,.92,.77,.19])
  }
  if(override) ({chest,hip,jaw,pitch,turn,tilt}=override)
  // Jaw midpoint is the hide contact marker. Its Z changes by 0.42 m under
  // load between .36 and .62. Two tips share that midpoint, even when tilted.
  const up=[0,cos(pitch),sin(pitch)]
  const nose=vadd(jaw,up,gap/2), chin=vadd(jaw,up,-gap/2)
  const head=vadd(jaw,[.32*(chest[0]-jaw[0]),.12+.64*sin(pitch),-.64*cos(pitch)])
  const neck=vadd(blend(chest,head,.59),[0,.135,0])
  // Three bone IK with a distal pad segment. The elbow points backward and
  // the knee forward. The hock is farther behind the paw than the carpus.
  function leg(label){
    const s=label[0]==='R'?1:-1,front=label[1]==='F',foot=paw(label,front,s)
    const base=front?chest:hip
    const shift=gait?(front?.136:.075)*cos(tau*(t-off[label]+.035)):0
    const socket=vadd(base,[s*(front?.49:.435),front?-.135+s*tilt:-.095,shift+(front?s*turn:0)])
    const a=front?.95:1.02,b=front?.93:1.015,c=front?.425:.66
    const lift=foot[1],dist=vadd(socket,foot,-1)
    const distal=unit(vadd(mul(unit(dist),.63),[0,.51,front?-.22-.45*lift:-.88]))
    let wrist=vadd(foot,distal,c)
    let axis=vadd(wrist,socket,-1)
    // In a long reach, extend the pad in the line of the two long bones.
    if(hypot(...axis)>a+b-.002){
      const dir=unit(dist),toes=unit(vadd(distal,dir,-dot(distal,dir)))
      const d=hypot(...dist)
      const cosA=min(1,max(-1,(d*d+c*c-(a+b-.002)**2)/(2*d*c)))
      wrist=vadd(foot,vadd(mul(dir,cosA),toes,sqrt(1-cosA*cosA)),c)
      axis=vadd(wrist,socket,-1)
    }
    const D=hypot(...axis),line=unit(axis)
    const pole=[s*(front?.30:.19),0,front?-1:1]
    const bend=unit(vadd(pole,line,-dot(pole,line)))
    const u=(D*D+a*a-b*b)/(2*D)
    const joint=vadd(vadd(socket,line,u),bend,sqrt(max(0,a*a-u*u)))
    return [socket,joint,wrist,foot]
  }
  // Five independent constant-length splines, animal's left to right.
  // Every link samples an earlier instant so tip reversals trail the pelvis.
  function buildTail(i){
    const j=i-2,h=abs(j),length=4.50-.45*h
    const pts=[vadd(hip,[.24*j,.19-.072*h,-.58])]
    for(let n=1;n<=10;n++){
      const u=(n-.5)/10,delay=u*(run?.22:.135)+.009*h
      const settle=max(0,min(1,(t-.63)/.37))
      const p=t-delay*(gait?1:1-settle*settle*(3-2*settle))
      const lean=gait?.12*sin(tau*p):curve([0,.05,-.14,.20,.04,0],p)
      const kick=gait?(run?.19:.058)*sin(tau*(p-.20)):curve([0,.03,.15,.20,-.055,0],p)
      const az=.162*j+.048*j*sin(PI*u)+lean
      const el=-.40-.102*h+.36*sin(tau*(u-.46))+.36*u+kick+(run?.15:0)
      const direction=[sin(az)*cos(el),sin(el),-cos(az)*cos(el)]
      pts.push(vadd(pts[n-1],direction,length/10))
    }
    return pts
  }
  return {hip,chest,neck,head,nose,chin,tail:Array.from({length:5},(_,i)=>buildTail(i)),
          LF:leg('LF'),RF:leg('RF'),LH:leg('LH'),RH:leg('RH'),root:stride*t}
}
