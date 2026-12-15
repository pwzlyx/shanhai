import {Duel, angle, watch} from './duel.js'
import assert from 'node:assert/strict'
const {hypot,atan2,sin,cos,PI,abs}=Math
const rates=[30,60,90,120,144]
let seed=2923
function rng(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const tick=(d,n)=>{for(let i=0;i<n;i++)d.tick(1/120)}
function fixture(){
 const events=[]
 const d=new Duel((name,info)=>events.push({name,info}))
 d.events=events
 Object.assign(d.p,{x:0,z:3.78,a:PI,hp:100})
 Object.assign(d.b,{x:0,z:0,a:0,state:'recover',d:90,t:0})
 return d
}
function simulate(strategy,hard=false,hz=60,interval=.185,print=false) {
 let next=0,events={},trace=[]
 const g=new Duel((k,v)=>{
  events[k]=(events[k]||0)+1
  if(print)trace.push([g.clock.toFixed(2),k,k==='strike'?v.dmg:v,Math.round(g.b.hp*g.b.total),g.p.hp,g.b.move,g.dist.toFixed(2)])
 },hard)
 const {p,b,keys}=g
 while(!g.result && g.clock<100) {
  const dt=hz?1/hz:(1+rng()*3)/120
  keys.yaw=atan2(b.x-p.x,p.z-b.z)
  keys.y=0;keys.x=0
  if(strategy==='demo')watch(g)
  else if(strategy==='fuzz'){
   keys.yaw=rng()*PI*2;keys.y=Math.round(rng()*2-1);keys.x=Math.round(rng()*2-1)
   keys.lock=rng()<.27;keys.sprint=rng()<.14
   for(const [input,frequency] of [['attack',1.71],['guard',.67],['roll',.53],['sheathe',.19],['sweep',.66],['heal',.20]])
    if(rng()<dt*frequency)g.press(input)
   if(rng()<dt*1.85)g.release()
   if(rng()<dt*1.7)g.releaseGuard()
  }else if(strategy!=='idle'){
   const free=p.state==='idle'||p.state==='run'
   const dodge=strategy.includes('dodge'),heals=strategy.includes('heal')
   const impact={leap:.774,burst:.191,claw:.158,dash:.09}[b.move]
   const eta=b.state==='wind'?b.d*(1-b.t)+impact:b.state==='attack'&&!g.connected?impact-b.d*b.t:Infinity
   if(strategy.includes('chase')&&g.dist>3.2)keys.y=1
   if(dodge&&eta<=.155&&eta>-.025&&p.state!=='roll'){
    keys.y=.2;keys.x=1;g.press('roll')
   }else if(heals&&p.flasks&&free&&p.hp<=54&&eta>1.24)g.press('heal')
   else if(strategy.includes('charge')){
    if(g.held&&p.charge>=1)g.release()
    else if(free&&(!dodge||eta>1.12))g.press('attack')
   }else if(strategy.includes('mash')&&g.clock>=next&&(!dodge||eta>.65)){
    next=g.clock+interval;g.press('attack');g.release()
   }
  }
  g.tick(dt)
  for(const n of [p.x,p.z,p.a,p.t,p.hp,p.sp,p.vx,p.vz,p.charge,b.x,b.y,b.z,b.a,b.t,b.hp,b.horn,b.stagger,g.dist,g.clock])assert(Number.isFinite(n))
  assert(p.hp>=0&&p.hp<=100&&p.sp>=0&&p.sp<=100&&b.hp>=0&&b.hp<=1&&p.flasks>=0&&p.flasks<=3)
  assert(hypot(p.x,p.z)<16.85001&&hypot(b.x,b.z)<15.50001)
  assert(b.stagger>=0&&b.stagger<=100&&b.horn>=0&&b.horn<=1&&p.chain<=2&&p.chain>=0)
  assert((events.horn||0)<=1)
 }
 if(g.result){
  assert.equal(g.result,p.hp===0?'lose':'win');assert.equal(events.end,1)
  const old=[p.hp,b.hp,g.clock]
  for(let i=0;i<120;i++){g.press('attack');g.tick(1/120)}
  assert.equal(events.end,1);assert.deepEqual([p.hp,b.hp,g.clock],old)
 }
 if(print)console.table(trace)
 return {strategy,hard,hz,result:g.result,time:+g.clock.toFixed(2),p:p.hp,b:Math.round(b.hp*b.total),...g.stats,wounds:events.wound||0,heal:events.drink||0,horn:events.horn||0,miss:events.miss||0}
}

// At any bearing, a chop can hit the head but cannot hit behind, out of reach
// or above the effective arc.
for(let i=0;i<24;i++){
 const g=fixture(),a=2*PI*i/24
 g.b.a=a
 Object.assign(g.p,{x:3.78*sin(a),z:3.78*cos(a),a:a+PI})
 g.hitBoss();assert.equal(g.events[0].info.part,'head')
 g.p.a=a;g.hitBoss();assert.equal(g.stats.hits,1)
 g.p.a+=PI;g.b.y=2;g.hitBoss();assert.equal(g.stats.hits,1)
 g.b.y=0;g.p.x*=2;g.p.z*=2;g.hitBoss();assert.equal(g.stats.hits,1)
}
{
 const g=fixture()
 g.p.a=PI-.95;g.hitBoss();assert.equal(g.stats.hits,0)
 g.p.combo=1;g.hitBoss();assert.equal(g.stats.hits,1)
}
{
 const g=fixture();g.p.z=-3.7;g.p.a=0;g.hitBoss()
 assert.equal(g.events[0].info.part,'rump');assert.equal(g.b.horn,1)
 Object.assign(g.p,{x:3,z:1.5,a:-PI/2})
 g.hitBoss();assert.equal(g.events[1].info.part,'leg')
}
{
 const d=fixture();d.keys.yaw=PI/2;d.press('attack');tick(d,180)
 assert(abs(angle(d.p.a-PI/2))<.01);assert.equal(d.p.stage,3)
 d.release();tick(d,3);d.keys.lock=true
 tick(d,70);assert.equal(d.stats.hits,0);assert.equal(d.events.at(-1).name,'miss')
}
{
 const d=fixture();d.keys.lock=true;d.keys.yaw=PI/2
 d.press('attack');tick(d,180);d.release();tick(d,82)
 assert.equal(d.events.find(e=>e.name==='strike').info.head,true)
 assert.equal(d.stats.hits,1);assert(d.b.horn<1)
}
{
 const d=fixture()
 for(let i=0;i<4;i++){d.press('attack');d.release();tick(d,140)}
 const cuts=d.events.filter(e=>e.name==='strike').map(e=>e.info.chain)
 assert.deepEqual(cuts,[0,1,2,0])
}
{
 const d=fixture();d.p.charge=1;d.p.combo=2;d.hitBoss();d.hitBoss()
 assert(d.b.broken);assert.equal(d.b.state,'stun');assert.equal(d.stats.breaks,1)
 d.hitBoss();assert.equal(d.events.filter(e=>e.name==='horn').length,1)
}
{
 const d=fixture();d.press('attack');tick(d,87)
 const val=d.p.charge;d.press('guard');tick(d,20);d.hurt();d.releaseGuard();tick(d,58)
 assert.equal(d.p.state,'charge');assert(d.p.charge>=val);assert.equal(d.p.hp,100);assert.equal(d.stats.parries,1)
 d.release();tick(d,70);assert.equal(d.events.find(e=>e.name==='strike').info.power,true)
}
{
 const d=fixture();d.press('guard');tick(d,41);d.hurt()
 assert.equal(d.stats.parries,0);assert(d.p.sp<100);assert(d.p.hp>90)
 d.connected=false;d.p.inv=0;d.p.sp=1;d.hurt();assert.equal(d.p.state,'hurt')
 assert(d.events.find(e=>e.name==='guardbreak'))
}
{
 const d=fixture();d.press('attack');tick(d,180);d.release();tick(d,14)
 d.press('attack');tick(d,157);assert(d.p.charge>0)
}
{
 const d=fixture();d.press('heal');tick(d,1);assert.equal(d.p.flasks,3)
 d.p.sp=0;d.press('roll');tick(d,1);assert.notEqual(d.p.state,'roll')
 d.p.hp=42;d.press('heal');tick(d,110);assert.equal(d.p.hp,88);assert.equal(d.p.flasks,2)
}
{
 const d=fixture();d.press('sheathe');tick(d,69);assert(!d.p.sheathed)
 d.keys.y=-1;d.keys.sprint=true;tick(d,100);assert(d.p.sheathed&&d.p.sprinting&&d.p.sp<100)
}
{
 const d=fixture();d.keys.x=1;d.press('roll');tick(d,15);d.hurt();assert.equal(d.p.hp,100);assert.equal(d.stats.dodges,1)
}
{
 const g=fixture()
 g.p.z=8;g.keys.yaw=.51;g.keys.lock=true;g.keys.y=1;tick(g,90)
 assert(abs(g.p.x)<.001);assert(g.p.z<5)
 g.keys.y=0;g.keys.x=1;tick(g,80)
 assert(g.p.x>2);assert(abs(angle(g.p.a-atan2(g.b.x-g.p.x,g.b.z-g.p.z)))<.03)
 const other=fixture();other.p.z=8;other.keys.yaw=.51;other.keys.y=1;tick(other,90)
 assert(other.p.x>1.42);assert(other.p.z<5.3)
}
const tactics=['idle','mash','charge','chase-mash','chase-charge','chase-mash-heal','chase-charge-heal','chase-dodge-mash','chase-dodge-charge','chase-dodge-charge-heal']
for(const hard of [false,true]){
 const demo=rates.map(rate=>simulate('demo',hard,rate))
 for(const run of demo){assert.equal(run.result,'win');assert.equal(run.horn,1);assert(run.parries>0)}
 console.table(demo)
 const rows=tactics.map(s=>{
  const games=rates.flatMap(hz=>[.185,.30,.41].map(interval=>simulate(s,hard,hz,interval)))
  const wins=games.filter(g=>g.result==='win').length
  if(s==='idle'||s==='mash')assert.equal(wins,0)
  return {s,wins,total:games.length,shortest:Math.min(...games.map(g=>g.time)),longest:Math.max(...games.map(g=>g.time))}
 })
 console.table(rows)
}
if(process.argv[2])simulate(process.argv[2],!!process.argv[3],120,.185,true)
for(let i=0;i<140;i++)simulate('fuzz',i%2===1,0)
console.log('450 simulations plus direction, collision, stamina, guard, sprint, healing and combo regressions passed')
