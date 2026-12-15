// Two original movement studies. All paw contacts stay on the four starting marks.
function fieldPose(action, t) {
  if (action !== 'horn' && action !== 'lash') return zhengPose(action,t)
  const {PI, sin, cos, abs, max, min, hypot} = Math
  const horn = action==='horn'
  const stamps = horn ? [0,.18,.36,.54,.7,1] : [0,.22,.40,.54,.67,.84,1]
  const ease = x=> x<=0?0:x>=1?1:x*x*(3-2*x)
  function at(values) {
    let k=1
    while(k<stamps.length-1&&stamps[k]<t)k++
    return values[k-1]+(values[k]-values[k-1])*ease((t-stamps[k-1])/(stamps[k]-stamps[k-1]))
  }
  const bend=horn?at([0,.48,1,.62,.02,0]):at([0,.6,1,.6,.6,.25,0])
  const drive=horn?at([0,-.06,-.11,.24,.17,0]):at([0,.05,.12,.10,.07,.01,0])
  const lift=horn?at([0,0,0,.08,1,0]):0
  const pitch=horn?at([.19,.73,1.38,.91,-.23,.19]):.19+.075*bend
  const hip=[horn?0:at([0,0,0,.07,-.07,0,0]),1.93-bend*(horn?.305:.14),-1.225+drive*.71]
  const chest=[0,2-bend*(horn?.75:.12)+.154*lift,1.225+drive]
  const jaw=horn?[0,at([1.88,1.15,.42,.94,2.58,1.88]),at([3.07,2.82,2.26,2.86,3.14,3.07])]:[0,1.88-.12*bend,3.07+drive]
  const s=zhengPose('swipe',0,{chest,hip,jaw,pitch,turn:0,tilt:0})
  s.tail=s.tail.map((points,i)=>{
    const j=i-2,h=abs(j),length=4.5-.45*h
    const path=[points[0]]
    for(let n=1;n<=10;n++){
      const u=(n-.5)/10, d=points[n].map((x,k)=>(x-points[n-1][k])/(length/10))
      let az=Math.atan2(d[0],-d[2]), el=Math.asin(d[1])
      if(horn || h===2){
        const a=ease((t-.10*u)/.26)*(1-ease((t-.67-.08*u)/.24))
        az+=a*j*(horn?.137:.365)
        el+=a*(horn?.155:.06)*sin(PI*u)
      }else{
        // Take up length in a pair of opposite vertical arcs. A wave
        // uncoils them from the sacrum to the white terminal tuft.
        const peak=[0,.54,.40,.67,0][i]
        const gather=ease((t-.045*h-.053*u)/.165)
        const snap=ease((t-peak+.162-.101*u)/.068)
        const recoil=ease((t-peak-.01-.112*u)/.124)
        const release=1-ease((t-.77-.049*u)/.173)
        const fold=gather*(1-snap)+.65*recoil
        const targetAngle=-(.08+.12*h)+fold*1.41*sin(2*PI*u+.22)
        const weight=release*gather
        el=el*(1-weight)+targetAngle*weight
        az=az*(1-weight)+weight*j*(.25+.22*snap-.16*recoil)
      }
      const a=path[n-1], len=length/10
      path.push([a[0]+len*sin(az)*cos(el),a[1]+len*sin(el),a[2]-len*cos(az)*cos(el)])
    }
    return path
  })
  return s
}
// The horn shares the skull basis. The tip turns back toward the ears.
function hornCurve(s){
  const p=s.nose.map((v,i)=>v-s.chin[i]), n=Math.hypot(...p)
  const y=p[1]/n, z=p[2]/n
  return Array.from({length:9},(_,i)=>{
    const t=i/8,h=.33+.67*t,front=.085+.07*Math.sin(Math.PI*t)-.16*t*t
    return [s.head[0],s.head[1]+h*y-front*z,s.head[2]+h*z+front*y]
  })
}
