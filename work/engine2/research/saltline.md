# 研究 02 · SALTLINE 如何让港口在光线与距离变化时仍有层次

技术研究岗　｜　2026-12-15　｜　[yiwili/3A-Games 的六个项目](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/README.md)

**优先试三项。** 先锁定真实绘制尺寸与连续帧耗。再让岸边和林下的反射随位置变化。最后让镜头拉远时的细碎高光合成更宽的亮带。三个试验都可以使用《山海行》已有素材。

## 先核版本

本次读的是公开仓库提交 [d93290b](https://github.com/yiwili/3A-Games/commit/d93290bf1dd5849bd89be5294259fa940c9330cb)。[整理者说明](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/README.md)称其于 2026-11-11 从 [Claude 分享页](https://claude.ai/artifact/BGY1SztrAYcJQHSsnHHGmp)整理。原分享页本轮未能直接核验。[另一份中文存档](https://github.com/Megasu/jimao-3a-game#来源与版本说明)将案例归于 Felix Rieseberg，并区分初版和修改版。两份包的大小不同，不能用转述推算此提交的人力、模型版本或生成时长。

本地旧研究的 HTML、压缩版 JS 和可读版 JS 与固定提交的 SHA-256 一致。[单文件版](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/index.html)有 1,653,138 字节，[可执行正文](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.js)有 1,618,001 字节，后者原样嵌入前者，起始偏移 35,113 字节。[可读版](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L434)有 60,854 行，内联 Three.js r180。整理说明将游戏部分粗略定位到五万行后，其实第 23,849 行已有独立的画质配置。以下追踪调用路径，未运行第三方程序。旧版[模型研究](../../v10/Shanhai-X-src/Shanhai-Model-Standard.md)另记有当时的港口体验。

## 1　从光源到像素

| 环节 | 从实现中能核实什么 | 移植前先排除什么 |
| --- | --- | --- |
| 局部反射 | [启动](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L60665-L60670)等待关卡，再由 [onLevelReady](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L26026-L26044)调用[室内采集](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L26117-L26153)。房间包围盒取第一项，每面 128² 的立方图经 PMREM 预过滤，分配给室内材质。[前景层](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L25935-L25953)也按相机是否入室切换环境。 | 这是单个室内区域加室外天空。没有证据表明它实现了连续的多探针全局光照。山海行第三人称镜头和角色常分处两区，选择权重应看着色点。 |
| 接触阴影 | [阴影函数](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L24584-L24648)估算接收面深度斜率，再查遮挡者平均距离。阴影随遮挡距离拉宽。[初始化](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L25781-L25794)搜索 8 点，有遮挡时低档再取 10 点，其他档 16 点。替换失败可保留原 PCF。 | 先在近处脚底、远处树影做局部对照。若接触处悬浮，先查偏移量。不能把全屏加采样当作免费提升。 |
| 空气透视 | [半分辨率深度与雾](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L24674-L24780)按整数坐标取深度，沿视线近密远疏采样日光可见性，室内另调尘密度。[主流程](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L25644-L25665)分别过滤遮蔽与体积光。 | 观察门沿、草丛、水线的漏光。第一人称近景另占一段深度范围，这里的特殊深度阈值不能直接移到第三人称。 |
| 材质生成 | [材质构建](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L28169-L28204)将一次生成的底色、遮蔽粗糙金属通道及高度转出的法线按材质复用。[表面着色](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L27933-L28033)让朝向、湿润与大尺度噪声参与反光。 | 过滤后的法线均值越短，说明像素内方向越分散。按其公式，原粗糙度 0.2、均值长度 0.9 时得到约 0.316。该分支限切线法线贴图并排除三向投影。程序坡度图要另存方差或每级预滤结果。 |
| 动态曝光 | [测光](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L24885-L24911)取 7×5 个中央加权亮度样本做对数平均，另采 12 点估计太阳可见性。[常规适应](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L25683-L25698)使用不同时间常数，亮度 1.5 秒，太阳显隐 0.12 秒。[曝光乘数](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L25148-L25157)范围为 0.6 至 2。 | 首帧与快速模式是例外。开辉光时测光输入取降采样链末级，关辉光则取场景色。山海行应固定测光输入，避免切特效时整图亮度跟着跳。 |
| 运动与抗锯齿 | [运动模糊](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L24820-L24842)用深度和前后视投影矩阵，末端有 [FXAA 与锐化](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L25039-L25069)。 | 这些路径无法证明存在逐骨运动矢量。相机静止时身体仍会移动，继续保留本项目[跨步投影试验](../../engine1/research.md)。 |

## 2　一个容易忽略的反例

[四档配置](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L23849-L23915)与[尺寸计算](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L26053-L26073)共同决定实际成本。表中是请求值，不能当作设备实际采样数。

| 档位 | 基础倍率 | 场景像素上限 | MSAA | 阴影图边长 | 雾步数 | 平面倒影边长倍率 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 低 | 0.70 | 100 万 | 0 | 2048 | 12 | 0 |
| 中 | 0.85 | 150 万 | 2 | 2048 | 16 | 0.5 |
| 高 | 1.00 | 230 万 | 4 | 4096 | 24 | 0.5 |
| 超高 | 1.00 | 370 万 | 4 | 4096 | 40 | 1 |

[动态调节](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L25874-L25914)达到 45 帧或 900 毫秒就检查平均帧耗。超过 21.5 毫秒时降低倍率，低于 17.4 毫秒且冷却结束才恢复。最低倍率下超过 26 毫秒连续触发两次可再降画质档。[计时和回退](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L26075-L26111)使用帧间墙钟时间，后期出错会退回前向绘制。

**只看倍率会误判负载。** 独立按源码复算，1920×1080 CSS 视口、设备像素比 2、高档，先乘倍率再限 230 万像素，连最低倍率也仍超限。下面只算尺寸，不代表帧率。

| 动态倍率 | 1.0 | 0.9 | 0.8 | 0.7 | 0.6 |
| --- | --- | --- | --- | --- | --- |
| 原顺序 | 2022×1137 | 2022×1137 | 2022×1137 | 2022×1137 | 2022×1137 |
| 建议先限制基础像素再乘倍率 | 2022×1137 | 1820×1024 | 1618×910 | 1415×796 | 1213×682 |

对比时应锁档。其[基准路线](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/saltline/src/game.pretty.js#L60756-L60795)约 30 秒一圈，跳过头 2 秒，保留至多 3000 帧，显示均值、中位数和 P99。基准模式本身没有禁用动态分辨率。山海行可先固定路线、天气和分辨率测 P95、P99，再单独测自动档，记录每次调整前后的实际像素。只有绘制尺寸真的改变才因缩放重建历史，切镜等独立失效条件照旧。

## 3　同仓另外五个项目

| 实现与源码 | 可验证的取舍 | 给山海行的试验 |
| --- | --- | --- |
| [AEDFH 地表](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/aedfh/src/main/java/com/aedfh/WorldTerrain.java#L469-L595) | [jME 3.9.0-stable 构建文件](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/aedfh/build.gradle#L14-L24)注释称三层，实际 `paintSplat` 将草、岩、泥、林地归一化进 512² RGBA，三向采样细节。 | 先单独显示湿岸四种权重，检查坡度与水线过渡，最后再接材质。 |
| [peace-elite](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/peace-elite/elite-battle-royale.html#L1587-L1679) | Three.js r149 的 `WorldView` 将静态箱体、装饰、树木分批实例化。箱体批关闭了视锥剔除。 | 以地块为界合批，对照减少的绘制调用和背向镜头后仍在提交的三角形。 |
| [gta 的灯光](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/gta/gta.html#L1804-L1834) | Three.js r128 将路灯地面亮斑和光晕分成两组实例，[夜间系数](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/gta/gta.html#L11603-L11609)控制透明度。 | 远景亮斑可廉价表达灯带，但不会正确照亮走过的角色。近处必须核对真实光照与遮挡。 |
| [ys 的帧缓冲](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/ys/原神启动.html#L2360-L2391) | 直接用 WebGL，RGBA8 场景加两张半尺寸目标。[辉光路径](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/ys/原神启动.html#L13960-L13989)要求 `fxDt` 小于 33 毫秒，调用横纵分离模糊。 | 降级先拆昂贵效果与必需色彩变换，避免辉光关闭连调色也丢失。 |
| [深夜便利店](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/konbini-night-shift/main.gd#L66-L106) | [Godot 4.7 项目配置](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/konbini-night-shift/project.godot#L11-L54)选择兼容渲染器。地面加载 ambientCG 的颜色、OpenGL 法线和粗糙度图，其余部分搭配程序图案。 | 用同一校准地面检查各通道与光泽，分开记录外部资产和程序生成部分。 |

## 4　按什么顺序验收

1. **先用同一条移动路线锁输入。** [现有渲染台](../../engine1/app.mjs)已区分播放与暂停时的尺寸。固定测试尺寸，拍岸边进林、逆光横移、遮挡物移开，存原始亮度、实际目标尺寸、帧间隔和历史拒绝图。切到自动档再测，不混用两次结果。
2. **随后验证反射。** 在[现有探针](../../engine1/specular/index.mjs)旁多加一处林下采样，用固定世界坐标的粗糙度球和移动角色过边界。固定曝光时镜头不能让原地物体突然换色。遮挡墙两侧漏光时先限制每个探针的作用区。
3. **最后分开测微表面和测光。** 慢移观察湿石反光，比较补偿前后的高光跳动与近看清晰度。再单启自动曝光，检查暗处转向亮处的恢复时间、反复横移时的亮度波动。两项各自保留开关。

### 数据来源和复核

[只读核查脚本](audit_saltline.py)固定 13 个文本文件的 SHA-256，检查 HTML 内嵌关系、抽取四档上限并重算上表。已有相同提交时用 `--repo` 指向仓库根目录。也能在项目根目录用 Python 3 和 curl 读取公开源文本，整次只在内存处理。

```sh
python3 -B work/engine2/research/audit_saltline.py --online
```

仓库根目录有 [MIT 声明](https://github.com/yiwili/3A-Games/blob/d93290bf1dd5849bd89be5294259fa940c9330cb/LICENSE)，SALTLINE 子目录另有原作者权利和本地学习用途声明。此处只记录观察、链接与独立计算，未移入第三方游戏代码或资产。没有以仓库取名、署名或截屏推断开发过程和实际性能。
