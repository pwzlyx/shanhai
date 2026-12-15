# 狰的模型与画质 · 第四轮实机对照

[实时对照台](../../outputs/Shanhai-Zheng-IV.html) · [静帧对照](frames/compare.jpg) · [画质研究](../../research/02/quality/README.md) · [卷二细节原画](../../design/vol2/art/zheng-detail.png) · [形体原画](../../design/vol2/art/zheng-form.png)

左列 A 是原版 V10 网格和材质，右列 B 是本轮候选。两个独立实例都来自 V10 的 makeBeast。场景共用洄水滩，固定焦距、灯光、骨架输入、时间和同一版景深。相机和光照在本轮一起改过，不能用两个旧版游戏窗口替代这里的同条件比较。没有把原画投影到模型上。素材只在旁栏和放大对照时显示。

![头颈、全身与前掌同机位对照，左 A 右 B](frames/compare.jpg)

## 怎样看

打开本地 HTML。默认右侧显示卷二的局部原画，点图可看全稿。A 和 B 切换原版与新版，D 进入左右同机位，G 开关去毛灰模。拖分界线或用分界滑杆看同一部位。WebGL 2 可用时可以拖转、滚轮缩放、转补光，播放呼吸和摆尾。双击或按 0 回到该机位的起始姿势。实时画面加载前或 WebGL 2 不可用时显示有标注的离屏静帧，六个机位和灰模仍可比较。

| 机位 | 此次交付 | 当前仍能看到的问题 |
| --- | --- | --- |
| 头颈、正脸 | 重塑额角、颧部、眼眶、鼻翼与闭口唇线。重排触须，改掉成片的白颊毛。 | 眼缘仍硬，耳根至肩峰的过渡过快。原画神态更沉着。 |
| 眼鼻 | 角膜反射响应视线和光向，鼻镜、角质、牙釉质分别处理。 | 反光为近似，未完成角膜折射与眼睑湿线。 |
| 全身、侧身 | 压低五条尾巴的根部方向，沿尾面增加可跟随弯曲的毛束。重画墨斑和浅色分区。 | 部分视角五条尾巴互相遮挡。颈背逆光仍有细刺，完整肩胛变形待查。 |
| 前掌 | 四趾、掌垫、藏爪和掌背覆毛重建，趾根分开。 | 仅量过平地直行和静态近景，坡地与急转另验。 |

## 这次的验收数据

- [角色](character/sculpt.mjs)修形前后保留 47 个网格。只按完整角站姿的可见节点计，178,722 → 191,180 个三角面。另加[五尾披毛](brush.mjs)，每尾 2,250 束、每束 3 面，总计 33,750 面。最终 B 的可见节点合计 224,930 面。统计文件的 specimenFaces 包括备用断角，不能拿它当屏幕可见面数。
- [表面材质](surface/README.md)在原有毛丝通道上分区，通过颜色、毛束和粗糙度共同描述。没有用超分辨率、重绘或成图做三维成果。
- [四掌复测](character/ground.mjs)在 V10 平地、每秒 4.64 米、120 Hz、240 帧上逐点计算。以前后四掌的世界空间最低网格顶点对比地面，支撑标志逐掌为 115、132、132、115 帧。A 的两只前掌最低穿入 149.46 毫米，后掌约高 11 毫米。B 的四掌在这些支撑帧的绝对偏差均低于 0.001 毫米。此项没有测趾垫形变、接触面积或地面反力。
- [场景和灯光](stage.mjs)沿用 V10 的山谷、地形与四足更新，加窄阴影范围、可转补光、冷色侧逆光、掌下的[近似遮蔽](contact.mjs)和[按深度的背景散焦](lens.mjs)。两版共享。灰模抑制带毛束标记的部分，独立触须和没有标记的实体轮廓仍可能保留。
- [着色帧记录](frames/stats.json)和[灰模帧记录](frames/clay/stats.json)各 12 张，1280 × 720。使用 Three.js 记录调用并以 ANGLE SwiftShader 回放，每组同时渲染山谷和后处理。头颈 A 为 115 次提交、797,212 个三角形，B 为 120 次、855,946 个三角形。所列为多次绘制合计。该测试无法估计玩家设备上的帧率。

## 可复现流程

保留项目根目录的 work、design 和 outputs 相对关系。Node 环境需要 three@0.180.0、esbuild、@napi-rs/canvas，分别从 work 或其祖先目录解析。已有截图即可直接构建离线页面。可用 ESBUILD_BINARY_PATH 指向已安装的 esbuild。重新拍摄需要 macOS ANGLE 库和 Python 3，见[离屏检查](check/README.md)。

```sh
node work/lab4/character/check.mjs
node work/lab4/character/ground.mjs
node work/lab4/surface/check.mjs
node research/02/quality/measure.mjs
python3 -B work/lab4/check/render.py --views face full eye side paw front --label final
python3 -B work/lab4/check/render.py --views face full eye side paw front --label final --clay
node work/lab4/check/export.mjs final
node work/lab4/check/stage.mjs
node work/lab4/build.mjs
```

[集成检查](check/stage.mjs)对比 360 帧呼吸摆尾中头、颔、躯干与四掌变换，抽取 72 帧检查尾部披毛最低高度，并核对 24 张 JPEG 的摘要和两版机位参数。所测尾毛的最低点为 0.396 米，未测尾与尾的碰撞。

独立模型样件没有覆盖 [V10 试玩](../../outputs/Shanhai-X.html)。先验本轮头部和全身，再做局部高模烘焙、肩胸连续变形与远近层级。动作组继续空场基础动作。生态组独立保留觅食场景。对应工作台第一期 r1-game 的反馈，第二期以无道具平地收步和转向替代旧道具推演，原反馈待玩家复核。
