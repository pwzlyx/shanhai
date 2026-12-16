import * as T from 'three'
import {whiskers} from '../../lab4/character/whiskers.mjs'

// Keep the pupils and all their lid rings fixed. Carry the lips, pads,
// nostrils and whisker follicles through the same deformation in head space.
export function sculpt(root){
 const head=root.getObjectByName('独角')
 const p=new T.Vector3()
 const ease=T.MathUtils.smoothstep
 const inverse=head.matrixWorld.clone().invert()
 head.traverseVisible(m=>{
  if(!m.isMesh||m.material.name==='iris'||m.material.name==='horn')return
  if(m.userData.groom)return
  const g=m.geometry,a=g.attributes
  const from=new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld)
  const back=from.clone().invert()
  for(let i=0;i<a.position.count;i++){
   p.fromBufferAttribute(a.position,i).applyMatrix4(from)
   const {x,y,z}=p,u=Math.abs(x)
   const snout=ease(z,.34,.91)*(1-ease(y,-.061,.114))
   const pad=ease(z,.36,.82)*ease(u,.096,.234)*(1-ease(y,-.087,.025))
   const ear=a.coatRegion?.getX(i)===4?ease(y,.324,.85):0
   p.y+=-.056*snout+.016*pad+.053*ear
   const hollow=ease(u,.37,.58)*ease(z,.05,.37)*(1-ease(y,.015,.157))*ease(y,-.37,-.11)
   p.x*=1+.046*pad-.055*ear-.126*hollow
   p.z+=.018*snout+.028*ear-.021*hollow
   p.applyMatrix4(back)
   a.position.setXYZ(i,p.x,p.y,p.z)
  }
  a.position.needsUpdate=true
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
 })
 whiskers(head.getObjectByName('狰 · 触须'),head.getObjectByName('狰 · 颧弓、眼眶、吻部'))
}

function replaceShader(material,key,transform){
 const previous=material.onBeforeCompile
 material.customProgramCacheKey=()=>key
 material.onBeforeCompile=function(s,r){
  previous.call(material,s,r)
  s.fragmentShader=transform(s.fragmentShader)
 }
}

// Vary specular width across the soft wing, the wet nasal plane and the
// nostril recess. The tiny anterior surface of the eye reflects the same
// surroundings as the rest of the scene when the HDR map is available.
export function optics(root){
 const head=root.getObjectByName('独角')
 // Under MSAA an edge sample of a subpixel horn ring can evaluate an
 // extrapolated, slightly negative colour at the pixel centre. Prevent
 // sqrt of this value from contaminating the HDR resolve and lens filter.
 const horn=head.children
  .flatMap(node=>node.children).find(m=>m.material?.name==='horn').material
 replaceShader(horn,'visual1-zheng-keratin',source=>source
  .replace('sqrt(vColor.r)','sqrt(clamp(vColor.r,0.,1.))')
  .replace('normal=zdNormal;',`
    if(any(isnan(zdNormal))||any(isinf(zdNormal)))zdNormal=zdN;
    normal=zdNormal;`))
 const cornea=head.getObjectByName('狰 · 角膜').material
 replaceShader(cornea,'visual1-zheng-cornea',source=>source
  .replace('vec2(1.,.768)','vec2(1.,.852)')
  .replace('.243-pupilAA,.259+pupilAA','.298-pupilAA,.317+pupilAA')
  .replace('vec3(.702,.339,.070)','vec3(.671,.394,.105)')
  .replace('vec3(.278,.093,.021)','vec3(.212,.114,.041)')
  .replace('float meniscus=',`
   #ifdef USE_ENVMAP
    vec3 skyImage=getIBLRadiance(viewEye,cornea,.067);
    windowEye=windowEye*.44+min(vec3(8.),skyImage)*(.113+fresEye)*openingEye;
   #endif
   float meniscus=`))
 const nose=head.children.find(m=>m.material?.name==='wet').material
 replaceShader(nose,'visual1-zheng-dermis',source=>source
  .replace('(.76-.12*zdWing)','(.96-.16*zdWing)')
  .replace('vec3(1.11,.988,.812)','vec3(.665,.714,.668)')
  .replace('zdSample.a+.012+.122*zdWing,.232,.62','zdSample.a+.127+.091*zdWing,.394,.69')
  .replace('totalSpecular*zdOuter*(1.-.16*zdWing)','min(totalSpecular,vec3(.48,.436,.403))*zdOuter*(.59-.11*zdWing)'))
}
