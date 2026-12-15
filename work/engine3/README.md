# 山海渲染器 03 · 运动中的光影

[对照台](../../outputs/Shanhai-Render-III.html#run) · [六秒跟拍视频](../../outputs/Shanhai-Render-III-River.mp4) · [第四期研究手记](../../outputs/Shanhai-Research-IV.html) · [独立 SDK](../../outputs/Shanhai-Renderer-III-SDK.zip) · [接入说明](SDK.md)

下载对照台后用支持 WebGL 2 的浏览器打开，选「六秒跟拍」。角色穿过树影、踏水、转向瀑布。空格停住，按 3 拖分界线，按 1 或 2 查看同一时刻的 02 或 03。可在「双路线对测」中导出本机结果。关闭自动分辨率后再比较固定视点。V10 稳定试玩保持原样。

![山门、石阶、浅滩三组固定机位，左为 02，右为 03](frames/compare.jpg)

### 六个机位的原尺寸画面

每张图为 1280 × 720。按表中左右两列打开，可分别检查湿石的高光、树冠背光与地面阴影。图像只记录一个时刻，转身与踏水的连续性请看跟拍。

| 机位 | 渲染 02 | 渲染 03 |
| --- | --- | --- |
| 山门 | [旧版](frames/gate-A.jpg) | [新版](frames/gate-B.jpg) |
| 庭院 | [旧版](frames/court-A.jpg) | [新版](frames/court-B.jpg) |
| 湿石阶 | [旧版](frames/stone-A.jpg) | [新版](frames/stone-B.jpg) |
| 远谷 | [旧版](frames/valley-A.jpg) | [新版](frames/valley-B.jpg) |
| 水岸 | [旧版](frames/bank-A.jpg) | [新版](frames/bank-B.jpg) |
| 浅滩 | [旧版](frames/path-A.jpg) | [新版](frames/path-B.jpg) |

## 这轮改了什么

| 观察位置 | 引擎实现 | 限制 |
| --- | --- | --- |
| 脚跟抬起，衣摆经过地面 | [局部日照阴影](contact.md)跟随登记的动态对象，复用蒙皮与变形。最小范围 6 米，1024² 深度图。多路可见度取最小值，避免同一日光重复压暗 | 多角色分散时共用范围扩大，精度下降 |
| 树冠逆光与远山 | [薄叶](core/leaves.mjs)按真实日照可见度透光，需显式登记材质。[低空雾](core/mist.mjs)按高度积分，采样从 24 减到 12 | 风摆着色器没有完整运动矢量 |
| 转向时的肩线、水面亮点 | [时域重建](core/history.mjs)用十字邻域、深度与当前帧变化限制历史贡献。[成像](core/optics.mjs)将高光分两级缩小，保留明亮区域的过渡 | 水面反射与透明特效仍需逐段查看 |
| 进出树荫时的亮度 | 8 × 8 分区测光，1 × 1 纹理用 RG 两个字节保存曝光，降低高刷新率下的舍入误差 | 亮度阶跃测试只覆盖固定输入，不能替代连续跟拍 |

[核心入口](core/index.mjs)依赖 Three.js 与通用渲染模块。地图、动作、摄像机与测试路线由宿主管理。SDK 的 A 为原生绘制、B 为山海管线。**对照台**的左右两边都使用 B，左边 enhanced 关闭，右边开启。可分别关掉动态阴影、薄叶、低空雾、重建和成像，复查差异。研究组记录了[四个开源项目的对应实现与取舍](research/motion.md)。

## 整帧复测与计时更正

上一期报告的 9.9 毫秒来自多段查询相加。细分同一管线后，分项之和随切分方式显著改变。撤回该整帧估计及基于分项排序的瓶颈判断。03 把独立整帧和分项查询分开到不同帧。两轮八组数据的分项都触发了疑似重叠标记，无法用来分摊各效果成本。详见[采样与缺测规则](perf/README.md)。

在同一台机器的内置浏览器上跑两轮。每轮锁定 1280 × 720，顺序为山门 02、山门 03、水岸 03、水岸 02。每组预热 12 帧，记录 180 个浏览器回调间隔和 29 个有效独立整帧 GPU 样本。表中单位为毫秒，斜线分隔两轮。

| 路线 | 整帧 GPU 中位数 | CPU 提交中位数 | 帧间隔 P95 |
| --- | ---: | ---: | ---: |
| 山门 02 | 4.9 / 4.8 | 0.4 / 0.4 | 14.2 / 14.2 |
| 山门 03 | 3.1 / 2.8 | 0.5 / 0.4 | 14.0 / 14.0 |
| 水岸 02 | 7.5 / 7.6 | 0.8 / 0.8 | 13.8 / 13.5 |
| 水岸 03 | 7.0 / 7.0 | 1.1 / 0.9 | 14.1 / 13.9 |

八组帧间隔中位数均为 13.3 毫秒。两条路线的 GPU 耗时降低，水岸的 CPU 提交和帧间隔 P95 略有上升，现有样本没有显示帧率提升。首次创建场景和首次绘制提交分别计时，山门为 547 和 109 毫秒，洄水滩为 1622 和 161 毫秒。页面加载、解码和等待显示另计。结果仅覆盖本机 720p。

## 复核记录

- [连续跟拍](river/README.md)用 720 个模拟步驱动 31.33 米路线。两次重置后 181 组状态一致，包括预热帧。19 次落脚中 7 次入水。视频取连续 180 帧，离屏编码为 720p、30 帧/秒，无音轨，无插帧。实时性能以浏览器计时为准。
- [运动双轨](check/movement.md)对齐 8 对连续帧的相机、姿态和 21 个关节投影，另测清空历史。02 直接启动与对照台旧轨的连续和清空序列共 16 张图哈希相同。[六组固定机位](check/measurements.md)各累积 8 次采样。山门原图集先跑过原生绘制，反射预热条件不同，改用相同启动顺序的 02 重拍作基线。
- [曝光检查](check/exposure.py)读回 1204 次实际纹理。30 Hz 与 120 Hz 各跑四秒，比较 121 个共同时间点，变暗和变亮最大绝对差分别为 0.000336 和 0.000671 EV。[局部投影检查](check/contact.mjs)另覆盖坡面、透明裁切及蒙皮等。
- 02、03 的 SDK 分别与各自源码做隔离渲染，每版 30 帧匹配。V10 原有的 ST-02 严格脚滑项仍超限，测得 98.717 毫米，目标 5 毫米。本轮未改变动作、怪物或场景资产。

## 从仓库根目录复现

离线演示与 SDK 示例已打包。开发环境需要 Node、Python 3。离屏检查参考 [ANGLE 环境](../lab4/check/README.md)。视频与手记还需 FFmpeg、FFprobe。

```sh
npm install --prefix work --no-save --package-lock=false three@0.180.0 @napi-rs/canvas@0.1.100 esbuild@0.28.1 @mixmark-io/domino@2.2.0
node work/engine3/build.mjs
python3 -B work/engine3/pack.py
node --test work/engine2/perf/check.mjs work/engine2/check/route.mjs work/engine3/perf/check.mjs
node work/engine3/check/viewer.cjs
node work/engine3/river/check.mjs
node work/engine3/check/contact.mjs --angle
python3 -B work/engine3/check/exposure.py
python3 -B work/engine2/check/sdk.py --source work/engine3/core/index.mjs --entry work/engine3/dist/shanhai-renderer.mjs --compare
python3 -B work/engine3/check/movement.py --stage work/engine2/stage.mjs --cold
python3 -B work/engine3/check/movement.py --cold
```

如需重拍图集、视频与手记，按以下顺序执行。复用仓库内已发布的图集时可跳过前五行。

```sh
python3 -B work/engine2/check/render.py --label direct3 --views gate court stone --versions B --samples 8
python3 -B work/engine3/check/render.py --label stable --samples 8
node work/engine3/check/measure.mjs stable
node work/engine3/check/export.mjs
node work/engine3/build.mjs
python3 -B work/engine3/river/capture.py
python3 -B work/engine3/research/reader.py
python3 -B workbench/server.py --check
```

下一轮先拆开洄水滩场景创建的 1.62 秒，分别测几何生成、静态光照构建和资源上传，再复查水岸慢帧。保持现有路线，补 1080p 与另一台设备，检验分级几何、风摆速度和动态反射对轮廓稳定性的影响。
