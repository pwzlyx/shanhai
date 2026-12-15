// node design/vol3/check-poses.cjs
// 只读采样示意点。周期时长来自设计表，播放器计时和画面须另行核对。
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const scope = vm.createContext({})
for (const name of ['poses.js','signature.js']) {
  const filename = path.join(__dirname, 'book', name)
  vm.runInContext(fs.readFileSync(filename, 'utf8'), scope, {filename})
}
const {fieldPose: pose, hornCurve} = scope
assert.equal(typeof pose, 'function')
assert.equal(typeof hornCurve, 'function')

const N = 1000 // 相位 0.1% 一格，含首尾。触地阈值 1 微米，事件误差容许 1 个百分点。
const floor = 1e-6
let minTailY = Infinity, maxLengthChange = 0, maxTailChange = 0
const legs = ['LH', 'LF', 'RH', 'RF']
const body = ['hip', 'chest', 'neck', 'head', 'nose', 'chin']
const distance = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2])
const arc = chain => chain.slice(1).reduce((sum, p, j) => sum + distance(chain[j],p), 0)
const cm = x => +(x * 100).toFixed(3)
const pct = i => +(i * 100 / N).toFixed(1)
const contact = (p, leg) => p[leg][3][1] <= floor
const world = (p, leg) => [p[leg][3][0], p[leg][3][2] + p.root]
function near(name, actual, expected, tolerance) {
  assert(Math.abs(actual - expected) <= tolerance, `${name} 实测 ${actual}，预期 ${expected} ± ${tolerance}`)
}

function points(p) {
  return [...body.map(k => p[k]), ...legs.flatMap(k => p[k]), ...p.tail.flat(), ...p.horn]
}

function sample(action) {
  let rest
  return Array.from({length: N+1}, (_, i) => {
    const p = structuredClone(pose(action, i / N))
    const tag = `${action} ${pct(i)}%`
    assert(Number.isFinite(p.root), tag + ' root 无效')
    function chain(a, count, name) {
      assert(Array.isArray(a) && a.length === count, tag + ' ' + name + ' 数量不符')
      for (const v of a) {
        assert(Array.isArray(v) && v.length === 3 && [0,1,2].every(j => Number.isFinite(v[j])),
          tag + ' ' + name + ' 坐标无效')
      }
    }
    chain(body.map(k => p[k]), body.length, '躯干')
    p.horn = hornCurve(p)
    assert(p.horn?.length >= 2, tag + ' 独角曲线点数不足')
    chain(p.horn, p.horn.length, '独角')
    rest ??= p
    for (const leg of legs) {
      chain(p[leg], 4, leg)
      assert(p[leg][3][1] >= -floor, tag + ' ' + leg + ' 穿地')
      // 柔性示意允许伸缩。只记录四肢相对该动作首帧的最大骨段长度变化。
      for (let j = 0; j < 3; j++) {
        const length = frame => distance(frame[leg][j], frame[leg][j+1])
        maxLengthChange = Math.max(maxLengthChange, Math.abs(length(p) - length(rest)))
      }
    }
    assert(Array.isArray(p.tail) && p.tail.length === 5, tag + ' 尾数不符')
    for (const [index,t] of p.tail.entries()) {
      assert(t?.length >= 7, tag + ' 尾部点数不足')
      chain(t, t.length, '尾部')
      const length = arc(t)
      assert(length > 0, tag + ' 尾长为零')
      const change = Math.abs(length - arc(rest.tail[index]))
      assert(change < 1e-6, tag + ' 尾 ' + index + ' 折线伸缩 ' + change + ' 米')
      maxTailChange = Math.max(maxTailChange, change)
      for (const point of t) minTailY = Math.min(minTailY, point[1])
    }
    return p
  })
}

// 最大漂移为每次支撑中掌底距该次初触点的水平偏移。跨周期支撑要加上整步位移。
function drift(frames, stride = 0) {
  let max = 0
  for (const leg of legs) {
    let anchor
    for (let i = 0; i <= (stride ? 2*N : N); i++) {
      const p = frames[i > N ? i-N : i]
      if (!contact(p, leg)) { anchor = undefined; continue }
      let [x, z] = world(p, leg)
      if (i > N) z += stride
      anchor ??= [x,z]
      max = Math.max(max, Math.hypot(x-anchor[0], z-anchor[1]))
    }
  }
  near('承重漂移（米）', max, 0, 0.01)
  return max
}

// 连续为真的区间，含两个端点。跨首尾的支撑段由调用方先循环平移到着地相位。
function spans(mask) {
  const result = []
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue
    const start = i
    while (mask[i+1]) i++
    result.push([pct(start), pct(i)])
  }
  return result
}

function gait(action, seconds, stride, land, duty, flights) {
  const f = sample(action)
  const first = points(f[0]), last = points(f[N])
  assert.equal(first.length, last.length)
  const seam = Math.max(...first.map((p,i) => distance(p, last[i])))
  near(action + ' 首尾局部坐标最大误差', seam, 0, 0.001)
  near(action + ' 周期位移', f[N].root - f[0].root, stride, 0.001)
  assert(f.every((p,i) => !i || p.root >= f[i-1].root - floor), action + ' 根节点倒退')
  const supports = {}
  for (const leg of legs) {
    const mask = f.slice(0,N).map(p => contact(p, leg))
    const begin = mask.findIndex((v,i) => v && !mask[(i+N-1)%N])
    assert(begin >= 0, action + ' ' + leg + ' 缺少落地或离地')
    const span = spans(mask.slice(begin).concat(mask.slice(0,begin)))
    assert.equal(span.length, 1, action + ' ' + leg + ' 落地次数异常')
    const start = pct(begin), duration = span[0][1]
    const diff = Math.abs(start - land[leg])
    near(action + ' ' + leg + ' 着地相位差', Math.min(diff, 100-diff), 0, 1)
    near(action + ' ' + leg + ' 支撑占比', duration, duty, 1)
    supports[leg] = [start,duration]
  }
  const count = f.map(p => legs.filter(leg => contact(p,leg)).length)
  if (action === 'walk') assert(Math.min(...count) >= 3, '走步缺少三足支撑')
  const air = spans(count.map(n => !n))
  assert.equal(air.length, flights.length, action + ' 腾空次数异常')
  air.forEach((pair,i) => pair.forEach((v,j) => near(action + ' 腾空边界',v,flights[i][j],1)))
  console.log(action, {周期秒: seconds, 位移米: f[N].root-f[0].root, 着地及支撑百分比: supports,
    腾空采样百分比: air, 漂移厘米: cm(drift(f,stride)), 首尾误差厘米: cm(seam)})
}

function gesture(action, lift, touch) {
  const f = sample(action)
  assert(f.every(p => Math.abs(p.root) <= floor), action + ' 出现额外根位移')
  for (const leg of legs) {
    const air = spans(f.map(p => !contact(p,leg)))
    if (leg !== 'RF' || lift === undefined) {
      assert.equal(air.length, 0, action + ' ' + leg + ' 意外离地')
    } else {
      assert.equal(air.length, 1, action + ' 右掌离地次数异常')
      near(action + ' 右掌离地', air[0][0], lift, 1)
      near(action + ' 右掌着地', air[0][1], touch, 1)
      console.log(action, '右掌离地采样百分比', air[0])
    }
  }
  console.log(action, '承重漂移厘米', cm(drift(f)))
  return f
}

gait('walk',1.2,1.8,{LH:0,LF:25,RH:50,RF:75},78,[])
gait('run',0.6,5.4,{LH:0,RH:10,RF:50,LF:60},20,[[30,50],[80,100]])
const swipe = gesture('swipe',18,82)
const side = swipe.map(p => p.RF[3][0] - p.chest[0])
const peak = a => pct(a.indexOf(Math.max(...a)))
near('右掌外展峰值相位', peak(side), 38, 3)
assert(side[380] > side[0] && side[600] < 0, '右掌未从外侧越过胸部中线')
console.log('swipe 右掌相对胸部横距厘米（0%、38%、60%）', [0,380,600].map(i => cm(side[i])))

const bite = gesture('bite')
const gap = bite.map(p => distance(p.nose,p.chin))
const jawZ = bite.map(p => (p.nose[2] + p.chin[2])/2 + p.root)
const pull = jawZ[360] - jawZ[620]
assert(gap[200] > gap[0] && gap[200] > gap[360] && gap[820] > gap[620], '开、合、松趋势错误')
assert(Math.max(...gap.slice(360,621)) < Math.min(gap[200],gap[820]), '拖动中提前松口')
assert(pull > 0, '咬合后未向后拖动')
console.log('bite 鼻颏距厘米（0%、20%、36%、62%、82%）', [0,200,360,620,820].map(i => cm(gap[i])),
  '口部中点后移厘米', cm(pull))

const slam = gesture('slam',20,58)
const high = peak(slam.map(p => p.RF[3][1]))
const low = peak(slam.map(p => -p.chest[1]))
near('右掌最高相位',high,40,1)
near('胸廓最低相位',low,72,1)
assert(slam[720].chest[1] < slam[580].chest[1], '右掌着地后未接重')
console.log('slam 右掌最高、胸廓最低百分比', high, low)

const horn = gesture('horn')
for (const [key, height] of [
  ['颈部', horn.map(p => p.neck[1])],
  ['角尖', horn.map(p => p.horn.at(-1)[1])],
]) {
  near(key + ' 最低相位', peak(height.map(y => -y)), 36, 1)
  near(key + ' 最高相位', peak(height), 70, 1)
  assert(height[360] < height[0] && height[700] > height[0], key + ' 压低后未抬过起始高度')
  console.log('horn ' + key + '高度厘米（0%、36%、54%、70%）', [0,360,540,700].map(i => cm(height[i])))
}

// 对每条尾单独比较首尾直距与全长。伸直后应再次折回，三条尾不能同时探出。
const lash = gesture('lash')
const ratios = lash.map(p => p.tail.map(t => distance(t[0], t.at(-1)) / arc(t)))
for (const [index,name,at] of [[2,'中',40],[1,'左内',54],[3,'右内',67]]) {
  const series = ratios.map(r => r[index])
  const i = at*N/100
  near(name + '尾展直峰值相位',peak(series),at,1)
  assert(series[220] < series[i] && series[840] < series[i], name + '尾缺少蓄收或回折')
  assert(series[i] >= .99 && ratios[i].filter(r => r >= .99).length === 1, name + '尾未独立展直')
  console.log('lash ' + name + '尾峰值相位', peak(series), at + '% 时直距占全长', (series[i]*100).toFixed(3) + '%')
}
console.log('每尾全长相对本动作首帧最大变化（米）', maxTailChange)
console.log('五尾最低点厘米', cm(minTailY), '四肢单段长度最大变化厘米', cm(maxLengthChange))
assert(minTailY >= -floor, '尾部控制点穿地')
console.log('通过。七个动作各采样 1001 次，坐标有限，每姿五尾，每尾至少七点。')
console.log('仅检验柔性示意点。时长取自设计表，掌底触地近似承重，鼻颏距近似开口。未验证受力、碰撞或实机播放。')
