# 渲染 04 · 静态环境的物理材质

山门的石阶、梁柱、陶瓦、湿土、苔藓、铁件和青铜共用一套表面处理。洄水滩接入了河床、断岸、碎石与朽木、林地碎岩和老干。两地新增的冲蚀岩也接入同一套标准，连同旧材质分别为 8 和 6 个。可以在石阶前看矿脉与积水边界，在檐下看沿柱身生长的木纹，在滩地看碎砾从湿土中露出的亮边。

## 新场景怎样接入

将 Three.js r180 的不透明 `MeshStandardMaterial` 作为键，配置作为值。应用端可以自行生成这张表。示例场景的名称、旧材质和新增岩体标记只在 [host.mjs](host.mjs) 解释。SDK 在初始化时校验登记项，未登记材质沿用原样。

```js
import * as THREE from 'three'
import {createEngine} from '../core/index.mjs'

// 已有 renderer、scene、sun、camera，世界单位为米。
const slate = new THREE.MeshStandardMaterial({
  color: 0x726e65, roughness: 0.76, metalness: 0
})
const step = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.55), slate)
scene.add(step)
const surfaces = new Map([[slate, {
  kind: 'rock', projection: 'triplanar', tileMeters: 1.49,
  wetness: 0.68, normalStrength: 0.86, detail: 1.24
}]])
const engine = createEngine(renderer, scene, {sun, surfaces})
engine.resize(true)
engine.set({physical: true})
engine.draw(camera, {dt: 0})
console.log(engine.stats.materials)
engine.set({physical: false})
engine.draw(camera, {dt: 0})
```

接入独立渲染器时，可从 [index.mjs](index.mjs) 导入 `validateSurface(mat, profile)` 和 `makeMaterials(scene, {surfaces})`。先对每个材质调用一次 `install(mat)`，用 `setEnabled(boolean)` 切换，最后调用 `dispose()`。关闭只恢复原材质表现，光照、几何和后期的独立开关不变。供外部调用时应在编译前安装，后续包装器需按逆序卸载。模块不销毁宿主贴图。

## 资产约定

| 输入 | 约定 |
| --- | --- |
| 底色 | 材质 `color` 为线性 RGB，各分量 0 至 1。常规底色贴图设 `SRGBColorSpace`。程序生成的线性底色显式声明 `mapSpace: 'linear'`，贴图使用 `LinearSRGBColorSpace` 或 `NoColorSpace`。 |
| 遮蔽、粗糙度、金属度 | ORM 分别读 R、G、B，可共用一张纹理。数据贴图均为 `NoColorSpace`。材质粗糙度和金属度限 0 至 1，贴图按 Three 的规则乘以对应系数。 |
| 法线 | 切线空间，RGB 存 XYZ，+Y 朝纹理 +V。每轴法线强度 0 至 4。纹理的 `channel` 指 UV 组索引 0 至 3，与 RGB 分量独立。场景网格需有对应双分量 UV 属性。 |
| 类型与尺度 | `kind` 必填，可选 `rock`、`earth`、`wood`、`oxide`。默认三向投影 `triplanar`，地面可用 `xz`，有顺纹方向的木料用 `uv`。主纹理周期 `tileMeters` 为 0.02 至 100 米。山门石料 1.49 米，林地碎岩 2.18 米，各自新增岩石沿用邻近岩石的周期。 |
| 顺纹 | `uvMeters` 表示每 UV 单位对应米数，默认 1，范围 0.01 至 100。默认沿 U 生长，`swapUV` 可转到 V。木材横纹的重复频率为纵向的 2.38 倍。 |
| 表面响应 | `detail` 和 `normalStrength` 各为 0 至 2，分别调节颜色与粗糙度变化、附加坡度。`wetness` 为 0 至 1。潮湿区随朝向、磨损和积水痕降低粗糙度与漫反射。混合河床用 `protectGloss: true`，粗糙度 0.19 以下的水面保留波纹，至 0.34 平滑恢复细节。 |

校验能检查数值、类型、纹理声明和网格 UV，无法判断外部美术是否把高光烘入底色，或把实际像素写错通道。导入前仍须检查原图。这里只处理静态表面，雨痕使用世界坐标，移动道具应先改成物体局部坐标。透明水面、独立潮痕贴片、叶片和发光灯芯保持原有渲染路径。

## 着色与成本

[纹理生成](field.mjs)在首次安装时用固定种子构造三张无缝 RGBA8 数据图，岩石和氧化层共享一张。RG 存表面坡度，B 存颜色变化，A 存孔隙及漆面磨损。每场景三个 512 × 512 基础层合计 3 MiB，对应 `stats.bytes`，完整 mip 链理论合计约 4 MiB。不同场景的缓存独立。

GPU 在原材质法线计算后、微表面抗闪与光照之前叠加细节。两层不同周期的采样共享坡度与色泽，再加大尺度雨痕。三向投影每片元新增 7 次纹理调用，UV 或 XZ 投影新增 3 次，使用同一张数据纹理。所有比例为美术参数，未用实拍样本拟合。着色变化不会改变石块外轮廓。

## 可复验结果

在仓库根目录执行。第二项使用项目已有的 macOS ANGLE 离屏回放环境，临时图像与结果在 `work/desk-test/e4-materials/`。

```sh
node --test work/engine4/materials/check.mjs
python3 -B work/engine4/materials/frames.py
```

四项 Node 测试覆盖非法配置、实际 ORM 与 UV、缓存复用及释放、两地含新增岩石的注册。离屏回放在第三代引擎固定原有几何、光源和后期，只替换材质层。1280 × 720，关闭自动曝光，每次单帧采样，四机位按关闭、开启、再关闭逐次读回。12 帧中，同机位两次关闭的 RGBA 完全一致。下表按所有 RGB 分量统计，阈值 5 表示 8 位通道绝对差超过 5 个码值。

| 机位 | 平均绝对差 | 超过阈值的分量占比 |
| --- | ---: | ---: |
| 湿石阶 | 3.633 | 23.29% |
| 檐下 | 2.313 | 11.76% |
| 洄水滩步行机位 | 2.231 | 12.00% |
| 林下 | 1.307 | 4.73% |

这些数值只检验材质开关确实影响成像、关闭后能恢复。离屏回放采用 SwiftShader，不能据此推断设备帧率。第四代新增岩石的整体效果另看整机对照。
