# 山海行 · 渲染管线 01

2026-12-15　[打开离线对照台](../../outputs/Shanhai-Render-I.html)　·　[原始尺寸并排图](frames/compare.jpg)　·　[固定机位测量](check/measurements.md)　·　[研究依据](research.md)

这一轮把模型、贴图、动作、地形和天气固定下来，只让渲染流程变化。所有镜头都在 V10 洄水滩中拍摄。保持[原试玩](../../outputs/Shanhai-X.html)与[第五轮模型](../lab5/README.md)独立可用。对照台复用真实单人移动和镜头系统，未接入对战。

![第一行谷口，第二行背光林下，第三行跟拍。左侧为原版，右侧为新管线。](frames/compare.jpg)

## 从哪儿看

1. 在谷口按 **3**，拖动分界线穿过左侧树冠、人物肩头和瀑布。前后两侧共享当前世界和相机。按 **1** 回到 V10，按 **2** 查看新管线。
2. 点“林下岩壁”，切换“日照图”和“遮蔽图”。前者显示能否看见太阳，后者显示近处几何对环境光的遮蔽。回到成片逐个关闭分项，观察树荫和石缝。原管线保留旧照明与成像，所以把六项都关闭也不会得到 V10。
3. 点“进入自由行走”，用 WASD 移动，按住 Shift 加速或 C 慢走，拖动转向，滚轮调距离。按空格暂停，按 3 比较同一姿势。播放时只绘制一条管线。静止时累积最多 8 帧，重新移动或更换镜头会清空历史。全景锁定，其他四个机位均可调。复位恢复当前机位。
4. 无 WebGL 2 时仅能看固定机位与并排图。实拍图取自离屏渲染，实时画布的分辨率随窗口和像素密度变化，运动时上限 960 像素宽，暂停时上限 1536 像素宽。HDR 表示内部使用半浮点，最终以标准动态范围显示。

## 改了哪一层

[场景装配](../v10/Shanhai-X-src/world.js)在装入动态物体前标记静态对象。[视图](../v10/Shanhai-X-src/view.js)向可选后端交出相机、场景和原成像器。缺省路径继续使用 V10。新旧路径共用一个场景，切换时恢复各自的材质程序和灯光。所有新增光照都在[后端](index.mjs)按场景和材质类别接入，不需要知道具体角色或异兽的名称。

| 阶段 | 具体问题与处理 | 当前边界 |
| --- | --- | --- |
| [场景投影](sun.mjs) | 相机外的遮挡物仍能挡住阳光。用独立的 2048² 光源深度图收录 26 组静态投影对象，动态角色保留近处实时阴影。云影只调制主日光。 | 日照方向和投影范围按本关配置。风吹树冠和太阳移动时需重建缓存。 |
| [漫反射](irradiance/README.md) | 从场景网格构造 112 × 36 × 112 的空间采样网格。上半球估算天空可见性，下半球估算一次地物反弹。移动人物按位置与法线采光。 | 稀疏或薄几何可能漏光，动态物体不参与预计算。 |
| [环境反射](specular/index.mjs) | 从场景中心采集周边几何与天空，预过滤出六级粗糙度。水面沿用平面反射，自带反射的材质跳过。 | 单个探针没有局部视差，无法精确反映近处物体。 |
| [近场遮蔽](indirect/index.mjs) | 按相机深度重建表面，在半分辨率估算近场遮蔽与微弱反弹，再按深度合成。用不透明表面的间接漫反射亮度占比控制强度。 | 占比是近似值。屏幕之外、透明层和水面交界信息不完整。 |
| [大气](atmosphere.mjs) | 沿相机射线采样静态日照图，在不透明表面或近场范围截止。高档 24 步。 | 遥远山体仍含旧的空气透视。强逆光处瀑布对比度下降。 |
| [时域重建](temporal/index.mjs) | 亚像素采样、相机重投影、按深度拒绝遮挡变化和邻域颜色限幅。在运动帧降低历史权重。 | 缺少上一帧骨骼和形变顶点。快速运动时仍可能有残影，部分细草在静帧里偏软。 |
| [成像](output.mjs) | 在线性空间处理光照与四级辉光，最后统一压缩高光并转为显示颜色。 | 不支持半浮点附件时退回 8 位，中间高光可能提前截断。 |

## 验收和下一步

- 50 项资产与运行时文件通过哈希校验，其中包括可玩的 V10 单文件、37 个 V10 运行时文件和 12 个第五轮美术文件。两个可选接入点单独做回归。
- 在林下机位按 B → A → B → A → B 复验。首次测试中，回到 B 会把部分岩石渲染成蓝紫色。Three.js r180 同材质的着色器程序按键缓存，但保留最近一次编译的统一变量表。现在两版保留自定义纹理绑定，各程序只上传自身使用的变量。修复后同行程内 A 的两张和 B 的三张无损图各自逐像素一致，内置浏览器也复测了行走、暂停和分屏。
- [实拍清单](frames/stats.json)保存五组 1280 × 720 图像的相机矩阵、姿势、提交次数和哈希。A 与未挂后端的 V10 在五个机位的无损 PNG 哈希均相同。B 与 A 的机位和角色状态相同。B 静帧的总绘制数含八帧累积，单帧开销看 perSample。发布的 JPEG 用于浏览，测量以 PNG 为准。
- 在独立进程中按 30 Hz 输出横向跑动的八帧，模拟每帧前进四个 1/120 秒步长。两次采用相同的相机、角色位置和亚像素偏移，其中一次逐帧清空历史。首帧相同，其余七帧有历史响应。这只能证明历史参与了运算。独立测试另检验遮挡显露、切镜、平移、轮廓覆盖和深度误差。
- 本轮只在一张地图实测。离屏回放使用 ANGLE SwiftShader，不能推导设备帧率或判定观感达到商业成品水平。普通回归 63 项通过，稳定试玩曾记录的 ST-02 收势滑移仍未达标。原有设计反馈保留在原岗位，渲染复验用 s6-camera 和 s6-environment。
- **下一轮**先给蒙皮、植被和动态顶点补运动矢量，做遮挡显露的逐像素对照。另搭独立的室内外明暗过渡、薄叶与粗糙度样球场景，检验共享光照的适用范围。记录目标设备上的逐阶段 GPU 耗时与长帧，确认预算后再考虑替换稳定管线。局部模型精修暂缓。

## 复现

已有单文件离线打开即可。重新打包在项目根目录执行下列命令。首次安装使用 Node.js 25 和 npm。ANGLE 回放还需 [macOS 的 Python 与图形库环境](../lab4/check/README.md)。调试中间文件放在 work/desk-test，不能作为交付图片直接发布。

```sh
npm install --prefix work --no-save --package-lock=false three@0.180.0 @napi-rs/canvas@0.1.100 esbuild@0.28.1 @mixmark-io/domino@2.2.0
node work/engine1/check/assets.mjs
node work/engine1/build.mjs
node work/engine1/check/viewer.cjs
node work/engine1/irradiance/check.mjs
node work/engine1/indirect/check.mjs
python3 -B work/engine1/indirect/probe.py
python3 -B work/engine1/temporal/check.py
```

重新实拍时，先生成独立基线。导出检查会拒绝基线、机位或帧哈希不相符的输入。重新导出后再运行打包和查看器检查。

```sh
python3 -B work/engine1/check/render.py --label ref --versions A --original
python3 -B work/engine1/check/render.py --label stable --samples 8
python3 -B work/engine1/check/render.py --label walk --walk
python3 -B work/engine1/check/render.py --label swap --swap
python3 -B work/engine1/check/render.py --label low --views valley path --versions B --fast --ldr --samples 2
node work/engine1/check/measure.mjs stable
node work/engine1/check/export.mjs
node work/engine1/build.mjs
node work/engine1/check/viewer.cjs
```
