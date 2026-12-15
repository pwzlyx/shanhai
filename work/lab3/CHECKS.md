# 卷三与开发实验复核

在项目根目录运行 `python3 -B work/lab3/check.py`，追加组名只查一组。加 `-v` 查看原始测量值。

| 组名 | 脚本 | 复核范围 |
| --- | --- | --- |
| `design` | `design/vol3/check-poses.cjs`、`geometry.mjs` | 狰七个动作的三维示意点，V9 与 V10 的初始灰模几何 |
| `character` | `character/check.mjs`、`character/stride.mjs` | 狰的局部模型、三姿势投影、平地连续落足 |
| `camera` | `camera/audit.py`、`test.cjs` | 两个机位的猎人框像素差，镜头对照页 |
| `environment` | `environment/shore.mjs`、`verify.mjs` | V10 五个机位的断岸投影，断岸实验页 |

本地需 Python 3.9+、Node.js 18+ 和源码所用的 `three`。镜头组另需 FFmpeg、`@mixmark-io/domino` 和 `@napi-rs/canvas`。入口只运行白名单中的只读命令，不下载依赖或构建页面。

缺脚本或约定输入会标记“尚未交付”。缺依赖、超时、执行异常或实测结果不符均标记“失败”。其余检查继续运行，只有所选项目全部通过时退出码才为 0。通过表示这些测量可复现，动作观感和实机表现仍需试玩判断。

## 从干净的源码副本重建

四份 HTML 直接打开不需要安装依赖。仅在新检出的项目中从根目录安装研发依赖，包放在 work 下供旧版源码和三个子目录共享。

```sh
npm install --prefix work --no-save three@0.180.0 @mixmark-io/domino@2.2.0 @napi-rs/canvas@0.1.100 esbuild@0.28.1
python3 -B design/vol3/book/build.py
node work/lab3/character/build.mjs
python3 -B work/lab3/camera/build.py
node work/lab3/environment/build.mjs
python3 -B work/lab3/check.py -v
python3 -B workbench/server.py --check
python3 -B -m unittest workbench.test_feedback workbench.test_server
node workbench/tests/interface.cjs
```

本轮八项实验复核全通过。对照页取自现有 V10 离屏图像，输入没有真机性能数据。详细取样口径见各组研究记录。
