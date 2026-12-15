// Run with node research/02/motion-design/measure.cjs. Never overwrites a pose.
'use strict'
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm')
const assert=require('node:assert/strict')
const scope=vm.createContext({})
const src=path.resolve(__dirname,'../../../design/vol3/book/poses.js')
vm.runInContext(fs.readFileSync(src,'utf8'),scope,{filename:src})
const seconds=1.20 // One drawing cycle, from Vol. III. Not measured animal time.
const round=(x,d=2)=>+x.toFixed(d)
function scan(n){
  const f=Array.from({length:n},(_,i)=>scope.zhengPose('walk',i/n))
  const extrema=a=>Array.from(a.keys()).filter(i=>a[i]>a[(i+n-1)%n]&&a[i]>=a[(i+1)%n])
  const chest=f.map(p=>p.chest[1]), head=f.map(p=>p.head[1])
  const pitch=f.map(p=>Math.atan2(p.nose[2]-p.chin[2],p.nose[1]-p.chin[1])*180/Math.PI)
  const range=a=>Math.max(...a)-Math.min(...a)
  // Shift head height only, by one tenth of the cycle. This is a trace,
  // NOT a solved neck, a stop motion, or an empirical cat fitting target.
  const B=head.map((_,i)=>head[(i+n-n/10)%n])
  assert(Math.abs(range(head)-range(B))<1e-10)
  const side=f.map(p=>p.head[0])
  const slope=channel=>extrema(channel).map(i=>round(100*i/n,3))
  const chestPeaks=extrema(chest)
  function swing(k){
    const above=f.map(p=>p[k][3][1]>1e-8)
    const from=above.indexOf(true)-1, to=above.lastIndexOf(true)+1
    assert(from>=0 && to<n && above.slice(from+1,to).every(Boolean))
    const row={足:k,摆起区间:[from,to].map(i=>round(i*100/n,3)),过半:round((from+to)*50/n,3)}
    const points=ys=>extrema(ys).filter(i=>i>from&&i<to)
    for(const [name,ch] of [['胸',chest],['头A',head],['头B',B]]){
      const p=points(ch)
      assert.equal(p.length,1,'摆掌段峰数改变，需要重新检查对照区间。')
      row[name+'峰']=round(p[0]*100/n,3)
      if(ch!==chest)row[name+'相对胸毫秒']=round((p[0]-points(chest)[0])*seconds*1000/n,2)
    }
    return row
  }
  console.log('每圈采样',n,'次。周期位置单位为百分比')
  console.log(swing('LF'),swing('RF'))
  console.log('头部侧移正峰',slope(side),'胸高峰数',chestPeaks.length,
    '头高峰谷差厘米',round(range(head)*100),'鼻颏轴俯仰变化度',round(range(pitch),5))
}
for(const n of [1000,4000])scan(n)
