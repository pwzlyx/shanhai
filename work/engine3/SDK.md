# 山海渲染器 03 · 集成

解压后直接打开 example.html 查看五颗粗糙度不同的金属球、运动投影和地面。它包含运行时，离线可用。开发时在已有的 Three.js 0.180.0 项目中引入 shanhai-renderer.mjs。渲染器只依赖同一份 three 和 WebGL 2。example.mjs 是示例源码。

```js
import {createEngine} from './shanhai-renderer.mjs'
const engine = createEngine(renderer, scene, {
  sun, hemi, dynamic: [player], leaves: [treeLeafMaterial],
  span: 32, sky: true,
  volumes: [{center: [0, 2, 0], extent: [6, 4, 5]}]
})
engine.set({enhanced: true, auto: true, ev: 0})
engine.draw(camera, {dt: 1 / 60})
```

## 场景约定

- 使用 Y 轴向上的米制空间，推荐透视相机和标准材质。主日光与 target 应位于不同位置。把主日光放在 Three.js 排序后的首盏方向光，半球光 hemi 与辅助方向光 fill 可选。支持 FogExp2。自带天空时关闭 sky。
- 引擎挂载时会生成静态光照。主光方向或地形发生变化后须重新创建。正交阴影半宽 span 取大于 0 且不超过 70 的米数，center 为世界中心。默认从 scene.children 排除 dynamic 中列出的直接子树。嵌套角色需要传入 staticRoots 明确静物分支。每个场景同时只挂载一个实例，不同实例不共享材质。
- 聚集在一起的动态根同时参与影子和运动矢量。角色相距很远时，共用的投影范围会扩大，阴影精度会下降。透明、移动实例、多材质、着色器内独立风摆等暂时没有完整速度场。
- 新增薄叶材质通过 leaves 数组登记，或在创建前设置 material.userData.thinLeaf = true。适用于双面标准或 Lambert 叶片。透光使用日照可见度。避免把厚实的整组树干或石块标成薄叶。
- volumes 可放最多 3 个局部反射区域，中心 center 和正半尺寸 extent 均为三元素数组。重叠区后者逐渐覆盖前者。为同一高度的水平积水指定专属标准材质，用 mesh.userData.planar = {height: 0.01} 登记镜面。

## 调用约定

- 每帧先模拟，再调用 draw(camera, {dt})。dt 单位为秒，静止累积时传 0。切镜、瞬移后调用 reset()。宿主改变尺寸后调用 resize()。运行时新增动态根用 track(root)，返回解除函数。dispose() 释放引擎持有的资源，宿主负责销毁自己的几何、材质、灯光和 renderer。
- SDK 的 version 为 A 时保留原生宿主绘制，B 时使用山海管线。B 下设置 enhanced=false 运行 02，true 运行 03。演示页左右对照均使用 SDK 的 B 路径，只切换 enhanced。演示页按 1 看 02，按 2 看 03。
- set() 支持独立切换 contact、foliage、mist、reconstruct、optics，分别控制局部动影、薄叶透光、低空雾、时域滤波、成像。后面三项关闭时回退为 02 实现。基础开关 sun、gi、ibl、ao、air、taa、auto、ev、clarity 仍可用。debug 支持空字符串、sun、ao、velocity。无半浮点附件时降级为 RGBA8。
- 连续播放时每帧先调用 engine.meter.present(rafTime,true)，绘制后读取 engine.meter.snapshot()。停播或进入后台调用 present(0,false)。metrics:false 可禁用。gpuMs 与 gpuFrame 使用单个独立整帧查询。passes 中 GPU 时间的样本号为 stageFrame，来自另一次渲染。overlap 为真时不宜解读各项开销。缺测为 null。统计不包含宿主模拟、解码或网页排版。
