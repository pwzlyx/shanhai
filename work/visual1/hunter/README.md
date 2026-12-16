# 行山者 · 第一阶段人物静帧

在[实景页](../../../outputs/Shanhai-Visions-I.html#hunter)切换面容、衣襟、全身和临涧背影，再转到侧后方。镜头可以停在任意位置。整个人物使用三维网格，头部在实测扫描上改形，身体、头发和服饰另行塑造。模型只用于静态画面评审。V10 的动作、装备与交互保持原样。

## 观察重点

- **面容**　检查眉弓压住眼眶的阴影、睑缘贴合、鼻翼和上唇的肤色变化。正面看两眼是否聚焦，绕到侧脸看鬓发与耳根。近景推荐相机高 1.68 米，距面部约 0.6 米，竖直视角 31°。
- **衣襟**　检查绛色围领的斜褶、交领连方纹、肩带缝针。转到背面观察领缘与肩线。推荐相机高 1.47 米，距躯干约 1.4 米，竖直视角 34°。
- **全身**　检查两脚落地、手臂与躯干的间隙、腰带以下的垂幅和玉环。推荐距离约 5 米，竖直视角 28°。

## 造型与已知限制

[人物入口](index.mjs)按眼眶、鼻梁、下颌、颈肩分别调整扫描顶点。用局部正视深度拟合附加的眼部曲面、睑缘、眉睫和短须。虹膜、瞳孔和巩膜使用顶点色，角膜反光随镜头和环境改变。原扫描闭眼，因此新眼部仅有固定视线，没有独立眼球运动。眼角、睑缘和发际在极近机位仍可看出硬边，皮肤使用物理材质与法线贴图，缺少皮下散射。

[发束](hair.mjs)从头皮沿发流收拢到髻心。交叠曲带表现顺发、鬓边和头顶的碎发，铜簪与束髻布有独立几何。极细的发丝和短须在拉远时会出现采样颗粒。发束静止、髻心轮廓偏规整。

[衣装](robe.mjs)用截面、折线与连续曲面搭出交领、围领、腰带、垂幅、绑腿、鞋和手套。经纬纹由本地程序生成。服帖程度靠固定姿势调整，远侧袖口与肩带仍可能轻微相交。手套关节和鞋底较简化。当前全身含发髻约 1.832 米，人物朝向 +Z，鞋底最低点 y=0，整模 648,322 个三角面。

## 来源与署名

Infinite, 3D Head Scan by **Lee Perry-Smith**。原始扫描来自 Infinite-Realities / Triplegangers，以 [Creative Commons Attribution 3.0 Unported](https://creativecommons.org/licenses/by/3.0/) 授权。保留[分发许可原文](LICENSE-scan.txt)。本项目改造扫描体形、贴图在材质中的表现，并添加眉眼、发须、身体与衣装。原作者未参与本角色的造型设计。

| 本地文件 | 来源与处理 |
| --- | --- |
| `LeePerrySmith.glb` | [Three.js 示例中的扫描模型](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/LeePerrySmith)，原件保留，在加载时改形 |
| `Infinite-Level_02_Tangent_SmoothUV.jpg`、`Map-SPEC.jpg` | 同一 [Three.js 扫描示例](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_materials_normalmap.html) 的切线法线与高光贴图 |
| `skin.jpg` | [InfiniteScan 的 4096×4096 原始色图](https://github.com/keijiro/InfiniteScan/tree/150b6c46ebb6a011b93ed2e0fee9b612df78281b/Assets/InfiniteScan/Textures) `lambertian.jpg`，仅更名。Morgan McGuire、Guedis Cardenas 转制，Keijiro Takahashi 整理发布 |

## 复核

从仓库根目录运行 `node --test work/visual1/hunter/check.mjs`。三项检查分别核对四个来源文件的 SHA-256、采样约定，双眼镜像后的角膜朝向，以及坐标有效性、肩线、身高和落地高度。此检查不判断观感。另用本地 ANGLE 逐次检查正脸、偏侧近景、半身、侧身、背部、全身，修复过单侧角膜变暗、围巾漏空、交领与腰带穿插等问题。成片请以实景页的统一光照为准。
