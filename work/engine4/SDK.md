# 山海渲染器 04 · 接入指南

直接打开压缩包中的 example.html 即可离线观察石质地面、变向的日光、五颗不同粗糙度的金属球和移动阴影。按空格锁定太阳。开发时需要同一份 Three.js 0.180.0、WebGL 2 和包内的 shanhai-renderer.mjs。模块不依赖演示关卡、游戏、网络或框架。

## 最小接入

下面假设已有场景、摄像机、渲染器、主日光 sun、地面 ground 和运动根节点 actor。可运行的完整示例见 example.mjs。

```js
import {createEngine, validateSurface, previous, defaults} from './shanhai-renderer.mjs'

const mat = ground.material
const stone = validateSurface(mat, {
  kind: 'rock', projection: 'triplanar', tileMeters: 1.49,
  normalStrength: 0.86, wetness: 0.68
})
const engine = createEngine(renderer, scene, {
  sun, dynamic: [actor], surfaces: new Map([[mat, stone]]),
  sky: true, span: 35, center: [0, 0, 0]
})
function draw(dt) {
  engine.draw(camera, {dt})
}
```

1. 使用米制 Y 向上世界。主日光是 Three.js 排序后第一盏方向光，位置和 target 不可重合。span 表示阴影半宽，范围大于 0 且不超过 70 米。自带天空时关闭 sky，使用 syncSun(dir) 将当帧世界光向复制到自定义天空与水面 uniform。
2. 先设置 sun.position 再调用 draw。太阳变向自动更新直接光投影、雾、局部阴影与漫反射探针，固定时复用。场景中原有静态物件移动、变形后调用 engine.invalidate()，下帧同步重建投影和环境遮蔽。分块几何的拓扑或静态层级有变动时，销毁并重建实例。环境镜面探针仍是建场结果。局部平面反射在各帧自行重绘。
3. 默认静态根是剔除 dynamic 后的 scene.children。对于嵌套角色，显式设置 staticRoots。新增动态物件可调用 engine.track(root)，返回解除函数。动态形变网格不进入静态分块。角色阴影覆盖范围随参与者分散而扩大。leaves 接受薄叶材质的可迭代集合。
4. 在帧开始前完成模拟，dt 以秒计。切镜、瞬移时调用 engine.reset()。宿主改变画幅后调用 engine.resize()。若需插入水面反射，用 prepare(camera,{dt})、宿主绘制、render(scene,camera) 替代 draw，每次只选一种。先调用 meter.present(rafTimestamp,playing)，绘制后读 meter.snapshot()。无扩展时 GPU 显示为 null。单个 WebGL 上下文同一时刻只运行一套查询。
5. engine.dispose() 释放引擎创建的目标、缓存、索引、材质扩展、查询和深度图。宿主继续管理自己的场景、几何、贴图、灯光和 renderer。请勿让两个活跃的引擎同时修改同一份材质。

## 对照和验收

- SDK 的 version 为 A 时直通宿主，B 使用山海渲染。离线对照台的左右两侧均使用 SDK B。调用 engine.set(previous) 切回 03 的五项实现，engine.set(defaults) 启用 04。对比时把太阳调回初始位置，保持光照、帧数、随机序列与相机一致。
- 独立开关 fastFilm、fastHistory、liveLight、geometry、physical 分别控制成像、历史滤波、动态光照、几何及材质。还提供 contact、foliage、sun、gi、ibl、ao、air、taa、auto、ev、clarity。debug 接受空字符串、sun、velocity 和 ao。liveLight 关闭时，宿主应将主光固定在初始方向。
- 使用全尺寸、零原点视口，建议窗口关闭多重采样。三维场景先在离屏目标完成时域重建。fastFilm 在 1,048,576 像素起切换到顶点读取曝光，低于该值仍在片元读取。两条路径共享测光结果和高光中间目标。
- engine.stats 包含 geometry、materials、lighting、buildMs、motion 等实测量。buildMs.backend 包含 lighting，不能重复相加。geometry.main 与 mirror 的统计仅覆盖托管网格。首帧编译和上传没有计入静态构建。
- 材质通过 surfaces 显式登记，支持岩石 rock、木材 wood、土壤 earth、氧化金属 oxide。tileMeters 为纹理重复周期，wetness 是 0 到 1 的表面参数。可选投影为 triplanar、xz、uv。颜色贴图默认 sRGB，数据贴图使用 NoColorSpace，AO、粗糙度、金属度分别读取 R、G、B。未注册材质沿用宿主设置。只接受不透明、有深度写入的标准或物理材质，世界空间纹理适用于静态表面。
- 大型不透明静态网格默认按 4 米网格分块，主视图与反射独立裁剪。通过 layout.batches 传入工厂，每个工厂交付一个专属静态 mesh 和 parts 列表。每项使用局部坐标 box 与 levels，后者为近、中、远三份共享顶点的三角形索引数组。包围盒须包含全部层级，近景层面数最大。该网格由引擎负责添加、移除并释放，材质和几何须为专属资源。普通静态网格保留原面，分级仅用于提供了多套索引的数据。
