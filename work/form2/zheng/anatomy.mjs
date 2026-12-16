import * as T from 'three'
import {generate} from '../core/envelope.mjs'
import {zhengProfile} from '../profiles/zheng.mjs'
const {abs,sign,exp}=Math
const smooth=T.MathUtils.smoothstep
const bell=(x,w)=>exp(-x*x/(w*w))
function surface(x,y,z){
 const pale=(1-smooth(abs(x),.18,.53))*(1-smooth(y,1.45,1.88))
 return [x*.53-.19*(y-1.856)*sign(x),z*.294+.046*(y-1.856)+.063*x,.485+.268*pale,.146+.463*pale,.045+.359*pale]
}

// Fine planes sit on the extracted shell. The larger silhouettes and leg
// spacing are determined entirely by the anatomy above, prior to shading.
function planes(g){
 const p=g.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const centre=(.036+.031*z)*smooth(y,.372,2.193)
  const side=sign(x-centre),u=abs(x-centre)
  const lateral=smooth(u,.313,.749)
  const blade=z-.844+.766*(y-2.221)
  const triceps=z-.879-.568*(y-1.63)
  const ham=z+1.291+.441*(y-1.726)
  const ribs=bell(z-.041,.345)*bell(y-2.024,.43)
  const sculpt=.031*bell(blade,.104)*bell(y-2.245,.428)
   -.024*bell(blade+.228,.16)*bell(y-2.218,.448)
   -.035*bell(triceps-.118,.096)*bell(y-1.68,.342)
   +.03*bell(triceps+.075,.163)*bell(y-1.685,.316)
   -.031*bell(ham+.056,.13)*bell(y-1.798,.494)
   +.027*bell(ham-.191,.189)*bell(y-1.691,.484)
   +.009*ribs*Math.sin(26*(z-.43*y))
   -.015*bell(z-.971+.767*(y-.866),.059)*bell(y-.827,.325)
   -.016*bell(z+1.649-.526*(.666-y),.056)*bell(y-.597,.283)
  const groove=bell(x-centre,.113)*smooth(y,2.355,2.635)
  p.setXYZ(i,x+side*lateral*sculpt,y-.037*groove,z)
 }
}

export function musculature(root){
 const previous=root.getObjectByName('狰 · 肩胛、胸廓与前肢')
 for(const key of ['foreL.wrist','foreR.wrist','foreL.paw','foreR.paw','hindL.paw','hindR.paw']){
  root.getObjectByName(key).traverse(m=>{
   if(m.material?.name==='mane')m.visible=false
  })
 }
 const {geometry:g}=generate(zhengProfile(root),{surface,sculpt:planes})
 g.applyMatrix4(previous.matrixWorld.clone().invert())
 g.computeVertexNormals()
 g.computeBoundingBox()
 g.computeBoundingSphere()
 const length=g.attributes.position.count
 g.setAttribute('coatRegion',new T.Uint8BufferAttribute(new Uint8Array(length).fill(2),1))
 g.setAttribute('coatPart',new T.Uint8BufferAttribute(new Uint8Array(length),1))
 g.setAttribute('hairLayer',new T.Float32BufferAttribute(new Float32Array(length).fill(-1),1))
 g.setAttribute('hairWidth',new T.Int8BufferAttribute(new Int8Array(length),1,true))
 const mesh=new T.Mesh(g,previous.material)
 mesh.name=previous.name
 mesh.position.copy(previous.position)
 mesh.scale.copy(previous.scale)
 mesh.quaternion.copy(previous.quaternion)
 mesh.castShadow=mesh.receiveShadow=true
 mesh.userData.posed=true
 previous.parent.add(mesh)
 previous.removeFromParent()
 mesh.updateWorldMatrix(true,false)
 return mesh
}
