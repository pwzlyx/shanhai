# 渲染 03 · 固定路线计时

沿用[第二版计量器](../../engine2/perf/README.md)与原时间轴。同一条路线的不同管线锁定相同相机、模型、绘制尺寸、模拟步长和采样次序。关闭动态分辨率，切到后台或中途改变设置时中止本次记录。首次加载与着色器编译另行记录。

## 接入

```js
import {runRecord} from './perf/record.mjs'

const take = runRecord('山海', 1280, 720, '洄水滩往返')
function draw(now) {
  cameraAt(take.phase)
  renderFrame()
  if (take.add(now, engine.meter.snapshot())) {
    showText(take.result())
    saveLocal(JSON.stringify(take.data()))
  } else {
    showText(take.progress)
    requestAnimationFrame(draw)
  }
}
requestAnimationFrame(draw)
```

示例中的相机、绘制、展示和保存函数由宿主提供。计量器每次绘制后返回一次快照。模块不写磁盘，不联网。管线、路线和阶段名只传工程内部的公开标签。

## 时间轴与缺测

- 前 12 个有效绘制回调预热。第 13 个回调在相位 0 设置起点。之后依次绘制相位 1/180 到 1，累计 180 个间隔。在第 193 次有效回调时完成。完成后再次调用 add 不会改写结果。
- 传入 requestAnimationFrame 原始毫秒时间戳。重复、倒退、负数与非有限时间戳不会推进相位或改动上一个有效时间戳。所有正间隔都保留，包括超过 250 毫秒的停顿。这里不用动态分辨率的滚动统计，也不用模拟时钟推算帧率。
- CPU 取各间隔终点提交用时。GPU 按查询对应的原始绘制帧号归属。从相位 0 开始登记此次路线的实际帧号，能排除测试前已运行一段时间的计量器返回的旧结果。延迟返回的预热帧、重复查询和未来帧不计入。最后尚未收到的查询不补值，各项均报告实际样本数。
- 阶段名和费用直接取自 snapshot().passes。有效 GPU 总计时可以包含单项为零的缓存阶段。缺测用 null，样本数为 0。没有 GPU 读数时仍可查看 CPU 提交和真实帧间隔。阶段分别取中位数，相加不等于整帧中位数。

## 整帧与分项分别计时

渲染 03 的计量器每三帧取一次样本，在独立整帧与分项间交替。整帧从渲染准备到最终提交只启用一个查询。分项帧在相同范围内按阶段分段，两者使用各自的样本编号，不嵌套查询。动态分辨率只依据整帧或浏览器间隔调节。分项时间之和偏高时，无法可靠区分设备的时间归属，禁止把分项之和称为整帧耗时。

导出的 stageTiming 标记数据口径。independent 表示两种计时分别采集，missing 表示缺测，overlap 表示各分项 GPU 中位数之和超过独立整帧中位数的 1.35 倍。此阈值只提醒人工检查，不能证明具体驱动行为。overlap 时界面不展示分项 GPU 开销，JSON 为排查问题保留原始分项统计。combined 仅兼容旧计量器。运行面板显示最近一次采样时使用同一阈值核对，样本时间可能不同。

## 导出

`data()` 返回独立对象。只保留工程标签、相对时间、绘制尺寸和计数，不保存绝对时间戳、设备标识、浏览器信息或原始快照。

| 字段 | 含义 |
| --- | --- |
| pipeline、route、width、height | 管线、路线和实际绘制像素尺寸 |
| warmupFrames、expectedIntervals、complete、count | 预热目标帧数、目标间隔数、是否完成、有效间隔数 |
| intervalsMs、durationMs | 原顺序的间隔序列与合计用时，毫秒 |
| minMs、p05Ms、medianMs、p95Ms、p99Ms、maxMs | 全程帧间隔分布。偶数样本中位数取中间两个数的平均，其他百分位取升序第 ⌈比例 × 样本数⌉ 项 |
| firstHalf、secondHalf | 第 1–90、91–180 个间隔的分布、数量和各自合计 totalMs |
| longFrames | 分别大于 33、50、100 毫秒的间隔数，按阈值累计 |
| cpu、gpu、stages | 提交与 GPU 时间的数量、分布和合计。各阶段按 GPU 中位耗时降序列出，再按 CPU 中位耗时排序 |
| calls、triangles | 测量帧累计绘制次数、三角面数。每阶段也保留两项累计数 |

## 独立验证

在工程根目录运行 `node --test work/engine3/perf/check.mjs`。7 项测试通过，覆盖完整相位、无效时间戳与 740 毫秒长帧、异步预热与重复样本、阶段缺测、第二版计量器无扩展路径和导出隔离。测试使用可控时钟，不能用于评定设备性能。
