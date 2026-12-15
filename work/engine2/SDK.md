# 山海渲染器 02 · 独立接入

发布入口是 shanhai-renderer.mjs，使用 Three.js 0.180.0 对等依赖与 WebGL 2。源码包不依赖角色、场景、玩法、工作台或任何网络接口。解压后直接打开 example.html 即可离线看五颗粗糙度球与动态遮挡测试。示例源码为 example.mjs。已有 Three.js 工程中只需要复制入口并复用同一份 three。

```js
import {createEngine} from './shanhai-renderer.mjs'
const engine = createEngine(renderer, scene, {
  sun, hemi, dynamic: [player], span: 32, sky: true,
  volumes: [{center: [0, 2, 0], extent: [6, 4, 5]}]
})
engine.set({version: 'B', auto: true, ev: 0})
engine.draw(camera, {dt: 1 / 60})
```

## 接口约定

- 先由宿主把方向光、天空填充和场景放进同一个 Three.js 场景。使用米制 Y 向上空间，主方向光为 Three 排序后的首盏方向光，主光照方向固定。若有多盏，主光先加入且优先启用其阴影。主光与 target 不能重合。优先使用标准材质。可选 hemi 和 fill 分别指半球光和补光。自带天空时关闭 sky。参考场景用 FogExp2。
- 静态网格默认来自 scene.children，dynamic 为其中需排除的动态根节点。嵌套角色须显式传 staticRoots 只包含静态分支及灯光。光照在挂载时建立，静态地形变化、光线转向或更换关卡应销毁并重建。默认阴影中心在原点，center 可改，span 指正交半宽，支持大于 0 且不超过 70 米。适合局部场景。
- volumes 为最多三个局部镜面探针区域，center 为世界坐标，extent 为正的半尺寸。重叠时靠后的区域逐渐覆盖前一处。单个水平镜面可在专用标准材质网格上设置 mesh.userData.planar = {height: 0.01}。同一高度共享镜像，只让这组物体使用该材质。
- draw 每次提交一帧。相机由宿主更新，传入的 dt 单位为秒，静态累积传 0。宿主在改变尺寸后调用 resize()，切镜后 reset()，新加入的动态树可调用 track(root) 取得解除追踪函数。dispose() 释放引擎创建的资源，宿主负责自身几何、材质、灯光和 renderer 的释放。一个场景同一时间只绑定一个渲染器实例，不要跨引擎共享同一材质对象。
- set 接受 version（A 为宿主默认绘制，B 为引擎）、sun、gi、ibl、ao、air、taa、auto、ev、clarity 和 debug（空字符串、sun、ao、velocity）。仅诊断运动时必须登记动态物体且连续绘制。透明、实例化与顶点着色器独立改变形状的对象暂时不支持逐物体运动矢量。无半浮点附件时使用低动态范围回退。
- 若需测量连续帧间隔，在每次真实播放前调用 engine.meter.present(rafTime,true)，读取 engine.meter.snapshot()。GPU 为 null 代表暂无读数。暂停或切后台调用 present(0,false)。传 metrics:false 可停用计量。makeScaler 和 fitPixels 可按像素上限控制尺寸，固定机位验收应锁定尺寸。独立计时不包含宿主模拟。
