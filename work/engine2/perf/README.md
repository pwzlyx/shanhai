# 渲染计量与动态分辨率

用同一台设备、相同机位和移动路线比较不同管线。首次编译着色器、加载其他场景和分辨率切换都会产生长帧，单独记录。本页说明计量器行为。固定山门路线使用单独的统计窗口，读取每个阶段的 GPU 中位数，详见[实测结果](../README.md)。

## 怎么读

| 数值 | 单位与范围 | 用途 |
| --- | --- | --- |
| `p95Ms`、`medianMs` | 连续播放的相邻绘制帧时间戳间隔，毫秒 | 最近 90 个有效间隔，至少 12 个才显示。P95 取由小到大第 ⌈0.95 × 样本数⌉ 个值。它包含垂直同步、调度和主线程等待的影响。 |
| `cpuMs` | 当前帧从 begin 到 end 的主机提交用时，毫秒 | 可包含浏览器和驱动等待。只统计这两个调用之间的工作，未覆盖在它们之前执行的模拟。 |
| `gpuMs`、`gpuFrame` | 最近一组完整 GPU 渲染阶段的耗时之和，毫秒，附实际采样帧号 | 所有阶段来自同一帧。Timer 未就绪、扩展不可用、样本过期或阶段名变化时返回 null。没有同步等待，GPU 帧号可早于当前帧。 |
| `passes` | 按名称汇总的阶段耗时和绘制数量 | 嵌套调用并入外层。同一帧的水面镜像等未命名绘制记入“其他绘制”。不含绘制的阶段间空档不计入 GPU 总和。 |
| `calls`、`triangles` | 当前帧提交的绘制调用和三角形数 | 含阴影、反射、后处理和实例数量。不能据此推断 GPU 用时。 |
| `pending`、`dropped` | 等待回读的帧数、跳过或丢弃的样本数 | 便于识别驱动延迟与查询资源压力。 |

## 接入

引擎已包围每帧渲染并提供 `engine.meter`。宿主在真实播放绘制时调用 `engine.meter.present(rafTime,playing)`，传入未经截断的 requestAnimationFrame 时间戳。手动定格、缓存刷新、离线录制等工作不作为间隔样本。停播和切后台时传 `present(0,false)`，并执行 `scaler.update(null,false)`。恢复播放先建立时间基准。间隔超过 250 毫秒会重建统计窗口，因此该窗口不能测量长停顿的总时长。

独立使用的最小示例

```js
import {makeMeter,makeScaler,fitPixels} from './perf/index.mjs'

const meter=makeMeter(renderer)
const scaler=makeScaler({targetMs:16.67})
renderer.info.autoReset=false

function frame(now,playing,cssWidth,cssHeight){
 const size=fitPixels(cssWidth,cssHeight,{dpr:devicePixelRatio,scale:scaler.scale})
 // size 是设备像素。宿主在尺寸发生变化时设置绘制缓冲区，并重置时域历史。
 resizeIfNeeded(size.width,size.height)
 renderer.info.reset()
 meter.begin(now,playing)
 try{
  meter.pass('场景',()=>drawScene())
  meter.pass('成像',()=>drawOutput())
 }finally{meter.end()}
 const sample=meter.snapshot()
 scaler.update(sample,playing)
 return sample
}
```

- 只对正的 CSS 宽高调用 `fitPixels`。先按像素面积封顶，再乘当前缩放率。默认最多 1,327,104 像素。下一帧继续使用原 CSS 宽高。
- 换场景、切渲染路线或重建上下文后调用 `meter.reset()` 和 `scaler.reset()`。销毁时调用 `meter.dispose()`。离线渲染可在宿主设置 `metrics:false`，独立模块用 `makeMeter(renderer,{enabled:false})`。
- 默认每三帧发送一组顺序计时查询。每次 begin 检查过去的样本，停绘后可在后续 RAF 调用 `meter.poll()`。只读已全部就绪的一组结果，检查 GPU 时钟异常标记，一旦失效丢弃在途样本。最多保留 6 个在途帧，每组至多 48 个查询，已完成对象池上限 48。每个上下文同时只允许一个活跃计量器。
- WebGL 2 处理依据为 [Khronos 扩展规范的查询示例](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) 与 [OpenGL ES 的计时语义](https://registry.khronos.org/OpenGL/extensions/EXT/EXT_disjoint_timer_query.txt)。查询对驱动有额外负担，正式性能报告应同时记录禁用计量时的表现。

## 缩放决策

| scaler.source | 降低分辨率的条件 | 恢复与冷却 |
| --- | --- | --- |
| `gpu` | 五个不同采样帧的中位数连续两次超过预算 8% | 预估升一档的像素耗时连续六次低于预算的 91% 才提高。冷却 10 帧，旧尺寸的在途结果不参与。默认下限 62.5%。 |
| `interval` | 无查询扩展，或连续 60 个间隔没有可靠的 GPU 结果。至少 30 个有效间隔，滚动中位数连续八次高于 22.22 毫秒且高于预算的 125% | 中位数和 P95 分别低于预算的 105% 与 118% 达到 32 次才提高。冷却 60 帧，默认下限 75%。帧间隔无法区分 CPU、GPU 和刷新率瓶颈。 |
| `none` | 暂停或重置 | 回到像素上限内的最高分辨率。 |

每次只改变宽高各 6.25 个百分点。以上是本项目的初始策略，45–60 fps 是调节目标，实际帧率取决于设备、场景和显示器。

## 验证记录

2026-12-15 在 Node.js 25.5.0 上运行 `node --test work/engine2/perf/check.mjs`，14 项通过。测试使用可控的独立 CPU 和 GPU 时钟，覆盖完整帧异步回读、重复标签、缺失扩展、离线停用、时钟异常、资源释放、上下文恢复、超过 32 位的纳秒值、回退策略和像素预算。未使用这些模拟数据估算设备帧率。
