# 山涧林木

入口 `forest(io,{height,bank})` 返回一个独立的 Three.js 组。坐标以米为单位，Y 轴向上，主溪流沿负 Z 方向延伸。模块只读取地形高度和河岸距离。树木与林下植物均以固定种子生成，不需要联网。

## 资产及授权

以下模型和贴图来自 [Poly Haven](https://polyhaven.com/license)，均按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。每个原始文件均按站点资源清单的 MD5 校验。资源文件共 14,269,657 字节。文件名中的 `-d` 为 sRGB 漫反射颜色，`-n` 为 OpenGL 切线空间法线，`-a` 为覆盖遮罩。

| 本地素材 | 原始素材 | 原作者 | 用途与处理 |
| --- | --- | --- | --- |
| mature | [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Rob Tuytel | 成熟树干和板根。2K 颜色，1K 法线 |
| cedar | [Chinese Cedar Bark](https://polyhaven.com/a/chinese_cedar_bark) | Charlotte Baglioni | 细树干、侧枝。1K 颜色与法线 |
| leaf | [Island Tree 02](https://polyhaven.com/a/island_tree_02) | Rob Tuytel、Rico Cilliers | 取叶片图集的 2K 颜色、遮罩和 1K 法线，按叶柄和叶尖坐标分别映射到八种叶片 |
| fern | [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel、Rico Cilliers | 四种蕨丛与 2K 颜色、法线、遮罩 |
| moss | [Moss 01](https://polyhaven.com/a/moss_01) | Rob Tuytel | 十二种苔藓与 1K 颜色、法线、遮罩 |
| sedge | [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) | Rico Cilliers | 五种细草与 1K 颜色、法线、遮罩 |
| nettle | [Nettle Plant](https://polyhaven.com/a/nettle_plant) | Rob Tuytel、Rico Cilliers | 六种荨麻与 1K 颜色、法线、遮罩 |
| sorrel | [Shrub Sorrel 01](https://polyhaven.com/a/shrub_sorrel_01) | Rico Cilliers | 十一种酢浆草与 1K 颜色、法线、遮罩 |

五份 GLB 提取自原始 glTF 的几何体，保留索引、位置、法线和 UV，去掉展示阵列平移及材质引用，运行时单独绑定对应贴图。没有导入源树模型。树身轮廓、根系走向、分枝层级、叶簇排列、地表分布和透光着色由本目录代码生成。参考湘西湿润溪谷安排景深与色调，物种组合属于美术设定。

## 布景与复拍

- `index.mjs` 按岸线和坡向放置蕨类、酢浆草、苔藓、荨麻和细草。叶片遮罩参与太阳投影，背光透射使用现有场景的带阴影方向光。
- `trees.mjs` 根据树龄和距离改变树干截面。沿弯曲轴线保持相邻截面方向连续，根部采样周围地表。树冠沿侧枝分叉，使用弯曲的独立叶片。人物上方依主光方向保留窄缝。
- `rushes.mjs` 在浅滩和近岸布置更宽的草叶，使用独立弯曲面片和叶片图集。水边低矮植被避开站姿人物脚位。
- 固定机位分别查看溪谷的两岸层次、临水的倒影和树下的贴地细节。更换灯光方向或场地后，需要重新检查树冠阴影和根部与岩石相交处。
