# 引擎研究 03 · 镜头动起来，哪些像素值得相信

技术研究组　｜　2026-12-15　｜　对照 E2 与四套公开实现

**先修曝光记忆，再判断抗闪。** 同一片瓦忽明忽暗，可能是测光在变，也可能是被枝叶短暂遮挡。先锁定曝光核查轮廓，再固定画面单测曝光。最后将两者合起来，避免靠模糊掩盖闪烁。

## 一　为什么同一条路线，高刷新率下反而更暗

[E2 成像](../../engine2/core/film.mjs#L5-L48)先在 32 × 32 格内测光，再缩到 4 × 4，最后用两张 1 × 1 纹理交替保存曝光。即便场景能用半浮点，两个曝光目标仍默认是 RGBA8，旧曝光只读 R。每帧向目标靠近的比例为 `k = 1 − exp(−速度 × 帧间隔)`。在 −1 至 +1 EV 的范围内，8 位相邻两码相差 2/255 EV。若误差小于 `1/(255 × k)`，四舍五入会反复写回原值。向上调整用速度 2.05，60 Hz 下可能提前停在离目标 0.117 EV 处，120 Hz 下扩大到 0.232 EV。

对照 Unity Post Processing **2.1.7**。它用 [128 档亮度直方图](https://github.com/Unity-Technologies/PostProcessing/blob/2.1.7/PostProcessing/Shaders/Builtins/ExposureHistogram.hlsl#L5-L92)扣掉暗、亮两端指定比例的样本，用 [1 × 1 RFloat 存历史](https://github.com/Unity-Technologies/PostProcessing/blob/2.1.7/PostProcessing/Runtime/Effects/AutoExposure.cs#L110-L155)，按[帧时长与变化方向](https://github.com/Unity-Technologies/PostProcessing/blob/2.1.7/PostProcessing/Shaders/Builtins/AutoExposure.compute#L22-L36)调整曝光乘数。它平滑乘数，E2 平滑 EV，二者速度参数不可互换。现阶段可单独提高历史精度，保留原有测光。

### 已复算 · 从 0 到 +0.4 EV，四秒后读数

| 固定更新频率 | 浮点基准 | 旧 R 单字节 | RG 双字节 | 双字节与浮点之差的绝对值 |
| --- | ---: | ---: | ---: | ---: |
| 30 Hz | 0.399890 | 0.341176 | 0.399771 | 0.000119 |
| 60 Hz | 0.399890 | 0.286275 | 0.399557 | 0.000333 |
| 75 Hz | 0.399890 | 0.254902 | 0.399435 | 0.000455 |
| 120 Hz | 0.399890 | 0.168627 | 0.399100 | 0.000790 |

从项目根目录运行 `python3 -B work/engine3/research/exposure.py`。[复算脚本](exposure.py)假定先稳定在 0 EV，再阶跃到 ±0.4 EV，每次回写均量化。双字节取 `round((EV × 0.5 + 0.5) × 65535)`，R 放高字节，G 放低字节。全部 65,536 个码往返通过，正负八组中双字节最大误差约 0.000790 EV。这里只算历史存储，固定了测光目标，未测 GPU 的精度、抖动和实际画面。

**实机复核建议。** 暂时对 1 × 1 通道输入固定目标，比较四种帧长下的逐帧读回。先查 255 到 256 进位时有没有跳变，再查首帧写入、下一帧读取、最后成像三处解码是否一致。恢复真实测光后，让窄亮门缝依次占画面 1%、5%、20%，比较目标 EV 和实际 EV。只有目标本身对小亮点过敏，才考虑分位数裁剪。

## 二　遮挡与抗闪需要相反的取舍

[E2 的时域重建](../../engine2/motion/index.mjs#L42-L112)已逐点检查四个历史深度，再做邻域限幅。薄物体紧贴墙面时仍可能混淆。在眼空间深度 10 的地方，半浮点路径的拒绝阈值为 0.062，8 位路径为 0.33。相差 0.02 的两层表面都能通过第一道检查。反过来，[播放时只要 dt 大于零](../../engine2/core/index.mjs#L150-L161)，即使镜头锁住，未登记区域的历史权重上限也从 0.875 降至 0.46。

| 实读实现 | 适用条件与风险 | 新验证 |
| --- | --- | --- |
| Godot **4.4-stable** 的 [get_factor_disocclusion](https://github.com/godotengine/godot/blob/4.4-stable/servers/rendering/renderer_rd/shaders/effects/taa_resolve.glsl#L316-L376)把当前速度与回投位置的旧速度换算到像素后求差。当前像素速度负责回投，近处邻点速度用于限制历史颜色。 | 近深度表面互换时，速度突变可提示遮挡改变。角色急停也会产生速度差，不能直接判定整个人物失效。 | 两块颜色相近的窄板前后相距 0.02，分别静止、交叉、同向急停。仅测试时输出物体编号作真值，统计刚显露像素的旧色残留和急停后误拒比例。 |
| Filament **v1.56.0** 的 [preventFlickering 分支](https://github.com/google/filament/blob/v1.56.0/filament/src/materials/antiAliasing/taa.mat#L354-L404)先限制历史颜色，再按相对亮度差的相似度平方缩小当前帧权重，在压缩亮度后混合。 | 对静止细线的交替亮斑有利。若给真正新显露的表面同等待遇，容易拖出旧轮廓。只对深度和运动均可信的局部试用。 | 锁机位和时间，保持播放帧长非零。拍 64 帧，覆盖 E2 八个采样周期。比较瓦缝、针叶的线性亮度时间标准差和边缘对比度，再让前景移开。闪烁减小但边缘被抹平或旧色残留升高均视为退步。 |

两套实现都是设计参照。E2 当前只保留本帧速度；在 1280 × 720 多留一张 RGBA16F 要约 7.03 MiB。先用离线序列检验速度差能否识别错配，再决定是否增加常驻纹理。

## 三　叶子透光时，阴影还要跟得上

[山门叶材质](../../engine2/gate/materials.mjs#L121-L137)采用双面标准材质和顶点颜色，粗糙度 0.74。背面可见仍缺少日光穿过薄叶的着色。Godot **4.4-stable** 的[背光分支](https://github.com/godotengine/godot/blob/4.4-stable/servers/rendering/renderer_rd/shaders/scene_forward_lights_inc.glsl#L163-L190)在普通漫反射较弱时补入带色背光，沿用光源衰减。Three.js **r180** 的[散射示例](https://github.com/mrdoob/three.js/blob/r180/examples/jsm/shaders/SubsurfaceScatteringShader.js#L67-L85)用厚度图和视线相对光源的夹角塑造方向性。后者基于 Phong，作为美术近似，不能据此推断真实叶厚。

建议只给薄叶分配透光权重，先用顶点属性区分叶缘和主脉。沿用[日照缓存](../../engine1/sun.mjs#L74-L112)处理过的日光，在 [r180 动态阴影采样后](https://github.com/mrdoob/three.js/blob/r180/src/renderers/shaders/ShaderChunk/lights_fragment_begin.glsl.js#L129-L149)计算透光。若两个模块各自替换同一着色器入口，后接入者可能失效。

**验证顺序。** 锁曝光，固定一片薄叶、一片厚叶和一块木板，从顺光转到逆光，再让遮挡板经过。分别关闭日光和透光，比较线性颜色差值。日光为零时透光贡献应消失，木板始终不变。最后再开风，逐帧叠看叶尖、投影、速度图。[静态代理只采集一次](../../engine1/sun.mjs#L128-L139)，[速度通道跳过实例网格](../../engine2/motion/velocity.mjs#L197-L220)，自定义顶点风摆需要额外提供前帧形变。此组场景测试为建议，尚未实测。
