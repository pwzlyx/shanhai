# 通用渲染研究 01 · 镜头不动，画面为什么还会拖影

2026-12-15　技术研究岗　｜　核查 V10 与第五轮实验台，实测现有模型的投影位移。下文保留研发前的假设与证据。已落地的模块、对照与尚未达标项见[首轮验收](README.md)。

**建议保留 WebGL 2，先让不同场景共享光照、深度、运动与颜色的处理规则。** 第一关用灰球、粗糙度样球、薄叶、移动蒙皮和水面验收，无需继续改某只怪兽。

## 1　先解决运动样本的归属

我们固定[第五轮跨步机位](../lab5/stage.mjs)，在 1280 × 720 画面中按 60 Hz 比较 B 版第 33、34 帧。相机矩阵相同，仅靠它重投影会预测零位移。

| 几何 | 顶点数 | 移动超过 1 像素 | 位移中位数 | 第 95 百分位 |
| --- | ---: | ---: | ---: | ---: |
| 躯干蒙皮 | 22,802 | 21,969 | 3.94 px | 12.66 px |
| [逐帧改写的尾毛](../lab4/brush.mjs) | 56,250 | 50,835 | 2.92 px | 5.38 px |

这是 CPU 顶点投影，含被遮挡的点，不能把数量当成出错像素数。结论是移动骨骼、动态顶点都需要上一帧形状。只有刚体矩阵还不够。

[Guerrilla 的 Decima 讲义，第 39–43 页](https://www.advances.realtimerendering.com/s2017/DecimaSiggraph2017.pdf#page=39)记录了《地平线》1080p 方案的取舍。细植被、半分辨率运动矢量及缺失的速度数据让长期累积产生拖尾，团队只复用上一帧抗锯齿前的输入，拒绝历史时保留当前未锐化像素。

本项目可把这套双帧方法作为对照。先重投影静态背景，按上一帧深度排除遮挡变化和越界点。蒙皮、透明、水面缺少可靠速度时降低历史权重。再按 [AMD 的运动矢量与反应掩码说明](https://gpuopen.com/manuals/fsr_sdk/techniques/super-resolution-temporal/)统一当前到上一帧的方向，抖动只补偿一次。切镜、换场、变分辨率要清历史。用慢移、急停、前景移开三段录像，逐帧查边缘闪烁和旧轮廓残留。

## 2　让每束光只算一次

[V10](../v10/Shanhai-X-src/daylight.js)已有日光阴影、半球光与云投影，[水面](../v10/Shanhai-X-src/view.js)还会用镜像相机另绘一遍。第五轮给补光增加投影，但云层仍调制汇总后的直接光，补光也会随云变暗。[镜头后期](../lab5/lens.mjs)按六对深度差压暗合成颜色，直射和高光也受影响。

| 优先级 | 读到的工程做法 | 本项目怎样验证 |
| --- | --- | --- |
| P0　光照分层 | [Frostbite 2018 制作报告，第 5–13、39–40 页](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/gdc2018-precomputedgiobalilluminationinfrostbite.pdf)用低模代理预计算间接光，运行时结合法线和底色。[Filament §5.3](https://google.github.io/filament/main/filament.html)分开漫反射辐照度与预过滤镜面环境。 | 云只影响日光。逐项关掉半球光、旧天空反射和新探针，查暗室漏光、同一份天空重复照亮、粗糙表面的反射带宽。 |
| P1　近场遮挡 | [Intel XeGTAO 着色器](https://github.com/GameTechDev/XeGTAO/blob/master/Source/Rendering/Shaders/XeGTAO.hlsli)的 `XeGTAO_MainPass` 结合视空间位置、法线、深度边缘和双向地平角。 | 将视空间半径换算成像素，跨深度边缘拒绝混合。先只调制间接漫反射，开关遮挡时直射分量应不变。屏外与被挡物体仍靠场景数据。 |

## 3　颜色、负载和迁移

第五轮高档在纹理尺寸允许时将宽高各翻倍。720p 下仅一张 RGBA16F 颜色附件就从 7.03 增至 28.13 MiB。颜色线性合并四个样本，r180 的深度纹理默认最近邻，轮廓处应另核前景深度与覆盖率。统一底色的 sRGB 解码，法线、粗糙度、遮罩走线性数据。末端只做一次色调映射和输出编码。当前半浮点中间缓冲最终输出 sRGB，缺浮点扩展时回退 8 位。判断 [HDR 显示输出](https://developer.mozilla.org/en-US/docs/Web/API/GPUCanvasContext/configure)还要验证显示设备、画布配置和超白测试阶梯。

[Three.js 迁移指南](https://threejs.org/manual/pages/webgpurenderer)明确指出，现有 `ShaderMaterial` 和 `onBeforeCompile` 需要移植到节点材质与 TSL。先把资源格式、读写次序、历史失效和降级策略从具体材质中抽出。若真机分项计时确认多遍读写是瓶颈，再对同一组素材试做 WebGPU 计算通道。离线启动、画面一致性、低配回退及第 95 百分位帧时间都合格，再决定切换。[既有离屏记录](../lab5/frames/stats.json)使用 SwiftShader，只供图像回归。

<details>
<summary>在工程根目录复测投影，使用已有 Node 与 Three.js 环境</summary>

```sh
cd work && node --input-type=module <<'JS'
import * as T from 'three'
import {makePair,checkPose,lenses} from './lab5/stage.mjs'
const {B,comb}=makePair(),[x,y,z,h,v,span,fov]=lenses.stride
const camera=new T.PerspectiveCamera(fov,1280/720,.043,340)
const target=new T.Vector3(x,y,z),q=new T.Vector3()
camera.position.setFromSphericalCoords(.5*span/Math.tan(fov*Math.PI/360),Math.PI/2-v,h).add(target)
camera.lookAt(target)
camera.updateMatrixWorld()
function project(sample){
  checkPose(B,'stride',sample)
  comb()
  B.root.updateMatrixWorld(true)
  const groups=[[],[]]
  B.root.traverseVisible(m=>{
    if(!m.isMesh)return
    const n=m.geometry.attributes.position.count
    const group=m.isSkinnedMesh&&n===22802?groups[0]:m.name.includes('尾背披毛')?groups[1]:null
    if(group)for(let i=0;i<n;i++){
      m.getVertexPosition(i,q).applyMatrix4(m.matrixWorld).project(camera)
      group.push([q.x*640,q.y*360])
    }
  })
  return groups
}
const a=project(33),b=project(34)
a.forEach((points,k)=>{
  const d=points.map(([x,y],i)=>Math.hypot(x-b[k][i][0],y-b[k][i][1])).sort((x,y)=>x-y)
  console.log(d.length,d.filter(x=>x>1).length,d[Math.floor(.5*d.length)],d[Math.floor(.95*d.length)])
})
JS
```

</details>
