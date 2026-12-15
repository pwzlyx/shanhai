import assert from 'node:assert/strict'

// Keep this manifest independent of the measurements. Dropping a measurement
// or demoting a required guard must be an explicit change to the standard.
export const suites=Object.freeze(['testduel.mjs','test-motion.mjs','test-gait.mjs','test-ankle.mjs','test-beast.mjs','test-practice.mjs',
 'test-movement.mjs','test-actions.mjs','test-assets.mjs','test-architecture.mjs'])
const expected={
  'SK-01':0,'SK-02':0,'SK-03':0,'SK-04':0,
  'BR-01':0,'BR-02':5,'BR-03':0,
  'CM-08':0,'CM-09':0,'CM-10':0,
  'RN-01':0,'RN-02':0,'RN-03':0,'RN-04':0,'RN-05':0,'RN-06':0,'RN-07':15,
  'VL-01':0,'VL-02':800000,'VL-03':0,'VL-04':0,'VL-05':0,'VL-06':0,'VL-07':0,
  'AR-01':740,'AR-02':180,'AR-03':0,'AR-04':0,'AR-05':5,'AR-06':5,
  'CM-01':0,'CM-02':30,'CM-03':320,'CM-04':0,'CM-05':0,'CM-06':0,'CM-07':0,
  'FN-01':0,'FN-02':0,'FN-03':0,'FN-04':5,'FN-05':18,'FN-06':0,
  'IN-01':8.334,'IN-02':0,'IN-03':0,'IN-04':0,'IN-05':8.334,'IN-06':0,
  'LO-01':0,'LO-02':15,'LO-03':1,'LO-04':0,'LO-05':3,'LO-06':5,
  'ST-01':100,'ST-02':5,'ST-03':5,'ST-04':0,'ST-05':0,'ST-06':.1,'ST-07':.1,'ST-08':.001,'ST-09':1.45,'ST-10':0
}
const targets=new Set(['LO-06','ST-02'])
export function classify(rows){
  const ids=rows.map(r=>r.id).sort()
  assert.deepEqual(ids,Object.keys(expected).sort(),'动作检查编号缺失、重复或尚未登记')
  return rows.map(r=>{
    assert.equal(r.limit,expected[r.id],r.id+' 阈值与 v1.6 登记不符')
    assert.equal(!!r.goalOnly,targets.has(r.id),r.id+' 等级与 v1.6 登记不符')
    assert(Number.isFinite(r.value)&&r.value>=0&&r.name&&r.detail&&r.unit,r.id+' 非法数据')
    return {...r,pass:r.value<=r.limit}
  })
}
export function verdict(rows,base,strict=false){
  return base.length===suites.length && base.every((r,i)=>r.pass===true&&r.name===suites[i]) &&
    rows.every(r=>r.pass===true||(!strict&&r.goalOnly===true))
}
export function selfTest(rows){
  const base=suites.map(name=>({name,pass:true}))
  const ok=rows.map(r=>({...r,value:r.limit}))
  assert(verdict(classify(ok),base,true))
  const bad=(id,patch)=>ok.map(r=>r.id===id?{...r,...patch}:r)
  assert(!verdict(classify(bad('IN-01',{value:16.667})),base))
  assert(!verdict(classify(bad('LO-02',{value:15.01})),base))
  assert(!verdict(classify(bad('FN-06',{value:1})),base))
  assert(!verdict(classify(bad('AR-02',{value:312})),base))
  assert(!verdict(classify(bad('CM-07',{value:1})),base))
  assert(!verdict(classify(bad('RN-07',{value:16})),base))
  assert(!verdict(classify(bad('VL-03',{value:1})),base))
  for(const code of ['VL-04','VL-05','VL-06','VL-07','SK-01','SK-04','BR-01','BR-02','CM-09'])
    assert(!verdict(classify(bad(code,{value:expected[code]+.01})),base))
  const unmet=classify(bad('ST-02',{value:5.01}))
  assert(verdict(unmet,base)&&!verdict(unmet,base,true))
  assert(!verdict(classify(ok),base.slice(1)))
  assert.throws(()=>classify(ok.slice(1)))
  assert.throws(()=>classify(bad('ST-01',{value:NaN})))
  assert.throws(()=>classify(bad('LO-02',{goalOnly:true})))
  assert.throws(()=>classify(bad('LO-06',{limit:6})))
}
