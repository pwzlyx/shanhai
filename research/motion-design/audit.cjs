// Run from the repository with node research/motion-design/audit.cjs.
// Read only the original Vol. III drawing rig, without booting the game.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const context = vm.createContext({})
for (const name of ['poses.js','signature.js']) {
  const file = path.resolve(__dirname, '../../design/vol3/book', name)
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, {filename:file})
}
const {fieldPose: pose, hornCurve} = context
const dist = (p,q) => Math.hypot(...p.map((v,i) => v-q[i]))
const legs = ['LF','RF','LH','RH']
const end = p => p.tail[2].at(-1)
const fixed = (x,n=2) => Number(x.toFixed(n))
const cm = d => fixed(100*d,1)
const world = (p,v) => [v[0],v[1],v[2]+p.root]
function cut(a,u,b,v) {
  const from = pose(a,u), to = pose(b,v)
  const gap = point => cm(dist(world(from,point(from)),world(to,point(to))))
  const feet = legs.map(k => gap(p => p[k][3]))
  return {剪接样本:a+' '+100*u+'% → '+b+' '+100*v+'%', 最大掌差厘米:Math.max(...feet),
    胸:gap(p=>p.chest), 髋:gap(p=>p.hip), 鼻:gap(p=>p.nose), 中尾梢:gap(end)}
}
console.log('一、假设硬切，两端同朝向、同世界原点，各点距离单位厘米')
console.table([cut('swipe',.18,'slam',.20),cut('slam',.72,'horn',.18),
  cut('slam',.72,'horn',.36),cut('slam',1,'horn',0)])

// Comparing distances avoids confounding different root origins or yaw.
// If two foot pairs differ in separation by D, at least one anchor must
// move D/2 or more, by the triangle inequality, under any rigid alignment.
const step = pose('walk',.5), start = pose('slam',0)
const spread = p => dist(p.LF[3],p.RF[3])
assert(legs.every(k=>[step,start].every(p=>Math.abs(p[k][3][1]) < 1e-6)))
console.log('二、走步 50% 对拍地 0% · 双前掌间距及任意刚性对齐的单掌误差下界（厘米）',
  cm(spread(step)), cm(spread(start)), cm(Math.abs(spread(step)-spread(start))/2))

// A is the real chest height in the drawing rig. B is a scalar thought
// experiment only. Preserve all three values and both outer derivatives.
const duration = 1.40
const a=.36, b=.54, c=.70
const A = t => pose('horn', t).chest[1]
const y0=A(a), y1=A(b), y2=A(c)
const left=(y1-y0)/(b-a), right=(y2-y1)/(c-b)
assert(left>0 && right>0, '原稿抬胸不再单调，请重新设计对照。')
const slope=2*left*right/(left+right)
function B(t){
  const [t0,t1,v0,v1,m0,m1] = t<=b?[a,b,y0,y1,0,slope]:[b,c,y1,y2,slope,0]
  const u = (t-t0)/(t1-t0)
  return v0+(v1-v0)*u*u*(3-2*u)+(t1-t0)*u*(1-u)*((1-u)*m0-u*m1)
}
for (const t of [a,b,c]) assert(Math.abs(A(t)-B(t))<1e-9)
for (let i=1;i<=1000;i++) assert(B(a+(c-a)*i/1000) >= B(a+(c-a)*(i-1)/1000))
const vy = (fn,t,h) => (fn(t+h)-fn(t-h))/(2*h*duration)
console.log('三、上挑胸高 A 原稿、B 单通道试验，单位米和米/秒')
console.table([.50,.54,.58].map(t=>({相位:fixed(100*t),A高:fixed(A(t),4),B高:fixed(B(t),4),
  A速度:fixed(vy(A,t,1e-5),4),B速度:fixed(vy(B,t,1e-5),4)})))
console.log('54% 两侧各取一帧的平均竖直速度（米/秒）')
console.table([30,60,120].map(fps=>({fps,A:fixed(vy(A,b,1/(duration*fps)),3),
  B:fixed(vy(B,b,1/(duration*fps)),3)})))

// Inspect Z order only, without inferring any collision from curve samples.
const h = pose('horn',.36), line = hornCurve(h)
const front = line.reduce((idx,p,i)=>p[2]>line[idx][2]?i:idx,0)
console.log('四、上挑 36% · 最靠前的角线点（0 为根）及末点序号',front,line.length-1)

const N=1000, seconds=1.9
const middle=Array.from({length:N+1},(_,i)=>pose('lash',i/N).tail[2])
const ratios=middle.map(t=>dist(t[0],t.at(-1))/t.slice(1).reduce((s,x,i)=>s+dist(x,t[i]),0))
const speeds=middle.map((_,i)=>i===0||i===N?0:
  dist(middle[i+1].at(-1),middle[i-1].at(-1))*N/(2*seconds))
const fastest=speeds.indexOf(Math.max(...speeds))
console.log('五、蛇探中尾 · 长度比与速度分开检查，速度取中心差分')
console.table([100,220,fastest,400].map(i=>({相位:fixed(100*i/N,1),
  首尾直距占全长百分比:fixed(100*ratios[i]),尖端秒速:fixed(speeds[i],3),
  尖端距起点米:fixed(dist(middle[0].at(-1),middle[i].at(-1)),3)})))
console.log('仅是卷三示意点与假设剪接，未测实机关节、受力、石面碰撞或玩家辨识。')
