# 山海行 · 章莪山记

第一阶段只评单帧画质。山涧、行山者与独角五尾的狰共享同一片三维溪谷，人物与异兽分别出场。审看时先从背后看整幅画面，再转到侧面或贴近观察。三组样张都可以移动相机、更换光照和关闭景深。

[进入实景](../../outputs/Shanhai-Visions-I.html#back)　[新旧实机并排查看](../../outputs/Shanhai-Visions-I-Compare.html)　[返回项目](../../README.md)

![从行山者背后望向石拱桥](frames/back.jpg)

## 十个机位

| 画面 | 实机原图 | 先看哪里 |
| --- | --- | --- |
| [涧水穿林](../../outputs/Shanhai-Visions-I.html#forest) | [溪谷](frames/forest.jpg) · [临水](frames/creek.jpg) · [树下](frames/wood.jpg) | 顺着溪流看石桥和远山，贴近水面看树冠倒影，再检查根须、落叶、石块与苔藓的交界。 |
| [行山者](../../outputs/Shanhai-Visions-I.html#hunter) | [面容](frames/hunter.jpg) · [衣襟](frames/cloth.jpg) · [全身](frames/body.jpg) · [临涧背影](frames/back.jpg) | 背光下看肩带、发髻和靴底，正面看眉弓、眼角和下巴的短须。切换光照，检查肤色与布料是否依旧可信。 |
| [狰](../../outputs/Shanhai-Visions-I.html#zheng) | [头颈](frames/zheng.jpg) · [眼鼻](frames/eye.jpg) · [全身](frames/tails.jpg) | 从鼻梁绕到耳后看毛向，检查眼球反光与角根过渡。切换全身，观察肩背、掌底和五条尾巴的分离。 |

拖动旋转，右键平移，滚轮推拉。WASD 移动相机，Q、E 升降，按住 Shift 加大步幅。1、2、3 切换主题。0 或双击画面复位镜头和曝光，H 净屏，P 保存当前无界面 PNG。曝光、晨光与林荫、景深均可手动调整。

[单文件实景](../../outputs/Shanhai-Visions-I.html)约 89 MB，下载到本地后用支持 WebGL 2 的桌面浏览器打开。模型、材质和代码都已嵌入。首次载入需要解码和生成几何体，内存占用较高。实时渲染不可用时，页面会明确标出「实机静帧」，此时只能切换已保存的图像。

## 本轮画面判断

| 较早的实机画面 | 本轮实机画面 |
| --- | --- |
| ![渲染 05 洄水滩](../engine5/frames/path-B.jpg) | ![章莪山溪岸](frames/back.jpg) |
| ![渲染 05 行山者](../engine5/frames/portrait-B.jpg) | ![本轮人物](frames/hunter.jpg) |
| ![第五轮狰](../lab5/frames/face-B.jpg) | ![本轮狰](frames/zheng.jpg) |

旧图为 1280 × 720，本轮十张均由实机画布在 1920 × 1080 输出，未做图像后期。两版机位、光照、资产和分辨率都不同，比较仅用于判断整体方向。

- **山涧**　林下近景、桥洞和远山之间已有清晰的纵深。压低了晨光下水面的过亮反射，逆光处仍有成片亮斑。自由移动到河床下方或远离谷心会看见布景边界。
- **人物**　头部改用扫描形体，服装增加交领、绛色围领、缝线和玉环。复看时调整了发根过渡、背带与靴底接地。眼神固定，近看眼睑、发际和衣褶仍显僵硬，侧后方有局部穿插。
- **狰**　颊侧短绒和肩背长毛分区可见，侧面能分辨五个尾梢。强逆光下细须和毛尖仍有颗粒，极近处可见皮面与下颔的交界。

以 SALTLINE 为写实观感参照。以上判断供复看，画质是否达到目标留给玩家。V10 继续作为稳定试玩。没有接入跑动、战斗或人兽交互，也没有用这些静帧推断运动画质和游戏帧率。

## 实现与来源

- [光照与成像](light.mjs)将天空、环境反射、太阳投影、林间散射和景深组合到同一画面，最终用 ACES 色调映射输出。行山者与狰有额外补光。全景光源只参与受光与反射，远处能看到的山脊由[地形](hills.mjs)生成。
- [地表与水面](ground.mjs)按岸线混合落叶和河石，水面以平面反射配合波纹法线和视角变化。另有[接触阴影](contact.mjs)和[石拱桥](resources/bridge.mjs)。[河床与环境光](resources/river/README.md)、[岩石与倒木](resources/scans/README.md)、[林木与植被](forest/README.md)各自保留 Poly Haven 的原作者与文件来源。
- [人物造型与许可](hunter/README.md)记录 Lee Perry-Smith 扫描头部的来源、改形和署名，以及自制眉眼、发须与衣装的处理。旧版贴身衣物的动作检查入口保留在原版。
- [狰的形体与皮毛](zheng/README.md)沿用项目自制底模，重塑颅面与五尾，在固定姿势上生成定向毛条。旧版狰与原动作数据保持原样。

## 复核

从仓库根目录运行命令。构建使用 Node.js、Three.js 0.180.0 和 esbuild 0.28.1，依赖可安装在 work 目录。成品无需这些开发依赖。

```sh
node work/visual1/build.mjs
node work/visual1/check.mjs
node --test work/visual1/hunter/check.mjs
node work/visual1/zheng/check.mjs
```

静帧检查核对十张原图的尺寸和独立性，逐字节比对离线资源与四组新旧画面。模型检查核对贴图来源、眼部法线、坐标有效性、角、毛条、四掌与五个尾梢。观感复核请在工作台按镜头、环境、人物、狰和独立验收分别评价，附机位名与光照即可。
