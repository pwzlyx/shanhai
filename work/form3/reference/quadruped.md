# 狰的形态参照 · 豹（Panthera pardus）

**最值得复查的是肘和膝的位置。** 用旧版 `form2/profiles/beast.mjs` 的 `beastProfile().joints`，左右分别取同侧关节在 y、z 平面上的距离，得到下表。比较同一条肢体的两段可以消去身长标尺的影响。

|量|原模型右侧|原模型左侧|豹侧拍个案|
|---|---:|---:|---:|
|肩关节至髋关节，米|2.397|2.405|0.740|
|肘腕距 / 肩肘距|0.901|0.909|1.093|
|膝跗距 / 髋膝距|0.893|0.891|1.197|

同样按肩髋距缩放，原模型肩肘段比该个案长约 57% 至 58%，膝跗段短约 6%。先核实肩部转轴是否过高、髋部是否取到关节中心，再对照肘膝位置。个案与模型姿势不同，以下数值用于排查比例，不能据此强制缩放骨骼。

## 围度标尺

Quinton Eugene Martins，2010，布里斯托大学博士论文 [The ecology of the leopard Panthera pardus in the Cederberg Mountains，第 3 章表 3.4](https://research-information.bris.ac.uk/ws/portalfiles/portal/34506234/535218.pdf#page=63)。南非野外捕获、镇静后测量，原表以厘米为单位。18 条记录去除标有 J、SA 的 4 条，余 10 雄、4 雌。第 5 章对 M6 有亚成年记载，另行剔除后 13 只的胸围比中位数仍为 0.51667。

按附录 2 的测量图例，颈、尾伸直，取鼻尖至尾尖的直线长减去骶部至尾尖长，记为 L。逐行核对 14 条均与表中体长一致。胸围 C 取紧贴前肢后方的一圈，颈围取紧贴颅后的一圈，头围沿耳前缘绕双颊。头弧长从颅后矢状嵴末端沿曲面量至鼻尖。各比值先逐只计算，再对升序数列取从零开始的下标 `(n−1)p` 线性插值。四分位数描述样本分散程度。

|比例|第 25 百分位|中位数|第 75 百分位|
|---|---:|---:|---:|
|C / L|0.496|0.517|0.530|
|颈围 / C|0.608|0.612|0.617|
|头围 / C|0.699|0.731|0.767|
|头弧长 / L|0.217|0.220|0.225|
|尾长 / L|0.636|0.670|0.686|

作者给出测量精度 ±1 cm。若 L 按两项相减保守取 ±2 cm，则每只分别取 `(C−1)/(L+2)` 和 `(C+1)/(L−2)` 的中位数为 0.500 和 0.534。这是误差敏感性试算。模型缺头时，`chestPerTorsoProxy` 采用 L 减头弧长作分母，混合了直线与弧长，仍包含颈部，不能用肩髋距代入。

## 肢段标尺

Lisa M. Day、Bruce C. Jayne，2007，[*Journal of Experimental Biology* 210, 642–654](https://doi.org/10.1242/jeb.02703)，[表 1](https://journals.biologists.com/jeb/article-pdf/210/4/642/1261992/642.pdf#page=2)与[表 3](https://journals.biologists.com/jeb/article-pdf/210/4/642/1261992/642.pdf#page=4)。只取豹一列，1 只、39 kg。作者在皮毛表面贴关节点标记，以 30 Hz 侧拍。步态分析含 3 步，形态长度取单步内二维测量的平均值。关节投影受体轴转动、皮肤滑移影响，无个体间误差估计。

取同侧肩髋投影距 D，前肢各段合计为 D × 57/74，后肢为 D × 76/74。由表 3 前、后肢各自的百分比计算关节间长度。模型分别对应肩、肘、腕和髋、膝、跗关节（`hock`）。末端掌跖趾关节和趾尖需另定位，旧版 `Pad` 转轴及 `Toe` 接触网格中心只能作代理。肩峰到地面的高度、脊柱弧长均不适合作 D。

## 接入与复核

从同目录 [quadruped.mjs](./quadruped.mjs) 导入函数。各参数均用米。两组样本相互独立，不推算 L 与 D 的固定换算率。

```js
import {leopardTargets, leopardLimbTargets, ellipticHalfWidth, ellipseGirth} from './quadruped.mjs'
const {chestM} = leopardTargets(1.2)             // 各围度分别用相对 L 的中位数
const half = ellipticHalfWidth(chestM, .24)     // 示例假设胸深 0.24 m，得到半宽约 0.0747 m
console.log(ellipseGirth(half, .24))            // 约 0.62 m
console.log(leopardLimbTargets(.74).forearmM)   // 约 0.214 m
```

胸围不能唯一确定胸深和胸宽。先由侧面独立确定背腹全高，再从周长反求椭圆初值，写入 `sections` 的半宽。网格生成后沿胸椎局部切线的法平面切片，避开前肢与长毛，量取躯干闭环凸包周长近似软尺绕行，另报背腹高与横宽。原始测量没有给出横截面、腹围或肩高数值。另核查了 [Indian Zoo Year Book X (2025)，表 2.1](https://cza.nic.in/uploads/documents/publications/english/IZYB_2025.pdf#page=159)，其腹围汇总均值 89.97 cm 低于所列范围下限 90 cm，也低于两个性别分组均值，暂不采纳。

**来源与使用边界**　论文封面注明 [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/)，第三方图像可能另有权利。期刊原件标明 The Company of Biologists 出版，未见明示开放复用许可。此处仅记录少量测量事实、独立计算结果及原创函数，不附原表、图像、模型或论文文件。未对研究样本进行三维扫描复验。
