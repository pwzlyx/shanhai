# 狰的离屏对照图 · macOS

从仓库根目录执行。第一条检查录制、着色器、回读和拼图，第二条用真实场景出八张 1280×720 原图。

```sh
python3 -B work/lab4/check/render.py --mock
python3 -B work/lab4/check/render.py
```

打开 `work/desk-test/r2-study/frames/sheet.png`。默认从上到下为脸、全身、眼、侧面，左 A 右 B。用同目录的 `face-A.png`、`face-B.png` 等原图核对毛发和轮廓，拼图每格只有 480×270。默认时间 1.3 秒，偏航与俯仰增量为 0，缩放 1，补光方位偏移 0，使用高质量后期和浮点中间缓冲。

## 复查局部

```sh
python3 -B work/lab4/check/render.py --views face full eye side paw front --label six
python3 -B work/lab4/check/render.py --views face front --label shape --clay
python3 -B work/lab4/check/render.py --views paw --versions B --zoom .82 --label feet
python3 -B work/lab4/check/render.py --views eye --light-angle .5 --fast --label preview
```

- `--views` 顺序决定行，`--versions` 顺序决定列。镜头来自 `../stage.mjs`。可传 `--time`（秒）、`--yaw`、`--pitch`、`--light-angle`（弧度）和正数 `--zoom`。
- `--clay` 使用场景提供的灰模，`--fast` 请求低成本后期，`--ldr` 关闭浮点颜色扩展。比较两个版本时保持参数一致。
- 输出目录依次拼接 `frames/`、可选的 `mock/`、`--label` 子目录、可选的 `ldr/`、可选的 `clay/`。同名图片、拼图和统计会覆盖，未选机位的旧原图会保留。建议每批指定新标签，尤其是调整光照和后期时。
- 已有原图可直接重拼。进入原图目录后执行 `node /path/to/check/png.mjs 2 face-A.png face-B.png eye-A.png eye-B.png`。第一个参数是列数。每格独立解码缩放，拼图经 PNG 编解码后逐格核对像素。

## 环境

已在 Apple Silicon、Python 3.9.6、Node.js 25.5.0、Playwright Chromium Headless Shell 1228 验证。Python 只用标准库，需本机 Xcode Command Line Tools 的 `xcrun` 和 macOS SDK 的 OpenGL `gl3.h`。请保留 Python 断言。以下命令可在缺依赖的干净检出中准备 Node 模块和 ANGLE。

```sh
npm install --prefix work --no-save --package-lock=false three@0.180.0 @napi-rs/canvas@0.1.100 playwright-core@1.61.1
node work/node_modules/playwright-core/cli.js install chromium --only-shell
```

默认查找 `~/Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-*/libEGL.dylib`。其他位置可将 `ANGLE_EGL` 设为该文件的绝对路径。同目录需保留同架构、同一版本的 `libGLESv2.dylib`、`vk_swiftshader_icd.json` 和 SwiftShader 驱动。脚本不会打开浏览器，出图时无需网络。

保留整个 `check/`、实验台的 `stage.mjs` 及它的本地依赖、`work/v10/Shanhai-X-src/`。测试方块走 V10 的 `finish.js`，正式出图走实验台当前的后期实现。录制器和回放器改自 V10 review，运行时不读取旧 review 目录。

## 能验证的范围

脚本固定随机种子，先编译 GLSL ES 并读取实际着色器接口，再录制 Three.js 调用，通过 ANGLE / Vulkan SwiftShader 离屏回放。回放逐条检查 GLES 错误，读取默认帧缓冲并输出 PNG。测试场景还校验红、蓝方块的采样颜色。中间文件放在输出目录的临时子目录内，正常结束时清理。

`stats.json` 记录场景名、设备、默认帧缓冲采样数、浮点缓冲开关、程序数和本批每张图的参数及 SHA-256。若场景返回 `specimenFaces`，它是角色的几何总面数，包含灰模时可能隐藏的部分。`calls` 和 `triangles` 统计整帧各道绘制，包含地景、阴影及后期，不能直接当角色面数。默认帧缓冲的多重采样也不能代表所有中间缓冲。

录制器只覆盖本场景使用的 WebGL 调用和扩展。适合固定姿势下检查几何、材质和镜头差异。真实浏览器的兼容性、硬件帧率、动态闪烁、交互手感仍需另测。
