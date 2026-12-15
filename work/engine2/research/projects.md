# 其他 AI 游戏的底层画面实现

2026-12-15 · 技术研究组 · 代码与开发记录交叉核对

**优先做三件事。把场景数据与绘制流程分开，让照明跨材质一致，最后用真实移动路线量出清晰度的代价。** 这三件事可以在现有 Three.js 和 WebGL 2 上验证。WebGPU 项目另有可借鉴的分视图剔除、分阶段计时方法。

八个公开项目来自五个作者或组织。三个有明确游戏循环，四个偏交互场景，一个以离线出片为主。下文的 AI 参与程度来自作者自述，具体算法来自固定版本的源码。没有运行第三方程序，也未引入其代码或美术资产。仅《山海行》的反射审计在本地实测。

## 在洄水滩验证一个外部经验

[Bill Chan 的开发记录](https://github.com/billpwchan/sakura-fantasy/blob/2e9fac8a17432d56ce148b93752d969681446513/docs/STORY.md#L38-L94)提到两个容易误判的问题。细节拼在一起显得廉价，团队统一了光照、材质和地物层次。树木看着模糊时，排查发现动态分辨率长时间停留在 0.5–0.7 倍。之后他们减轻了倒影绘制的负担，给主画面留出更多像素。后者是否适用于洄水滩，可以先核算几何量。

我在 Node 中重建 [V10 林地](../../v10/Shanhai-X-src/woods.js)，读取[首轮五个实拍机位](../../engine1/frames/stats.json)的矩阵，复现[镜面相机](../../v10/Shanhai-X-src/view.js)。分别计算主视图、沿用主视图可见标记的镜面视图，以及独立剔除后的镜面视图。单位是进入候选集合的三角面，包含林地模块的碎岩、树干、枝叶和蕨类，未计其余地形、角色和水面。

| 机位 | 主视图 | 现有镜面 | 镜面中的松针与霜叶 | 镜面独立剔除 |
| --- | ---: | ---: | ---: | ---: |
| 谷口 | 134,914 | 134,914 | 23,270 | 134,914 |
| 岩壁 | 95,812 | 95,812 | 17,054 | 94,084 |
| 湿岸 | 143,166 | 143,166 | 22,072 | 155,890 |
| 第三人称 | 94,084 | 94,084 | 17,054 | 94,084 |
| 人物 | 78,336 | 78,336 | 11,874 | 78,336 |

**判断。** 五个机位中，林地模块在镜面视图里的候选面数均与主视图相同。即便取消镜面中全部松针和霜叶，也只覆盖该模块镜面候选面数的约 15%–18%。透明裁切可能很贵，但几何计数无法说明片元耗时。湿岸独立剔除还会多收两组，新增组没有顶点落在镜面视锥内。包围体通过、三角形穿过视锥和水面最终看到像素是三种不同的判定，不能据此认定已有漏画。

**建议实验。** 固定内部尺寸，轮流开完整镜面、简化岩壁和树冠的镜面、关闭镜面。沿贴水路线横移，对照水线、树冠轮廓与离屏倒影，单独记录镜面 GPU 耗时。只有画面可接受且实测省时，才将节省的预算分给主画面。降低镜面纹理边长主要影响像素工作量，提交的几何仍需单独控制。

## 三个能玩的游戏

### Starship Explorer · 让每个关卡交付同一套接口

[Samuel Bates 的开发复盘](https://desertcache.github.io/portfolio/work/starship-agent-fleet.html)与[仓库](https://github.com/desertcache/starship/blob/c9ca70779dbcf30400d02c2864f6176e543c6077/README.md#L1-L16)确认由人定方向、Claude Code 多组协作。作者记录了同机软件渲染和硬件渲染观感不同的教训。

- [世界接口](https://github.com/desertcache/starship/blob/c9ca70779dbcf30400d02c2864f6176e543c6077/src/core/worldTypes.ts#L29-L45)让每个场景提供自身环境、命名相机、出生点、地表高度、更新和释放函数。[后期装配](https://github.com/desertcache/starship/blob/c9ca70779dbcf30400d02c2864f6176e543c6077/src/fx/bloom.ts#L154-L196)按顺序组织画面、可选遮蔽和辉光、显示变换、可选 SMAA、颗粒与暗角。这样可以在相同内容上逐项排除问题。SMAA 依赖显示空间的边缘，不能直接用这个顺序替代本项目的线性空间时域累积。
- [验证器](https://github.com/desertcache/starship/blob/c9ca70779dbcf30400d02c2864f6176e543c6077/scripts/verify.mjs#L187-L238)先扫每个机位 1 秒，再选平均帧率最低的位置采 5 秒。[报告](https://github.com/desertcache/starship/blob/c9ca70779dbcf30400d02c2864f6176e543c6077/src/core/perf.ts#L87-L111)记录帧间隔 P95 和几何统计。这不等于每个渲染阶段的 GPU 时间，短探测也可能漏掉移动时的加载峰值。

### Neon Zenith · 控制帧预算，核查真正渲染的像素数

[作者提交的制作说明](https://github.com/lappemic/awesome-ai-built-games/issues/57)和[仓库](https://github.com/billpwchan/neon-zenith/blob/f3f5b7669ba21dec549d2f252f96e494e0e56b23/README.md#L182-L185)说明 Claude Code 参与 JS、TSL 和 Blender 流程。项目有计时赛，Three.js WebGPU 路径可切换 WebGL。

- [街灯贴图](https://github.com/billpwchan/neon-zenith/blob/f3f5b7669ba21dec549d2f252f96e494e0e56b23/src/city/lightmap.js#L28-L85)把路灯、店铺和招牌的地面贡献绘到 2048² 图上，另生 256² 模糊图供雾和云底共用。[装配处](https://github.com/billpwchan/neon-zenith/blob/f3f5b7669ba21dec549d2f252f96e494e0e56b23/src/main.js#L111-L142)把数据分给道路、立面、雨和交通。可迁移的是共用世界坐标的照明输入。二维图不适合表达山门多层檐下的遮挡。
- [调节器](https://github.com/billpwchan/neon-zenith/blob/f3f5b7669ba21dec549d2f252f96e494e0e56b23/src/core/governor.js#L28-L59)收集最多 90 个帧间隔，累积 45 帧后判断 P90。超过 19.5 毫秒会把比例乘 0.88，稳定后才试升，升档失败延长等待。[执行点](https://github.com/billpwchan/neon-zenith/blob/f3f5b7669ba21dec549d2f252f96e494e0e56b23/src/core/post.js#L89-L98)改变场景通道的渲染比例。阈值是这个项目的选择。
- **复核发现。** [性能表](https://github.com/billpwchan/neon-zenith/blob/f3f5b7669ba21dec549d2f252f96e494e0e56b23/README.md#L104-L115)写 1920×1080、DPR 2、内部 3840×2160。[测试器](https://github.com/billpwchan/neon-zenith/blob/f3f5b7669ba21dec549d2f252f96e494e0e56b23/scripts/shot.mjs#L24)确实默认模拟 DPR 2，但[当前入口](https://github.com/billpwchan/neon-zenith/blob/f3f5b7669ba21dec549d2f252f96e494e0e56b23/src/main.js#L89-L97)将渲染 DPR 限到 1.5。按该入口，同尺寸窗口且场景比例为 1 时上限是 2880×1620。可能存在版本差异，不能拿宣传数字对标。每次采样都应记下实际渲染目标尺寸。

### CodeCraft · 控制一次进入显存的工作量

[作者仓库简介](https://github.com/zihaomu/CodeCraft)标注使用 Codex，没找到可独立验证参与比例的完整开发记录。[架构说明](https://github.com/zihaomu/CodeCraft/blob/8289d0c669456d52a853c542900019fa28bf0afa/README.md#L31-L41)把种子、版本和玩家改动作为源数据。体素网格、光照缓存可以重建。

[网格队列](https://github.com/zihaomu/CodeCraft/blob/8289d0c669456d52a853c542900019fa28bf0afa/apps/game/src/mesh-install-queue.ts#L8-L48)按区块保留最新结果，丢弃过期工作。每次默认最多安装两个网格，首个网格允许超出 4 MiB 预算，以免队首永久阻塞。[测试](https://github.com/zihaomu/CodeCraft/blob/8289d0c669456d52a853c542900019fa28bf0afa/tests/unit/mesh-install-queue.test.ts#L24-L70)明确覆盖这一例外。这个预算只统计顶点和索引，不包含纹理与真正的 GPU 驻留成本。山海行后续可按场景版本丢弃过时探针，较大的烘焙结果分批上传。

## 四个实时场景与一个离线反例

### Sakura Fantasy、Utsuroi、Halcyon · 同一作者的三个场景

这三项与 Neon Zenith 都出自 Bill Chan，算一组相互印证的实践。各仓库的制作说明分别记录了 Claude Code 参与[河谷](https://github.com/billpwchan/sakura-fantasy/blob/2e9fac8a17432d56ce148b93752d969681446513/README.md#L198-L202)、[庭院](https://github.com/billpwchan/utsuroi/blob/4d8754dbb023508fa0b7c20de758ce928477d19c/README.md#L183-L186)、[海岛](https://github.com/billpwchan/halcyon/blob/d06d15dec5c768d45397845dc627915f17f7150b/README.md#L198-L202)的程序、着色器和离线生产。作者同时使用扫描资产、真实摄影和预计算。看待宣传图时应把这些因素与运行时引擎分开。

| 项目 | 源码里可见的做法 | 对山海行的启示与限制 |
| --- | --- | --- |
| Sakura Fantasy | [不透明颜色与深度](https://github.com/billpwchan/sakura-fantasy/blob/2e9fac8a17432d56ce148b93752d969681446513/src/core/pipeline.js#L186-L222)先复制到另一张目标，再画水和特效，水面读取原始深度。[树冠](https://github.com/billpwchan/sakura-fantasy/blob/2e9fac8a17432d56ce148b93752d969681446513/src/world/trees.js#L1185-L1213)按组实例化，倒影可用简化模型。[叶片深度材质](https://github.com/billpwchan/sakura-fantasy/blob/2e9fac8a17432d56ce148b93752d969681446513/src/world/trees.js#L925-L940)复用风、季节与轮廓规则。 | 倒影、阴影和最终画面需要不同可见列表，但同一片叶子的形变与裁切必须对齐。原作以河岸距离决定细节，适合船行路线。自由行走须按实际相机和投影尺寸选择。 |
| Utsuroi | [曝光](https://github.com/billpwchan/utsuroi/blob/4d8754dbb023508fa0b7c20de758ce928477d19c/src/core/post.js#L84-L117)用 16×12 个点的中心加权对数亮度，在 [1×1 浮点目标](https://github.com/billpwchan/utsuroi/blob/4d8754dbb023508fa0b7c20de758ce928477d19c/src/core/post.js#L38-L43)保存历史。明暗适应速度不同。[烘焙校验](https://github.com/billpwchan/utsuroi/blob/4d8754dbb023508fa0b7c20de758ce928477d19c/src/core/lightmap.js#L190-L222)按几何采样和名字检查签名，不匹配就拒绝旧数据。 | 从檐下走向明亮庭院，检查门洞是否压黑屋内、切镜是否继承上一场曝光。签名只抽查位置，若缓存依赖材质、日照或遮罩，也要纳入版本。 |
| Halcyon | [地形](https://github.com/billpwchan/halcyon/blob/d06d15dec5c768d45397845dc627915f17f7150b/src/world/terrain.js#L107-L145)先求纹理梯度，再按权重决定是否采样。[坡岸](https://github.com/billpwchan/halcyon/blob/d06d15dec5c768d45397845dc627915f17f7150b/src/world/terrain.js#L218-L231)去掉低贡献投影方向并重新归一化。[半分辨率遮蔽](https://github.com/billpwchan/halcyon/blob/d06d15dec5c768d45397845dc627915f17f7150b/src/core/ao.js#L158-L163)用[日光与环境光估计](https://github.com/billpwchan/halcyon/blob/d06d15dec5c768d45397845dc627915f17f7150b/src/core/ao.js#L102-L115)控制暗化程度。 | 多层地表先测采样数和耗时。与首轮保留间接漫反射占比的方法择一使用，防止遮蔽叠加。原作对日光占比也只是估算。 |

另一个值得复验的细节是[河谷的首次绘制](https://github.com/billpwchan/sakura-fantasy/blob/2e9fac8a17432d56ce148b93752d969681446513/src/main.js#L38-L106)。它按材质组合预编译，逐张上传纹理，最后分八批实际绘制。为避免把首次卡顿藏进加载画面，应分别报告打开页面到可操作、第一次转身、稳定移动的耗时。

### Atlantis · 原生 WebGPU 如何分配每一帧

[作者记录](https://github.com/Noniv/atlantis/blob/db852e84a0f47e7c211d5cd906d8e7288e245aad/README.md#L77-L86)说明 Claude Code 编写程序、概念图由 ChatGPT 生成，项目提供自由飞行。它直接使用 WebGPU，缺少对应适配器时[会停在能力检查](https://github.com/Noniv/atlantis/blob/db852e84a0f47e7c211d5cd906d8e7288e245aad/source/src/quality.js#L11-L20)。

- [质量分档](https://github.com/Noniv/atlantis/blob/db852e84a0f47e7c211d5cd906d8e7288e245aad/source/src/quality.js#L32-L50)分别决定级联阴影、远处细节、反射和光束成本。[每帧计算](https://github.com/Noniv/atlantis/blob/db852e84a0f47e7c211d5cd906d8e7288e245aad/source/src/main.js#L438-L455)为主视图、镜面、阴影视图各自筛选实例。[细节级别切换](https://github.com/Noniv/atlantis/blob/db852e84a0f47e7c211d5cd906d8e7288e245aad/source/src/sh_scene.js#L27-L44)把每个实例的阈值稳定地错开约 ±13%，减少整排树同时跳变。
- [异步计时](https://github.com/Noniv/atlantis/blob/db852e84a0f47e7c211d5cd906d8e7288e245aad/source/src/main.js#L286-L312)给 11 个阶段安排时间戳。[基准路线](https://github.com/Noniv/atlantis/blob/db852e84a0f47e7c211d5cd906d8e7288e245aad/source/src/dev.js#L1-L23)分别报告帧间隔、长任务和 GPU 时间，时间戳不可用时明确标记。WebGL 2 可以沿用报告结构，不能直接使用 WebGPU 的着色器或命令队列。

### Athenaion · 4K 影片与可操作画面分开评估

[作者记录](https://github.com/Leonxlnx/athenaion/blob/9b8bd23b39c458a50fb1201037360047781c45b5/README.md#L26-L51)列出 Claude Code 先搭建渲染工具，再由各组制作地形、建筑和植被。4K 静帧与 54 秒影片合计约 13 小时 GPU 渲染，影片以每帧 4 或 8 个样本输出。[质量配置](https://github.com/Leonxlnx/athenaion/blob/9b8bd23b39c458a50fb1201037360047781c45b5/src/core/quality.js#L1-L24)另列预览、高清和超高三档，预览植被与城市密度系数仅 0.45。[导出工具](https://github.com/Leonxlnx/athenaion/blob/9b8bd23b39c458a50fb1201037360047781c45b5/tools/render-video.mjs#L108-L129)按帧写文件并能跳过已有帧。影片的播放帧率不说明实时性能。山海行应分别标识单帧、暂停累积和实时运动。

## 把研究转成失败条件

| 入口 | 只改变一项 | 何时判为失败 |
| --- | --- | --- |
| [新场景](../gate/index.mjs)与洄水滩 | 两个场景往返，再换同一固定机位 | 前一场的雾、日光、曝光或反射残留，往返后纹理数持续增长 |
| [成像](../core/film.mjs)与[反射探针](../core/probes.mjs) | 檐下与日照间往返，锁定光源和相机路线 | 亮门洞一入画，檐下立即全黑，或探针交界出现明显亮线 |
| [表面运动](../motion/velocity.mjs) | 相机不动，仅人物横移，再加相机平移 | 人物移动时向量仍为零，新显露表面继续粘着旧轮廓 |
| [性能记录](../perf/index.mjs) | 同一路线分别固定尺寸与自动分辨率 | 缺少尺寸、采样数或后端信息，或者把 CPU 提交时间写成 GPU 时间 |

上表是建议测试，未将外部案例的效果视作本项目已达标结果。

## 许可和复用边界

- [Neon Zenith](https://github.com/billpwchan/neon-zenith/blob/f3f5b7669ba21dec549d2f252f96e494e0e56b23/CREDITS.md)、[Sakura Fantasy](https://github.com/billpwchan/sakura-fantasy/blob/2e9fac8a17432d56ce148b93752d969681446513/CREDITS.md)、[Utsuroi](https://github.com/billpwchan/utsuroi/blob/4d8754dbb023508fa0b7c20de758ce928477d19c/CREDITS.md)、[Halcyon](https://github.com/billpwchan/halcyon/blob/d06d15dec5c768d45397845dc627915f17f7150b/CREDITS.md)代码均标 MIT，模型、音频和图像按各自清单核对。河谷的[植物来源](https://github.com/billpwchan/sakura-fantasy/blob/2e9fac8a17432d56ce148b93752d969681446513/CREDITS.md#L7-L25)列出 ffish.asia / floraZia 的 CC0 扫描，适合作后续候选。庭院的[灯笼](https://github.com/billpwchan/utsuroi/blob/4d8754dbb023508fa0b7c20de758ce928477d19c/CREDITS.md#L21)标有 CC BY-NC-SA 4.0，不纳入公共资产。
- [Atlantis](https://github.com/Noniv/atlantis/blob/db852e84a0f47e7c211d5cd906d8e7288e245aad/LICENSE)与[Athenaion](https://github.com/Leonxlnx/athenaion/blob/9b8bd23b39c458a50fb1201037360047781c45b5/LICENSE)均附 MIT 文本。[Starship 快照](https://github.com/desertcache/starship/tree/c9ca70779dbcf30400d02c2864f6176e543c6077)未找到仓库授权文件。[CodeCraft 自述](https://github.com/zihaomu/CodeCraft/blob/8289d0c669456d52a853c542900019fa28bf0afa/README.md#L109-L111)写 MIT，而[许可正文](https://github.com/zihaomu/CodeCraft/blob/8289d0c669456d52a853c542900019fa28bf0afa/LICENSE#L1-L5)是 Apache 2.0。这两项仅记录方法。

<details>
<summary>复现洄水滩镜面候选几何量</summary>

从项目根目录运行，使用项目已有的 Three.js 0.180.0、Node 与 @napi-rs/canvas。只读取本地文件，不启动浏览器。输出列依次为机位、主视图候选面数、现有镜面候选面数、其中松针与霜叶面数、独立镜面候选面数、新增组里进入镜面视锥的顶点数量。

```sh
cd work && node --input-type=module <<'JS'
import * as T from 'three'
import {makeWoods} from './v10/Shanhai-X-src/woods.js'
import {readFileSync} from 'node:fs'
const {frames}=JSON.parse(readFileSync('engine1/frames/stats.json'))
import {createCanvas} from '@napi-rs/canvas'
globalThis.document={createElement:()=>createCanvas(8,8)}
const scene=new T.Scene(),update=makeWoods(scene)
scene.updateMatrixWorld(true)
const sum=arr=>arr.reduce((s,o)=>s+(o.geometry.index??o.geometry.attributes.position).count/3,0)
function list(cam){
 update(1.23,cam)
 const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
 return scene.children.filter(o=>o.visible&&(!o.frustumCulled||frustum.intersectsObject(o)))
}
for(const {shot,capture} of frames.filter(f=>f.shot.version==='B')){
 const cam=new T.PerspectiveCamera()
 cam.projectionMatrix.fromArray(capture.projection)
 new T.Matrix4().fromArray(capture.world).decompose(cam.position,cam.quaternion,cam.scale)
 cam.updateMatrixWorld()
 const mirror=cam.clone(false),target=cam.getWorldDirection(new T.Vector3()).add(cam.position)
 mirror.position.y*=-1;target.y*=-1;mirror.lookAt(target);mirror.updateMatrixWorld()
 const main=list(cam)
 const flag=new Set(scene.children.filter(o=>o.visible))
 const separate=list(mirror),both=separate.filter(o=>flag.has(o))
 const f=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse))
 const old=scene.children.filter(o=>flag.has(o)&&(!o.frustumCulled||f.intersectsObject(o)))
 const p=new T.Vector3()
 let inView=0
 for(const o of separate.filter(o=>!flag.has(o))){
  const a=o.geometry.attributes.position
  for(let i=0;i<a.count;i++){
   p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
   if(f.containsPoint(p))inView++
  }
 }
 console.log(shot.view,sum(main),sum(old),sum(old.filter(o=>/松针|霜叶/.test(o.name))),sum(separate),inView)
}
JS
```

</details>
