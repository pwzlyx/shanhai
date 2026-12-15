# 技术研究 02 · 掌印没滑，狰的后腿怎么变长了

2026-12-15　技术研究岗 `research_tech`　｜　读过两套真实控制器，运行了山海行 V10 的四足求解器。没有加载场景、对手或特效。

**狰可以在四掌落地都很稳的时候，把腿拉长。** 我们给同一只狰输入两条直线路径，速度都在每秒 1.5 至 4.5 米之间变化。每 2 秒完成一次加减速，8 个起始时机中有 4 个出现支撑腿超距。换成每 4 秒一次，8 个时机都没有超距。等速跑在上限也没有超距。

这给动作设计师一个可以试拍的具体问题：同样要加速，狰的右后掌刚踩下去，和它即将离地的那一刻，下一步能迈得一样远吗？先让它空场走、变速、转向。观察已承重的这一条腿还能让身体向前走多远，再决定何时提掌。

## 1　先看项目自己的失败帧

[第一期](../../technology/README.md)把卷三的示意关节放到 V10 名义骨长上，发现摆腿时有些位置够不到。这次**直接运行 V10**，把身体轨迹送给 [makeBeast](../../../work/v10/Shanhai-X-src/beast.js)，调用 [makeQuadruped 里的 update 和 plant](../../../work/v10/Shanhai-X-src/quadruped.js)，逐帧读关节的世界坐标和骨段长度。两次使用的输入、骨点和控制逻辑不同，结果不能相加。

令骨段余量等于两段名义骨长之和减去两端直线距离。前肢量肩至腕，后肢量髋至飞节。余量为负时，任何屈伸都无法让两根固定长度的骨同时接上端点。

| 给狰的路径 | 60 Hz 最小余量 | 120 Hz 最小余量 | 240 Hz 最小余量 |
| --- | ---: | ---: | ---: |
| 直行，恒速 3 米/秒 | 195.59 毫米 | 196.10 毫米 | 189.20 毫米 |
| 直行，恒速 4.5 米/秒 | 69.85 毫米 | 70.34 毫米 | 59.22 毫米 |
| 直行，4 秒变速一轮 | 125.32 毫米 | 119.29 毫米 | 121.63 毫米 |
| 直行，2 秒变速一轮 | −57.22 毫米 | −53.07 毫米 | **−63.87 毫米** |
| 半径 2.5 米右弯，2 秒变速一轮 | 21.55 毫米 | 28.12 毫米 | 30.63 毫米 |
| 半径 2.5 米左弯，2 秒变速一轮 | 3.55 毫米 | −21.25 毫米 | −33.90 毫米 |

**把回放停在 4.9375 秒。** 240 Hz 变速直行的右后腿，名义上段、下段为 986 和 873 毫米，合计 1,859 毫米。此刻端点相距约 1,923 毫米。求解器还给膝留了弯曲空间，两段节点长度之和比标称增加 **75.31 毫米，约 4.05%**。这是 1,840 个支撑肢体采样中的一个，整段累计 7 个采样超距。这里的 7 个采样可能属于同一次落足，不能算作七次事件。

为什么脚滑检查发现不了？[plant](../../../work/v10/Shanhai-X-src/quadruped.js)会把已踩实的掌固定在世界坐标，限制它离中立位置的水平距离，求膝时保留一个最小弯曲量。随后 `segment` 用两端求出的实际距离设置节点纵向缩放。它可以同时满足“脚印留在地面”和“膝没有完全伸直”，代价会出现在骨段缩放上。上表各组的支撑掌关节水平漂移在 0.01 毫米显示精度下均为零。测的是关节原点，尚未检查接触皮肤滑移。

### 加速发生在哪一拍

直行使用 `v(t) = 3 − 1.5 cos(2πt/T + φ)` 米/秒，按解析积分得到位移。上表取 φ 为 0。再保持起步的腿序不变，每次把速度曲线起相移 45°，合计 8 种。所有轨迹跑 5 秒，只计 1 秒后开始的支撑段，避免跨过预热区的残缺接触。

| 变速周期 | 120 Hz 超距组数 | 240 Hz 超距组数 | 240 Hz 下 8 组的最小骨段余量范围 |
| --- | ---: | ---: | ---: |
| 2 秒 | 4 / 8 | 4 / 8 | −63.87 至 60.18 毫米 |
| 4 秒 | 0 / 8 | 0 / 8 | 18.00 至 139.14 毫米 |

周期加倍时，加速度峰值减半，足步与加速的相对时机也会变化。这里能推翻“只查匀速上限就够了”。还不能从有限样本推出 4 秒是通用安全阈值。也没有要求动作组把所有加速放慢一倍。

## 2　开发者怎样预估下一个脚印

### Rune Skovbo Johansen · 动画系统如何在转弯中换脚

作者的 [Locomotion System](https://github.com/runevision/LocomotionSystem/tree/a801436389a11f2514ae32930d4cb95b728dacaf)使用已有走跑片段，按实际移动重算脚印并调整腿。我们核对了提交 `a8014363` 的 C# 源文件与作者[硕士论文第 7 章](https://runevision.com/thesis/rune_skovbo_johansen_thesis.pdf)，没有运行 Unity 演示。仓库注明代码为 MPL-2.0，演示资产使用单独条款。

| 具体位置 | 源码处理 | 对狰的启发 |
| --- | --- | --- |
| [LegAnimator.cs 第 663–733 行](https://github.com/runevision/LocomotionSystem/blob/a801436389a11f2514ae32930d4cb95b728dacaf/Assets/Locomotion%20System%20Files/Locomotion%20System/LegAnimator.cs#L663-L733) | 先把参与混合的走跑周期换成频率，按权重合成，结合实际速度调整周期，转得快时还会缩短周期。 | 把步频、每步走多远、身体实际跑多快分开记。只调播放倍速很难解释脚什么时候承重。 |
| [LateUpdate 第 776–805 行](https://github.com/runevision/LocomotionSystem/blob/a801436389a11f2514ae32930d4cb95b728dacaf/Assets/Locomotion%20System%20Files/Locomotion%20System/LegAnimator.cs#L776-L805) | 每条腿追踪自身相位，保留上一个脚印，分开计算初触时间和下次站稳的参考时间。论文 §7.2.2 用站稳时刻布置足印。 | 脚刚触地时身体还会经过它。若落脚处正好在当前肩下，支撑末段可能没有后伸余量。 |
| [LateUpdate 第 831–945 行](https://github.com/runevision/LocomotionSystem/blob/a801436389a11f2514ae32930d4cb95b728dacaf/Assets/Locomotion%20System%20Files/Locomotion%20System/LegAnimator.cs#L831-L945) | 预测朝向，按转动情况选直线或圆弧预测位置，再限制已经抬起的脚追赶新目标的速度。 | 摆掌早期允许变更落点，临落地时逐渐收紧。若转弯来得太迟，把变化交给下一掌。 |
| [停步 第 951–980 行](https://github.com/runevision/LocomotionSystem/blob/a801436389a11f2514ae32930d4cb95b728dacaf/Assets/Locomotion%20System%20Files/Locomotion%20System/LegAnimator.cs#L951-L980)与[摆掌路径 第 1179–1217 行](https://github.com/runevision/LocomotionSystem/blob/a801436389a11f2514ae32930d4cb95b728dacaf/Assets/Locomotion%20System%20Files/Locomotion%20System/LegAnimator.cs#L1179-L1217) | 单腿可停止推进自身步态。摆动途中会参考身体相对位置偏离两印间的直线。论文 §7.3.4 和 §7.5.1 分别讨论外侧脚抄近路和逐腿停步。 | 急转时从上方看外掌是否横穿内腿。停步时允许已站稳的一掌先停，提起的脚走完这一小步。 |
| [FindHipOffset 与 AdjustLeg](https://github.com/runevision/LocomotionSystem/blob/a801436389a11f2514ae32930d4cb95b728dacaf/Assets/Locomotion%20System%20Files/Locomotion%20System/LegAnimator.cs#L1476-L1591) | 躯干高度和腿部求解分开。三节点链使用解析求解器，其他链另走迭代路径。 | 若腿够不到，先检查支撑余量、身体和步点。多算几轮逆运动学也不能凭空增加骨长。 |

**一处不能照搬的判断。** 第 862–864 行把角速度投影到朝上方向，得到有符号转速，再用“转速乘周期小于 5°”判定直行分支。若直接代入正负同幅转速，负方向始终满足这个条件。下面只隔离这一分支，验证为何要增加镜像用例。完整 Unity 工程还有平滑与地面处理，不据此断言其成品必然出现同样的偏差。

### MIT Biomimetic Robotics Lab · 四条腿各自预留多长时间

[MIT Cheetah-Software](https://github.com/mit-biomimetics/Cheetah-Software/tree/c71c5a138d3e418cc833e94e25357ceea8955daa) 提交 `c71c5a13`，[许可证为 MIT](https://github.com/mit-biomimetics/Cheetah-Software/blob/c71c5a138d3e418cc833e94e25357ceea8955daa/LICENSE)。已读 C++ 实现，未运行机器人或模拟器。

- [ConvexMPCLocomotion::run 第 246–292 行](https://github.com/mit-biomimetics/Cheetah-Software/blob/c71c5a138d3e418cc833e94e25357ceea8955daa/user/MIT_Controller/Controllers/convexMPC/ConvexMPCLocomotion.cpp#L246-L292)分别计算剩余摆动时间和该腿的支撑时长。用半段支撑时间估计转向对髋偏移的影响，用剩余摆动时间外推平移，再按实际与目标速度差修正并限制幅度。可借鉴的是两种时间各管什么。机器人增益和尺寸不直接给狰使用。
- [FootSwingTrajectory::computeSwingTrajectoryBezier 第 17–37 行](https://github.com/mit-biomimetics/Cheetah-Software/blob/c71c5a138d3e418cc833e94e25357ceea8955daa/common/src/Controllers/FootSwingTrajectory.cpp#L17-L37)用三次曲线连接端点，垂直方向拆成上升、下降两段，并把相位导数换成按秒计的速度与加速度。相同起止点和曲线，摆动时间减半会让速度翻倍、加速度变为四倍。缩短步时前要看膝和趾尖速度。

### 可核对的著作与课程

- Gábor Szauer，[《Hands-On C++ Game Animation Programming》第 13 章](https://www.packtpub.com/en-us/product/hands-on-c-game-animation-programming-9781800208087)及[配套工程](https://github.com/PacktPublishing/Hands-On-Game-Animation-Programming/tree/4c8e7f3cfcbb8edac3cf656b7eee183fbdd59124/Chapter13)。核对了出版社公开目录、章节导读与项目结构。该章把 CCD、FABRIK、关节约束和脚贴地分别处理。这里用作求解器学习路线，未把付费章节或样例工程当成实测证据。
- Russ Tedrake，MIT [《Underactuated Robotics》第 4 章](https://underactuated.mit.edu/simple_legs.html)和[第 17 章](https://underactuated.mit.edu/contact.html)。第 4 章讨论接触的离散选择，第 17 章以无轮辋轮、弹簧倒立摆说明连续运动和接触切换如何共同描述。借给动画系统的一点是，在每次触地和离地的两侧都保存状态。掌位置没动，既不能证明受力正确，也不能证明腿长正确。

## 3　转向实验 · 左右各转一次，再加一次速

独立数学试验从[卷三示意](../../../design/vol3/book/poses.js)读取站姿。身体以每秒 1.5 米沿半径 2.5 米的圆行进，一圈步态 1.20 秒，每掌支撑 78%。从初触预估到支撑中点，间隔 0.468 秒。取身体右方为 X 正向，前方为 Z 正向，向右转时角速度 ω 为正。局部偏移为 (x,z) 的随身参考点，其水平速度分量为 `(ωz, v−ωx)`。

| 右转时的参考点 | 身体带着它走过的瞬时速度 | 若实际以 1 米/秒² 加速，仍按匀速圆弧预测的误差 |
| --- | ---: | ---: |
| 左前，外侧 | 1.967 米/秒 | 143.56 毫米 |
| 右前，内侧 | 1.387 米/秒 | 101.24 毫米 |
| 左后，外侧 | 1.939 米/秒 | 141.53 毫米 |
| 右后，内侧 | 1.412 米/秒 | 103.10 毫米 |

表中速度是随躯干移动的**中立参考点**速度。落地后的掌印在世界中应保持原位。此表不能拿来要求承重掌一边踩地一边滑动。

- **匀速镜像。** 固定未来朝向，只换身体平移计算方式。直线外推的落点偏差为 98.35 毫米。照有符号分支计算，右弯走圆弧，误差为零，左弯走直线，仍差 98.35 毫米。用转角绝对值判断是否走圆弧、用原符号决定转向后，两侧都归零。真值就是同一个匀速圆弧模型，这一步是算式自检。
- **加速反例。** 加速后半径相同，0.468 秒内中心多走约 110 毫米。外掌误差更大，改正左右符号仍不能解决。V10 已在 `plant` 中按实际移动和带符号的曲率估计落点，所以不需要照抄外部控制器。
- **V10 变速弯道。** 240 Hz 下，右弯内、外两只前掌各自相邻落点的平均直线距离为 1.450、2.078 米。左弯为 1.393、2.159 米。两边方向关系正确。起始足序没有随方向镜像，不应将左右数值差直接归因于求解器偏向。

## 4　复跑与交接

在项目根目录运行[脚本](turn.mjs)。第一条只需要 Node.js 和项目内示意文件。第二条增加 V10 骨架与八组起相测试，沿用[项目 Three.js 依赖](../../../work/lab3/CHECKS.md)，不需要 Unity、机器人模拟器、网络或 GPU。

```sh
node research/02/technology/turn.mjs
node research/02/technology/turn.mjs --v10
```

`slipMm` 是同一支撑段内，掌关节世界水平位置距首个支撑采样的最大偏移。`marginMm` 是窗口最小余量。`over` 统计超距超过 0.001 毫米的逐肢逐时刻采样。`when` 给出最小余量的足和时间。`boneDiffMm` 记录该时刻两段节点长度之和相对标称的变化。脚本中的断言检查数学和输入完整性，退出成功不表示超距已修复。

**下一轮只改一件事。** 动画研发保留 V10 为 A。B 在下一次落足前同时预估支撑中点和末段的后腿余量，优先调整仍在空中的脚印，已落地的掌继续锁住。若无可达步点，再单独比较提前换重或缩短下一步。验收重放同一批相位、左右弯和匀速对照，核对超距、实际段长、脚印漂移、提掌速度和步序。保留原速侧视与斜后视，让动作设计师判断是否出现碎步或僵直。当前实验只定位风险，未改动稳定版。
