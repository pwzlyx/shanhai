// Thin surfaces scatter sunlight towards the observer when backlit. The
// directional-light term already contains visibility, clouds, and shadows.
export function makeLeaves(materials){
 const enabled={value:false},thin=new Set(materials)
 const stats={materials:0}
 function install(mat){
  if(!thin.has(mat)&&mat.userData?.thinLeaf!==true)return
  const before=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'|sh-thin-v1'
  stats.materials++
  mat.onBeforeCompile=function(s,r){
   before.call(this,s,r)
   const needle='RE_Direct( directLight,'
   const start=s.fragmentShader.indexOf('getDirectionalLightInfo( directionalLight, directLight );')
   const i=start<0?-1:s.fragmentShader.indexOf(needle,start)
   if(i<0)return
   s.uniforms.thinEnabled=enabled
   s.fragmentShader='uniform bool thinEnabled;\n'+s.fragmentShader.slice(0,i)+`
    #if UNROLLED_LOOP_INDEX == 0
     if(thinEnabled){
      float forward=pow(max(0.,dot(normalize(vViewPosition),-directLight.direction)),5.);
      float back=max(0.,-dot(normal,directLight.direction));
      vec3 tint=sqrt(max(vec3(.0),diffuseColor.rgb))*vec3(.81,.76,.34);
      reflectedLight.directDiffuse+=tint*directLight.color*(.033+.176*forward)*(.13+.87*back);
     }
    #endif
    `+s.fragmentShader.slice(i)
  }
 }
 return {install,stats,set(on){enabled.value=on}}
}
