# 第一阶段 · 共用模型生成

[行山者](../../outputs/Shanhai-Model-Lab.html#human) · [狰](../../outputs/Shanhai-Model-Lab.html#zheng) · [完整角色](../../outputs/Shanhai-Form-II.html#tails) · [原画布对照](../../outputs/Shanhai-Form-II-Compare.html#body)

本阶段先回答一个问题。把站立的双足体型换成脊柱近水平的四足体型，改骨长、关节角和肌束半径，能否沿用同一套计算，重新得到连通的表皮和可用的材质？

两种体型已经跑通静态生成与导出。当前基础形体只覆盖躯干和四肢，头颈附件、五尾、服饰和毛发属于完整角色样例。画质和解剖准确性仍待复验。

## 直接复验

下载单个 Shanhai-Model-Lab.html，使用支持 WebGL 2 的浏览器打开。模型在本地生成，可拖动旋转、滚轮缩放、右键平移。改动形体控件后松开，等待重建结束。

1. 先选「肌束」并叠加骨架，按「右肘屈曲 20°」。对照橙红、青色标记和右腕位移。切到「表皮」，看轮廓能否跟随，左侧是否受牵连。
2. 还原形体，改变脊柱首段长度，观察躯干截面与肩带的关系。切换至狰，保留相同的形体控件设置，检查另一种骨架。
3. 关闭骨架，选择「材质」，轮换斜纹布、毛料、皮革、铜合金，分别调节粗糙度、磨损和湿润。这里用单一基材覆盖整个基础形体，便于观察纹理尺度和曲面映射。
4. 保存 JSON 配方和静态 GLB。配方包含完整体型数据，可以修改后通过下方命令重建。GLB 导出当前姿势和选定材质，即使当前查看的是骨架层也一样。

## 四项工作如何接到一起

| 方向 | 共用代码与输入 | 还要解决的问题 |
| --- | --- | --- |
| 几何建模 | [envelope.mjs](core/envelope.mjs) 对胸腹和骨盆截面的半径平方作三次插值，把肌束形体融合到同一隐式场，交由 [volume.mjs](../form1/volume.mjs) 提取带索引的单一表面，交替平滑并重算法线。 | 闭合无法证明肩胛、胸廓和髋部形状准确。采样间距会影响窄缝和浅凹槽，尚缺与目标三视图逐截面的误差测量。 |
| 形体塑造 | [rig.mjs](core/rig.mjs) 按父子关系解算关节。附着点跟随各自的骨段，肌束两端移动后，横向半径按原长与现长之比的平方根调整。脊柱骨点带动截面中心。 | 近似保持单束的长度与截面积乘积。合并后的总体积、肌肉滑动、受力和皮下脂肪没有物理求解。平行截面只适合有限幅度的轴向变形。 |
| 材质生成 | [relief.mjs](core/relief.mjs) 用同一周期微结构生成颜色、切线法线及粗糙度和金属度贴图。[material.mjs](core/material.mjs) 按遮蔽、伸缩和暴露程度调节磨损、吸水、绒光与表层反射。[charts.mjs](core/charts.mjs) 按主法线分区，基准每 20 厘米平铺一次。 | 512² 纹理为程序生成，尚未用实物测量数据标定。分区边界可能出现纹理方向变化，GLB 中磨损和粗糙度部分使用平均值，和实时着色有差别。 |
| 资产生产 | [asset.mjs](core/asset.mjs) 供浏览器与[命令行](produce.mjs)共同调用。[export.mjs](core/export.mjs) 输出带三张内嵌 PNG 的静态 GLB。人体和四足体型通过数据切换。 | 换姿势会重新采样，顶点数可能改变。导出不含蒙皮、动画、毛发或头部附件。大幅姿态仍需重拓扑和独立的动态变形验证。 |

## 复用与数据约定

[双足数据](profiles/human.mjs)包含 26 根骨段、60 个肌束及支撑体。[四足数据](profiles/zheng.mjs)通过[静止骨架](profiles/beast.mjs)读取狰的骨点，含 21 根骨段、110 个肌束及支撑体。肌束的附着位置、横截面和融合范围由作者设定，支撑体包含掌垫、关节等。数量不能等同于真实解剖肌肉数。

新增体型时先从完整配方修改数据。坐标单位为米，Y 向上，Z 向前，右侧按项目约定为 +X。所有骨段组成单根树，肌束以两个骨段名和绑定空间坐标 a、b 标记附着点。sections 每行依次为轴向位置、另一轴的上界和下界、横向半宽。axis 取 y 或 z，axisJoints 沿轴递增。局部旋转按 XYZ 欧拉角给出，单位为弧度。界面预设使用 spine、forearmR 和 wristR 作为控件目标，命令行可使用其他骨段名。

在仓库根目录运行。复验环境为 Node.js 25.5.0、Three.js 0.180.0、esbuild 0.28.1。仅第一次准备构建依赖需要包管理器。发布的三个离线页面无需安装。

```sh
npm install --prefix work --no-save --no-package-lock three@0.180.0 esbuild@0.28.1
node work/form2/produce.mjs human outputs/human.glb
node work/form2/produce.mjs zheng outputs/zheng.glb
node work/form2/produce.mjs shanhai-human.json outputs/variation.glb
node --test work/form2/core/*check.mjs work/form2/hunter/*check.mjs work/form2/produce-check.mjs
node work/form2/check.mjs
node work/form2/zheng/check.mjs
node work/form2/measure.mjs
node work/form2/build-lab.mjs
node work/form2/build.mjs
node work/form2/verify.mjs
```

第三条生成命令读取从页面保存到仓库根目录的配方。生成器允许调整配方内的关节、肌束、截面、采样步长和材质。保持 id 不变也能创建新体型。输出目录须存在，成功时原子替换同名文件。

## 验收记录

| 观察项 | 行山者 | 狰 |
| --- | ---: | ---: |
| 中性表皮三角面 | 73,828 | 263,268 |
| 右肘转动 −0.35 弧度后的右腕骨点位移 | 97.45 mm | 315.46 mm |
| 同一输入下，固定纵切面上表皮前沿的 Z 向位移 | 108.72 mm | 242.72 mm |
| 对侧同一测法的位移 | 0 mm | 0 mm |
| 旧斜投影下归一化 UV 面积比小于 0.1 的三角面 | 4,234 | 22,989 |
| 新投影下低于同一阈值的三角面 | 0 | 0 |

[闭合性测试](core/envelope-check.mjs)检查中性、屈肘和脊柱首段分别缩短与伸长 4% 的网格。八张表皮均为单连通闭壳，逐边配对和顶点邻域通过。表皮位移取静止腕点 X 处、低于肘点一个采样格的前沿，骨点位移取三维直线距离，二者口径不同。界面的 20° 与测试的 −0.35 弧度略有差异。

[边界测试](core/range-check.mjs)覆盖两套体型共 32 组控件极值组合，检查连通性、有限坐标和点面数量关系。[材质投影测试](core/charts-check.mjs)按三角形计算 UV 面积除以三维面积及每米重复次数的平方。拆分 UV 边界只发生在闭壳验收之后，位置、法线和掩码不变。[生产测试](produce-check.mjs)核对预设和等价 JSON 的输出字节，检查编辑后的配方确实进入生成器。

完整角色仍由专用模块装配。行山者的上衣读取肌束场，手套定位读取腕部骨链，部分衣料复用分层材质。狰的躯干和四肢使用同一曲面生成器，毛皮仍用原有专用着色。对照中的新旧版还含本轮前期的服装和造型变化，不能把全部差异归因于生成器。狰前肘截面变宽、肩腰宽比变小，普通视距仍有圆块感。对照页以 12 个机位的 48 张 1920 × 1080 原始 WebGL 画布打包，按 B 交替、G 切换灰模。

完整样例沿用 Lee Perry-Smith / Infinite-Realities 的头部扫描和 Morgan McGuire、Guedis Cardenas、Keijiro Takahashi 的转换成果。详见[来源与调整](../visual1/hunter/README.md)、[扫描许可](hunter/LICENSE-scan.txt)和[场景素材](../visual1/README.md)。稳定试玩 V10 保持原样。
