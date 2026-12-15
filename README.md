# 山海行 · 雾谷伏狰

原创单机狩猎游戏与本地制作工作台。以《山海经》狰的独角、五尾为原型，在雨后的洄水滩练习、观物、狩猎。游戏使用 Three.js / WebGL 2，打包版可离线运行。

![设定原画，非实机截图](design/Fauna.png)

*卷一概念图。上图为狰与洄水滩，下图为蛊雕与鹿吴泽。V9 可玩部分是洄水滩、狰和断岳。*

## 启动

下载整个项目并解压。在 Mac 上双击 [Shanhai-Desk.command](outputs/Shanhai-Desk.command)。也可以从仓库根目录执行以下命令，使用 Python 3.9 或更新版。

```sh
python3 -B workbench/server.py
```

用浏览器打开 [本机工作台](http://127.0.0.1:57319/)。可查看各岗位交付、试玩最新版本和上一版、标记稳定版、提交评价和安排下一轮。每台设备的反馈单独存放，未跟进的意见会跨版本保留。详见[使用与交付说明](workbench/README.md)。

只试玩时可直接打开下载后的 [Shanhai-IX.html](outputs/Shanhai-IX.html)，无需启动服务。在山门按 **C** 观物，**0** 切换灰模。**T** 自由练习，**O** 跟拍，**P** 暂停后按 **U** 查看定格，**G** 换装。

## 实机与技术

![V9 离屏渲染的交锋画面](work/v9/review/tested/lock.png)

- [游戏工程](work/v9/Shanhai-IX-src/README.md) · [骨架和动作](work/v9/Shanhai-IX-src/MOTION.md) · [镜头](work/v9/Shanhai-IX-src/CAMERA.md) · [架构](work/v9/Shanhai-IX-src/Shanhai-Architecture.md)
- [十秒实机渲染回放](outputs/Shanhai-IX-preview.mp4) · [九组对照](outputs/Shanhai-IX-study.html) · [验收报告](outputs/Shanhai-IX-Quality.md) · [固定岗位](outputs/Shanhai-IX-Team.md)
- V9 已通过 61 项强制检查。首招收势脚滑仍超过 5 mm 目标，见 ST-02。离屏预览不代表具体设备帧率。

## 前期设计

[设定集 · 卷一](outputs/Shanhai-Design-I.html) · [异兽](design/Creatures.md) · [猎场](design/Environments.md) · [装备与玩法](design/Arsenal.md) · [美术交接](design/README.md)

![装备概念图](design/Relics.png)

设计提案独立于运行时。请将 HTML 文件下载到本地查看。Three.js 许可见 [LICENSE-three.txt](work/v9/Shanhai-IX-src/LICENSE-three.txt)。