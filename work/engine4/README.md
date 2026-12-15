# 山海渲染器 04 · 双场景验收

[日照演示](../../outputs/Shanhai-Render-IV.html#sun) · [进入六秒跟拍](../../outputs/Shanhai-Render-IV.html#run) · [六秒视频](../../outputs/Shanhai-Render-IV-River.mp4) · [八组对照与实测](../../outputs/Shanhai-Research-V.html) · [独立 SDK](../../outputs/Shanhai-Renderer-IV-SDK.zip) · [接入说明](SDK.md)

下载对照台并在支持 WebGL 2 的浏览器打开。先在山门看阳光扫过门洞、灯笼底座和湿石阶，再到洄水滩看林下的岩层和水中倒影。点「六秒跟拍」，角色从树影下跑过浅水，再转向瀑布。空格停住，按 3 拖动分界，按 1 或 2 看同一时刻的 03 或 04。对比两版时把太阳复位。没有 WebGL 2 时仍能查阅六组固定实拍。

![从上到下为山门、林下和跟拍，同一机位左为 03，右为 04](frames/compare.jpg)

## 五项任务的实现范围

| 任务 | 交付与复核 | 适用范围 |
| --- | --- | --- |
| [全屏成像与时域重建](perf/README.md) | 按画幅切换曝光读取阶段。1080p 仅在三顶点读取，两档的两级 HDR 泛光写入量均减半。展开四邻点采样，简化边界计算。40 组校准帧的映射后时域输出逐像素一致，成像通道差最多为 1/255。 | 写入量按附件计算。实际耗时由[独立批次](review/bench.mjs)和整帧查询分别测量。 |
| [动态光照](light/README.md) | 日光变向后重画阴影并更新 36,864 个反弹光探针。检查墙面色染换边、移动静态物体后刷新，以及两地转光再复位。 | 支持一次漫反射近似。天空可见度和环境镜面探针保留缓存，静态地形变更后由宿主调用 invalidate。 |
| [几何分级和剔除](geometry/README.md) | 静态网格按分块剔除，岩块按投影大小切换三档细节。主视图和水镜使用独立索引。六个主视图、五个镜面视图共核对 1,031,219 个保守可见的源三角形，遗漏为零。 | 新岩体只参与画面展示，未改导航、碰撞和静态投影缓存。按需流送与遮挡剔除未实现。 |
| [物理材质](materials/README.md) | 两个场景共 14 个环境材质登记在同一规格下，复用石、木、土和氧化金属的参数与通道校验，可独立关闭。 | 皮肤、毛发和水面保留专用模型。 |
| [实机验收](meter/README.md) | 固定山门往返和洄水滩跟拍，锁定 720p 与 1080p，每组预热 12 帧、记录 180 个帧间隔。两个版本复用同一输入和镜头。 | 路线固定太阳。日照持续转动时的额外开销需要另测。[录像](river/capture.py)按固定步长离屏录制，性能以浏览器查询为准。 |

[引擎核心](core/index.mjs)通过 createEngine 接入宿主。engine.set(previous) 关闭 04 五个功能开关，engine.set(defaults) 恢复。通用模块与游戏解耦，场景中的材质映射、岩体布局和天空光向同步由[示例宿主](stage.mjs)负责。稳定试玩保留 V10。旧版 ST-02 收势脚滑仍为 98.717 毫米，超过 5 毫米改进目标，本次未改动作。

## 本机性能结论

- **按两代发布配置**，在相同输入上单独测全屏成像。03 的窗口实际使用 4 倍多重采样，04 关闭窗口多重采样，保留场景的时域抗锯齿。720p 由 0.1627 降至 0.1321 毫秒，1080p 由 0.5056 降至 0.2441 毫秒。详见[独立窗口交叉测试](review/window.json)。
- **把窗口统一为单采样**，在对照台独立测两代着色器。时域重建在 720p 和 1080p 的三轮中位耗时分别降低 6.2% 和 2.7%。全屏成像在 1080p 降低 13.2%，在 720p 上升 15.5%。单看着色器，低分辨率仍有退步。
- **完整场景**保留两版共用的单采样窗口。两轮 1080p 洄水滩的整帧 GPU 中位耗时从 10.87 / 10.99 增到 13.84 / 13.83 毫秒。两档共 2,880 个回调间隔，分组中位数均为 13.3 毫秒。未观察到整帧加速。上述三组实验分别测量，不能将各表数值相加或相减估算其他阶段的成本。

## 连续运动与固定机位

[本机测量](review/device.json)和[离屏复拍](check/measurements.md)分开记录。前者在对照台选择画幅后，点击「双路线对测」「独立测成像与时域」分别运行。每项完成后可导出该次 JSON。整帧与分项分帧查询，分项不可相加。对照台两版共享单采样窗口，抗锯齿由离屏时域重建完成。离屏复拍保留 03 归档的四倍窗口采样方便核对原始 PNG。

| 机位 | 03 | 04 | 04 转光 −78° |
| --- | --- | --- | --- |
| 山门 | [原图](frames/gate-A.jpg) | [原图](frames/gate-B.jpg) | [转光后](frames/gate-sun.jpg) |
| 檐下 | [原图](frames/court-A.jpg) | [原图](frames/court-B.jpg) | |
| 湿石阶 | [原图](frames/stone-A.jpg) | [原图](frames/stone-B.jpg) | |
| 洄水滩全景 | [原图](frames/valley-A.jpg) | [原图](frames/valley-B.jpg) | |
| 林下水岸 | [原图](frames/bank-A.jpg) | [原图](frames/bank-B.jpg) | [转光后](frames/bank-sun.jpg) |
| 跟拍 | [原图](frames/path-A.jpg) | [原图](frames/path-B.jpg) | |

两套场景共复拍 36 帧，包括 12 张固定机位、4 张转光前后对照与 20 张独立开关检查。03 旧轨 6 张 PNG 与归档完全一致。[录像轨迹检查](river/check.py)将第 0 至 180 帧的时钟、位置、相机矩阵按 10⁻⁷ 取整，连同落脚次数、采样数与 03 录制时的摘要核对。视频复用[原路线](../engine3/river/README.md)的 720 个模拟步，跑动 31.33 米，19 次落脚中 7 次踏水。输出连续 180 帧，时长六秒，1280 × 720，H.264，无音轨。

## 从仓库根目录复现

开发环境使用 Node、Python 3。离屏校验依赖 [ANGLE 回放环境](../lab4/check/README.md)，视频还需 FFmpeg 和 FFprobe。对照台和示例已打包，播放无需安装开发依赖。

```sh
npm install --prefix work --no-save --package-lock=false three@0.180.0 @napi-rs/canvas@0.1.100 esbuild@0.28.1 @mixmark-io/domino@2.2.0
node --test work/engine{2,3}/perf/check.mjs work/engine2/check/route.mjs work/engine4/{materials,perf,meter}/check.mjs
node work/engine1/check/assets.mjs
node work/engine3/river/check.mjs
node work/engine4/review/window-build.mjs
node work/engine4/geometry/check.mjs
node work/engine4/light/check.mjs --angle
python3 -B work/engine4/materials/frames.py
python3 -B work/engine4/perf/check.py
python3 -B work/engine4/check/render.py
python3 -B work/engine4/river/capture.py
python3 -B work/engine4/river/check.py
node work/engine4/build.mjs
python3 -B work/engine4/pack.py
python3 -B work/engine2/check/sdk.py --source work/engine4/core/index.mjs --entry work/engine4/dist/shanhai-renderer.mjs --compare
python3 -B work/engine4/review/reader.py
node work/engine4/review/viewer.cjs
node work/engine4/review/report.cjs
python3 -B workbench/server.py --check
```

窗口交叉实验单独打开 `work/desk-test/e4-present/index.html`，保持页面在前台。运行完可导出逐批 JSON。研究页打包使用随仓库保存的设备数据。重新测量时在对照台运行同样的两条路线和两组独立测试，分别更新 review/device.json 与 review/window.json 后再打包研究页。
