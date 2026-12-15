"""Build a self-contained, offline field guide. Requires Python 3.9+ and ffmpeg."""
import base64, html, json, re, subprocess
from pathlib import Path
D=Path(__file__).resolve().parent
V=D.parent
ROOT=V.parents[1]
def read(n):return (D/n).read_text(encoding="utf-8")
def jpg(stem):
    p=V.parent/'vol2'/'art'/(stem+'.png')
    data=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(p),'-frames:v','1','-q:v','3','-f','image2pipe','-vcodec','mjpeg','-'])
    return 'data:image/jpeg;base64,'+base64.b64encode(data).decode('ascii')
def inline(t):
    t=html.escape(t)
    t=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',t)
    t=re.sub(r'`(.+?)`',r'<code>\1</code>',t)
    return re.sub(r'\[([^\]]+)\]\(((?:https://|#)[^)\s]+)\)',lambda m:'<a '+('target="_blank" rel="noopener" ' if m[2].startswith('https:') else '')+'href="'+m[2]+'">'+m[1]+'</a>',t)
def render(text):
    table=False
    for l in text.splitlines()+['']:
        l=l.strip()
        if l.startswith('|'):
            tag='td' if table else 'th'
            if not table:
                yield '<div class="scroll"><table>'
                table=True
            if re.match(r'\|\s*:?-',l):continue
            cells=l.strip('|').split('|')
            yield '<tr>'+''.join('<'+tag+'>'+inline(c.strip())+'</'+tag+'>' for c in cells)+'</tr>'
            continue
        if table:
            yield '</table></div>'
            table=False
        if not l:continue
        h=re.match(r'^(#{2,4}) (.+)',l)
        tag='h'+str(len(h[1])) if h else 'p'
        yield '<'+tag+'>'+inline(h[2] if h else l)+'</'+tag+'>'
animals=dict(zheng='狰',gudiao='蛊雕',kui='夔',xuangui='旋龟',changyou='长右')
titles=['前身定向，后身分路','宽翼截势，角喙和足趾接力','一蹄换压，离岩放开全身','一片硬甲，两个不同步的末端','四耳分听，四肢轮换悬点']
topics=[('principles','设计方法','Principles'),('identity','独角与五尾','Zheng-Identity')]+[(k+'-moves',v,k.title()+'-Motion') for k,v in animals.items()]+[('character','模型研究','Character-Study')]
nav='<a href="#studio">动作台</a>'
articles=gallery=''
for i,(id,label,src) in enumerate(topics):
    nav+=f'<a href="#{id}">{label}</a>'
    t,body=read('../'+src+'.md').split('\n',1)
    figure=''
    animal=id.split('-')[0]
    if animal in animals or id=='identity':
        img=jpg('zheng-detail' if id=='identity' else animal+'-action')
        figure=f'<figure><img src="{img}" loading="lazy" alt="{label}原画"><figcaption>卷二原画　/　形体参考</figcaption></figure>'
        if id!='identity':
            gallery+=f'<a href="#{id}"><img src="{img}" loading="lazy" alt="{label}"><span>{label}　↗</span><small>{titles[i-2]}</small></a>'
    jumps='<a href="#studio">动作台</a>'
    if id=='zheng-moves':jumps+='<a href="#identity">独角与五尾</a>'
    if id=='identity':jumps+='<a href="#zheng-moves">五种基本动作</a>'
    jumps+='<a href="#'+topics[(i+1)%len(topics)][0]+'">下一章　→</a>'
    articles+=f'<article hidden class="sheet" id="{id}"><div class="articlehead"><div><div class="rubric">异兽动作谱　 /　{(i+1):02d}</div><h1>{inline(t[2:])}</h1><div class="jump">{jumps}</div></div>{figure}</div><div class="prose">'+''.join(render(body))+'</div><div class="articlehead"><div class="jump">'+jumps+'</div></div></article>'
moves={
'walk':['四拍走',1.2,0,'左后掌落下后，同侧前掌何时离开地面？'],
'run':['奔跑',0.6,0,'两次腾空的姿势不同。第一次拉长，第二次团起。'],
'swipe':['挥掌',1,2,'从正面看，右腕从体侧越过胸前。'],
'bite':['撕咬',1.8,0,'看鼻端与下颌之间的咬点。拖回 42 厘米，四只脚没有后滑。'],
'slam':['拍地',1.1,1,'比较 58% 和 72%。掌已贴地，胸口仍在下沉。'],
'horn':['独角上挑',1.4,0,'角随颅骨一起转。角背先向前，角尖随后翻起。'],
'lash':['五尾蛇探',1.9,4,'中尾最长，左右内尾斜出。两条外尾稳住髋，五条尾巴都不伸长。']}
segments=read('../Zheng-Motion.md').split('\n## ')+read('../Zheng-Identity.md').split('\n## ')
for (key,val),prefix in zip(moves.items(),['四拍走','快跑','单掌横挥','撕咬','单掌拍地','独角上挑','五尾蛇探']):
    section=next(s for s in segments if s.startswith(prefix))
    poses=[]
    labels={'horn':['低首之前','收颌压肩','角背领路','后腿送胸','上挑到顶','颈背回平'],'lash':['听身后','收起反弯','中尾弹直','左内尾跟出','右内尾跟出','三尾回收','五尾分层']}
    for line in section.splitlines():
        if re.match(r'^\| (?:\*\*)?\d+%',line):
            a,b,c=[x.strip() for x in line.strip('|').replace('**','').split('|')]
            phase,title=a.split('%',1)
            title=title.strip() or labels[key][len(poses)]
            poses.append([int(phase),title,b+'。'+c+'。'])
    assert len(poses)=={'walk':5,'lash':7}.get(key,6),(key,poses)
    val.append(poses)
doc=read('reader.html')
for k,v in dict(CSS=read('reader.css'),NAV=nav,GALLERY=gallery,CHAPTERS=articles,POSES=read('poses.js')+'\n'+read('signature.js')+'\n'+read('figure.js'),VIEWER=read('reader.js').replace('@@MOVES@@',json.dumps(moves,ensure_ascii=False))).items():
    doc=doc.replace('@@'+k+'@@',v)
assert '@@' not in doc
out=ROOT/'outputs'/'Shanhai-Design-III.html'
out.write_text(doc,encoding="utf-8")
print(out.name,out.stat().st_size,'bytes',doc.count('<table>'),'tables')
