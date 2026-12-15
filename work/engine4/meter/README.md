# 渲染 04 · GPU 独立计时

每次渲染从 `begin()` 到 `end()`，最多发出一个 `TIME_ELAPSED_EXT` 查询。第 1、4、7… 帧查整帧，第 2、5、8… 帧查时域重建，第 3、6、9… 帧查全屏成像。这样既不嵌套查询，也不在同一次绘制中切成多段。三条曲线分别取样，只有第一条用于比较整帧 GPU 时间和调节绘制分辨率。

| 字段 | GPU 查询范围 | 读数不包括 |
| --- | --- | --- |
| frame | 从引擎准备场景开始，到合成提交之后。覆盖宿主在此期间提交的倒影等绘制 | 场景首次创建、逻辑模拟、浏览器合成和等待刷新 |
| history | “时域重建”的一次全屏绘制 | 表面运动矢量生成、相机更新 |
| film | 从本帧首个启用的成像步骤到“最终合成”结束。连续播放默认覆盖测光与适应、高光扩散和最终合成 | 时域重建和其他场景绘制 |

静帧累积、关闭自动曝光以及调试视图可能跳过部分成像步骤。性能比较请锁定相同机位、渲染尺寸、移动路线、开关和采样顺序。静态分屏一次浏览器回调可能提交两次绘制，不用于跑分。

## 调用与结果

[计量器](index.mjs)保留第二版的 `present`、`begin`、`pass`、`end`、`poll`、`snapshot`、`reset` 和 `dispose`。默认每帧轮换。设置正整数 `sampleEvery` 可以隔若干帧轮到下一类，旧的 `separate` 选项已无需指定。每个上下文只启用一个计量器。测量前切换场景或版本时调用 `reset()`，结束时调用 `dispose()`。渲染器已内置计量器，应用层只需处理如下记录逻辑。

```js
import {runRecord} from './meter/index.mjs'

engine.meter.reset()
const take = runRecord('渲染 04', 1280, 720, '山门往返')
function frame(now) {
  cameraAt(take.phase)
  engine.meter.present(now, true)
  renderFrame()
  if (take.add(now, engine.meter.snapshot())) {
    showText(take.result())
    saveJSON(take.data())
  } else requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
```

示例由宿主提供固定步长的镜头、绘制和结果展示。计量器只异步轮询已结束的查询。没有就绪结果时不读耗时，不等待 GPU。每次 `snapshot()` 返回独立的普通对象。

- `frame` 是本次绘制编号，`width` 与 `height` 优先取 WebGL 绘制缓冲区的物理像素。无法读取时才用画布像素。两者都未知时保留空值。
- `isolated.frame`、`isolated.history` 和 `isolated.film` 各自返回最近的 `{frame,width,height,ms}`，帧号属于原始查询。缺测、分辨率变化、超过 15 帧或当前无对应阶段时显示 `null`。界面同时显示三个值时需分别标注源帧。
- `gpuMs`、`gpuFrame` 只来自整帧。旧版的 `stageFrame` 指最近一个独立分项的源帧，`passes` 中相应的 GPU 列仅此一项有值。全屏成像的各步也合并为一行 CPU 统计。CPU 提交、绘制次数和三角面数仍取当前帧。
- `planned` 给出本次计划采样的类别，`recent` 以有界队列保留最近 16 项已结束记录。每项提供源帧、类别、分辨率、毫秒数和缺测原因。结果可能跨帧成批到达，重复读取同一快照不会消费查询。
- `pending` 是等待中的查询数，最多 6 个。`dropped` 为未能得到有效结果的计划次数。扩展不可用时仅记录 CPU 与帧间隔。

[记录器](record.mjs)沿用[第三版时间轴](../../engine3/perf/README.md)。先预热 12 个有效回调，第 13 次设置相位零，随后记录 180 个未截断的真实回调间隔。只接受本次从相位零开始登记的源帧。延迟返回的预热帧、重复回调、错误尺寸和未返回的尾帧不补数。每条路线可以有 181 个参与采样的绘制时刻，其中最后几个请求常在测量结束时尚未返回。

`data().isolated` 的三个同名成员分别有 `count`、`medianMs`、`p95Ms` 等统计量，`samples` 列出原始帧号、分辨率和毫秒数，`missing` 列出帧号及原因。聚合字段 `gpu` 对应整帧，`stages` 的 GPU 统计仅对时域重建与全屏成像有值。未取得读数时样本数为 0，中位数与 P95 为空。序列化结果不带设备标识和绝对时间戳。

| 缺测原因 | 含义 |
| --- | --- |
| pending、timeout、backlog | 结束时还未返回、超过 30 帧仍未返回、等待队列已满 |
| unsupported、context、disjoint、driver、allocation、busy | 扩展不可用、上下文丢失、设备计时中断、驱动错误、无法分配查询、外部查询占用 |
| absent、order、repeated | 阶段未执行或不完整、成像顺序中断、时域阶段重复 |
| resolution、invalid、interrupted、exception、reset | 尺寸不匹配、读数小于等于零或非法、渲染未正常结束、绘制异常、重置 |

## 设备解释边界

单次查询可隔离命令范围，无法强制驱动按单个着色器精确计费。若任一分项中位数大于整帧的 1.35 倍，兼容字段 `stageTiming` 标为 `overlap`。若两个分项都超过整帧的 80%，`coarseTiming` 标为真。两者都是提示人工复核的经验阈值。出现提示时只依据整帧比较性能，另做同路线只切换一个选项的整帧实验。缺少任一类样本时 `stageTiming` 为 `missing`，其余为 `independent`。不将多个类别相加或相减推算其他阶段耗时。

## 验证

在项目根目录运行 `node --test work/engine4/meter/check.mjs`。12 个可控时钟测试覆盖每次绘制一个查询、异步批量返回、嵌套和重复阶段、测光跳过、设备故障、资源释放、旧接口、1080p 尺寸核对、缺测、粗粒度计时警告和长帧保留。测试使用模拟设备验证调度和算术，实际耗时需在目标硬件的双路线对测中获取。
