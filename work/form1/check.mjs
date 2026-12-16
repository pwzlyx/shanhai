// Run with node work/form1/check.mjs. Only dress() is built. Units are metres.
import {ok} from 'node:assert/strict'
import * as T from 'three'
import {dress} from './anatomy.mjs'

const next=h=>h%3===2?h-2:h+1
const V=()=>new T.Vector3()
const errors=[]
function expect(value,message){if(!value)errors.push(message)}

// A directed edge is addressed by its starting corner in the index buffer.
// Opposite edges let us walk both a vertex fan and an exact horizontal cut.
function topology(mesh,label){
  const g=mesh.geometry,{position:p,normal:n}=g.attributes,f=g.index?.array
  ok(p?.itemSize===3&&n?.itemSize===3&&p.count>3,'缺少位置或法线')
  ok(f?.length>0&&f.length%3===0,'三角形索引无效')
  for(const [key,a] of Object.entries(g.attributes))
    ok(a.count===p.count&&a.array.every(Number.isFinite),key+' 非有限或长度错误')
  ok(f.every(i=>Number.isInteger(i)&&i>=0&&i<p.count),'越界索引')
  g.computeBoundingBox()
  const center=g.boundingBox.getCenter(V()),diagonal=g.boundingBox.getSize(V()).length()
  const edges=new Map(),twins=new Int32Array(f.length).fill(-1)
  const first=new Int32Array(p.count).fill(-1),normalSum=new Float64Array(3*p.count)
  const a=V(),b=V(),c=V(),face=V(),v=V(),mean=V()
  let area=0,volume=0,minArea=Infinity,minFaceDot=1,cornerWarnings=0,worstDot=1,worstCorner
  for(let i=0;i<f.length;i+=3){
    a.fromBufferAttribute(p,f[i]);b.fromBufferAttribute(p,f[i+1]);c.fromBufferAttribute(p,f[i+2])
    face.crossVectors(b.sub(a),c.sub(a))
    const areaHere=face.length()*.5
    ok(areaHere>diagonal*diagonal*1e-13,'三角形 '+i/3+' 退化，面积 '+areaHere)
    minArea=Math.min(minArea,areaHere);area+=areaHere
    volume+=face.dot(a.sub(center))/6
    mean.setScalar(0)
    for(let h=i;h<i+3;h++){
      const x=f[h],y=f[next(h)],id=Math.min(x,y)*p.count+Math.max(x,y)
      first[x]=h
      const other=edges.get(id)
      if(other===undefined)edges.set(id,h)
      else{
        ok(twins[other]===-1,'边 '+x+'–'+y+' 超过两个相邻面')
        ok(f[other]===y&&f[next(other)]===x,'共边 '+x+'–'+y+' 的两个面同向')
        twins[other]=h;twins[h]=other
      }
      normalSum[3*x]+=face.x;normalSum[3*x+1]+=face.y;normalSum[3*x+2]+=face.z
      v.fromBufferAttribute(n,x);mean.add(v)
      const dot=face.dot(v)/(2*areaHere)
      if(dot<=0)cornerWarnings++
      if(dot<worstDot){worstDot=dot;worstCorner=[i/3,x]}
    }
    minFaceDot=Math.min(minFaceDot,face.dot(mean.normalize())/(2*areaHere))
  }
  ok(twins.every(i=>i>=0),'存在未闭合的边，首个半边 '+twins.indexOf(-1))
  ok(first.every(i=>i>=0),'存在游离顶点')
  ok(Number.isFinite(area)&&Number.isFinite(volume)&&volume>0,'总面积或有向体积异常，检查整体绕序')
  // Shared smooth normals may disagree with one face at a sharp crease.
  // Every face centre and every area-weighted vertex normal must face out.
  expect(minFaceDot>0,label+' 面中心法线反向，最小点积 '+minFaceDot)
  const seen=new Uint8Array(f.length)
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(n,i)
    ok(Math.abs(v.length()-1)<1e-5,'顶点 '+i+' 法线长度不为一')
    ok(v.dot(mean.fromArray(normalSum,3*i).normalize())>.9999,'顶点 '+i+' 法线偏离邻接面的面积加权方向')
    let h=first[i]
    do{
      ok(!seen[h]&&f[h]===i,'顶点 '+i+' 邻接环异常')
      seen[h]=1;h=next(twins[h])
    }while(h!==first[i])
  }
  ok(seen.every(Boolean),'存在只在一点相连的多个面扇，顶点 '+f[seen.indexOf(0)])
  const reached=new Uint8Array(f.length/3),queue=[0]
  reached[0]=1
  for(let i=0;i<queue.length;i++){
    const start=queue[i]
    for(let h=start;h<start+3;h++){
      const tri=Math.floor(twins[h]/3)
      if(!reached[tri]){reached[tri]=1;queue.push(3*tri)}
    }
  }
  ok(queue.length===reached.length,'存在独立的面片或封闭壳')
  const chi=p.count-edges.size+f.length/3
  expect(chi===2,label+' 欧拉数 '+chi+'，预期单一闭合无孔外壳')
  console.log(label,{V:p.count,E:edges.size,F:f.length/3,chi,areaM2:+area.toPrecision(7),
    minFaceM2:+minArea.toPrecision(4),volumeM3:+volume.toPrecision(7),minFaceDot:+minFaceDot.toFixed(4)})
  if(cornerWarnings)console.warn(label,'折角提示',cornerWarnings,'处角法线与单面夹角 ≥90°，最小点积',
    +worstDot.toFixed(4),'面/点',worstCorner,'位置',v.fromBufferAttribute(p,worstCorner[1]).toArray().map(t=>+t.toFixed(5)))
  return {f,p,twins,center,area,volume}
}

// Follow actual triangle-plane intersections, not a count of vertex clusters.
// Each ascending crossing exits the same triangle via its descending crossing.
function sections({p,f,twins},y,side){
  const used=new Uint8Array(f.length),rings=[]
  for(let start=0;start<f.length;start++){
    if(used[start]||p.getY(f[start])>=y||p.getY(f[next(start)])<y)continue
    let h=start,x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,count=0
    do{
      ok(!used[h],'截线未闭合')
      used[h]=1
      const a=f[h],b=f[next(h)],t=(y-p.getY(a))/(p.getY(b)-p.getY(a))
      const x=(p.getX(a)*(1-t)+p.getX(b)*t)*side,z=p.getZ(a)*(1-t)+p.getZ(b)*t
      x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1)
      count++
      const j=next(h)
      h=twins[p.getY(f[next(j)])<y?j:next(j)]
    }while(h!==start)
    ok(count>=3&&x1>x0&&z1>z0,'退化截线')
    rings.push({x0,x1,z0,z1})
  }
  return rings
}

function fingers(data,side,label){
  // Offsets below the palm reference at y=.831. Test the webbing, thumb,
  // proximal joints and distal lengths on both translated, mirrored gloves.
  const probes=[[-19,1],[20,2],...[41,42,43,44,45,46,47,48].map(mm=>[mm,5]),
    [52,4],[56,4],[60,4],[63,4],[70,3],[76,3],[88,1]]
  let minGap=Infinity,thumbGap=Infinity
  const counts=[]
  for(const [depth,total] of probes){
    const y=(831-depth)/1000,loops=sections(data,y,side),where=label+' y='+y
    counts.push(loops.length)
    expect(loops.length===total,where+' 指掌截面环数 '+loops.length+'，预期 '+total)
    if(loops.length!==total||total<3)continue
    if(total===5){
      loops.sort((a,b)=>a.x0-b.x0)
      const thumb=loops.shift(),gap=Math.min(...loops.map(t=>t.x0))-thumb.x1
      thumbGap=Math.min(thumbGap,gap)
      expect(gap>.004,where+' 拇指未与四指对向分开')
    }
    loops.sort((a,b)=>a.z0-b.z0)
    for(let j=0;j<loops.length;j++){
      const {z0,z1}=loops[j]
      expect(z1-z0>.007&&z1-z0<.032,where+' 指宽超出 7–32 mm')
      if(j===0)continue
      const gap=z0-loops[j-1].z1
      if(total===4)minGap=Math.min(minGap,gap)
      expect(gap>(total===4?.001:0),where+' 指间投影净距不足，间距 '+(gap*1000).toFixed(3)+' mm')
    }
  }
  console.log(label,'横切环数',counts.join(' '),'四指段最小 Z 间距 mm',+(minGap*1000).toFixed(3),
    '拇指最小 X 间距 mm',+(thumbGap*1000).toFixed(3))
}

const group=new T.Group()
dress(group,new T.MeshStandardMaterial(),new T.MeshStandardMaterial())
const clothes=group.children.filter(c=>c.name==='连肩衣身'),gloves=group.children.filter(c=>c.name==='连掌手套')
ok(clothes.length===1&&gloves.length===2,'需要一件连肩衣身和两只连掌手套')
const pair=new Map()
for(const mesh of [...clothes,...gloves]){
  let label=mesh.name
  try{
    const hand=gloves.includes(mesh)
    const side=hand?Math.sign(mesh.geometry.attributes.position.getX(0)):0
    if(hand)label+=side<0?' (−X)':' (+X)'
    const data=topology(mesh,label)
    if(hand){
      ok(data.center.x*side>0&&!pair.has(side),'左右手位置异常')
      pair.set(side,data)
      fingers(data,side,label)
    }
  }catch(e){errors.push(label+' '+e.message)}
}
if(pair.size===2)for(const key of ['area','volume']){
  const a=pair.get(-1)[key],b=pair.get(1)[key]
  expect(Math.abs(a-b)<1e-5*Math.max(a,b),'左右手套 '+key+' 不一致')
}
if(errors.length){
  for(const error of errors)console.error('FAIL',error)
  process.exitCode=1
}else console.log('PASS 衣身和两只手套均为单一闭合无孔外壳，共边、绕序、法线、掌指横切通过。')
