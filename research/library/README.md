# 研究素材库 · 第一期

本期只把可复核的原件放到仓库。示例代码读实现，模型做骨架导入对照，贴图做材质对照。它们都不随 V10 页面加载。运行 `python3 -B research/library/check.py` 校验八份原件的 SHA-256，并检查 Fox 的动画通道和时间范围。网络仅在主动点开来源链接时使用。

[打开仓库中的素材目录](https://github.com/pwzlyx/shanhai/tree/main/research/library) · [骨架样例与时间复核](check.py) · [原件校验清单](SHA256SUMS)

## 可以直接查阅的三组资源

| 本地原件及来源 | 要回答的问题 | 能做什么，不能证明什么 |
| --- | --- | --- |
| `Fox/Fox.glb` · [Khronos glTF 样例](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/6927e3f720516e33929f0361d564a2c075f4b3d2/Models/Fox) | 导入器是否读全 24 个关节和 Survey、Walk、Run 三段各 21 条通道？ | 先比时间边界、循环和朝向，再试别的骨架。文件有三段动作，并不保证段间变速和停步正确。 |
| `ozz-animation/samples/foot_ik/sample_foot_ik.cc` 与 `samples/blend/sample_blend.cc`（同目录树） · [上游源码](https://github.com/guillaumeblanc/ozz-animation/tree/744eb9d99f606eda849acb0b1204f7a3dc20bca1/samples) | 贴地时先改根节点还是脚踝？三段循环如何协调播放速度？ | 读 FootIKSampleApplication 的更新顺序及 blend 的同步部分。两份 MIT 源文件只作研读，编译需上游完整框架。双足校正不能直接套在五尾兽上。 |
| `rock_boulder_dry/` · [Poly Haven 原始纹理](https://polyhaven.com/a/rock_boulder_dry) | 同一断岸轮廓下，近景石纹有多少来自反射？ | 1K JPG 的 diff 用 sRGB，nor_gl 和 rough 作为线性数据。锁定曝光、相机和 UV 尺度，先开颜色，再开法线，最后开粗糙度。检查掠射角和远景闪烁。三张图不能改变外轮廓。 |

## 署名与版本

- Fox 为未修改的二进制样例，保留 `Fox/LICENSE.md` 和文件内版权信息。原模型 [PixelMannen](https://opengameart.org/content/fox-and-shiba)，动画 [tomkranis](https://sketchfab.com/3d-models/low-poly-fox-by-pixelmannen-animated-371dea88d7e04a76af5763f2a36866bc)，[Asobo Studio 与 scurest](https://github.com/KhronosGroup/glTF-Sample-Models/pull/150#issuecomment-406300118) 参与转换。按完整文件的 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 保留署名、授权和来源。若修改需标注更改。
- ozz-animation 为 Guillaume Blanc 的 MIT 项目。原文件与 `ozz-animation/LICENSE.md` 保持原样。只收两份示例，项目自身许可不自动扩展到其他媒体。
- Rock Boulder Dry 由 Dimitrios Savva 摄影，Rico Cilliers 处理。[素材许可 CC0](https://polyhaven.com/license)。只收原始 [颜色](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rock_boulder_dry/rock_boulder_dry_diff_1k.jpg)、[法线](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rock_boulder_dry/rock_boulder_dry_nor_gl_1k.jpg) 和 [粗糙度](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rock_boulder_dry/rock_boulder_dry_rough_1k.jpg)，保留原名，不含网站预览图。

## 只读索引

- [Motion Matching](https://github.com/orangeduck/Motion-Matching) 可读检索与接续实现。[LaFAN1](https://github.com/ubisoft/ubisoft-laforge-animation-dataset) 的数据使用 CC BY-NC-ND 4.0，不能从算法的 MIT 许可推论动作数据也能随意改编分发。这里仅记录链接。真要试，先在自有动作上标足端、趋势和事件。
- [UniRig](https://github.com/VAST-AI-Research/UniRig) 适合先拿普通单尾四足的关节层级做盲测，再让它面对五尾。多根尾是否合并、肩胛是否独立、关节弯折是否正确，逐项与原设计对齐。未引入运行时、权重或训练集。
- [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) 参考几何与材质的生成方式。先验收同一只兽的左右侧和背面，再测零点姿势与极限压缩。静态网格的展示效果无法给出动画结论。
