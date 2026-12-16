# 章莪之狰 · 形体复核

先看[全身](../../../outputs/Shanhai-Form-I-Compare.html#tails)与[正面](../../../outputs/Shanhai-Form-I-Compare.html#front)，再检视[头颈](../../../outputs/Shanhai-Form-I-Compare.html#zheng)。两版沿用[原场景](../../visual1/README.md)与同一帧的四掌、五尾和头颈朝向。造型以[卷二三视图](../../../design/vol2/art/zheng-form.png)为参照。

- [躯干](index.mjs)沿用项目的 [V10 底模](../../v10/Shanhai-X-src/beast.js)、[第四轮雕形](../../lab4/character/sculpt.mjs)和[第五轮的胸廓与四肢](../../lab5/torso/body.mjs)。把原站姿固定在网格上，压窄前肩与后腿，区分肩胛、三角肌和肘后轮廓。调整腹线、膝和跗关节。未改变四掌接地点，五尾直接复用[原有曲线](../../visual1/zheng/tails.mjs)。
- [颅面](face.mjs)将眼睑、眼球与眼眶一起收窄。加厚颧部，调整角根连接和耳廓，重塑唇缘和下颌，增加两枚上犬齿及弯曲触须。上色后面颊、眼周和吻部与旧版差别较清楚。
- [花纹](coat.mjs)使用程序生成的环斑与碎斑。[毛发](fibres.mjs)随表面方向成绺。短毛、胡须和远处针毛仍会出现断续或噪点。深色毛发下肩胛轮廓容易消失。

用 `node work/form1/zheng/check.mjs` 检查可见几何的有效数值、独角、双犬齿、70 根触须、五个尾尖、四个掌底中心与毛条方向。四个掌底包围盒中心和原版记录差异小于 1 毫米。代码保留模型固定姿态，不包含新动作、运动中的皮毛变形或人兽交互。
