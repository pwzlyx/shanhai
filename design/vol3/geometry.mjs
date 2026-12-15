// From the repository root: node design/vol3/geometry.mjs
// Build in memory. Compare local-space positions, not poses, colours or frames.
import assert from 'node:assert/strict'

function collect(...roots) {
  const meshes = []
  for (const root of roots) root.traverse(node => {
    if (!node.isMesh || node.userData.groom) return
    const {index, attributes, drawRange} = node.geometry
    const label = [node.parent?.name, node.name].filter(Boolean).join('/')
    const {position} = attributes
    assert(index && position?.itemSize === 3, '缺少索引或三维坐标 ' + label)
    // makeClayStudy in both view.js files removes standalone grooming
    // and clips mixed skin/coat meshes to the skin index prefix.
    const cutoff = node.userData.skinIndexCount
    const start = cutoff == null ? drawRange.start : 0
    const count = cutoff ?? Math.min(index.count - start, drawRange.count)
    assert(Number.isInteger(start) && start >= 0 && count >= 0 &&
      count % 3 === 0 && start + count <= index.count, '灰模索引范围无效 ' + label)
    if (count) meshes.push({label, position, indices: index.array.subarray(start, start + count)})
  })
  return meshes
}

async function snapshot(folder) {
  const source = new URL('../../work/' + folder + '/', import.meta.url)
  const {makeBiped} = await import(new URL('biped.js', source))
  const {buildTrainingBody} = await import(new URL('training-body.js', source))
  const {makeBeast} = await import(new URL('beast.js', source))
  const {mesh, hair} = buildTrainingBody(makeBiped())
  return {hunter: collect(mesh, hair), zheng: collect(makeBeast().root)}
}

function compare(subject, before, after) {
  assert.equal(before.length, after.length, subject + ' 网格数不同')
  let triangles = 0
  for (const [ordinal, a] of before.entries()) {
    const b = after[ordinal]
    const name = subject + ' #' + (ordinal + 1) + ' ' + a.label
    assert.equal(a.label, b.label, name + ' 网格配对不符')
    assert.equal(a.indices.length, b.indices.length, name + ' 索引长度不同')
    triangles += a.indices.length / 3
    for (let j = 0; j < a.indices.length; j++) {
      const id = a.indices[j]
      if (id !== b.indices[j]) assert.fail(name + ' 索引不同，偏移 ' + j)
      if (id >= a.position.count || id >= b.position.count) assert.fail(name + ' 索引越界 ' + id)
      for (let k = 0; k < 3; k++) {
        const x = a.position.getComponent(id, k)
        const y = b.position.getComponent(id, k)
        if (!Number.isFinite(x) || x !== y) {
          assert.fail(name + ' 顶点 ' + id + ' 的 ' + 'xyz'[k] + ' 分量异常，V9=' + x + '，V10=' + y)
        }
      }
    }
  }
  return {subject, meshes: before.length, triangles}
}

const v9 = await snapshot('v9/Shanhai-IX-src')
const v10 = await snapshot('v10/Shanhai-X-src')
const hunter = compare('猎人', v9.hunter, v10.hunter)
const zheng = compare('狰', v9.zheng, v10.zheng)
const total = {subject: '合计', meshes: hunter.meshes + zheng.meshes,
  triangles: hunter.triangles + zheng.triangles}
assert(total.meshes && total.triangles, '无可比网格')
console.log(JSON.stringify({comparison: 'V9/V10 初始灰模索引和所引用顶点位置一致',
  results: [hunter, zheng, total]}, null, 2))
