# 山海行 · 雾谷伏狰

原创单机狩猎游戏与本地制作工作台。以《山海经》狰的独角、五尾为原型，在雨后的洄水滩练习、观物、狩猎。游戏使用 Three.js / WebGL 2，打包版可离线运行。

![狰 · 卷二形体原画](design/vol2/art/zheng-form.png)

*卷二设计稿。V10 可玩部分是洄水滩、狰和断岳。*

## 第一阶段 · 山涧潜行

[实景与原画对照](outputs/Shanhai-Form-IV.html) · [4K 画布](work/form4/frames/encounter-4k.png) · [全身](work/form4/frames/beast.png) · [成形方法与检查](work/form4/README.md)

![山涧潜行 · 同机位实景](work/form4/frames/encounter.png)

保留镜头切换上版 III 和本版 IV。选「狰 · 全身」和「灰模」，点「截面拟合」单独开关躯干曲面修正。点「原画对照」看三个方向的轮廓差异。正面与侧面改善，后侧仍有偏差。稳定试玩继续使用 V10。

## 第一阶段 · 解剖约束形变

[溪畔遇狰 · 离线场景](outputs/Shanhai-Form-III.html) · [4K 实机原图](work/form3/frames/encounter-4k.png) · [狰的全身](work/form3/frames/beast.png) · [测量与复验](work/form3/README.md)

![溪畔遇狰 · 游戏视距](work/form3/frames/encounter.png)

可切换三组实测人体尺寸，调节行山者和狰的形体与姿态，检查灰模、衣物、毛发和足底接触。双足和四足各自保持顶点与 UV 对应。当前交付用于单帧画质验收。稳定试玩继续使用 V10。

## 技术研究 · 多视图形体重建

[离线实验台](outputs/Shanhai-Research-IX.html) · [狰的躯干与四肢](outputs/Shanhai-Research-IX.html#zheng) · [三列灰模、误差与复现](work/optics3/README.md) · [数据与算法调研](work/optics3/datasets.md)

下载单个 HTML 可在浏览器本地重建四个对象，切换 14 组观测条件并导出静态 GLB。狰在五个留出机位的平均深度误差从 58.31 降到 20.16 毫米，前肢和胸腹之间仍有错误连接。测量来自已知模型的模拟采集。稳定试玩继续使用 V10。

## 技术研究 · 形体与成像

[打开四组对照](outputs/Shanhai-Research-VIII.html) · [比较两项改进](outputs/Shanhai-Research-VIII.html#gain) · [行山者与狰的基体复验](outputs/Shanhai-Research-VIII.html#body) · [测量方法和限制](work/optics2/README.md)

下载单个 HTML 可离线对照同一对象在不同重建输入和渲染路径下的画面。使用已知扫描和三个留出机位验证，原画相似度和完整游戏画质仍待验收。试玩继续使用 V10。

## 第一阶段 · 共用模型生成

[打开模型生成器](outputs/Shanhai-Model-Lab.html#human) · [四足体型](outputs/Shanhai-Model-Lab.html#zheng) · [生产方法与测试](work/form2/README.md) · [完整角色对照](outputs/Shanhai-Form-II-Compare.html#body)

下载模型生成器的单个 HTML 即可离线使用。切换骨架、肌束、表皮、材质，改变骨长或屈肘角度，保存 JSON 配方或静态 GLB。只生成躯干和四肢基础形体。头部、五尾和服饰请看完整角色对照。画质仍待复验，V10 继续作为稳定试玩。

## 第一阶段 · 同机位形体复核

[全身对照](outputs/Shanhai-Form-I-Compare.html#body) · [行山者](outputs/Shanhai-Form-I.html#drape) · [狰](outputs/Shanhai-Form-I.html#tails) · [模型与验收](work/form1/README.md)

下载单个 HTML 可离线打开。按 B 切换两版，按 G 恢复材质。两版沿用相同溪谷、站姿和光照。人物肩线和掌指有变化，背后常用视距差别仍小。本轮是可旋转的静态造型复核，尚未通过画质验收。稳定试玩仍为 V10。

## 第一阶段 · 章莪山记

[从人物背后看山涧](outputs/Shanhai-Visions-I.html#back) · [行山者](outputs/Shanhai-Visions-I.html#hunter) · [狰](outputs/Shanhai-Visions-I.html#zheng) · [临水](outputs/Shanhai-Visions-I.html#creek) · [新旧画面对照](outputs/Shanhai-Visions-I-Compare.html) · [十张实机原图与说明](work/visual1/README.md)

![山海行 · 临涧背影实机画面](work/visual1/frames/back.jpg)

下载单文件 HTML 后在本地浏览器打开。三组静态实景可自由环看，切换晨光、林荫与景深。按 H 隐藏界面，按 P 保存当前画面。稳定试玩继续使用 V10。

## 渲染 05.1 · 近看五官，拉远看轮廓

[推拉人物镜头](outputs/Shanhai-Render-V-Detail.html#portrait) · [沿河跟拍](outputs/Shanhai-Render-V-Detail.html#run) · [静帧与实机验收](work/engine5/check/detail.md)

拖动「人物视距」看面部和眼球的三角面数如何变化，关闭「面部分级」可以在同一距离看完整模型。实测 1080p 跟拍时整帧平均少提交 16.4% 的三角面。GPU 用时变化很小，尚未测出稳定提速。05 和 V10 仍可单独打开。

## 渲染 05 · 洄水滩的层岩、草木与人物

[实时对照台](outputs/Shanhai-Render-V.html) · [实机数据与同步慢放](outputs/Shanhai-Research-VI.html) · [六秒跟拍](outputs/Shanhai-Render-V-River.mp4) · [三组实拍](work/engine5/frames/compare.jpg) · [实现与复验](work/engine5/README.md)

从「溪畔近景」看石缝和树根，从「人物近景」看眼睑、束发与练功服。按 3 拖动分界线，左侧是 04，右侧是 05。选「六秒跟拍」后可按空格暂停。对照台可分别比较两版整帧开销和同一组模型下的视图剔除。本轮是独立画面实验，保留 V10 稳定试玩。

## 渲染 04 · 转动日光，穿过林下浅滩

[日照演示](outputs/Shanhai-Render-IV.html#sun) · [六秒视频](outputs/Shanhai-Render-IV-River.mp4) · [五项验收](outputs/Shanhai-Research-V.html) · [独立 SDK](outputs/Shanhai-Renderer-IV-SDK.zip) · [实现与复现](work/engine4/README.md)

下载对照台并打开，可拖动太阳方位，观察阴影、反光和漫反射。选「六秒跟拍」，空格停住，按 3 拖动分界线，对比 03 与 04。山门与洄水滩共用分级几何和物理材质。可在 720p、1080p 下分别测量整帧、时域重建与全屏成像。V10 稳定试玩仍保留。

![山门转光实拍](work/engine4/frames/gate-sun.jpg)

## 渲染 03 · 动态光照与六秒跟拍

[离线对照台](outputs/Shanhai-Render-III.html#run) · [六秒跟拍](outputs/Shanhai-Render-III-River.mp4) · [独立 SDK](outputs/Shanhai-Renderer-III-SDK.zip) · [复测与计时更正](work/engine3/README.md) · [第四期研究手记](outputs/Shanhai-Research-IV.html)

下载对照台，打开「六秒跟拍」。空格暂停，按 3 拖动分界线，检查脚下动态投影、逆光叶片和水面。按 1 看 02，按 2 看 03。两版共用地图、动作和相机。旧版分项相加的 GPU 估计已撤回，新版使用独立整帧查询。稳定试玩保留 V10。

![洄水滩 · 渲染 03](work/engine3/frames/valley-B.jpg)

## 渲染 02 · 山海渲染器与双场景演示

[离线演示](outputs/Shanhai-Render-II.html) · [SDK](outputs/Shanhai-Renderer-SDK.zip) · [接入指南](work/engine2/SDK.md) · [实测与复现](work/engine2/README.md) · [14 个项目的源码研究](outputs/Shanhai-Research-III.html)

下载演示后打开。山门可播放巡游或跑固定测试，洄水滩可以进入自由行走。按 3 拖分界线，按 1、2 切换基础与山海渲染。静帧与移动路线分别测试。稳定试玩仍为 V10。

![雨后山门的逆光与湿石倒影](work/engine2/frames/gate-B.jpg)

## 渲染 01 · 全场景光照与时域重建

[离线对照台](outputs/Shanhai-Render-I.html) · [五机位验收与运行说明](work/engine1/README.md) · [技术研究](work/engine1/research.md)

在同一张洄水滩地图上使用相同的模型、贴图、动作和机位。按 1、2 切换原管线和新管线，按 3 拖动分界。进入自由行走，按空格可在途中停下来对照。V10 仍是稳定试玩版。

![谷口、林下和第三人称实拍，左侧 V10，右侧新管线](work/engine1/frames/compare.jpg)

## 狰 · 第五轮模型与画质

[打开九机位对照台](outputs/Shanhai-Zheng-V.html) · [看并排实拍](work/lab5/frames/compare.jpg) · [实现、复验与已知限制](work/lab5/README.md)

第四轮在左，第五轮在右。重做颅面、眼睑和鼻翼，连接肩胯与后腿蒙皮，调整毛流、尾穗和湿岸反光。在跨步和抬掌机位拖动滑杆，检查关节形变。独立样件，可玩版保留 V10。

![狰的第五轮实机头颈近景](work/lab5/frames/face-B.jpg)

## 狰 · 第四轮模型与画质对照

[原画与实时模型](outputs/Shanhai-Zheng-IV.html) · [离线研究手记 02](outputs/Shanhai-Research-II.html) · [手机看同机位实拍](work/lab4/frames/compare.jpg) · [实现和复测](work/lab4/README.md)

左为 V10，右为本轮模型。两版使用相同的山谷、补光和骨架输入。下载后本地打开 HTML，切换六个机位、灰模和原画。设备不支持 WebGL 2 时可看同条件离屏渲染。可玩版仍为 V10。

![实机对照，依次为头颈、全身、前掌](work/lab4/frames/compare.jpg)

第二期优先交付[模型研究与量测](research/02/quality/README.md)。生态组保留物种习性，动作组在没有道具的平地查收步和转向。工作台的开发、研究卡可分别评价。

## 研究手记 · 第一期

[离线手记与骨架接续试验](outputs/Shanhai-Research-I.html) · [狰的藏食石 · 观察推演](outputs/Shanhai-Observation.html) · [三岗研究与复核方法](research/README.md) · [开源样例和素材](research/library/README.md)

研究组分别查技术可行性、游戏设计和专业动作设计。下载后直接打开手记，比较狰从拍地接上挑的两种处理。工作台「研究组」可分别评价三份结论。样例与实验独立于 V10。

## 卷三 · 异兽动作与并行研发

[狰的动作台与五兽动作谱](outputs/Shanhai-Design-III.html) · [五兽设计稿](design/vol3/README.md) · [岗位交接与结论](work/lab3/README.md)

[前肢模型 A/B](outputs/Shanhai-Zheng-Lab.html) · [断岸投影](outputs/Shanhai-Shore-Lab.html) · [同机位局部对照](outputs/Shanhai-Camera-Lab.html)

下载后离线打开，或从本地工作台首页的开发组研究样件进入。狰可看七段骨架示意，五兽各有独立动作设计。开发组单独验证几何、镜头与场景。实验没有改变 V10 试玩。卷二的招式表只保留作历史参考。

## 启动

下载整个项目并解压。在 Mac 上双击 [Shanhai-Desk.command](outputs/Shanhai-Desk.command)。也可以从仓库根目录执行以下命令，使用 Python 3.9 或更新版。

```sh
python3 -B workbench/server.py
```

用浏览器打开 [本机工作台](http://127.0.0.1:57320/)。可查看各岗位交付、试玩最新版本和上一版、标记稳定版、提交评价和安排下一轮。每台设备的反馈单独存放，未跟进的意见会跨版本保留。详见[使用与交付说明](workbench/README.md)。

只试玩时可直接打开下载后的 [Shanhai-X.html](outputs/Shanhai-X.html)，无需启动服务。在山门按 **C** 观物，**0** 切换灰模。**T** 自由练习，**O** 跟拍，**P** 暂停后按 **U** 查看定格，**G** 换装。

## 实机与技术

![V10 离屏渲染的交锋画面](work/v10/review/tested/lock.png)

- [游戏工程](work/v10/Shanhai-X-src/README.md) · [骨架和动作](work/v10/Shanhai-X-src/MOTION.md) · [镜头](work/v10/Shanhai-X-src/CAMERA.md) · [架构](work/v10/Shanhai-X-src/Shanhai-Architecture.md)
- [十二秒离屏回放](outputs/Shanhai-X-preview.mp4) · [十二组材质对照](outputs/Shanhai-X-study.html) · [验收报告](outputs/Shanhai-X-Quality.md) · [固定岗位](outputs/Shanhai-X-Team.md)
- V10 已通过 63 项强制检查。首招收势脚滑仍超过 5 mm 目标，见 ST-02。离屏预览不代表具体设备帧率。

## 五兽三兵 · 卷二

[下载整本离线画册](https://raw.githubusercontent.com/pwzlyx/shanhai/main/outputs/Shanhai-Design-II.html) · [浏览 18 份制作稿](design/vol2/README.md) · [原画目录](design/vol2/art)

狰、蛊雕、夔、旋龟、长右各有原型、细部美术和技能动作三章。可在画册内暂停和拖动 21 招时间轴。巨剑「断岳」、唐刀「照汀」与弓箭「候雁」各有造型、动作和面对五兽的取舍。V10 可玩狰与断岳，其余为前期设计。

![夔 · 独足落雷动作意向](design/vol2/art/kui-action.png)

![装备 · 照汀](design/vol2/art/tangdao-weapon.png)

## 前期设计 · 卷一

[设定集 · 卷一](outputs/Shanhai-Design-I.html) · [异兽](design/Creatures.md) · [猎场](design/Environments.md) · [装备与玩法](design/Arsenal.md) · [美术交接](design/README.md)

[上一版 V9](outputs/Shanhai-IX.html) · [V9 源码](work/v9/Shanhai-IX-src/README.md)

设计提案独立于运行时。请将 HTML 文件下载到本地查看。Three.js 许可见 [LICENSE-three.txt](work/v10/Shanhai-X-src/LICENSE-three.txt)。