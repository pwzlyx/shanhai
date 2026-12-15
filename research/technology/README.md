# 技术研究 01 · 狰的步子能移到实机骨架上吗

2026-12-15　技术研究岗 `research_tech`　｜　输入为卷三动作示意和 V10 骨架，实验在空场进行。未修改试玩，未下载模型权重。外部样例另存[研究素材库](../library/README.md)，未用于本次骨长实验。

**先给狰的后腿试做一圈 0.60 秒的快跑。** 直接把动作稿里的髋和飞节都钉到 V10 上，两段后腿骨有时够不到。最远差 24.72 毫米。若把飞节强行拉回可达边界，膝会在局部完全伸直。下一件样品应比较两种回收路径，保留脚印、方向和步序，让动画岗有余量修正摆腿弧线。暂时不换整套骨架。

## 一、实测 · 两套尺寸让同一动作产生不同后果

[狰的动作稿](../../design/vol3/Zheng-Motion.md)指定了快跑领步侧、足印和先后次序。[示意程序](../../design/vol3/book/poses.js)画骨点。[实机模型](../../work/v10/Shanhai-X-src/beast.js)为四肢定义另一组骨长，[实机求解器](../../work/v10/Shanhai-X-src/quadruped.js)还会调肩髋、腕部偏移及弯曲下限。以下实验隔离两段骨长，刻意绕过实机的补偿逻辑，检验最简单的移植方案。

| 单侧两段长骨 | 动作稿上段、下段 | V10 上段、下段 | 两骨伸直时 V10 能多够到多少 |
| --- | ---: | ---: | ---: |
| 肩到腕 | 950、930 毫米 | 1,006、910 毫米 | +36 毫米 |
| 髋到飞节 | 1,020、1,015 毫米 | 986、873 毫米 | −176 毫米 |

设两段骨长为 a、b，记录同一姿势中肩到腕或髋到飞节的直线距离 d。两段刚性骨能连接两端的必要条件为 `|a−b| ≤ d ≤ a+b`。两端都在同一局部坐标系内，整体的前进距离不影响 d。用原样复制端点做对照，计算距离落在区间外的最短差值，并用重新投影的三维坐标校验。

- 七段各取 1,001 个相位，含首尾，乘四肢共有 **28,028 个肢体样本**。走、挥掌、撕咬、拍地、独角上挑和五尾蛇探均未超距。这里只检验四肢，未检验角尖或五尾。
- 快跑两条后腿的 2,002 个样本中有 **54 个超距**。最远出现在右后腿 49.3% 处，约为起跑后 296 毫秒。该圈从左后足初触算起。所有超距均发生在离地段，按示意掌底高度不高于 0.001 毫米归入触地段。
- 176 毫米是两套尺寸的最大伸展差。多数姿势的膝仍弯曲，实际样本因而最多只缺 24.72 毫米。若全身等比缩小，原本够得着的前腿与既定足印也会被改掉。

### 补验 · 够得到以后还会不会突然绷直

取右后腿，髋点固定，只改变髋至飞节的目标距离。A 将超距直接截在两骨伸直处。B 在距上限还差 40 毫米时平滑收短。令上限为 R，余量为 m，d 小于等于 R−m 时保持原样，超过后取 `R − m × exp(−(d−R+m)/m)`。40 毫米是一次试值。用余弦定理求膝弯曲角，伸直记 0°。峰值取相邻采样的角差绝对值除以时间间隔。

| 采样频率 | A 峰值角速度 | B 峰值角速度 | A 最大距离修正 | B 最大距离修正 |
| --- | ---: | ---: | ---: | ---: |
| 60 Hz | 1,493.1°/秒 | 1,401.5°/秒 | 23.13 毫米 | 31.38 毫米 |
| 120 Hz | 2,073.2°/秒 | 1,426.8°/秒 | 23.13 毫米 | 31.38 毫米 |
| 240 Hz | 3,055.9°/秒 | 1,513.6°/秒 | 24.72 毫米 | 32.65 毫米 |

**判断**　A 在三档都伸直到 0°，越密的采样越容易捕捉到突变。B 在 240 Hz 保留 10.61° 弯曲，峰值约减半，代价是多修正 7.93 毫米。两组触地段的距离修正均为零。60 Hz 下峰值差距小得多，所以不能用一张结果表替玩家判断流畅与否。

**本实验没有证明实机跑姿有错。** 两骨测试没有覆盖掌垫到飞节的第三段、侧向关节限位、身体碰撞、真实受力和皮肤形变。全脚运动仍待复核。实机已有最小弯曲保护，A 和 B 是两个独立的简化假设。下一轮应把现有求解器作为第三个对照。

从项目根目录执行下列命令。依赖沿用[开发实验说明](../../work/lab3/CHECKS.md)里的 Three.js 0.180.0。脚本只读本项目数据，不访问网络。

```sh
node research/technology/reach.mjs
```

[复现脚本](reach.mjs)逐项输出动作、前后肢、超距数、接地时超距数、最大误差及示例相位。若换了模型，先对照脚本首四行的实测骨长。

## 二、外部证据 · 哪些工作可以交给 AI

以公开的源码、模型目录、作者论文、厂商演讲和项目复测分别取证。厂商的演示能证明展示过某种结果，速度、画质和可移植性还要在项目环境验证。下列判断只针对列明的版本。

### 从想象图到能弯曲的模型

| 证据 | 能支持的结论 | 山海行怎样验 |
| --- | --- | --- |
| Google DeepMind 的 [Genie 3 技术说明与局限](https://deepmind.google/blog/genie-3-a-new-frontier-for-world-models/) | 官方演示能在 720p、24 帧/秒下维持数分钟的交互场景。文中没有交付可复用的狰网格、骨架和动作曲线。 | 只把世界模型演示列入场景预演参考。验收实机时另查断网启动、相同输入重放和逐骨编辑。 |
| [InstantMesh 论文](https://arxiv.org/abs/2404.07191)和[实现](https://github.com/TencentARC/InstantMesh) | 单图先生成多个视角，再用稀疏视角重建网格。被遮挡的背侧来自模型推断。 | 先用原画定正、侧、背和俯视的角根、五尾根、肘尖与腕宽。生成结果须从未用于拟合的斜后角复查，数清五个分开的根部再进下一步。 |
| [TRELLIS.2](https://github.com/microsoft/TRELLIS.2)与[权重说明](https://huggingface.co/microsoft/TRELLIS.2-4B) | 支持图生网格、给已有形体生成 PBR 表面、导出 GLB。原仓库测试环境为 Linux，要求 NVIDIA 显存至少 24 GB。 | 如果有合适算力，先试给现有灰模做表面，保持拓扑不动。当前 Mac 没有验证这套 CUDA 路径。离线游戏不加载生成模型。 |
| [Hunyuan3D 2.1](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1)和[发布条款第 1、5 条](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE) | 发布方把形体与 PBR 纹理分阶段，称单独需 10 GB、21 GB 显存。README 列出 macOS，列明的测试环境却是 PyTorch 2.5.1+cu124。条款对地域和输出使用有限制。 | 借鉴分阶段对照。没有本机复现和公开分发核对前，不往公开仓库放其权重或输出。 |
| [Blender 自动重建拓扑的限制](https://docs.blender.org/manual/en/dev/modeling/meshes/retopology.html)与[高模向低模烘焙](https://docs.blender.org/manual/en/latest/render/cycles/baking.html?highlight=bake) | 自动重建产生的边流未必适合运动。切线空间法线可把高模表面细节交给会变形的低模。 | 眉骨、肩峰、掌缘及尾根间隙进几何。肘内多留压缩环，肘外留拉伸面。灰模先摆站定、抬掌、跨步三个极姿，再烘毛沟与角质细纹。 |
| [Three.js 标准材质](https://threejs.org/docs/pages/MeshStandardMaterial.html)及[项目实测](../../work/lab3/README.md) | 基色按 sRGB，法线、粗糙度与金属度按非颜色数据。标准材质读取粗糙度绿通道、金属度蓝通道。V9 与 V10 主体初始网格对照仍相同。 | 固定曝光和主光，只旋转反射环境，检查油亮处是否跟光变化。若暗纹凝在基色上，先去掉烘入的高光。关掉贴图后仍看不清腕肘就退回几何。 |

此前的 [SALTLINE 源码复查记录](../../work/v10/Shanhai-X-src/Shanhai-Model-Standard.md)把手臂连续曲面、蒙皮权重与模型采样密度分开核对。这轮只沿用项目已有记录。没有独立复现其生成过程，也没有用作品署名推断自动化比例。

### 从骨架到连续动作

1. **自动绑定先交候选。** [UniRig 实现](https://github.com/VAST-AI-Research/UniRig)分别预测关节树和逐顶点权重。[模型卡](https://huggingface.co/VAST-AI/UniRig)对蒙皮的发布状态有前后冲突，但实际文件目录已有[骨架](https://huggingface.co/VAST-AI/UniRig/tree/main/skeleton)与[蒙皮](https://huggingface.co/VAST-AI/UniRig/tree/main/skin)的 Articulation-XL 文件。不能由此推断已拿到论文中所有训练版本。试用时检查独角是否随颅骨、五尾根能否分离、右掌抬起时左掌会不会被牵动。任何一项失败都保留原绑定。
2. **动作重定向先保留约束。** [Gleicher 的动作重定向研究](https://graphics.cs.wisc.edu/Papers/1998/Gle98/)把身体比例变化后的空间约束纳入求解。[两关节逆运动学推导](https://theorangeduck.com/page/simple-two-joint)说明几何解法。狰先保留接地时段、世界足印和领步侧，再调髋和飞节。上面的 40 毫米试值来自本项目假设。
3. **先建立可搜的运动样本。** [育碧在 GDC 的技术分享](https://www.gdcvault.com/play/1023280/Motion-Matching-and-The-Road)介绍按当前姿态、未来计划从长段动捕里找接续帧，必要时加人工标签。[Holden 等人《Learned Motion Matching》第 5 节](https://theorangeduck.com/media/uploads/other_stuff/Learned_Motion_Matching.pdf#page=7)的犬类实验使用四掌位置与速度、未来轨迹和步态。可借鉴检索特征，论文没有提供狰的制动和转身样本。
4. **生成候选动作要分骨架。** [NVIDIA Kimodo](https://research.nvidia.com/labs/sil/projects/kimodo/)可用姿势及手脚约束控制人体运动生成。[公开型号表](https://github.com/nv-tlabs/kimodo)列出 SOMA、G1、SMPL-X 等骨架。可给猎人的起跑和减速提案。没有证据证明这些权重能直接驱动狰的独角、五尾和四掌。

**一次接续该如何做**　试验“走到沙脊尽头，缩步，停下，抬右前掌”。以身体朝向为局部坐标，记录四掌位置、速度、支撑集合、胸髋朝向、根运动与下一步轨迹。先筛掉会突然丢失承重掌的候选，再比较脚掌和轨迹的误差，最后才混合相邻姿势并锁定世界足印。找不到右掌可离地且胸口已移向左侧的样本时，补一段换重动作。卷三七段示意尚未覆盖完整起停转弯，现阶段直接测量和补样本比训练检索网络更容易定位错误。

**复用范围**　夔的单蹄、蛊雕的足翼、长右的攀援都能共享接触记录、误差计算和逐帧回放。各自的关节树、支点种类和允许的腾空顺序须单独设计。不要给单蹄角色补三条虚拟腿来满足四足检索器。

## 三、可借鉴的素材与开源项目

清单保存原始入口与用途。代码、权重、训练数据、第三方依赖和输出分别判断。本次未将外部二进制文件放入游戏。引入时记录具体版本、作者、许可副本、修改和署名位置。

| 优先级 | 原始资源与许可 | 具体用途和边界 |
| --- | --- | --- |
| 先试 | Poly Haven [Rock Face 03](https://polyhaven.com/a/rock_face_03)、[Forest Slope](https://polyhaven.com/a/forest_slope) · [素材 CC0](https://polyhaven.com/license) | 岩壁材质与环境光基准。使用下载的原始资产，网站预览图和页面内容另有条款。两项分开对照，避免同时换灯和贴图。 |
| 先试 | Khronos [Fox 样本及分项署名](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/Fox/README.md) · 网格 CC0，动画与转换 CC BY 4.0 | 用 Survey、Walk、Run 测同骨架三段循环。保留 PixelMannen、tomkranis、AsoboStudio 和 scurest 的原始说明。仅作导入基准，不改成狰。 |
| 先试 | [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) · Apache-2.0　[Three.js](https://github.com/mrdoob/three.js/blob/dev/LICENSE) · MIT | 前者在制作期查文件结构，后者已有项目依赖。结构正确后还要看蒙皮与脚印。 |
| 先试 | Daniel Holden 的 [Motion-Matching 示例](https://github.com/orangeduck/Motion-Matching)与[代码许可](https://github.com/orangeduck/Motion-Matching/blob/main/LICENSE) · MIT | 用自有动作实现最近邻基线。保留示例算法与配套数据的来源区别，不整包搬入。 |
| 对照 | [Instant Meshes](https://github.com/wjakob/instant-meshes) · [三条款 BSD](https://github.com/wjakob/instant-meshes/blob/master/LICENSE.txt) | 用已有高模试做肩部布线初稿，复查肘内折叠。与单图生成项目 InstantMesh 是两个独立工具。 |
| 对照 | [InstantMesh 代码](https://github.com/TencentARC/InstantMesh/blob/main/LICENSE)与[模型卡](https://huggingface.co/TencentARC/InstantMesh)均标 Apache-2.0 | 多视角实验另查 Zero123++ 等外部组件。主仓库的许可不自动覆盖整个流程。 |
| 有条件 | [TRELLIS.2 主代码与模型](https://github.com/microsoft/TRELLIS.2#%EF%B8%8F-license) · MIT　[UniRig 代码](https://github.com/VAST-AI-Research/UniRig/blob/main/LICENSE)与[权重卡](https://huggingface.co/VAST-AI/UniRig) · MIT | 前者依赖的 nvdiffrast、nvdiffrec 另有条款。后者模型卡指定 CUDA 环境，训练素材须另核。均留在制作端研究。 |
| 有条件 | [腾讯 RoboticsX 的犬类动捕](https://github.com/Tencent-RoboticsX/lifelike-agility-and-play#motion-capture-data) · [主项目 MIT，第三方例外](https://github.com/Tencent-RoboticsX/lifelike-agility-and-play/blob/master/LICENSE.txt) | 原始数据来自一只拉布拉多，包含走跑跳。用来研究步序和摆动节奏，单独核实 BVH 文件的再分发范围后才考虑引入。 |
| 有条件 | [Kimodo 代码](https://github.com/nv-tlabs/kimodo/blob/main/LICENSE) · Apache-2.0　[SOMA-SEED-v1 权重](https://huggingface.co/nvidia/Kimodo-SOMA-SEED-v1) · [NVIDIA Open Model](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/) | 人体候选生成。[BONES-SEED 原始动捕](https://huggingface.co/datasets/bones-studio/seed/blob/main/LICENSE.md)单列资格与再分发限制。不要把训练库当作随游戏附带的素材包。 |
| 只读 | [育碧 LAFAN1](https://github.com/ubisoft/ubisoft-laforge-animation-dataset) · [CC BY-NC-ND 4.0](https://github.com/ubisoft/ubisoft-laforge-animation-dataset/blob/master/license.txt)　[巴斯大学 RGBD-Dog](https://github.com/CAMERA-Bath/RGBD-Dog) · 学术申请 | 前者参考动作补间评测方法，后者参考犬类采集方案。本轮不引入或公开改编数据。 |

## 四、交给开发组的一次验证

- **动画与骨架**　以现有控制器、硬截和柔化三组作同尺寸对照。先保持起始足印和领步侧一致，输出右后膝角度、掌垫离地高度及落地后的水平漂移。将飞节回收多出的 7.93 毫米连同原速回放交给动作岗。若膝改善却出现擦地或落脚漂移，退回重调摆腿曲线。
- **模型与材质**　保留[前肢灰模 A/B](../../outputs/Shanhai-Zheng-Lab.html)，分别用站定、抬掌、跨步检查肩肘折痕。通过后再单换粗糙度、法线或毛流。每次只换一项，保留同机位原帧。
- **导入与渲染**　若接收外部 GLB，先检查单位、朝向、绑定姿态、父子关系与每顶点权重，再按 [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) 从内嵌 ArrayBuffer 解析。项目锁定的 [SkeletonUtils](https://github.com/mrdoob/three.js/blob/r180/examples/jsm/utils/SkeletonUtils.js)可映射骨名和转移片段，足印修正另做。单文件版须在断网下检查外部贴图和解码器依赖。现有程序生成角色继续用原管线。
- **镜头与验收**　固定正常游戏镜距、平地和斜后视角。先按原速盲看能否读出换重，再细查 49.3% 附近，记录不同采样率下的异常、同机帧耗与失败片段。没有真人评审之前，不把角速度下降换算为画面质量评级。
