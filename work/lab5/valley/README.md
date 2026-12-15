# 洄水滩近景材质

在 `makeLandscape(scene)` 之后、`bindDaylight` 之前调用 `const shore=refineShore(scene,land)`。地表仍用原来的网格、世界坐标和水位。岩层、冲积碎屑与细砂使用三种尺度和朝向，并沿水位改变粗糙度、高光与法线强度。材质变化在距原点 9 至 29 米间淡出，远处保持原貌。起伏来自着色，岸线轮廓和碰撞体没有改变。

原件为 [Poly Haven · Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry)，Dimitrios Savva 摄影，Rico Cilliers 处理，采用 [CC0](https://polyhaven.com/license)。在项目根目录执行 `node work/lab5/valley/pack.mjs` 可验证三张 1K 原图的 SHA-256 并重建 `tile.mjs`，需要 `@napi-rs/canvas`。512² RGBA8 依次存放切线法线 X、翻向后的 Y、线性亮度和均方根粗糙度。游戏只导入预制数据，增加一张纹理和三次采样，无需联网。切回旧效果时仍保留纹理与着色开销。

## 第五版实机复拍

两次拍摄均用第五版狰 B，固定灯光、后期、镜头、时间 1.3 秒、1280×720、HDR、4× MSAA 和 ANGLE SwiftShader。只切换地面材质。足边原本发白的浅水变暗，仍有一条较弱的斜向倒影，碎石边缘和水纹更容易辨认。

| paw-B 右侧浅水 | Y′ 均值 | Y′ 第 95 百分位 | Y′ 第 99 百分位 | 局部亮度差 | PNG SHA-256 前 12 位 |
| --- | ---: | ---: | ---: | ---: | --- |
| 原地面 | 142.2 | 188.9 | 201.8 | 5.50 | c49407b0ebe4 |
| 更新地面 | 86.6 | 119.8 | 130.6 | 6.65 | 837c38e8e818 |

浅水样区取左上角坐标 (860, 473)，宽 386 高 228。按 PNG 解码后的 8 位显示值计算 Y′ = 0.2126 R′ + 0.7152 G′ + 0.0722 B′。局部亮度差取每个像素与上下左右各距 4 像素的四点平均值之差的绝对值，再求均值，边缘 4 像素不计。局部亮度差可以反映纹理和噪声，单靠该值无法判定材质精度。

两次拍摄中，paw-B 的前腿 (692, 135) 72×102、full-B 的躯干 (468, 295) 103×106 两处对照区像素逐点相同。足部全帧均为 130 次绘制、1,057,475 个三角面，全身全帧均为 140 次绘制、1,111,695 个三角面。这组检查没有测量硬件帧率。

在仓库根目录运行以下命令。检查脚本先验证网格、4,225 个干湿采样点、脚底阴影与涟漪，再分别拍摄更新地面和原地面。最后一条命令核对 PNG 哈希、相机参数、绘制记录与对照区像素，并重新计算表内数值。

```sh
node work/lab5/valley/check.mjs
python3 -B work/lab5/check/render.py --label shore --versions B --views paw full
python3 -B work/lab5/check/render.py --label shore --versions B --views paw full --plain-shore
node work/lab5/check/shore.mjs
```

## 第四版旧镜头对照

前期调试使用第四版样件的相同浅水样区，只切换 `shore.setActive(false)` 和 `shore.setActive(true)`。该镜头的后期和照明与第五版不同。

| 第四版样件中的地面 | 右侧浅水 Y′ 第 95 百分位 | 全帧绘制调用 | 全帧三角面 | 输出 PNG SHA-256 前 12 位 |
| --- | ---: | ---: | ---: | --- |
| 原始 | 184.2 | 113 | 846,542 | e832a211a319 |
| 更新 | 123.3 | 113 | 846,542 | 8054ed40fe25 |

关闭后的足部与全身 PNG 均与第四版存档的 SHA-256 一致。
