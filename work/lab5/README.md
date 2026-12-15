# 狰 · 第五轮模型与画质

[离线对照台](../../outputs/Shanhai-Zheng-V.html) · [第四轮和第五轮并排实拍](frames/compare.jpg) · [卷二部位原画](../../design/vol2/art/zheng-detail.png) · [三视图](../../design/vol2/art/zheng-form.png)

本轮先解决模型和画质。A 复用第四轮模型，B 为第五轮模型。两侧使用同一时刻、同一组 V10 动作输入和本轮灯光、地面与后期。原画只在侧栏中展示。稳定试玩仍为 V10，未改动战斗、交互或生态。

![左为第四轮，右为第五轮，自上而下为头颈、全身、跨步](frames/compare.jpg)

## 推荐检查顺序

1. 在「头颈」按 D 进入分屏，拖动分界线经过眼睑和鼻翼。按 A、B 来回切换，G 切换去毛灰模。选「眼鼻」或「独角」，转动补光看高光如何移动。
2. 选「侧身与五尾」，播放呼吸和摆尾。停下后看五个尾穗的方向。按 0 或双击复位。
3. 选「跨步」，拖动 0 到 78 帧。每次从同一起点以每秒 60 帧推进四足运动，取指定帧并保持角色位于画面中央。「抬掌」的滑杆独立抽取蓄势进度。这两个机位用于观察形变，未加入对手。
4. 在「前掌」打开「旧地表」，单独判断浅水与脚下材质。此开关同时作用于两版模型。
5. 如果浏览器未启用 WebGL 2，对照台显示明确标注的离屏实拍。此时可看九个机位、两版模型、两种材质状态、原画与并排对照，实时控制不可用。

## 各岗位落地情况

| 检查对象 | 处理方法 | 已知问题 |
| --- | --- | --- |
| [颅面](character/head.mjs)和[颊毛](character/nap.mjs) | 眼睑贴合眼球与眼眶。鼻翼内卷，有真实凹陷。重塑耳窝、耳缘、颧弓与唇角，分簇种植颊部毛束。 | 耳内毛束仍比较整齐，鼻翼根部较硬。 |
| [躯干与腿](torso/body.mjs) | 一张连续蒙皮连接胸廓、肩背、胯和后跗，旧腿部件保留驱动节点并隐藏网格。新躯干有 22,802 个顶点、45,600 个三角面、15 根骨。 | 头颈和足掌仍是独立网格。后腿深屈时局部拉伸，未完成动态修形。 |
| [眼球](eyes/eye.mjs)和[角质](detail/material.mjs) | 虹膜纤维、角膜折射近似、上睑遮蔽和下睑泪膜。角质为 1024² 数据图，鼻镜为 1024×512，法线、色素和粗糙度分别响应。 | 天空开口和角膜反射为近似。近看角纹仍有重复。 |
| [全身披毛](surface/coat.mjs)和[尾穗](plume.mjs) | 额头和鼻梁分开梳理，肩胛与肢体分区过渡，浅色袜口延伸到前掌。按各尾运动截面调整尾穗朝向。 | 斜视时尾穗会互相遮挡，远景细毛有闪烁风险。 |
| [镜头](stage.mjs)、[采样](lens.mjs)与[湿岸](valley/README.md) | 高位补光参与遮挡。静帧在纹理尺寸允许时按宽高各两倍绘制，在线性颜色空间合并像素，拖动和播放时降低负载。重新处理湿泥、碎岩和水面反光。 | 岸线几何、碰撞和水位未变。未做低端设备性能验收。 |

## 复验与交接

- [实色帧](frames/stats.json)与[灰模帧](frames/clay/stats.json)来自 Three.js 场景和本地 ANGLE SwiftShader 的实际绘制调用。每张 1280×720。原始 PNG 和内嵌 JPEG 分别记录 SHA-256。离屏回放不能推算玩家 GPU 帧率。
- 完整角站姿下，可见节点的三角面从 224,930 减至 223,922。统计中的 specimenFaces 包含隐藏旧腿、备用断角等。全身画面含阴影和后期，绘制调用从 170 次减至 140 次。模型质量的判断仍以近景、全身与动作画面为准。
- [自动检查](check/stage.mjs)核对躯干边闭合、绕序、权重、十个姿势的真实蒙皮顶点、360 帧四肢与头颈轨迹、72 次尾毛离地采样及所有对照帧。姿态下坐标有限不代表无拉伸。躯干组另做的 41 帧追步诊断中，2,804,400 个边长样本有 206 个超过静止长度的 2.5 倍，集中在屈腿后侧。优先用跨步机位复查该处。
- 浅水固定样区的亮度第 95 百分位从 188.9 降到 119.8，脚与躯干的对照区域保持一致。[测量口径与第三方素材许可](valley/README.md)记录了复验命令。
- 工作台用 s5-character、s5-camera、s5-environment 分别收集模型、镜头与环境意见。上一期关于藏食石的反馈仍归原卡片，本次造型评审不改变其状态。原画、生态和动作设计继续分别维护。

## 本地复现

仓库根目录执行。使用 Node.js 25，Three.js 0.180.0。已有 HTML 可独立打开。用已存帧重建页面时只需 npm 依赖。[从头实拍的环境](../lab4/check/README.md)还需要 macOS、Python 3、系统 OpenGL 头文件与 ANGLE。默认复用第四轮的记录和回放工具。

```sh
npm install --prefix work --no-save --package-lock=false three@0.180.0 @napi-rs/canvas@0.1.100 esbuild@0.28.1 @mixmark-io/domino@2.2.0
node work/lab5/build.mjs
node work/lab5/character/check.mjs
node work/lab5/valley/check.mjs
node work/lab5/check/stage.mjs
node work/lab5/check/viewer.cjs
```

重拍时先运行下面的命令，再用上面的命令重建页面并复测。

```sh
python3 -B work/lab5/check/render.py --label stable
python3 -B work/lab5/check/render.py --label stable --clay
node work/lab5/check/export.mjs stable
```
