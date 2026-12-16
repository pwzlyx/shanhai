# 溪谷实景资产

三个独立的 glTF 2.0 二进制文件共 23,380,484 字节，内嵌全部几何与 JPEG 贴图。无需外部纹理路径或解压插件。每个场景有一个网格。使用 Three.js 的 `GLTFLoader` 时，默认取 `gltf.scene`。

## 来源

模型与贴图来自 Poly Haven，按 [Poly Haven 资产许可](https://polyhaven.com/license) 采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。下表列出原作者与官方文件清单。保留来源便于后续换用更高分辨率素材。

| 本地文件 | 作者和原始页面 | 原始文件清单 | 字节 |
| --- | --- | --- | ---: |
| `boulder_01.glb` | Rico Cilliers · [Boulder 01](https://polyhaven.com/a/boulder_01) | [boulder_01](https://api.polyhaven.com/files/boulder_01) | 8,456,124 |
| `rock_moss_set_01.glb` | Kless Gyzen · [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) | [rock_moss_set_01](https://api.polyhaven.com/files/rock_moss_set_01) | 7,465,740 |
| `dead_tree_trunk_02.glb` | Jenelle van Heerden 摄影，Rico Cilliers 处理 · [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02) | [dead_tree_trunk_02](https://api.polyhaven.com/files/dead_tree_trunk_02) | 7,458,620 |

风化岩与枯木来自 [A Verdant Trail](https://polyhaven.com/collections/verdant_trail)。Poly Haven 的[制作记录](https://blog.polyhaven.com/verdant-trail/)介绍了实地采集和扫描。苔岩出自 [Pine Forest](https://polyhaven.com/collections/pine_forest)，单项公开页没有说明具体采集设备与重建方法。

## 尺度和摆位

右手坐标，Y 轴向上，单位为米。保留原始姿态、比例和每块网格的局部原点。原点与包围盒底面有高度差，岩体可先将原点放在地表，再按坡度和水线调整埋深。风化岩长边沿 Z，枯木横卧、长边沿 X。枯木放在平地时可先抬高约 0.20 米，让不规则底面部分埋入地表。

苔岩原文件把六块石头平铺展示。已移除展示位移，每块独立成一个场景，共享一套 PBR 图集。默认 `gltf.scene` 为最高的 04 号，其他形体按下表取 `gltf.scenes[i]`。重复摆放时复制对应场景实例。

| 形体 | 场景下标 | 三角形 | 最小 XYZ | 最大 XYZ |
| --- | ---: | ---: | --- | --- |
| 风化岩 | 0 | 66,122 | −0.74816, −0.07364, −0.94844 | 0.52398, 0.93019, 0.88189 |
| 枯木 | 0 | 83,128 | −1.92442, −0.32835, −0.50082 | 2.12695, 0.72672, 0.55531 |
| MossRock04 | 0 | 10,589 | −0.95028, −0.66097, −0.88742 | 1.17735, 1.10735, 1.07732 |
| MossRock01 | 1 | 11,000 | −1.11402, −0.65657, −1.70104 | 1.12361, 0.81613, 1.66776 |
| MossRock02 | 2 | 10,996 | −1.27305, −0.46562, −1.64441 | 1.38233, 0.79637, 1.61931 |
| MossRock03 | 3 | 5,000 | −1.01800, −0.41087, −1.02362 | 1.09058, 0.68882, 1.05597 |
| MossRock05 | 4 | 16,548 | −0.86067, −0.57255, −1.35094 | 0.95666, 0.63290, 1.64772 |
| MossRock06 | 5 | 8,994 | −1.20078, −0.52806, −1.48015 | 0.92521, 0.73380, 1.27716 |

## 封装与校验

- 沿用原始 glTF 的顶点、索引、法线、UV 和双面设置。直接嵌入官方 JPEG，保留其编码。基色使用 sRGB，法线和材质参数按线性数据读取，金属度系数为零。
- 风化岩与枯木各使用 2048² 基色、1024² OpenGL 法线和 1024² ARM。原 glTF 引用了 ARM 作为粗糙度与金属度贴图。这里额外启用同一图的红色通道作环境遮蔽，强度 0.70。
- 六块苔岩共用 4096² 基色、4096² OpenGL 法线和 2048² 粗糙度图。像素由六块表面共用。官方 glTF 未提供独立环境遮蔽贴图。
- 原始的三份 glTF、三份几何及九幅贴图均与官方清单 MD5 一致。封装后用项目 Three.js 的 GLTFLoader 重新读取，验证八个网格的索引边界、属性有限性、贴图解码与色彩空间，以实际顶点重算上表包围盒。

| 本地文件 | 封装后 SHA-256 |
| --- | --- |
| `boulder_01.glb` | `6eea7c66c4b433cdb9fd4542d4a1f77c09664fe517c768e288ffe675ef917769` |
| `rock_moss_set_01.glb` | `55cb63cfb0d99770133956e36f08fac9468bef9f19adc76d5d6fabdc4de3913f` |
| `dead_tree_trunk_02.glb` | `3ed2c81d6b1700d81643b7303293834de3a34c4b5c7c9266d64633e3703ddba6` |
