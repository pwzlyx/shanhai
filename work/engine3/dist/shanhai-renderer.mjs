// ../engine2/core/index.mjs
import * as T12 from "three";

// ../engine1/sun.mjs
import * as T from "three";
function makeSunCache(scene, direction, options = {}) {
  const { resolution: resolution2 = 2048, span = 43, soft = false, center = [0, 0, 0] } = options;
  const origin = new T.Vector3().fromArray(center);
  const ortho = new T.OrthographicCamera(-span, span, span, -span, 1, 158);
  ortho.position.copy(direction).normalize().multiplyScalar(82).add(origin);
  ortho.lookAt(origin);
  ortho.updateMatrixWorld();
  const map = new T.WebGLRenderTarget(resolution2, resolution2, {
    depthTexture: new T.DepthTexture(resolution2, resolution2, T.UnsignedIntType),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter
  });
  const u = {
    eSunMatrix: { value: new T.Matrix4().multiplyMatrices(ortho.projectionMatrix, ortho.matrixWorldInverse) },
    eSunDepth: { value: map.depthTexture },
    eSunOn: { value: 0 },
    eForward: { value: 0 }
  };
  const casters = [], cache = new T.Scene(), materials = /* @__PURE__ */ new Map(), visited = /* @__PURE__ */ new WeakSet();
  scene.updateMatrixWorld(true);
  scene.traverseVisible((node) => {
    const m = node.material;
    if (!node.isMesh || node.isSkinnedMesh || node.isInstancedMesh && !soft || node.userData.water || node.castShadow && !soft || !(m?.isMeshStandardMaterial || m?.isMeshLambertMaterial) || m.transparent || !m.depthWrite) return;
    if (soft && node.castShadow) casters.push(node);
    const cut = m.alphaTest > 0 && m.map, key = cut ? m : null;
    if (!materials.has(key)) {
      const depth = new T.MeshDepthMaterial({
        side: T.DoubleSide,
        depthPacking: T.BasicDepthPacking,
        map: cut ? m.map : null,
        alphaTest: cut ? m.alphaTest : 0
      });
      depth.colorWrite = false;
      materials.set(key, depth);
    }
    const proxy = node.isInstancedMesh ? new T.InstancedMesh(node.geometry, materials.get(key), node.count) : new T.Mesh(node.geometry, materials.get(key));
    if (node.isInstancedMesh) proxy.instanceMatrix.copy(node.instanceMatrix);
    proxy.matrixAutoUpdate = false;
    proxy.matrix.copy(node.matrixWorld);
    cache.add(proxy);
  });
  const shared = `
  uniform sampler2D eSunDepth;
  uniform mat4 eSunMatrix;
  uniform float eSunOn,eForward;
  float eSunTest(vec3 p){
   vec3 clip=(eSunMatrix*vec4(p,1.)).xyz;
   vec3 tc=clip*.5+.5;
   float fade=1.-smoothstep(.93,.999,max(abs(clip.x),abs(clip.y)));
   if(fade<=0.)return 1.;
   vec2 inv=vec2(1./${resolution2}.);
   ${soft ? `
   // A short blocker search estimates the penumbra in light-space metres.
   // Use the same footprint under camera motion, including the reflection pass.
   float blocked=0.,separation=0.;
   vec2 tap=vec2(.91,.415);
   mat2 rotor=mat2(-.73737,.67549,-.67549,-.73737);
   for(int i=0;i<6;i++){
    float d=tc.z-texture2D(eSunDepth,tc.xy+tap*inv*(1.4+float(i)*.71)).r;
    float hit=step(.0013,d);
    separation+=hit*d;blocked+=hit;tap=rotor*tap;
   }
   float radius=clamp(.84+(separation/max(blocked,1.))*157.*.012*${resolution2.toFixed(1)}/${(2 * span).toFixed(2)},.84,5.8);
   float lit=0.;
   for(int i=0;i<13;i++){
    vec2 delta=tap*inv*radius*sqrt((float(i)+.1)/13.);
    float z=texture2D(eSunDepth,tc.xy+delta).r;
    lit+=smoothstep(-.00025,.00025,z-tc.z+.00018+radius*.00006);
    tap=rotor*tap;
   }
   return mix(1.,lit/13.,fade);
   ` : `
   float lit=0.;
   for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    float z=texture2D(eSunDepth,tc.xy+vec2(float(i),float(j))*inv).r;
    lit+=smoothstep(-.00052,.00052,z-tc.z+.00029);
   }
   return mix(1.,lit/9.,fade);
   `}
  }
 `;
  const at = "getDirectionalLightInfo( directionalLight, directLight );";
  const chunk = T.ShaderChunk.lights_fragment_begin;
  if (!chunk.includes(at)) throw Error("Lighting interface changed");
  const expanded = chunk.replace(at, at + `
   #if UNROLLED_LOOP_INDEX == 0
    if(eSunOn>.5){
     vec3 ePosition=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
     vec3 eNormal=(vec4(normal,0.)*viewMatrix).xyz;
     directLight.color*=eSunTest(ePosition+${soft ? (span * 1.72 / resolution2).toFixed(6) : ".044"}*eNormal);
    }
   #endif
 `);
  function install(m) {
    if (Array.isArray(m)) {
      m.forEach(install);
      return;
    }
    if (!(m?.isMeshStandardMaterial || m?.isMeshLambertMaterial) || visited.has(m)) return;
    visited.add(m);
    const fn = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + "|light-cache-1";
    m.onBeforeCompile = function(s, r) {
      fn.call(this, s, r);
      Object.assign(s.uniforms, u);
      const original = s.fragmentShader;
      const cloud = original.includes("float rainKey=") && original.includes("reflectedLight.directDiffuse*=rainKey;");
      let lighting = expanded;
      if (cloud) {
        lighting = lighting.replace("if(eSunOn>.5){", `
     if(eForward>.5){
      vec3 pp=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec2 plane=pp.xz-pp.y*valleySun.xz/valleySun.y;
      vec2 cc=mat2(.94,.34,-.34,.94)*plane*vec2(.027,.018)+cloudOffset;
      directLight.color*=.49+.57*smoothstep(.04,.94,texture2D(cloudField,cc).r);
     }
     if(eSunOn>.5){`);
        s.fragmentShader = original.replace("reflectedLight.directDiffuse*=rainKey;", "if(eForward<.5)reflectedLight.directDiffuse*=rainKey;").replace("reflectedLight.directSpecular*=rainKey;", "if(eForward<.5)reflectedLight.directSpecular*=rainKey;");
      }
      s.fragmentShader = shared + s.fragmentShader.replace("#include <lights_fragment_begin>", lighting);
      if (!m.transparent && m.blending === T.NormalBlending) {
        s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `
     #include <opaque_fragment>
     if(eForward>.5){
      vec3 wL=vec3(.2126,.7152,.0722);
      gl_FragColor.a=clamp(dot(wL,reflectedLight.indirectDiffuse)/max(.0003,dot(wL,outgoingLight)),0.,1.);
     }
    `);
      }
    };
    m.needsUpdate = true;
  }
  let ready = false;
  function prepare2(renderer, active, forward) {
    u.eForward.value = +forward;
    if (!ready) {
      const prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
      try {
        renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(map);
        renderer.clear();
        renderer.render(cache, ortho);
        ready = true;
      } finally {
        renderer.setRenderTarget(prev);
        renderer.shadowMap.autoUpdate = auto;
      }
    }
    u.eSunOn.value = +active;
  }
  function dispose() {
    map.dispose();
    for (const o of cache.children) if (o.isInstancedMesh) o.dispose();
    for (const m of materials.values()) m.dispose();
    cache.clear();
  }
  return { install, prepare: prepare2, u, dispose, casters, stats: { resolution: resolution2, casters: cache.children.length } };
}

// ../engine1/irradiance/index.mjs
import * as T2 from "three";
var baked = /* @__PURE__ */ new WeakMap();
var supported = (m) => !!(m?.isMeshLambertMaterial || m?.isMeshStandardMaterial);
var N = 112;
var TILES = 6;
var H = TILES * TILES;
var S = N * N;
var L = S * H;
function gather(scene) {
  const items = [], bounds = new T2.Box3(), b = new T2.Box3(), instance = new T2.Matrix4();
  scene.updateMatrixWorld(true);
  scene.traverseVisible((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    const g = o.geometry, p = g?.attributes.position;
    if (!p) return;
    const groups = Array.isArray(o.material) ? g.groups : [{ start: 0, count: Infinity }];
    for (const group of groups) {
      const m = Array.isArray(o.material) ? o.material[group.materialIndex] : o.material;
      if (!supported(m) || !m.visible || !m.depthWrite || m.transparent || m.side === T2.BackSide) continue;
      const start = Math.max(group.start, g.drawRange.start);
      const end = Math.min(group.start + group.count, g.drawRange.start + g.drawRange.count, g.index?.count ?? p.count);
      if (end - start < 3) continue;
      const boundsLocal = g.boundingBox ?? new T2.Box3().setFromBufferAttribute(p);
      for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
        const matrix = o.matrixWorld.clone();
        if (o.isInstancedMesh) {
          o.getMatrixAt(i, instance);
          matrix.multiply(instance);
        }
        bounds.union(b.copy(boundsLocal).applyMatrix4(matrix));
        const color = m.color.clone();
        if (o.instanceColor) color.multiply(new T2.Color().fromBufferAttribute(o.instanceColor, i));
        items.push({
          p,
          index: g.index,
          c: m.vertexColors && g.attributes.color,
          color,
          matrix,
          start,
          end,
          opacity: m.opacity * (m.alphaTest > 0 ? 0.38 : 1)
        });
      }
    }
  });
  const span = bounds.getSize(new T2.Vector3());
  const step = Math.max(span.x / (N - 4), span.z / (N - 4), span.y / (H - 4), 1e-3);
  const base = bounds.getCenter(new T2.Vector3()).addScaledVector(new T2.Vector3(N, H, N), -0.5 * step);
  return { items, step, base };
}
function volume({ items, step, base }, stats) {
  const cells = new Float32Array(L * 4);
  const a = new T2.Vector3(), b = a.clone(), c = a.clone(), cross = a.clone();
  const point = (v, p, i, m) => v.fromBufferAttribute(p, i).applyMatrix4(m).sub(base).multiplyScalar(1 / step);
  for (const item of items) {
    const { p, index, matrix, start, end, opacity, color, c: rgb } = item;
    for (let j = start; j + 2 < end; j += 3) {
      const ia = index ? index.getX(j) : j, ib = index ? index.getX(j + 1) : j + 1, ic = index ? index.getX(j + 2) : j + 2;
      point(a, p, ia, matrix);
      point(b, p, ib, matrix);
      point(c, p, ic, matrix);
      const edge = b.distanceToSquared(c);
      b.sub(a);
      c.sub(a);
      const area = 0.5 * cross.crossVectors(b, c).length();
      if (!(area > 0)) continue;
      stats.triangles++;
      const n = Math.max(1, Math.ceil(Math.sqrt(Math.max(edge, b.lengthSq(), c.lengthSq())) * 1.16));
      const w = opacity * area * 2 / (n * (n + 1));
      const r = color.r * (rgb ? (rgb.getX(ia) + rgb.getX(ib) + rgb.getX(ic)) / 3 : 1) * w;
      const g = color.g * (rgb ? (rgb.getY(ia) + rgb.getY(ib) + rgb.getY(ic)) / 3 : 1) * w;
      const z = color.b * (rgb ? (rgb.getZ(ia) + rgb.getZ(ib) + rgb.getZ(ic)) / 3 : 1) * w;
      for (let u = 0; u < n; u++) for (let v = 0; v < n - u; v++) {
        const s = (u + 1 / 3) / n, t = (v + 1 / 3) / n;
        const x = Math.floor(a.x + s * b.x + t * c.x), y = Math.floor(a.y + s * b.y + t * c.y), k = Math.floor(a.z + s * b.z + t * c.z);
        const id = (y * S + k * N + x) * 4;
        cells[id] += r;
        cells[id + 1] += g;
        cells[id + 2] += z;
        cells[id + 3] += w;
      }
    }
  }
  for (let i = 0; i < cells.length; i += 4) {
    const area = cells[i + 3];
    if (!area) continue;
    const f = 1 / Math.max(area, (0.2126 * cells[i] + 0.7152 * cells[i + 1] + 0.0722 * cells[i + 2]) / 0.45);
    cells[i] *= f;
    cells[i + 1] *= f;
    cells[i + 2] *= f;
    cells[i + 3] = 1 - Math.exp(-1.6 * area);
    stats.filled++;
  }
  return cells;
}
function transport(cells, stats) {
  const sum = new Float32Array(4 * L), directions = new Float32Array(4 * L);
  const plane = new Float32Array(4 * S), next = new Float32Array(4 * S);
  function sweep(sign, dx, dz, weight) {
    let src = plane, dst = next;
    src.fill(0);
    const tilt = 1 / Math.hypot(dx, 1, dz);
    const decay = Math.exp(-0.045 / tilt);
    const wx = weight * dx * tilt, wz = weight * dz * tilt;
    for (let level = 0; level < H; level++) {
      const y = sign > 0 ? H - 1 - level : level;
      const ox = Math.round((level + 1) * dx) - Math.round(level * dx);
      const oz = Math.round((level + 1) * dz) - Math.round(level * dz);
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
        const i = (z * N + x) * 4, p = y * S * 4 + i;
        const valid = x + ox >= 0 && x + ox < N && z + oz >= 0 && z + oz < N;
        const j = i + 4 * (oz * N + ox);
        const r = valid ? src[j] * decay : 0, g = valid ? src[j + 1] * decay : 0, b = valid ? src[j + 2] * decay : 0;
        const hit = valid ? src[j + 3] : 0;
        if (sign > 0) {
          directions[p] -= hit * wx;
          directions[p + 1] -= hit * wz;
          directions[p + 2] += hit * weight * tilt;
          sum[p + 3] += hit * weight;
        } else directions[p + 3] += hit * weight;
        const incoming = weight * (sign > 0 ? 0.42 : 1);
        sum[p] += r * incoming;
        sum[p + 1] += g * incoming;
        sum[p + 2] += b * incoming;
        const opacity = cells[p + 3], trans = 1 - opacity;
        const light = opacity * (sign > 0 ? 1 - 0.8 * hit : 1 - 0.8 * sum[p + 3]);
        dst[i] = r * trans + light * cells[p];
        dst[i + 1] = g * trans + light * cells[p + 1];
        dst[i + 2] = b * trans + light * cells[p + 2];
        dst[i + 3] = hit * trans + opacity;
      }
      const swap = src;
      src = dst;
      dst = swap;
    }
    stats.rays++;
  }
  for (const [sign, count] of [[1, 16], [-1, 9]]) {
    for (let i = 0; i < count; i++) {
      const e = 0.22 + 0.78 * (i + 0.5) / count, angle = i * 2.39996323, rad = Math.sqrt(1 - e * e) / e;
      sweep(sign, Math.cos(angle) * rad, Math.sin(angle) * rad, 1 / count);
    }
  }
  const bytes = new Uint8Array(8 * L);
  const byte = (n) => Math.round(255 * Math.min(1, Math.max(0, n)));
  let blocked = 0;
  for (let k = 0; k < L; k++) {
    const i = k * 4, y = k / S | 0, z = k % S / N | 0, x = k % N;
    const out = 4 * (x + y % TILES * N + (z + (y / TILES | 0) * N) * N * TILES);
    const j = out + 4 * L;
    bytes[out] = byte(sum[i]);
    bytes[out + 1] = byte(sum[i + 1]);
    bytes[out + 2] = byte(sum[i + 2]);
    bytes[out + 3] = byte(1 - sum[i + 3]);
    bytes[j] = byte(0.5 + directions[i]);
    bytes[j + 1] = byte(0.5 + directions[i + 1]);
    bytes[j + 2] = byte(directions[i + 2]);
    bytes[j + 3] = byte(directions[i + 3]);
    blocked += sum[i + 3];
  }
  stats.meanSky = 1 - blocked / L;
  return bytes;
}
var shader = `
uniform sampler2D giProbeAtlas;
uniform vec4 giProbeBase;
uniform float giProbeMix;
vec2 giTileUV(vec2 p,float layer,float bank){
 vec2 tile=vec2(mod(layer,${TILES}.),floor(layer/${TILES}.));
 return (p+.5+tile*${N}.)/vec2(${N * TILES}.,${2 * N * TILES}.)+vec2(0.,bank);
}
vec4 giLayer(vec3 q,float bank){
 float iy=floor(q.y);
 return mix(texture2D(giProbeAtlas,giTileUV(q.xz,iy,bank)),
            texture2D(giProbeAtlas,giTileUV(q.xz,iy+1.,bank)),fract(q.y));
}
vec3 giDiffuse(vec3 worldP,vec3 worldN){
 vec3 indexP=(worldP-giProbeBase.xyz)*giProbeBase.w-.5+worldN*.45;
 vec3 last=vec3(${N - 1}.,${H - 1}.,${N - 1}.);
 vec3 edge=min(indexP,last-indexP);
 float fade=giProbeMix*smoothstep(0.,1.8,min(edge.x,min(edge.y,edge.z)));
 vec3 q=clamp(indexP,vec3(.001),last-.001);
 vec4 sky=giLayer(q,0.),bent=giLayer(q,.5);
 float facing=dot(worldN.xz,bent.rg-vec2(128./255.));
 float access=clamp(sky.a+1.42*facing+worldN.y*((1.-sky.a)-1.64*bent.b),0.,1.);
 float up=max(worldN.y,0.),down=max(-worldN.y,0.);
 float visible=mix(access,1.,down*.24);
 float ground=bent.a*(.24+.60*down)*(1.-up);
 vec3 indirect=vec3((.22+.78*visible)*(1.-ground));
 indirect+=sky.rgb*(.52+1.25*down-.38*up);
 return mix(vec3(1.),min(indirect,vec3(1.36)),fade);
}
`;
function makeIrradiance(scene) {
  if (baked.has(scene)) return baked.get(scene);
  const t = performance.now(), space2 = gather(scene);
  const stats = { meshes: space2.items.length, triangles: 0, filled: 0, rays: 0, resolution: [N, H, N], cellSize: space2.step };
  const cells = volume(space2, stats), bytes = transport(cells, stats);
  const texture = new T2.DataTexture(bytes, N * TILES, 2 * N * TILES, T2.RGBAFormat);
  texture.name = "Irradiance \u2022 world visibility and diffuse bounce";
  texture.minFilter = texture.magFilter = T2.LinearFilter;
  texture.needsUpdate = true;
  const enabled = { value: 1 }, origin = { value: new T2.Vector4(...space2.base.toArray(), 1 / space2.step) };
  const installed = /* @__PURE__ */ new WeakSet();
  function install(material) {
    if (Array.isArray(material)) {
      material.forEach(install);
      return;
    }
    if (!supported(material) || installed.has(material)) return;
    const old = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + "|geometry-irradiance-1";
    material.onBeforeCompile = function(s, r) {
      old.call(this, s, r);
      const hook = "#include <lights_fragment_end>";
      if (!s.fragmentShader.includes(hook)) return;
      Object.assign(s.uniforms, { giProbeAtlas: { value: texture }, giProbeMix: enabled, giProbeBase: origin });
      s.fragmentShader = shader + s.fragmentShader.replace(hook, hook + `
     vec3 giWorldP=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
     vec3 giWorldN=normalize((vec4(normal,0.)*viewMatrix).xyz);
     reflectedLight.indirectDiffuse*=giDiffuse(giWorldP,giWorldN);`);
    };
    material.needsUpdate = true;
    installed.add(material);
  }
  stats.ms = performance.now() - t;
  stats.bytes = bytes.byteLength;
  const api = { install, setEnabled(on) {
    enabled.value = +!!on;
  }, stats, dispose() {
    texture.dispose();
  } };
  baked.set(scene, api);
  return api;
}

// ../engine1/indirect/index.mjs
import * as T3 from "three";
var vertexShader = `
 void main(){gl_Position=vec4(position.xy,0.,1.);}
`;
var space = `
 uniform highp sampler2D cameraZ;
 uniform mat4 invProj;
 uniform vec2 extent,small;
 uniform float ortho,unit;
 const float reach=44.;
 vec2 uvAt(vec2 texel){return (texel+.5)/extent;}
 vec2 anchor(vec2 tile){return min(2.*tile+vec2(1.),extent-1.);}
 vec3 positionAt(vec2 xy){
   vec2 c=clamp(xy,vec2(0.),extent-1.);
   float d=texelFetch(cameraZ,ivec2(c),0).r;
   if(d>=1.)return vec3(0.,0.,-reach-1.);
   vec4 h=invProj*vec4(uvAt(c)*2.-1.,d*2.-1.,1.);
   return h.xyz/max(h.w,1.e-7);
 }
 // Resolve the shorter of the two one-sided differences on each axis.
 // At a silhouette, do not estimate a tangent from the sky behind a paw.
 vec3 surfaceNormal(vec2 xy,vec3 p){
   vec3 l=p-positionAt(xy-vec2(1.,0.)),r=positionAt(xy+vec2(1.,0.))-p;
   vec3 b=p-positionAt(xy-vec2(0.,1.)),t=positionAt(xy+vec2(0.,1.))-p;
   vec3 dx=(xy.x<1.||(xy.x<extent.x-1.&&abs(l.z)>abs(r.z)))?r:l;
   vec3 dy=(xy.y<1.||(xy.y<extent.y-1.&&abs(b.z)>abs(t.z)))?t:b;
   vec3 n=cross(dx,dy);
   return n*inversesqrt(max(dot(n,n),1.e-24));
 }
 // Conventional cameras see the positive side of the normal in ray space,
 // but a perspective silhouette can have negative view z. Use octahedral
 // encoding of the entire sphere, including this narrow grazing region.
 vec2 octWrap(vec2 v){return (1.-abs(v.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),v));}
 vec2 encodeN(vec3 n){
   n/=max(dot(abs(n),vec3(1.)),1.e-8);
   return .5+.5*(n.z<0.?octWrap(n.xy):n.xy);
 }
 vec3 decodeN(vec2 e){
   vec2 v=e*2.-1.;
   vec3 n=vec3(v,1.-abs(v.x)-abs(v.y));
   if(n.z<0.)n.xy=octWrap(n.xy);
   return normalize(n);
 }
 // 16-bit fixed-point linear depth, independent of renderable float support.
 vec2 packD(float d){
   float code=floor(clamp(d/reach,0.,1.)*65535.+.5);
   return vec2(floor(code/256.),mod(code,256.))/255.;
 }
 float unpackD(vec2 v){return dot(v,vec2(256.,1.))*(reach/257.);}
 vec3 fromD(vec2 tile,float d){
   vec4 p=invProj*vec4(uvAt(anchor(tile))*2.-1.,0.,1.);
   return vec3(p.xy*mix(-d/min(-1.e-7,p.z),1./max(p.w,1.e-7),ortho),-d);
 }
 float metresPerPixel(float d){return unit*mix(d,1.,ortho);}
`;
var prepare = space + `
 void main(){
   vec2 xy=anchor(floor(gl_FragCoord.xy));
   vec3 p=positionAt(xy);
   vec3 n=surfaceNormal(xy,p);
   gl_FragColor=vec4(encodeN(n),packD(-p.z));
 }
`;
var estimate = space + `
 uniform highp sampler2D guide,radiance;
 uniform int steps;
 void main(){
   vec2 tile=floor(gl_FragCoord.xy);
   vec4 g=texelFetch(guide,ivec2(tile),0);
   float d=unpackD(g.ba);
   if(d>42.||d<.001){gl_FragColor=vec4(0.);return;}
   vec3 p=fromD(tile,d),normal=decodeN(g.rg);
   const float radius=.56;
   float pixelSize=metresPerPixel(d);
   float r=clamp(.5*radius/max(pixelSize,.00001),2.,76.);
   float bias=.003+min(.018,.41*pixelSize);
   // The interleaved sequence is fixed in raster space. Short samples take
   // priority over distant ones. No changing RNG or temporal history here.
   float phase=fract(52.982*fract(dot(tile,vec2(.06711056,.00583715))));
   vec2 ray=vec2(cos(6.2831853*phase),sin(6.2831853*phase));
   const mat2 turn=mat2(-.73736888,.67549029,-.67549029,-.73736888);
   float occ=0.;
   vec3 bounce=vec3(0.);
   float invCount=1./float(steps);
   for(int i=0;i<20;i++){
     if(i>=steps)break;
     float t=(float(i)+.57)*invCount;
     ray=turn*ray;
     vec2 u=tile+floor(ray*max(1.,r*t*sqrt(t))+.5);
     if(any(lessThan(u,vec2(0.)))||any(greaterThanEqual(u,small)))continue;
     vec4 q=texelFetch(guide,ivec2(u),0);
     float z=unpackD(q.ba);
     if(abs(z-d)>=radius)continue;
     vec3 delta=fromD(u,z)-p;
     float len2=dot(delta,delta);
     if(len2>=radius*radius||len2<1.e-9)continue;
     float invLen=inversesqrt(len2);
     vec3 line=delta*invLen;
     float receive=max(0.,dot(normal,line)-.061-bias*invLen);
     float emit=max(0.,-dot(decodeN(q.rg),line));
     float falloff=1.-len2/(radius*radius);
     float form=receive*falloff*falloff;
     // A grazing obstacle can occlude the hemisphere. Only an opposing
     // surface that actually faces this point can return coloured light.
     occ+=form*(.43+.57*emit);
     vec3 sampleLight=max(texelFetch(radiance,ivec2(anchor(u)),0).rgb,vec3(0.));
     float l=dot(sampleLight,vec3(.2126,.7152,.0722));
     bounce+=form*emit*sampleLight/(1.+.87*l);
   }
   float scale=invCount*(1.-smoothstep(24.,42.,d));
   gl_FragColor=vec4(clamp(bounce*scale*2.,0.,1.),min(1.,occ*scale*3.35));
 }
`;
var compose = space + `
 uniform highp sampler2D guide,irradiance,radiance;
 uniform bool debugAO;
 void main(){
   vec2 xy=floor(gl_FragCoord.xy);
   vec4 src=texelFetch(radiance,ivec2(xy),0);
   vec3 p=positionAt(xy);
   float d=-p.z;
   if(d>=42.||d<.001){
     gl_FragColor=debugAO?vec4(1.):src;
     return;
   }
   vec3 n=surfaceNormal(xy,p);
   vec2 centre=(xy-1.)*.5;
   vec2 tile=floor(xy*.5);
   float footprint=min(.067,metresPerPixel(d));
   float planeTol=.004+1.07*footprint;
   float depthTol=.017+5.1*footprint;
   vec4 sum=vec4(0.);
   float total=0.;
   // Upsample only indirect lighting. Preserve every original full-resolution
   // colour texel and reject half-res neighbours on another surface.
   for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
     vec2 u=tile+vec2(float(i),float(j));
     if(any(lessThan(u,vec2(0.)))||any(greaterThanEqual(u,small)))continue;
     vec4 g=texelFetch(guide,ivec2(u),0);
     float z=unpackD(g.ba);
     if(abs(z-d)>.17+3.*depthTol)continue;
     float cosine=max(0.,dot(n,decodeN(g.rg)));
     float planeError=dot(n,fromD(u,z)-p)/planeTol;
     float jump=(z-d)/depthTol;
     vec2 off=u-centre;
     float w=exp2(-.82*dot(off,off)-1.8*planeError*planeError-.42*jump*jump);
     w*=smoothstep(.45,.96,cosine);
     sum+=texelFetch(irradiance,ivec2(u),0)*w;
     total+=w;
   }
   // Thin geometry may have no representative in the half-resolution grid.
   // In that case smoothly fall back to the unmodified pixel.
   vec4 indirect=sum/max(total,.52);
   if(debugAO){gl_FragColor=vec4(vec3(1.-indirect.a),1.);return;}
   vec3 receiver=clamp(sqrt(max(src.rgb,vec3(0.))*1.32),0.,.87);
   vec3 returned=indirect.rgb*.23*receiver;
   gl_FragColor=vec4(src.rgb*(1.-.58*indirect.a*clamp(src.a,0.,1.))+returned,src.a);
 }
`;
function makeIndirect(renderer, hdr) {
  const type = hdr ? T3.HalfFloatType : T3.UnsignedByteType;
  function target(label, storage2, filter2) {
    const r = new T3.WebGLRenderTarget(1, 1, {
      type: storage2,
      minFilter: filter2,
      magFilter: filter2,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
      colorSpace: T3.NoColorSpace
    });
    r.texture.name = "Near field / " + label;
    return r;
  }
  const guide = target("view normals + depth", T3.UnsignedByteType, T3.NearestFilter);
  const field = target("irradiance + obscurance", type, T3.NearestFilter);
  const output = target("linear colour", type, T3.LinearFilter);
  const scene = new T3.Scene(), lens = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const uniforms2 = {
    cameraZ: { value: null },
    radiance: { value: null },
    guide: { value: guide.texture },
    irradiance: { value: field.texture },
    invProj: { value: new T3.Matrix4() },
    extent: { value: new T3.Vector2() },
    small: { value: new T3.Vector2() },
    unit: { value: 1 },
    ortho: { value: 0 },
    steps: { value: 20 },
    debugAO: { value: false }
  };
  const programs = [prepare, estimate, compose].map((fragmentShader2, i) => new T3.ShaderMaterial({
    name: "IndirectPass" + i,
    uniforms: uniforms2,
    vertexShader,
    fragmentShader: fragmentShader2,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: T3.NoBlending
  }));
  const tri = new T3.BufferGeometry();
  tri.setAttribute("position", new T3.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new T3.Mesh(tri, programs[0]);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let disposed = false;
  function draw(rt, i) {
    mesh.material = programs[i];
    renderer.setRenderTarget(rt);
    renderer.render(scene, lens);
  }
  function render(source, depth, camera, width, height, high, debug = false) {
    if (disposed) throw Error("Indirect pass disposed");
    const w = Math.max(1, Math.floor(width)), h = Math.max(1, Math.floor(height));
    const sw = Math.ceil(w / 2), sh = Math.ceil(h / 2);
    guide.setSize(sw, sh);
    field.setSize(sw, sh);
    output.setSize(w, h);
    uniforms2.extent.value.set(w, h);
    uniforms2.small.value.set(sw, sh);
    uniforms2.cameraZ.value = depth;
    uniforms2.radiance.value = source;
    uniforms2.invProj.value.copy(camera.projectionMatrixInverse);
    uniforms2.unit.value = 2 / (Math.abs(camera.projectionMatrix.elements[5]) * h);
    uniforms2.ortho.value = camera.isOrthographicCamera ? 1 : 0;
    uniforms2.steps.value = high ? 20 : 10;
    uniforms2.debugAO.value = !!debug;
    const prior = renderer.getRenderTarget();
    const priorFace = renderer.getActiveCubeFace?.() ?? 0, priorMip = renderer.getActiveMipmapLevel?.() ?? 0;
    try {
      draw(guide, 0);
      draw(field, 1);
      draw(output, 2);
    } finally {
      renderer.setRenderTarget(prior, priorFace, priorMip);
    }
    return output.texture;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(mesh);
    tri.dispose();
    for (const m of programs) m.dispose();
    guide.dispose();
    field.dispose();
    output.dispose();
    uniforms2.cameraZ.value = uniforms2.radiance.value = null;
  }
  return { render, dispose };
}

// ../engine1/atmosphere.mjs
import * as T4 from "three";
var vs = "varying vec2 tc; void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}";
function makeAtmosphere(renderer, hdr, cache, dir, density = 1) {
  const output = new T4.WebGLRenderTarget(1, 1, { depthBuffer: false, type: hdr ? T4.HalfFloatType : T4.UnsignedByteType });
  const uniforms2 = {
    ...cache.u,
    image: { value: null },
    depthImage: { value: null },
    toWS: { value: new T4.Matrix4() },
    eye: { value: new T4.Vector3() },
    sunDir: { value: dir },
    offset: { value: 0 },
    medium: { value: density },
    quality: { value: 1 },
    diagnostic: { value: 0 }
  };
  const shader3 = new T4.ShaderMaterial({ uniforms: uniforms2, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: `
 varying vec2 tc;
 uniform highp sampler2D image,depthImage,eSunDepth;
 uniform mat4 toWS,eSunMatrix;
 uniform vec3 eye,sunDir;
 uniform float offset,medium,quality,eSunOn,diagnostic;
 float visibility(vec3 pos){
  vec3 p=(eSunMatrix*vec4(pos,1.)).xyz;
  float border=smoothstep(.935,1.,max(abs(p.x),abs(p.y)));
  vec3 uv=p*.5+.5;
  return mix(smoothstep(-.0007,.0007,texture2D(eSunDepth,uv.xy).r-uv.z+.00017),1.,border);
 }
 void main(){
  float z=texture2D(depthImage,tc).r;
  vec4 q=toWS*vec4(tc*2.-1.,z*2.-1.,1.);
  vec3 point=q.xyz/q.w,ray=point-eye;
  float dist=max(.0001,length(ray));
  ray/=dist;
  if(diagnostic>.5){
   float a=z>.999999?1.:visibility(point);
   gl_FragColor=vec4(vec3(.025+.86*a),1.);return;
  }
  // Far mountain materials already include their own aerial perspective.
  // Only integrate the local layer up to the edge of the sun volume.
  float travel=min(dist,46.);
  float n=quality>.5?24.:10.;
  float ds=travel/n;
  float hash=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+offset);
  float mu=clamp(dot(ray,sunDir),-1.,1.);
  float phase=.183*.5775/pow(1.4225-1.30*mu,1.5)+.139;
  vec3 sky=vec3(.115,.210,.336);
  vec3 sun=vec3(.91,.625,.331)*phase;
  vec3 scatter=vec3(0.);
  float T=1.;
  for(int i=0;i<24;i++){
   if(float(i)>=n)break;
   float along=(float(i)+hash)*ds;
   vec3 pos=eye+along*ray;
   float rho=.0035+.007*exp(-max(pos.y,0.)*.295);
   rho*=smoothstep(.8,13.,along);
   float stepT=exp(-ds*rho*medium);
   float direct=mix(1.,visibility(pos),eSunOn);
   scatter+=T*(1.-stepT)*(sky+sun*direct);
   T*=stepT;
  }
  vec3 lit=texture2D(image,tc).rgb;
  // The background sky already contains the solar disk.
  float farAir=z>.999999?.24:1.;
  gl_FragColor=vec4(mix(lit,lit*T+scatter,farAir),1.);
 }` });
  const scene = new T4.Scene(), ortho = new T4.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const screen = new T4.Mesh(new T4.PlaneGeometry(2, 2), shader3);
  screen.frustumCulled = false;
  scene.add(screen);
  function render(image, depth, camera, w, h, high, index, debug) {
    output.setSize(w, h);
    uniforms2.toWS.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    uniforms2.eye.value.setFromMatrixPosition(camera.matrixWorld);
    uniforms2.image.value = image;
    uniforms2.depthImage.value = depth;
    uniforms2.offset.value = index * 0.61803399 % 1;
    uniforms2.quality.value = +high;
    uniforms2.diagnostic.value = +debug;
    renderer.setRenderTarget(output);
    renderer.render(scene, ortho);
    return output.texture;
  }
  return { render, dispose() {
    screen.geometry.dispose();
    shader3.dispose();
    output.dispose();
  } };
}

// ../engine2/core/planar.mjs
import * as T5 from "three";
function makePlanar(scene, hdr) {
  const surfaces = [], mats = /* @__PURE__ */ new Set();
  let height;
  scene.traverse((n) => {
    const h = n.userData.planar?.height;
    if (!n.isMesh || !Number.isFinite(h) || !n.material?.isMeshStandardMaterial) return;
    if (height == null) height = h;
    if (h === height) {
      surfaces.push(n);
      mats.add(n.material);
    }
  });
  const rt = surfaces.length ? new T5.WebGLRenderTarget(1, 1, { type: hdr ? T5.HalfFloatType : T5.UnsignedByteType }) : null;
  const mirror = new T5.PerspectiveCamera(), eye = new T5.Vector3(), at = new T5.Vector3();
  const clip = new T5.Plane(), four = new T5.Vector4(), q = new T5.Vector4(), mvp = new T5.Matrix4();
  const u = { shMirror: { value: rt?.texture }, shFromWorld: { value: mvp }, shWet: { value: 0 } };
  function install(m) {
    if (!mats.has(m)) return;
    const prior = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + "|sh-plane";
    m.onBeforeCompile = function(s, r) {
      prior.call(this, s, r);
      Object.assign(s.uniforms, u);
      s.fragmentShader = "uniform sampler2D shMirror; uniform mat4 shFromWorld; uniform float shWet;\n" + s.fragmentShader.replace("#include <opaque_fragment>", `
    if(shWet>.5){
     vec3 p=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
     vec3 n=(vec4(normal,0.)*viewMatrix).xyz;
     vec4 q=shFromWorld*vec4(p,1.);
     vec2 uv=(q.xy/max(q.w,.001))*.5+.5+.047*n.xz;
     float border=2.*max(abs(uv.x-.5),abs(uv.y-.5));
     float f=.035+.955*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),5.);
     vec3 pool=texture2D(shMirror,uv).rgb;
     outgoingLight=mix(outgoingLight,pool,f*(1.-smoothstep(.86,1.,border)));
    }
    #include <opaque_fragment>`);
    };
  }
  function render(renderer, camera, width, heightPx, enabled) {
    u.shWet.value = 0;
    if (!rt || !camera.isPerspectiveCamera || !enabled || !surfaces.some((m) => m.visible)) return;
    camera.updateWorldMatrix(true, false);
    camera.getWorldPosition(eye);
    if (eye.y < height + 0.028) return;
    const frustum = new T5.Frustum().setFromProjectionMatrix(mvp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (!surfaces.some((m) => m.visible && frustum.intersectsObject(m))) return;
    const scale = Math.min(0.53, 760 / width);
    rt.setSize(Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(heightPx * scale)));
    mirror.copy(camera, false);
    mirror.position.copy(eye);
    mirror.position.y = 2 * height - eye.y;
    camera.getWorldDirection(at);
    at.y *= -1;
    at.add(mirror.position);
    mirror.up.set(0, 1, 0).transformDirection(camera.matrixWorld);
    mirror.up.y *= -1;
    mirror.lookAt(at);
    mirror.updateMatrixWorld(true);
    clip.setComponents(0, 1, 0, -height - 9e-3).applyMatrix4(mirror.matrixWorldInverse);
    four.set(...clip.normal.toArray(), clip.constant);
    const projection = mirror.projectionMatrix, el = projection.elements;
    q.set(Math.sign(four.x) || 1, Math.sign(four.y) || 1, 1, 1).applyMatrix4(camera.projectionMatrixInverse);
    const dot = four.dot(q);
    if (dot < 1e-4) return;
    four.multiplyScalar(2 / dot);
    el[2] = four.x;
    el[6] = four.y;
    el[10] = four.z + 1;
    el[14] = four.w;
    mirror.projectionMatrixInverse.copy(projection).invert();
    mvp.multiplyMatrices(projection, mirror.matrixWorldInverse);
    const old = renderer.getRenderTarget(), vis = surfaces.map((s) => s.visible), auto = renderer.shadowMap.autoUpdate;
    try {
      for (const m of surfaces) m.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt);
      renderer.render(scene, mirror);
      u.shWet.value = 1;
    } finally {
      renderer.shadowMap.autoUpdate = auto;
      surfaces.forEach((m, i) => {
        m.visible = vis[i];
      });
      renderer.setRenderTarget(old);
    }
  }
  return { install, render, dispose() {
    rt?.dispose();
  }, surfaces: surfaces.length };
}

// ../engine2/core/probes.mjs
import * as T7 from "three";

// ../engine1/specular/index.mjs
import * as T6 from "three";
var N2 = 40;
var W = 96;
var H2 = 48;
var BANDS = 6;
var COUNT = 64;
var TAU = Math.PI * 2;
var { min, max, abs, sqrt, cos, sin } = Math;
var axis = (x, y, z) => abs(x) > abs(y) ? abs(x) > abs(z) ? 0 : 2 : abs(y) > abs(z) ? 1 : 2;
var channel = (a, k) => k === 0 ? a.r : k === 1 ? a.g : a.b;
var wrap = (p) => min(N2 - 1, max(0, Math.floor((p + 1) * N2 * 0.5)));
function sampleIndex(x, y, z) {
  const k = axis(x, y, z), w = k === 0 ? x : k === 1 ? y : z, u = k === 0 ? y : k === 1 ? z : x, v = k === 0 ? z : k === 1 ? x : y;
  return (k * 2 + (w < 0)) * N2 * N2 + wrap(u / abs(w)) + N2 * wrap(v / abs(w));
}
function collect(scene, sun, skip, stats) {
  scene.updateMatrixWorld(true);
  const draws = [], origin = new T6.Vector3(), target = new T6.Vector3(), world = new T6.Vector3();
  let direct = null, hemi = null, ambient = new T6.Color(0, 0, 0), best = -Infinity;
  scene.traverseVisible((o) => {
    if (o.isDirectionalLight) {
      o.target.getWorldPosition(target);
      const score = o.getWorldPosition(world).sub(target).normalize().dot(sun) * o.intensity;
      if (score > best) {
        best = score;
        direct = o;
        origin.copy(target);
      }
    }
    if (o.isHemisphereLight && (!hemi || o.intensity > hemi.intensity)) hemi = o;
    if (o.isAmbientLight) ambient.add(o.color.clone().multiplyScalar(o.intensity));
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry.attributes.position) return;
    const g = o.geometry, materials = Array.isArray(o.material) ? o.material : [o.material];
    const runs = Array.isArray(o.material) ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    const water = !!o.userData.water || !!o.isWater;
    for (const group of runs) {
      const m = materials[group.materialIndex];
      if (water && m) skip.add(m);
      if (!m?.visible || m.transparent || !m.depthWrite) continue;
      const begin = max(g.drawRange.start, group.start);
      const end = min(g.drawRange.start + g.drawRange.count, group.start + group.count, g.index?.count ?? g.attributes.position.count);
      if (end - begin >= 3) draws.push({ o, g, m, water, begin, end });
    }
  });
  if (!direct) scene.getWorldPosition(origin);
  origin.y += 1.55;
  const sunColor = (direct?.color || new T6.Color(16771795)).clone().multiplyScalar((direct?.intensity ?? 2.5) / Math.PI);
  const sky = (hemi?.color || new T6.Color(14609407)).clone().multiplyScalar((hemi?.intensity ?? 1.5) / Math.PI).add(ambient.multiplyScalar(1 / Math.PI));
  const ground = (hemi?.groundColor || new T6.Color(10061422)).clone().multiplyScalar((hemi?.intensity ?? 1.5) / Math.PI).add(ambient);
  const air = scene.fog?.color || scene.background?.isColor && scene.background || sky;
  stats.origin = origin.toArray();
  stats.meshes = draws.length;
  return { draws, origin, sunColor, sky, ground, air, fog: scene.fog };
}
function raster(space2, sun, stats) {
  const { draws, origin, sunColor, sky, ground, air, fog } = space2;
  const size = 6 * N2 * N2, depth = new Float32Array(size).fill(Infinity), rgb = new Float32Array(size * 3);
  const probe = new T6.Vector3(), e1 = new T6.Vector3(), e2 = new T6.Vector3(), normal = new T6.Vector3(), matrix = new T6.Matrix4(), tmp = new T6.Matrix4();
  const colour = new T6.Color(), instance = new T6.Color();
  const terrain = new T6.Color(0.14, 0.11, 0.078), generic = new T6.Color(0.135, 0.152, 0.14);
  const face = new Float64Array(3);
  for (const { o, g, m, begin, end, water } of draws) {
    const pos = g.attributes.position, col = m.vertexColors ? g.attributes.color : null;
    const p = new Float32Array(pos.count * 3), side = new Uint8Array(pos.count);
    for (let inst = 0; inst < (o.isInstancedMesh ? o.count : 1); inst++) {
      matrix.copy(o.matrixWorld);
      if (o.isInstancedMesh) {
        o.getMatrixAt(inst, tmp);
        matrix.multiply(tmp);
      }
      colour.copy(water ? terrain : m.color || generic);
      if (o.instanceColor) {
        o.getColorAt(inst, instance);
        colour.multiply(instance);
      }
      for (let i = 0; i < pos.count; i++) {
        const v = probe.fromBufferAttribute(pos, i).applyMatrix4(matrix).sub(origin);
        v.toArray(p, i * 3);
        const k = axis(v.x, v.y, v.z);
        side[i] = 2 * k + (p[i * 3 + k] < 0);
      }
      for (let t = begin; t + 2 < end; t += 3) {
        const ia = g.index ? g.index.getX(t) : t, ib = g.index ? g.index.getX(t + 1) : t + 1, ic = g.index ? g.index.getX(t + 2) : t + 2;
        const a = ia * 3, b = ib * 3, c = ic * 3;
        const single = side[ia] === side[ib] && side[ib] === side[ic];
        const lo = single ? side[ia] : 0, hi = single ? lo + 1 : 6;
        let shaded = false;
        stats.triangles++;
        for (let f = lo; f < hi; f++) {
          const k = f >> 1, u = (k + 1) % 3, v = (k + 2) % 3, s = f % 2 ? -1 : 1;
          const az = p[a + k] * s, bz = p[b + k] * s, cz = p[c + k] * s;
          if (max(az, bz, cz) <= 1e-5) continue;
          const ax = p[a + u], ay = p[a + v], bx = p[b + u], by = p[b + v], cx = p[c + u], cy = p[c + v];
          if (!single && (min(ax - az, bx - bz, cx - cz) > 0 || max(ax + az, bx + bz, cx + cz) < 0 || min(ay - az, by - bz, cy - cz) > 0 || max(ay + az, by + bz, cy + cz) < 0)) continue;
          let x0 = 0, y0 = 0, x1 = N2 - 1, y1 = N2 - 1;
          if (min(az, bz, cz) > 1e-5) {
            const x = ax / az, y = bx / bz, z = cx / cz, l = ay / az, h = by / bz, r = cy / cz;
            x0 = max(0, Math.ceil((1 + min(x, y, z)) * 0.5 * N2 - 0.5));
            x1 = min(N2 - 1, Math.floor((1 + max(x, y, z)) * 0.5 * N2 - 0.5));
            if (x1 < x0) continue;
            y0 = max(0, Math.ceil((1 + min(l, h, r)) * 0.5 * N2 - 0.5));
            y1 = min(N2 - 1, Math.floor((1 + max(l, h, r)) * 0.5 * N2 - 0.5));
            if (y1 < y0) continue;
          }
          const au = by * cz - bz * cy, av = bz * cx - bx * cz, aw = bx * cy - by * cx;
          const bu = cy * az - cz * ay, bv = cz * ax - cx * az, bw = cx * ay - cy * ax;
          const cu = ay * bz - az * by, cv = az * bx - ax * bz, cw = ax * by - ay * bx;
          const det = ax * au + ay * av + az * aw;
          for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
            const x = (2 * i + 1) / N2 - 1, y = (2 * j + 1) / N2 - 1;
            const wa = x * au + y * av + aw, wb = x * bu + y * bv + bw, wc = x * cu + y * cv + cw;
            if (min(wa, wb, wc) < 0 && max(wa, wb, wc) > 0) continue;
            const d = det / (wa + wb + wc), id = f * N2 * N2 + j * N2 + i;
            if (!(d > 0.015 && d < depth[id])) continue;
            if (m.alphaTest > 0 && (Math.imul(id, 1103515245) + Math.imul(t, 1597334677) >>> 0) / 4294967296 < 0.54) continue;
            if (!shaded) {
              probe.fromArray(p, a);
              e1.fromArray(p, b).sub(probe);
              e2.fromArray(p, c).sub(probe);
              normal.crossVectors(e1, e2).normalize();
              if (normal.dot(probe) > 0) normal.negate();
              const facing = 0.5 + 0.5 * normal.y, key = max(0, normal.dot(sun));
              for (let q = 0; q < 3; q++) {
                const albedo = channel(colour, q) * (col ? (col.getComponent(ia, q) + col.getComponent(ib, q) + col.getComponent(ic, q)) / 3 : 1);
                face[q] = albedo * (channel(sky, q) * facing + channel(ground, q) * (1 - facing) + channel(sunColor, q) * key) + (m.emissive ? channel(m.emissive, q) * m.emissiveIntensity : 0);
              }
              shaded = true;
            }
            const dist = d * sqrt(1 + x * x + y * y);
            const haze = fog?.isFogExp2 ? 1 - Math.exp(-((fog.density * dist) ** 2)) : fog?.isFog ? min(1, max(0, (dist - fog.near) / (fog.far - fog.near))) : 0;
            for (let q = 0; q < 3; q++) rgb[id * 3 + q] = face[q] * (1 - haze) + channel(air, q) * haze;
            depth[id] = d;
          }
        }
      }
    }
  }
  for (let id = 0; id < size; id++) {
    if (depth[id] !== Infinity) {
      stats.covered++;
      continue;
    }
    const f = Math.floor(id / (N2 * N2)), k = f >> 1;
    probe.setComponent(k, f % 2 ? -1 : 1).setComponent((k + 1) % 3, (2 * (id % N2) + 1) / N2 - 1).setComponent((k + 2) % 3, (2 * (Math.floor(id / N2) % N2) + 1) / N2 - 1).normalize();
    const halo = Math.pow(max(0, probe.dot(sun)), 54) * 0.8;
    const up = min(1, abs(probe.y) * 1.9);
    for (let q = 0; q < 3; q++) rgb[id * 3 + q] = channel(air, q) * (1 - up) + channel(probe.y >= 0 ? sky : ground, q) * up + halo * channel(sunColor, q);
  }
  stats.coverage = stats.covered / size;
  return rgb;
}
function prefilter(rgb, stats) {
  const data = new Uint8Array(4 * W * H2 * BANDS);
  for (let b = 0; b < BANDS; b++) {
    const alpha2 = (b / (BANDS - 1)) ** 4, samples = [];
    for (let i = 0; i < (b ? COUNT : 1); i++) {
      const u = (i + 0.5) / COUNT, cz = 2 * (1 - u) / (1 + (alpha2 - 1) * u) - 1;
      if (cz <= 0) continue;
      const r = sqrt(max(0, 1 - cz * cz)), phi = i * 2.399963229728653;
      samples.push([r * cos(phi), r * sin(phi), cz]);
    }
    for (let j = 0; j < H2; j++) {
      const t = ((j + 0.5) / H2 - 0.5) * Math.PI, ct = cos(t), st = sin(t);
      for (let i = 0; i < W; i++) {
        const phi = ((i + 0.5) / W - 0.5) * TAU, s = sin(phi), c = cos(phi);
        let r = 0, g = 0, blue = 0, w = 0;
        for (let l = 0; l < samples.length; l++) {
          const sample = samples[l], x = sample[0], y = sample[1], z = sample[2], d = z * ct - y * st;
          const p = 3 * sampleIndex(s * d + c * x, st * z + ct * y, c * d - s * x);
          r += rgb[p] * z;
          g += rgb[p + 1] * z;
          blue += rgb[p + 2] * z;
          w += z;
        }
        const n = 4 * ((b * H2 + j) * W + i);
        data[n] = encode(r / w);
        data[n + 1] = encode(g / w);
        data[n + 2] = encode(blue / w);
        data[n + 3] = 255;
      }
    }
  }
  stats.bytes = data.byteLength;
  const atlas = new T6.DataTexture(data, W, H2 * BANDS, T6.RGBAFormat);
  atlas.wrapS = T6.RepeatWrapping;
  atlas.magFilter = atlas.minFilter = T6.LinearFilter;
  atlas.name = "Static geometry \u2022 GGX radiance";
  atlas.needsUpdate = true;
  return atlas;
}
function encode(v) {
  return Math.round(255 * sqrt(min(1, max(0, v * 0.25))));
}
var uniforms = `
uniform sampler2D shxSpecAtlas;
uniform bool shxSpecEnabled;
vec3 shxSpecRadiance(vec3 r,float rough){
 float u=(dot(r.xz,r.xz)<1.e-10?0.:atan(r.x,r.z))*.1591549431+.5;
 float v=clamp(.5+asin(clamp(r.y,-1.,1.))*.318309886,.5/${H2}.,1.-.5/${H2}.);
 float layer=rough*${BANDS - 1}.;
 float a=min(floor(layer),${BANDS - 2}.);
 vec2 uv=vec2(u,(v+a)/${BANDS}.);
 vec3 lo=texture2D(shxSpecAtlas,uv).rgb;
 vec3 hi=texture2D(shxSpecAtlas,uv+vec2(0.,1./${BANDS}.)).rgb;
 return mix(lo*lo,hi*hi,layer-a)*4.;
}
`;

// ../engine2/core/probes.mjs
var shader2 = `
uniform sampler2D shAtlas;
uniform vec3 shOrigins[4],shExtents[4];
uniform int shCount;
uniform bool shUseSpec;
vec3 shRadiance(vec3 r,float rough,int i){
 float u=(dot(r.xz,r.xz)<1.e-10?0.:atan(r.x,r.z))*.1591549431+.5;
 float v=clamp(.5+asin(clamp(r.y,-1.,1.))*.318309886,.5/${H2}.,1.-.5/${H2}.);
 float layer=clamp(rough,0.,1.)*${BANDS - 1}.;
 float a=min(floor(layer),${BANDS - 2}.);
 float band=1./(${BANDS}.*float(shCount));
 vec2 uv=vec2(u,(v+a+float(i)*${BANDS}.)*band);
 vec3 lo=texture2D(shAtlas,uv).rgb;
 vec3 hi=texture2D(shAtlas,uv+vec2(0.,band)).rgb;
 return mix(lo*lo,hi*hi,layer-a)*4.;
}
vec3 shBlend(vec3 p,vec3 r,float rough){
 vec3 s=shRadiance(r,rough,0);
 for(int i=1;i<4;i++){
  if(i>=shCount)break;
  vec3 q=p-shOrigins[i],e=shExtents[i],f=abs(q)/e;
  float amount=1.-smoothstep(.55,1.,max(max(f.x,f.y),f.z));
  if(amount>0.){
   vec3 side=step(vec3(0.),r)*2.-1.;
   vec3 edge=(side*e-q)/(side*max(abs(r),vec3(1.e-5)));
   float dist=min(min(edge.x,edge.y),edge.z);
   vec3 parallax=normalize(q+r*dist);
   s=mix(s,shRadiance(normalize(mix(parallax,r,rough*rough*.82)),rough,i),amount);
  }
 }
 return s;
}
`;
var insert = `
#ifndef USE_ENVMAP
 if(shUseSpec){
  float rough=material.roughness;
  vec3 dir=normalize(mix(reflect(-geometryViewDir,geometryNormal),geometryNormal,rough*rough));
  dir=(vec4(dir,0.)*viewMatrix).xyz;
  vec3 p=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
  vec3 energy=EnvironmentBRDF(geometryNormal,geometryViewDir,material.specularColor,material.specularF90,rough);
  reflectedLight.indirectSpecular+=shBlend(p,dir,rough)*max(energy,vec3(0.));
 }
#endif
`;
function makeProbes(scene, dir, volumes = []) {
  if (volumes.length > 3) throw RangeError("At most 3 local volumes");
  const origin = Array.from({ length: 4 }, () => new T7.Vector3());
  const size = origin.map(() => new T7.Vector3(1, 1, 1));
  const skip = /* @__PURE__ */ new WeakSet(), space2 = collect(scene, dir, skip, {});
  const n = volumes.length + 1, bytes = new Uint8Array(W * H2 * BANDS * 4 * n);
  const stats = { count: n, bytes: bytes.length, probes: [] };
  origin[0].copy(space2.origin);
  for (let i = 0; i < n; i++) {
    if (i) {
      const { center, extent } = volumes[i - 1];
      if (![center, extent].every((a) => a?.length === 3 && a.every(Number.isFinite)) || extent.some((k) => k <= 0)) throw RangeError("Invalid reflection box");
      origin[i].fromArray(center);
      size[i].fromArray(extent);
    }
    const stat = { origin: origin[i].toArray(), triangles: 0, covered: 0 };
    const layer = prefilter(raster({ ...space2, origin: origin[i] }, dir, stat), stat);
    bytes.set(layer.image.data, i * layer.image.data.length);
    layer.dispose();
    stats.probes.push(stat);
  }
  const atlas = new T7.DataTexture(bytes, W, H2 * BANDS * n, T7.RGBAFormat);
  atlas.wrapS = T7.RepeatWrapping;
  atlas.magFilter = atlas.minFilter = T7.LinearFilter;
  atlas.needsUpdate = true;
  const active = { value: true };
  const uniforms2 = { shAtlas: { value: atlas }, shUseSpec: active, shCount: { value: n }, shOrigins: { value: origin }, shExtents: { value: size } };
  function install(m) {
    if (!m.isMeshStandardMaterial || skip.has(m) || m.envMap || scene.environment || m.userData.water) return;
    const prior = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + "|sh-probes-2";
    m.onBeforeCompile = function(s, r) {
      prior.call(this, s, r);
      if (s.uniforms.metalSky || s.uniforms.reflector || s.uniforms.mirrorVP) return;
      const hook = "#include <lights_fragment_end>";
      if (!s.fragmentShader.includes(hook)) return;
      Object.assign(s.uniforms, uniforms2);
      s.fragmentShader = shader2 + s.fragmentShader.replace(hook, hook + insert).replace(/outgoingLight\s*\+=\s*rainEnv\s*\*[^;]+;/, "if(!shUseSpec){ $& }");
    };
  }
  return { install, setEnabled(v) {
    active.value = v;
  }, dispose() {
    atlas.dispose();
  }, stats };
}

// ../engine2/motion/index.mjs
import * as T9 from "three";

// ../engine2/motion/velocity.mjs
import * as T8 from "three";
var vertexShader2 = `
 #include <skinning_pars_vertex>
 #include <morphtarget_pars_vertex>
 uniform mat4 oldViewModel,oldProjection,stableProjection;
 varying vec4 thenClip,nowClip;
 varying float thenDepth;
 #ifdef USE_SKINNING
  uniform mat4 oldBind,oldUnbind;
  uniform highp sampler2D oldBones;
  mat4 beforeBone(float index){
   int j=int(index);
   return mat4(texelFetch(oldBones,ivec2(0,j),0),texelFetch(oldBones,ivec2(1,j),0),
               texelFetch(oldBones,ivec2(2,j),0),texelFetch(oldBones,ivec2(3,j),0));
  }
 #endif
 #ifdef USE_MORPHTARGETS
  uniform float oldInfluence[MORPHTARGETS_COUNT],oldBase;
 #endif
 #ifdef CPU_DEFORMED
  uniform highp sampler2D oldPositions;
 #endif
 void main(){
  // Use r180's position chunks for the live surface so the original
  // silhouette and the depth test agree, including pose correctives.
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinbase_vertex>
  #include <skinning_vertex>
  vec4 eye=modelViewMatrix*vec4(transformed,1.);
  gl_Position=projectionMatrix*eye;
  nowClip=stableProjection*eye;
  vec3 before=position;
  #ifdef CPU_DEFORMED
   int stride=textureSize(oldPositions,0).x;
   before=texelFetch(oldPositions,ivec2(gl_VertexID%stride,gl_VertexID/stride),0).xyz;
  #endif
  #ifdef USE_MORPHTARGETS
   before*=oldBase;
   for(int i=0;i<MORPHTARGETS_COUNT;++i){
    if(oldInfluence[i]!=0.)before+=getMorph(gl_VertexID,i,0).xyz*oldInfluence[i];
   }
  #endif
  #ifdef USE_SKINNING
   vec4 v=oldBind*vec4(before,1.);
   vec4 posed=(beforeBone(skinIndex.x)*v)*skinWeight.x+
              (beforeBone(skinIndex.y)*v)*skinWeight.y+
              (beforeBone(skinIndex.z)*v)*skinWeight.z+
              (beforeBone(skinIndex.w)*v)*skinWeight.w;
   before=(oldUnbind*posed).xyz;
  #endif
  vec4 oldEye=oldViewModel*vec4(before,1.);
  thenClip=oldProjection*oldEye;
  thenDepth=-oldEye.z;
 }
`;
var fragmentShader = `
 uniform highp sampler2D surfaceZ;
 uniform vec2 viewportPx;
 uniform bool validPrevious;
 varying vec4 thenClip,nowClip;
 varying float thenDepth;
 void main(){
  // Never overwrite a foreground occluder or fill in cutout holes.
  float z=texelFetch(surfaceZ,ivec2(gl_FragCoord.xy),0).r;
  if(abs(z-gl_FragCoord.z)>.00000048)discard;
  bool ok=validPrevious&&thenClip.w>0.&&thenDepth>0.&&
          all(lessThanEqual(abs(thenClip.xyz),vec3(thenClip.w*1.00001)));
  vec2 delta=ok?(thenClip.xy/thenClip.w-nowClip.xy/nowClip.w)*viewportPx*.5:vec2(0.);
  #ifdef HISTORY_HALF
   gl_FragColor=vec4(delta,min(max(thenDepth,0.),65504.),ok?1.:2.);
  #else
   // Store two signed 11-bit values at 1/8 pixel, 8-bit log depth,
   // and two status bits. Reject overflow instead of sampling a false tap.
   vec2 q=floor(delta*8.+.5)+1024.;
   ok=ok&&all(greaterThanEqual(q,vec2(0.)))&&all(lessThan(q,vec2(2048.)));
   if(!ok)q=vec2(0.);
   float depth=clamp(log2(1.+max(thenDepth,0.))*.1,0.,1.);
   float h=dot(floor(q/256.),vec2(1.,8.))+(ok?64.:128.);
   gl_FragColor=vec4(mod(q,256.)/255.,depth,h/255.);
  #endif
 }
`;
var unpackVelocity = `
 uniform bool hasVelocity;
 uniform highp sampler2D velocityField;
 vec4 flowAt(ivec2 id){
  if(!hasVelocity)return vec4(0.);
  vec4 f=texelFetch(velocityField,id,0);
  #ifdef HISTORY_HALF
   return f;
  #else
   vec4 q=floor(f*255.+.5);
   vec2 hi=mod(floor(q.aa/vec2(1.,8.)),8.);
   return vec4((q.rg+hi*256.-1024.)*.125,exp2(f.b*10.)-1.,floor(q.a/64.));
  #endif
 }
`;
function storage(width, height) {
  const t = new T8.DataTexture(new Float32Array(width * height * 4), width, height, T8.RGBAFormat, T8.FloatType);
  t.needsUpdate = true;
  return t;
}
function createRecord(mesh, common, hdr) {
  const g = mesh.geometry, p = g.attributes.position;
  const skinned = !!mesh.isSkinnedMesh, pose = g.morphAttributes.position?.length || 0;
  const deformed = p.usage === T8.DynamicDrawUsage || p.usage === T8.StreamDrawUsage;
  const uniforms2 = { ...common, oldViewModel: { value: new T8.Matrix4() }, validPrevious: { value: false } };
  const bones = skinned ? storage(4, mesh.skeleton.bones.length) : null;
  const stride = Math.min(512, p.count);
  const positions = deformed ? storage(stride, Math.ceil(p.count / stride)) : null;
  if (skinned) {
    uniforms2.oldBones = { value: bones };
    uniforms2.oldBind = { value: new T8.Matrix4() };
    uniforms2.oldUnbind = { value: new T8.Matrix4() };
  }
  if (pose) {
    uniforms2.oldInfluence = { value: new Float32Array(pose) };
    uniforms2.oldBase = { value: 1 };
  }
  if (positions) uniforms2.oldPositions = { value: positions };
  const defines = hdr ? { HISTORY_HALF: 1 } : {};
  if (deformed) defines.CPU_DEFORMED = 1;
  const material = new T8.ShaderMaterial({
    uniforms: uniforms2,
    defines,
    vertexShader: vertexShader2,
    fragmentShader,
    side: mesh.material.side,
    toneMapped: false,
    blending: T8.NoBlending
  });
  const proxy = skinned ? new T8.SkinnedMesh(g, material) : new T8.Mesh(g, material);
  proxy.matrixAutoUpdate = false;
  proxy.matrixWorldAutoUpdate = false;
  proxy.frustumCulled = false;
  if (skinned) proxy.skeleton = mesh.skeleton;
  const record = {
    mesh,
    proxy,
    g,
    p,
    skeleton: mesh.skeleton,
    skinned,
    pose,
    deformed,
    valid: false,
    prepare(valid) {
      uniforms2.validPrevious.value = record.valid && valid;
      proxy.matrixWorld.copy(mesh.matrixWorld);
      if (skinned) {
        proxy.bindMatrix.copy(mesh.bindMatrix);
        proxy.bindMatrixInverse.copy(mesh.bindMatrixInverse);
      }
      if (pose) proxy.morphTargetInfluences = mesh.morphTargetInfluences;
      material.side = mesh.material.side;
    },
    capture(camera) {
      uniforms2.oldViewModel.value.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
      if (bones) {
        const data = bones.image.data;
        data.set(mesh.skeleton.boneMatrices.subarray(0, data.length));
        bones.needsUpdate = true;
        uniforms2.oldBind.value.copy(mesh.bindMatrix);
        uniforms2.oldUnbind.value.copy(mesh.bindMatrixInverse);
      }
      if (pose) {
        const weights = mesh.morphTargetInfluences;
        uniforms2.oldInfluence.value.set(weights);
        uniforms2.oldBase.value = g.morphTargetsRelative ? 1 : 1 - weights.reduce((a, b) => a + b, 0);
      }
      if (positions) {
        const data = positions.image.data;
        for (let j = 0, i = 0; j < p.count; j++, i += 4) {
          data[i] = p.getX(j);
          data[i + 1] = p.getY(j);
          data[i + 2] = p.getZ(j);
        }
        positions.needsUpdate = true;
      }
      record.valid = true;
    },
    dispose() {
      material.dispose();
      bones?.dispose();
      positions?.dispose();
      proxy.removeFromParent();
    }
  };
  return record;
}
function makeVelocity(renderer, hdr, stats) {
  const rt = new T8.WebGLRenderTarget(1, 1, {
    type: hdr ? T8.HalfFloatType : T8.UnsignedByteType,
    depthBuffer: true,
    minFilter: T8.NearestFilter,
    magFilter: T8.NearestFilter,
    generateMipmaps: false
  });
  rt.texture.name = "Surface motion and previous eye depth";
  const scene = new T8.Scene(), roots = /* @__PURE__ */ new Set(), records = /* @__PURE__ */ new Map(), clear = new T8.Color();
  scene.matrixWorldAutoUpdate = false;
  const common = {
    surfaceZ: { value: null },
    viewportPx: { value: new T8.Vector2() },
    oldProjection: { value: new T8.Matrix4() },
    stableProjection: { value: new T8.Matrix4() }
  };
  const seen = /* @__PURE__ */ new Set();
  function reset() {
    for (const r of records.values()) r.valid = false;
  }
  function track(root) {
    if (!root?.isObject3D) throw new TypeError("track(root) expects a Three.js Object3D");
    roots.add(root);
    stats.tracked = roots.size;
    return () => {
      if (!roots.delete(root)) return;
      stats.tracked = roots.size;
      root.traverse((o) => {
        const r = records.get(o);
        if (r) {
          r.dispose();
          records.delete(o);
        }
      });
    };
  }
  function draw(camera, depth, w, h, stable, previous, valid, active) {
    Object.assign(stats, { visible: 0, skinned: 0, morph: 0, dynamic: 0, draws: 0 });
    seen.clear();
    for (const root of roots) {
      let visible = true;
      for (let a = root.parent; a; a = a.parent) if (!a.visible) {
        visible = false;
        break;
      }
      if (!visible) continue;
      root.traverseVisible((mesh) => {
        if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isBatchedMesh || !mesh.layers.test(camera.layers) || seen.has(mesh)) return;
        const m = mesh.material, p = mesh.geometry?.attributes.position;
        if (!m?.visible || !p || m.transparent || !m.depthWrite || m.displacementMap || !m.colorWrite) return;
        seen.add(mesh);
        let r = records.get(mesh);
        if (r && (r.g !== mesh.geometry || r.p !== p || r.skeleton !== mesh.skeleton)) {
          r.dispose();
          records.delete(mesh);
          r = null;
        }
        if (!r) {
          r = createRecord(mesh, common, hdr);
          scene.add(r.proxy);
          records.set(mesh, r);
        }
        stats.visible++;
        if (r.skinned) stats.skinned++;
        if (r.pose) stats.morph++;
        if (r.deformed) stats.dynamic++;
        r.proxy.visible = true;
        r.proxy.layers.mask = mesh.layers.mask;
        if (active) r.prepare(valid);
      });
    }
    for (const [mesh, r] of records) if (!seen.has(mesh)) {
      let parent = mesh;
      while (parent && !roots.has(parent)) parent = parent.parent;
      if (!parent) {
        r.dispose();
        records.delete(mesh);
      } else {
        r.proxy.visible = false;
        r.valid = false;
      }
    }
    const render = active && stats.visible > 0;
    if (render) {
      rt.setSize(w, h);
      common.surfaceZ.value = depth;
      common.viewportPx.value.set(w, h);
      common.stableProjection.value.copy(stable);
      common.oldProjection.value.copy(previous);
      const before = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.getClearColor(clear);
      try {
        renderer.shadowMap.autoUpdate = false;
        renderer.autoClear = false;
        renderer.setClearColor(0, 0);
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(scene, camera);
        stats.draws = stats.visible;
      } finally {
        renderer.setRenderTarget(before);
        renderer.setClearColor(clear, alpha);
        renderer.autoClear = auto;
        renderer.shadowMap.autoUpdate = shadows;
      }
    }
    for (const mesh of seen) records.get(mesh).capture(camera);
    return render ? rt.texture : null;
  }
  function dispose() {
    for (const r of records.values()) r.dispose();
    records.clear();
    roots.clear();
    seen.clear();
    rt.dispose();
    common.surfaceZ.value = null;
  }
  return { track, draw, reset, dispose };
}

// ../engine2/motion/index.mjs
var vertexShader3 = `
void main(){gl_Position=vec4(position.xy,0.,1.);}
`;
var originalFilter = ` vec3 past=opponent(old.rgb/old.a);
 vec3 center=opponent(now),lo=center,hi=center,sum=center,sq=center*center;
 for(int y=-1;y<=1;++y)for(int x=-1;x<=1;++x){
  if(x==0&&y==0)continue;
  ivec2 q=clamp(id+ivec2(x,y),ivec2(0),ivec2(sizePx)-1);
  vec3 c=opponent(texelFetch(currentRGB,q,0).rgb);
  lo=min(lo,c);hi=max(hi,c);sum+=c;sq+=c*c;
 }
 vec3 mean=sum/9.;
 vec3 sigma=sqrt(max(sq/9.-mean*mean,vec3(0.)));
 vec3 extent=sigma*(dynamicScene?1.25:1.72)+.0001;
 lo=max(lo,mean-extent);hi=min(hi,mean+extent);
 vec3 mid=(lo+hi)*.5;
 vec3 outside=abs(past-mid)/max((hi-lo)*.5,vec3(.0001));
 float shrink=max(1.,max(outside.x,max(outside.y,outside.z)));
 vec3 clipped=mid+(past-mid)/shrink;
 // Samples with matching geometry can reuse more history. Keep the
 // conservative camera fallback for untracked foliage and water.
 float mismatch=length(past-center)/(.018+.16*max(center.x,mean.x)+1.65*length(sigma));
 float reactive=stationary&&!dynamicScene?0.:smoothstep(.35,1.8,mismatch);
 float motion=smoothstep(1.,42.,length(travel));
 float weight=min(blend,dynamicScene?(tracked?.67:.46):.875)*old.a*(1.-motion*(tracked?.35:.61))*(1.-reactive*(dynamicScene?.94:.58));
 gl_FragColor.rgb=mix(now,max(vec3(0.),radiance(clipped)),weight);`;
var rebuild = (filter2) => `
uniform highp sampler2D currentRGB,currentZ,history;
uniform vec2 sizePx;
uniform mat4 toPrevious;
uniform vec4 previousZ,eyeZ;
uniform float blend;
uniform bool stationary,dynamicScene;
${unpackVelocity}

// Reversible luma / opponent colour coordinates for neighbourhood testing.
vec3 opponent(vec3 c){
 return vec3(dot(c,vec3(.25,.5,.25)),(c.r-c.b)*.5,(c.g-(c.r+c.b)*.5)*.5);
}
vec3 radiance(vec3 c){return vec3(c.x-c.z+c.y,c.x+c.z,c.x-c.z-c.y);}

#ifdef HISTORY_HALF
 float packZ(float z){return min(z,65504.);}
 float unpackZ(float z){return z;}
 float depthLimit(float z){return .002+.006*max(z,.75);}
#else
 float packZ(float z){return min(log2(1.+z)*.10,1.);}
 float unpackZ(float z){return exp2(z*10.)-1.;}
 // Half an 8-bit bin of this logarithm is ~1.37% of (1+z). Keep
 // quantisation alone from reducing stationary history confidence.
 float depthLimit(float z){return .030*(1.+z);}
#endif

// Reject each tap before bilinear interpolation. A depth-filtered average
// across a silhouette can otherwise invent a surface that never existed.
vec4 tap(ivec2 p,float expected){
 vec4 c=texelFetch(history,clamp(p,ivec2(0),ivec2(sizePx)-1),0);
 float delta=abs(unpackZ(c.a)-expected);
 float threshold=depthLimit(expected);
 float visible=1.-smoothstep(.5*threshold,threshold,delta);
 return vec4(c.rgb*visible,visible);
}
float depthAt(ivec2 id){
 float d=texelFetch(currentZ,clamp(id,ivec2(0),ivec2(sizePx)-1),0).r*2.-1.;
 return -(eyeZ.x*d+eyeZ.y)/(eyeZ.z*d+eyeZ.w);
}
void main(){
 ivec2 id=ivec2(gl_FragCoord.xy);
 vec3 now=texelFetch(currentRGB,id,0).rgb;
 float ndc=texelFetch(currentZ,id,0).r*2.-1.;
 float invW=eyeZ.z*ndc+eyeZ.w;
 float depth=-(eyeZ.x*ndc+eyeZ.y)/invW;
 gl_FragColor=vec4(now,packZ(depth));
 if(blend<=0.||invW<=0.)return;

 vec4 clip=vec4(gl_FragCoord.xy*(2./sizePx)-1.,ndc,1.);
 vec4 prev=toPrevious*clip;
 vec4 flow=flowAt(id);
 if(flow.a>1.5)return;
 bool tracked=flow.a>.5;
 if(!tracked&&(prev.w<=0.||any(greaterThan(abs(prev.xyz),vec3(prev.w*1.00001)))))return;
 vec2 oldPx=tracked?gl_FragCoord.xy+flow.xy:(stationary?gl_FragCoord.xy:(prev.xy/prev.w*.5+.5)*sizePx);
 if(any(lessThan(oldPx,vec2(0.)))||any(greaterThan(oldPx,sizePx)))return;
 vec2 travel=oldPx-gl_FragCoord.xy;
 float expected=tracked?flow.z:(stationary?depth:-dot(previousZ,clip)/invW);
 vec4 old;
 if(stationary&&!tracked){
  old=tap(id,expected);
  if(!dynamicScene&&old.a<1.){
   // A static silhouette is hit on only part of the jitter cycle. Treat
   // this as subpixel coverage only if one of the adjacent current
   // surfaces has the missing depth. A full disocclusion still rejects.
   vec4 prior=texelFetch(history,id,0);
   float z=unpackZ(prior.a);
   float dx=min(abs(depthAt(id+ivec2(1,0))-z),abs(depthAt(id-ivec2(1,0))-z));
   float dy=min(abs(depthAt(id+ivec2(0,1))-z),abs(depthAt(id-ivec2(0,1))-z));
   if(min(dx,dy)<depthLimit(z))old=vec4(prior.rgb,1.);
  }
 }else{
  vec2 f=fract(oldPx-.5);
  ivec2 p=ivec2(floor(oldPx-.5));
  old=mix(mix(tap(p,expected),tap(p+ivec2(1,0),expected),f.x),
          mix(tap(p+ivec2(0,1),expected),tap(p+ivec2(1,1),expected),f.x),f.y);
 }
 if(old.a<.04)return;
${filter2}
}
`;
var offsets = Array.from({ length: 8 }, (_, i) => {
  const angle = (i - 1) * Math.PI * 6 / 7 + 0.19;
  return i ? [0.435 * Math.cos(angle), 0.435 * Math.sin(angle)] : [0, 0];
});
function makeMotion(renderer, hdr, tuning = null) {
  const fragmentShader2 = rebuild(originalFilter);
  const stats = {
    tracked: 0,
    visible: 0,
    skinned: 0,
    dynamic: 0,
    morph: 0,
    draws: 0,
    history: 0,
    vectorFormat: hdr ? "RGBA16F" : "RGBA8 (11+11+8+2)"
  };
  const velocity = makeVelocity(renderer, hdr, stats);
  const targets = [0, 1].map((i) => {
    const rt = new T9.WebGLRenderTarget(1, 1, {
      depthBuffer: false,
      stencilBuffer: false,
      type: hdr ? T9.HalfFloatType : T9.UnsignedByteType,
      format: T9.RGBAFormat,
      minFilter: T9.LinearFilter,
      magFilter: T9.LinearFilter,
      generateMipmaps: false
    });
    rt.texture.name = "Temporal history " + i;
    return rt;
  });
  const uniforms2 = {
    hasVelocity: { value: false },
    velocityField: { value: null },
    currentRGB: { value: null },
    currentZ: { value: null },
    history: { value: null },
    sizePx: { value: new T9.Vector2() },
    toPrevious: { value: new T9.Matrix4() },
    previousZ: { value: new T9.Vector4() },
    eyeZ: { value: new T9.Vector4() },
    stationary: { value: false },
    dynamicScene: { value: false },
    blend: { value: 0 }
  };
  const material = new T9.ShaderMaterial({
    uniforms: uniforms2,
    defines: hdr ? { HISTORY_HALF: 1 } : {},
    vertexShader: vertexShader3,
    fragmentShader: fragmentShader2,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: T9.NoBlending
  });
  const alternate = tuning?.filter ? new T9.ShaderMaterial({
    uniforms: uniforms2,
    defines: material.defines,
    vertexShader: vertexShader3,
    fragmentShader: rebuild(tuning.filter),
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: T9.NoBlending
  }) : null;
  const stage = tuning?.pass ?? ((label, fn) => fn());
  const visual = new T9.ShaderMaterial({
    uniforms: uniforms2,
    defines: material.defines,
    vertexShader: vertexShader3,
    fragmentShader: `
   uniform highp sampler2D currentRGB;
   ${unpackVelocity}
   void main(){
    ivec2 id=ivec2(gl_FragCoord.xy);
    vec4 v=flowAt(id);
    vec3 rgb=texelFetch(currentRGB,id,0).rgb;
    float l=dot(rgb,vec3(.2126,.7152,.0722));
    vec3 base=vec3(.009+.21*l/(l+.46));
    vec3 c=base;
    if(v.a>1.5)c=mix(base,vec3(.72,.15,.045),.56);
    else if(v.a>.5){
     // Colour wheel encodes visible travel, opposite to the lookup vector.
     float speed=length(v.xy);
     vec2 axis=-v.xy/max(.0001,speed);
     vec3 hue=.5+.48*vec3(axis.x,-.5*axis.x+.866*axis.y,-.5*axis.x-.866*axis.y);
     c=mix(base+vec3(.01,.045,.05),hue,smoothstep(.02,.28,speed)*(.31+.68*speed/(speed+6.)));
    }
    gl_FragColor=vec4(c,1.);
   }
  `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: T9.NoBlending
  });
  const debugTarget = new T9.WebGLRenderTarget(1, 1, { depthBuffer: false });
  debugTarget.texture.name = "Motion field diagnostic";
  const scene = new T9.Scene(), ortho = new T9.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const quad = new T9.Mesh(new T9.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  const stable = new T9.Matrix4(), perturbed = new T9.Matrix4(), inverse = new T9.Matrix4();
  const prevProjection = new T9.Matrix4(), prevView = new T9.Matrix4(), oldFromClip = new T9.Matrix4();
  const position = new T9.Vector3(), lastPosition = new T9.Vector3(), rotation = new T9.Quaternion(), lastRotation = new T9.Quaternion();
  let count = 0, write = 0, prepared = null;
  function jitter(camera, w, h, index = 0) {
    const [x, y] = offsets[index & 7], projection = camera.projectionMatrix;
    prepared = camera;
    stable.copy(projection);
    const e = projection.elements;
    if (camera.isOrthographicCamera) {
      e[12] += 2 * x / w;
      e[13] += 2 * y / h;
    } else {
      e[8] -= 2 * x / w;
      e[9] -= 2 * y / h;
    }
    perturbed.copy(projection);
    camera.projectionMatrixInverse.copy(projection).invert();
  }
  function reset() {
    count = 0;
    stats.history = 0;
    velocity.reset();
  }
  function resolve(source, depth, camera, w, h, moving = false, debugVelocity = false) {
    if (w !== targets[0].width || h !== targets[0].height) {
      for (const rt of targets) rt.setSize(w, h);
      reset();
    }
    if (prepared !== camera || !perturbed.equals(camera.projectionMatrix)) stable.copy(camera.projectionMatrix);
    prepared = null;
    position.setFromMatrixPosition(camera.matrixWorld);
    rotation.setFromRotationMatrix(camera.matrixWorld);
    const a = stable.elements, b = prevProjection.elements;
    if (count && (lastPosition.distanceToSquared(position) > 0.5625 || Math.abs(lastRotation.dot(rotation)) < 0.996 || Math.abs(a[0] / b[0] - 1) > 0.08 || Math.abs(a[5] / b[5] - 1) > 0.08 || Math.abs(a[8] - b[8]) > 0.1 || Math.abs(a[9] - b[9]) > 0.1 || a[11] !== b[11] || a[10] !== b[10] || a[14] !== b[14])) reset();
    const u = uniforms2;
    u.stationary.value = stable.equals(prevProjection) && camera.matrixWorldInverse.equals(prevView);
    u.dynamicScene.value = !!moving;
    u.blend.value = count / (count + 1);
    u.currentRGB.value = source.texture ?? source;
    u.currentZ.value = depth;
    const drawVelocity = () => velocity.draw(camera, depth, w, h, stable, prevProjection, count > 0, moving || debugVelocity);
    const vectors = stats.tracked && (moving || debugVelocity) ? stage("\u8868\u9762\u8FD0\u52A8", drawVelocity) : drawVelocity();
    u.hasVelocity.value = !!vectors;
    u.velocityField.value = vectors ?? u.currentRGB.value;
    u.history.value = count ? targets[1 - write].texture : u.currentRGB.value;
    u.sizePx.value.set(w, h);
    inverse.copy(stable).invert();
    const e = inverse.elements;
    u.eyeZ.value.set(e[10], e[14], e[11], e[15]);
    oldFromClip.multiplyMatrices(prevView, camera.matrixWorld).multiply(inverse);
    const z = oldFromClip.elements;
    u.previousZ.value.set(z[2], z[6], z[10], z[14]);
    u.toPrevious.value.multiplyMatrices(prevProjection, oldFromClip);
    const out = targets[write], before = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(out);
      if (alternate && tuning.enabled()) quad.material = alternate;
      stage("\u65F6\u57DF\u91CD\u5EFA", () => renderer.render(scene, ortho));
      if (debugVelocity) {
        debugTarget.setSize(w, h);
        renderer.setRenderTarget(debugTarget);
        quad.material = visual;
        renderer.render(scene, ortho);
      }
    } finally {
      quad.material = material;
      renderer.setRenderTarget(before);
    }
    prevView.copy(camera.matrixWorldInverse);
    prevProjection.copy(stable);
    lastPosition.copy(position);
    lastRotation.copy(rotation);
    write = 1 - write;
    stats.history = Math.min(count + 1, 8);
    count = Math.min(count + 1, 7);
    return debugVelocity ? debugTarget.texture : out.texture;
  }
  function dispose() {
    for (const rt of targets) rt.dispose();
    quad.geometry.dispose();
    alternate?.dispose();
    material.dispose();
    visual.dispose();
    debugTarget.dispose();
    velocity.dispose();
    uniforms2.currentRGB.value = uniforms2.currentZ.value = uniforms2.history.value = uniforms2.velocityField.value = prepared = null;
    reset();
  }
  return { track: velocity.track, jitter, resolve, reset, dispose, stats };
}

// ../engine2/core/sky.mjs
import * as T10 from "three";
function makeSky(direction) {
  const geometry = new T10.SphereGeometry(1, 32, 16);
  const material = new T10.ShaderMaterial({
    side: T10.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sun: { value: direction } },
    vertexShader: `
   varying vec3 ray;
   void main(){
    ray=position;
    vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
    gl_Position=p.xyww;
   }`,
    fragmentShader: `
   uniform vec3 sun;
   varying vec3 ray;
   float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
   }
   float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
       mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   float clouds(vec2 p){
    float n=0.,a=.51;
    for(int i=0;i<6;i++){
     n+=noise(p)*a;p=mat2(1.77,-1.1,1.1,1.77)*p+17.4;a*=.5;
    }
    return n;
   }
   void main(){
    vec3 r=normalize(ray);
    float y=max(.01,r.y),mu=max(dot(r,sun),0.);
    vec2 uv=r.xz/(.085+y)*vec2(1.2,2.1);
    float a=clouds(uv+vec2(7.3,2.)),b=clouds(uv+.05*sun.xz+vec2(7.3,2.));
    float opacity=smoothstep(.36,.67,a)*smoothstep(.0,.11,r.y);
    vec3 ivory=vec3(.88,.86,.73),zenith=vec3(.092,.198,.30);
    vec3 sky=mix(ivory,zenith,pow(y,.46))+.22*pow(mu,8.);
    vec3 lit=mix(vec3(.32,.375,.41),ivory*1.59,clamp(.56+2.9*(a-b),0.,1.));
    vec3 c=mix(sky,lit,opacity)+vec3(1.,.74,.38)*
      (.55*pow(mu,34.)+2.7*pow(mu,220.)+14.*smoothstep(.99989,.99999,mu))*(1.-.78*opacity);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
  });
  const mesh = new T10.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 9900;
  return { mesh, dispose() {
    material.dispose();
    geometry.dispose();
  } };
}

// ../engine2/core/film.mjs
import * as T11 from "three";
function makeFilm(renderer, hdr, stage = (_, draw) => draw()) {
  const target = (w, h, float = false) => new T11.WebGLRenderTarget(w, h, {
    type: float && hdr ? T11.HalfFloatType : T11.UnsignedByteType,
    depthBuffer: false
  });
  const light = target(32, 32), tiles = target(4, 4), adapt = [target(1, 1), target(1, 1)];
  const bloom = Array.from({ length: 4 }, () => target(1, 1, true));
  const u = {
    src: { value: null },
    pixel: { value: new T11.Vector2() },
    history: { value: null },
    automatic: { value: true },
    delta: { value: 0 },
    first: { value: 0 },
    ev: { value: 0 },
    clarity: { value: 0.16 },
    debug: { value: false },
    core: { value: bloom[1].texture },
    wide: { value: bloom[3].texture }
  };
  const ortho = new T11.OrthographicCamera(-1, 1, 1, -1, 0, 2), scene = new T11.Scene();
  const programs = [];
  function pass(code) {
    const mat = new T11.ShaderMaterial({
      vertexShader: vs,
      uniforms: u,
      depthWrite: false,
      depthTest: false,
      fragmentShader: "varying vec2 tc; uniform sampler2D src,history; uniform vec2 pixel; const vec3 Y=vec3(.2126,.7152,.0722);\n" + code
    });
    programs.push(mat);
    return mat;
  }
  const meter = pass(`
  void main(){
   float v=0.;
   for(int y=0;y<3;y++)for(int x=0;x<3;x++){
    vec2 uv=tc+(vec2(float(x),float(y))-1.)/96.;
    v+=clamp(log2(max(dot(texture2D(src,uv).rgb,Y),.002)), -7.,2.);
   }
   float weight=1.-.68*smoothstep(.09,.68,length(tc-.5));
   gl_FragColor=vec4((v/9.+7.)*(weight/9.),weight,0.,1.);
  }`);
  const sum = pass(`
  void main(){
   vec2 mean=vec2(0.);
   for(int y=0;y<8;y++)for(int x=0;x<8;x++)
    mean+=texture2D(src,tc+(vec2(float(x),float(y))-3.5)/32.).rg;
   gl_FragColor=vec4(mean/64.,0.,1.);
  }`);
  const exposure = pass(`
  uniform float delta;
  void main(){
   vec2 mean=vec2(0.);
   for(int y=0;y<4;y++)for(int x=0;x<4;x++)
    mean+=texture2D(src,(vec2(float(x),float(y))+.5)/4.).rg;
   float average=mean.x/max(mean.y,.0001)*9.-7.;
   float target=clamp((-3.42-average)*.55,-.68,.93);
   float prior=texture2D(history,vec2(.5)).r*2.-1.;
   float k=delta<0.?1.:1.-exp(-delta*(target>prior?2.05:4.15));
   gl_FragColor=vec4(mix(prior,target,k)*.5+.5,0.,0.,1.);
  }`);
  const down = pass(`
  uniform float first;
  vec3 tap(vec2 p){
   vec3 c=max(vec3(0.),texture2D(src,tc+pixel*p).rgb);
   float b=max(max(c.x,c.y),c.z);
   return first>.5?c*smoothstep(.66,1.7,b)*min(1.,7./max(.01,b)):c;
  }
  void main(){
   vec3 b=tap(vec2(0.))*.25;
   for(int i=0;i<4;i++){
    vec2 v=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);
    b+=.125*tap(v)+.0625*tap(vec2(v.x+v.y,v.x-v.y));
   }
   gl_FragColor=vec4(b,1.);
  }`);
  const print = pass(`
  uniform sampler2D core,wide;
  uniform bool automatic,debug;
  uniform float ev,clarity;
  vec3 film(vec3 x){
   // A gentle shoulder in a compressed gamut, restoring chroma in midtones.
   vec3 t=mix(x,vec3(dot(x,Y)),.145);
   vec3 y=(t*(2.29*t+.082))/(t*(2.22*t+.829)+.145);
   float l=dot(y,Y);
   return max(vec3(0.),mix(vec3(l),y,1.13-.19*smoothstep(.56,1.,l)));
  }
  void main(){
   vec3 a=max(vec3(0.),texture2D(src,tc).rgb),c=a;
   if(!debug){
    vec3 soft=.25*(texture2D(src,tc+vec2(pixel.x,0.)).rgb+texture2D(src,tc-vec2(pixel.x,0.)).rgb+
       texture2D(src,tc+vec2(0.,pixel.y)).rgb+texture2D(src,tc-vec2(0.,pixel.y)).rgb);
    float l=dot(a,Y),diff=l-dot(soft,Y);
    float local=clamp(diff/(l+.028),-.4,.4);
    a*=1.+local*clarity;
    vec3 glow=mix(texture2D(core,tc).rgb,texture2D(wide,tc).rgb,.54);
    float exposure=ev+(automatic?texture2D(history,vec2(.5)).r*2.-1.:0.);
    c=film((a+.05*glow)*exp2(exposure));
   }
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`);
  const quad = new T11.Mesh(new T11.PlaneGeometry(2, 2), print);
  quad.frustumCulled = false;
  scene.add(quad);
  let next = 0, ready = false;
  function draw(mat, input, out) {
    u.src.value = input;
    quad.material = mat;
    renderer.setRenderTarget(out);
    renderer.render(scene, ortho);
  }
  function render(image, w, h, { ev, auto, clarity }, dt, debug) {
    if (auto && !debug && (!ready || dt > 0)) stage("\u6D4B\u5149\u4E0E\u9002\u5E94", () => {
      draw(meter, image, light);
      draw(sum, light.texture, tiles);
      u.delta.value = ready ? Math.min(0.12, dt) : -1;
      u.history.value = ready ? adapt[1 - next].texture : tiles.texture;
      draw(exposure, tiles.texture, adapt[next]);
      ready = true;
      next = 1 - next;
    });
    u.history.value = ready ? adapt[1 - next].texture : tiles.texture;
    u.automatic.value = auto;
    u.ev.value = ev;
    u.debug.value = debug;
    u.clarity.value = clarity;
    if (!debug) stage("\u9AD8\u5149\u6269\u6563", () => {
      let a = w, b = h, input = image;
      for (const [k, rt] of bloom.entries()) {
        u.first.value = +(k === 0);
        u.pixel.value.set(1 / a, 1 / b);
        a = Math.max(1, a >> 1);
        b = Math.max(1, b >> 1);
        rt.setSize(a, b);
        draw(down, input, rt);
        input = rt.texture;
      }
    });
    u.pixel.value.set(1 / w, 1 / h);
    stage("\u6700\u7EC8\u5408\u6210", () => draw(print, image, null));
  }
  function dispose() {
    for (const resource of [light, tiles, ...adapt, ...bloom, ...programs, quad.geometry]) resource.dispose();
  }
  return { render, reset() {
    ready = false;
  }, dispose };
}

// ../engine2/perf/index.mjs
function fitPixels(width, height, { dpr = 1, maxPixels = 1536 * 864, scale = 1 } = {}) {
  if (![width, height, dpr, maxPixels, scale].every((n) => Number.isFinite(n) && n > 0) || maxPixels < 1)
    throw RangeError("Expected positive dimensions, density, pixel budget and scale");
  const budget = Math.floor(maxPixels);
  const factor = Math.min(dpr, Math.sqrt(budget / (width * height))) * Math.min(1, scale);
  const w = Math.min(budget, Math.max(1, Math.floor(width * factor)));
  const h = Math.min(Math.floor(budget / w), Math.max(1, Math.floor(height * factor)));
  return { width: w, height: h };
}
var elapsed = "EXT_disjoint_timer_query_webgl2";
var gap = "\u5176\u4ED6\u7ED8\u5236";
var clock = () => performance.now();
var blank = () => ({ cpuMs: 0, calls: 0, triangles: 0 });
var median = (a) => a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) * 0.5;
function makeMeter(renderer, { enabled = true, sampleEvery = 3, now = clock, separate = false } = {}) {
  if (!Number.isSafeInteger(sampleEvery) || sampleEvery < 1) throw RangeError("Invalid sampling period");
  let gl, ext, active = null, latest = null, measuring = false, closed = !enabled, whole = null;
  let frame = 0, cpu = blank(), cpuRows = /* @__PURE__ */ new Map(), gpu = null, dropped = 0;
  let previous = null, p95Ms = null, medianMs = null, serial = 0;
  const queue = [], intervals = [], pool = [];
  function probe() {
    if (closed) return;
    try {
      gl = renderer?.getContext?.();
      ext = gl?.getExtension?.(elapsed);
      if (!ext || gl?.getQuery?.(ext.TIME_ELAPSED_EXT, ext.QUERY_COUNTER_BITS_EXT) === 0) ext = null;
      if (ext) gl.getParameter(ext.GPU_DISJOINT_EXT);
    } catch {
      ext = null;
    }
  }
  probe();
  function present(stamp, moving = true) {
    if (closed) return;
    if (!moving || !Number.isFinite(stamp) || globalThis.document?.hidden) {
      intervals.length = 0;
      previous = p95Ms = medianMs = null;
      return;
    }
    const dt = previous === null ? null : stamp - previous;
    previous = stamp;
    if (dt === null || dt === 0) return;
    if (dt < 0 || dt > 250) {
      intervals.length = 0;
      p95Ms = medianMs = null;
      return;
    }
    serial++;
    intervals.push(dt);
    if (intervals.length > 90) intervals.shift();
    if (intervals.length >= 12) {
      const sorted = intervals.slice().sort((a, b) => a - b);
      p95Ms = sorted[Math.ceil(sorted.length * 0.95) - 1];
      medianMs = median(sorted);
    }
  }
  function remove(q) {
    try {
      gl.deleteQuery(q);
    } catch {
    }
  }
  function release(list) {
    for (const { query } of list) remove(query);
    list.length = 0;
  }
  function abort() {
    if (active) {
      try {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
      } catch {
      }
      remove(active);
      active = null;
    }
    if (latest?.queries) {
      release(latest.queries);
      latest.queries = null;
    }
  }
  function invalidate() {
    abort();
    dropped += queue.length;
    for (const entry of queue) release(entry.queries);
    queue.length = 0;
    gpu = null;
    whole = null;
    for (const q of pool) remove(q);
    pool.length = 0;
  }
  function poll() {
    if (!ext || closed) return;
    try {
      if (gl.isContextLost?.()) {
        invalidate();
        ext = null;
        return;
      }
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        invalidate();
        return;
      }
      while (queue.length) {
        const item = queue[0], list = item.queries;
        if (frame - item.frame > 30) {
          release(list);
          queue.shift();
          dropped++;
          continue;
        }
        let n = list.length;
        while (n > 0 && gl.getQueryParameter(list[n - 1].query, gl.QUERY_RESULT_AVAILABLE)) n--;
        if (n) return;
        if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          invalidate();
          return;
        }
        const rows = /* @__PURE__ */ new Map();
        let total = 0;
        for (const { query, label } of list) {
          const ns = gl.getQueryParameter(query, gl.QUERY_RESULT);
          if (!Number.isFinite(ns) || ns < 0) {
            invalidate();
            return;
          }
          if (label !== null) {
            rows.set(label, (rows.get(label) || 0) + ns / 1e6);
            total += ns;
          }
        }
        queue.shift();
        for (const { query } of list) pool.length < 48 ? pool.push(query) : remove(query);
        if (total > 0 && item.whole) whole = { frame: item.frame, ms: total / 1e6, rows: item.keys };
        else if (total > 0) gpu = { frame: item.frame, ms: total / 1e6, rows };
        else dropped++;
      }
    } catch {
      invalidate();
      ext = null;
    }
  }
  function start() {
    if (!latest?.queries || active) return;
    if (latest.queries.length >= 48) {
      abort();
      dropped++;
      return;
    }
    let q;
    try {
      q = pool.pop() || gl.createQuery();
      if (!q) {
        abort();
        dropped++;
        return;
      }
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      active = q;
    } catch {
      if (q) remove(q);
      invalidate();
      ext = null;
    }
  }
  function stop(label) {
    if (!active) return;
    try {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      latest.queries.push({ query: active, label });
      active = null;
    } catch {
      invalidate();
      ext = null;
    }
  }
  const counts = () => renderer?.info?.render;
  function checkpoint(label) {
    const t = now(), c = counts();
    const calls = (c?.calls || 0) - latest.calls;
    const triangles = (c?.triangles || 0) - latest.triangles;
    if (label !== null || calls || triangles) {
      label ?? (label = gap);
      const row = cpuRows.get(label) || blank();
      row.calls += calls;
      row.triangles += triangles;
      row.cpuMs += t - latest.time;
      cpuRows.set(label, row);
      cpu.calls += calls;
      cpu.triangles += triangles;
    }
    if (!latest.whole) stop(label);
    latest.time = t;
    latest.calls = c?.calls || 0;
    latest.triangles = c?.triangles || 0;
  }
  function begin(stamp, moving) {
    if (closed) return;
    if (latest) abort();
    if (stamp !== void 0) present(stamp, moving);
    frame++;
    poll();
    cpu = blank();
    cpuRows = /* @__PURE__ */ new Map();
    const t = now(), c = counts();
    latest = { frame, begin: t, time: t, calls: c?.calls || 0, triangles: c?.triangles || 0, queries: null };
    if (!ext || (frame - 1) % sampleEvery !== 0) return;
    if (queue.length >= 6) {
      dropped++;
      return;
    }
    try {
      if (gl.getQuery?.(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) {
        dropped++;
        return;
      }
    } catch {
      invalidate();
      ext = null;
      return;
    }
    latest.whole = separate && (frame - 1) % (2 * sampleEvery) === 0;
    latest.queries = [];
    start();
  }
  function pass(label, fn) {
    if (!latest || measuring) return fn();
    checkpoint(null);
    start();
    const owner = latest;
    measuring = true;
    try {
      return fn();
    } catch (error) {
      abort();
      throw error;
    } finally {
      measuring = false;
      if (latest === owner) {
        checkpoint(String(label));
        start();
      }
    }
  }
  function end() {
    if (!latest) return;
    checkpoint(null);
    cpu.cpuMs = latest.time - latest.begin;
    if (latest.whole) {
      stop("\u6574\u5E27");
      latest.keys = new Set(cpuRows.keys());
    }
    if (latest.queries) queue.push(latest);
    latest = null;
  }
  function snapshot() {
    const valid = gpu && frame - gpu.frame <= 15 && cpuRows.size === gpu.rows.size && [...cpuRows.keys()].every((k) => gpu.rows.has(k));
    const passes = Array.from(cpuRows, ([label, row]) => ({ label, ...row, gpuMs: valid ? gpu.rows.get(label) : null }));
    const elapsed2 = separate ? whole : gpu;
    const usable = separate ? whole && frame - whole.frame <= 15 && cpuRows.size === whole.rows.size && [...cpuRows.keys()].every((k) => whole.rows.has(k)) : valid;
    const overlap = !!(separate && valid && usable && gpu.ms > whole.ms * 1.35);
    return {
      frame,
      supported: !!ext,
      gpuMs: usable ? elapsed2.ms : null,
      gpuFrame: usable ? elapsed2.frame : null,
      stageFrame: valid ? gpu.frame : null,
      separate,
      overlap,
      ...cpu,
      pending: queue.length,
      dropped,
      passes,
      p95Ms,
      medianMs,
      intervals: intervals.length,
      serial
    };
  }
  function reset() {
    invalidate();
    latest = null;
    cpuRows = /* @__PURE__ */ new Map();
    cpu = blank();
    frame = dropped = serial = 0;
    previous = p95Ms = medianMs = null;
    intervals.length = 0;
    if (!ext) probe();
  }
  function dispose() {
    closed = true;
    reset();
    ext = gl = null;
  }
  return { begin, pass, end, snapshot, reset, dispose, present, poll };
}
function makeScaler({ targetMs = 16.67, min: min2 = 0.625, max: max2 = 1, step = 0.0625 } = {}) {
  if (![targetMs, min2, max2, step].every((n) => Number.isFinite(n) && n > 0) || min2 > max2 || max2 > 1)
    throw RangeError("Invalid scale range or time budget");
  let scale = max2, source = "none", last = -1, previous = -1, eligible = 0, hot = 0, cold = 0;
  let lastTimed = null;
  const samples = [];
  function clear(first) {
    samples.length = 0;
    eligible = first;
    last = -1;
    hot = cold = 0;
  }
  function reset() {
    scale = max2;
    source = "none";
    previous = -1;
    lastTimed = null;
    clear(0);
  }
  function update(s, moving) {
    if (!moving || !s) {
      reset();
      return scale;
    }
    const fresh = Number.isFinite(s.gpuMs) && s.gpuMs > 0 && Number.isInteger(s.gpuFrame) && s.gpuFrame <= s.frame && s.frame - s.gpuFrame <= 15;
    if (s.frame < previous || lastTimed === null || !s.supported) lastTimed = s.frame;
    if (s.supported && fresh) lastTimed = s.gpuFrame;
    const timed = s.supported && (!(s.intervals >= 60) || s.frame - lastTimed < 60);
    const mode = timed ? "gpu" : "interval";
    if (source !== mode || s.frame < previous) {
      source = mode;
      clear(s.frame);
    }
    previous = s.frame;
    if (s.frame < eligible) return scale;
    const next = Math.min(max2, scale + step);
    let lower, raise;
    if (timed) {
      if (!fresh || s.gpuFrame <= last || s.gpuFrame < eligible) return scale;
      last = s.gpuFrame;
      samples.push(s.gpuMs);
      if (samples.length < 5) return scale;
      if (samples.length > 5) samples.shift();
      const ms = median(samples.slice().sort((a, b) => a - b));
      lower = ms > targetMs * 1.08;
      raise = ms * (next / scale) ** 2 < targetMs * 0.91;
    } else {
      if (s.intervals < 30 || !Number.isFinite(s.medianMs) || !Number.isFinite(s.p95Ms)) {
        hot = cold = 0;
        return scale;
      }
      if (s.serial <= last) return scale;
      last = s.serial;
      lower = s.medianMs > Math.max(1e3 / 45, targetMs * 1.25);
      raise = s.medianMs < targetMs * 1.05 && s.p95Ms < targetMs * 1.18;
    }
    hot = lower ? hot + 1 : 0;
    cold = raise ? cold + 1 : 0;
    const floor = timed ? min2 : Math.min(max2, Math.max(min2, 0.75));
    const wanted = hot >= (timed ? 2 : 8) ? Math.min(scale, Math.max(floor, scale - step)) : cold >= (timed ? 6 : 32) ? next : scale;
    if (wanted !== scale) {
      scale = wanted;
      clear(s.frame + (timed ? 10 : 60));
    }
    return scale;
  }
  return { update, reset, get scale() {
    return scale;
  }, get source() {
    return source;
  } };
}

// ../engine2/core/index.mjs
var defaults = Object.freeze({
  version: "B",
  sun: true,
  gi: true,
  ibl: true,
  ao: true,
  air: true,
  taa: true,
  auto: true,
  ev: 0,
  clarity: 0.28,
  debug: ""
});
function variants(scene, layers) {
  const table = /* @__PURE__ */ new Map();
  let installed = true;
  function register(root) {
    root.traverse((node) => {
      const m = node.material;
      for (const mat of Array.isArray(m) ? m : [m]) {
        let variant = function(fn, k) {
          return [function(s, r) {
            const base = new Set(Object.keys(s.uniforms));
            fn.call(this, s, r);
            for (const [id, v] of Object.entries(s.uniforms)) if (!base.has(id)) custom.set(id, v);
            for (const [id, v] of custom) if (!(id in s.uniforms)) s.uniforms[id] = v;
          }, () => k];
        };
        if (!mat || table.has(mat) || !(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial)) continue;
        const before = mat.onBeforeCompile, key = mat.customProgramCacheKey, oldKey = key.call(mat);
        for (const layer of layers) layer.install(mat);
        const after = mat.onBeforeCompile, newKey = mat.customProgramCacheKey();
        const custom = /* @__PURE__ */ new Map();
        const pair = [variant(before, oldKey), variant(after, newKey), [before, key]];
        table.set(mat, pair);
        assign(mat, pair[+installed]);
      }
    });
  }
  function assign(m, [cb, key]) {
    m.onBeforeCompile = cb;
    m.customProgramCacheKey = key;
    m.needsUpdate = true;
  }
  function apply(on) {
    if (on === installed) return;
    for (const [m, pair] of table) assign(m, pair[+on]);
    installed = on;
  }
  register(scene);
  return { register, apply, dispose() {
    apply(2);
    table.clear();
  } };
}
function createEngine(renderer, scene, options = {}, plugin = null) {
  if (!scene?.isScene || !renderer?.isWebGLRenderer) throw TypeError("Expected WebGLRenderer and Scene");
  const { staticRoots = scene.children, volumes = [], dynamic = [], reference, metrics = true, lighting = {}, span = 40, center = [0, 0, 0], density = 1 } = options;
  const sun = options.sun ?? scene.children.find((o) => o.isDirectionalLight);
  if (!sun?.isDirectionalLight) throw TypeError("Supply a primary directional light");
  const dir = sun.getWorldPosition(new T12.Vector3()).sub(sun.target.getWorldPosition(new T12.Vector3())).normalize();
  if (dir.lengthSq() < 0.9 || !Number.isFinite(span) || span <= 0 || span > 70) throw RangeError("Invalid light or capture volume");
  const schema = plugin?.defaults ?? defaults;
  const cfg = { ...schema }, size = new T12.Vector2(), sceneCopy = Object.create(scene);
  sceneCopy.children = staticRoots.filter((o) => !dynamic.includes(o));
  const solar = makeSunCache(sceneCopy, dir, { soft: true, span, center });
  const gi = makeIrradiance(sceneCopy), ibl = makeProbes(sceneCopy, dir, volumes);
  const hdr = renderer.extensions.has("EXT_color_buffer_float");
  const depth = new T12.DepthTexture(1, 1, T12.UnsignedIntType);
  const source = new T12.WebGLRenderTarget(1, 1, { type: hdr ? T12.HalfFloatType : T12.UnsignedByteType, depthTexture: depth });
  const meter = makeMeter(renderer, { enabled: metrics, separate: !!plugin?.separateTimers });
  const ext = plugin?.connect({ renderer, scene, hdr, dir, solar, density, options, cfg, meter });
  const ao = makeIndirect(renderer, hdr), air = ext?.air ?? makeAtmosphere(renderer, hdr, solar, dir, density);
  const motion = ext?.motion ?? makeMotion(renderer, hdr), film = ext?.film ?? makeFilm(renderer, hdr);
  const stats = { ...ext?.stats, hdr, sun: solar.stats, irradiance: gi.stats, probes: ibl.stats, motion: motion.stats, samples: 0 };
  const sky = options.sky ? makeSky(dir) : null;
  if (sky) scene.add(sky.mesh);
  const surface = { install(m) {
    if (!m.isMeshStandardMaterial) return;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + "|sh-microfacet";
    m.onBeforeCompile = function(s, r) {
      prev.call(this, s, r);
      s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_fragment>", `
    vec3 shDx=dFdx(normal),shDy=dFdy(normal);
    float shVar=min(.018,.045*(dot(shDx,shDx)+dot(shDy,shDy)));
    roughnessFactor=sqrt(sqrt(pow(max(0.,roughnessFactor),4.)+shVar));
    #include <lights_physical_fragment>`);
    };
  } };
  const plane = makePlanar(scene, hdr);
  const materials = variants(scene, [gi, ibl, plane, surface, solar, ...ext?.layers ?? []]);
  for (const obj of dynamic) {
    motion.track(obj);
    ext?.track(obj);
  }
  const lights = [["sun", sun], ["hemi", options.hemi], ["fill", options.fill]].filter(([, l]) => l).map(([name, l]) => [l, l.intensity, lighting[name] ?? l.intensity]);
  const fog = scene.fog, originalDensity = fog?.density;
  let high = true, index = 0, dt = 0, disposed = false, begun = false, previousAuto;
  function reset(phase = 0) {
    motion.reset();
    film.reset();
    index = phase & 7;
    stats.samples = 0;
  }
  function resize(detail = true) {
    high = detail;
    reference?.resize?.(high);
    renderer.getDrawingBufferSize(size);
    source.setSize(size.x, size.y);
    reset();
  }
  function set(settings) {
    for (const [k, v] of Object.entries(settings)) {
      if (!Object.hasOwn(schema, k) || typeof v !== typeof schema[k]) throw TypeError("Invalid render option " + k);
      if (k === "version" && !["A", "B"].includes(v) || k === "debug" && !["", "sun", "ao", "velocity"].includes(v) || typeof v === "number" && !Number.isFinite(v)) throw RangeError("Invalid " + k);
    }
    const changed = Object.keys(settings).some((k) => cfg[k] !== settings[k]);
    Object.assign(cfg, settings);
    if (changed) reset();
  }
  function finish() {
    if (!begun) return;
    meter.end();
    renderer.info.autoReset = previousAuto;
    begun = false;
  }
  function bind(on) {
    materials.apply(on);
    if (sky) sky.mesh.visible = on;
    for (const m of solar.casters) m.castShadow = !(on && cfg.sun);
    gi.setEnabled(on && cfg.gi);
    ibl.setEnabled(on && cfg.ibl);
    if (fog?.isFogExp2) fog.density = on && cfg.air ? 0 : originalDensity;
    for (const [l, old, strength] of lights) l.intensity = on ? strength : old;
  }
  function prepare2(camera, frame = {}) {
    if (disposed) throw Error("Renderer was disposed");
    finish();
    previousAuto = renderer.info.autoReset;
    renderer.info.autoReset = false;
    begun = true;
    dt = frame.dt ?? 0;
    meter.begin();
    try {
      const on = cfg.version === "B";
      bind(on);
      if (on) meter.pass("\u65E5\u7167\u7F13\u5B58", () => solar.prepare(renderer, cfg.sun || cfg.debug === "sun", true));
      ext?.prepare(on);
    } catch (error) {
      finish();
      throw error;
    }
  }
  function render(world, camera, ...args) {
    if (!begun) throw Error("Call prepare before render, or use draw(camera)");
    const prior = renderer.getRenderTarget(), debug = cfg.debug;
    const temporal = cfg.version === "B" && (cfg.taa && !debug || debug === "velocity");
    const stable = temporal ? camera.projectionMatrix.clone() : null;
    try {
      if (cfg.version === "A") {
        meter.pass("\u57FA\u7840\u753B\u9762", () => {
          if (reference) reference.render(world, camera, ...args);
          else {
            renderer.setRenderTarget(null);
            renderer.render(world, camera);
          }
        });
        return;
      }
      const w = size.x, h = size.y;
      if (plane.surfaces) meter.pass("\u5C40\u90E8\u5012\u5F71", () => plane.render(renderer, camera, w, h, cfg.ibl && !debug));
      if (temporal) motion.jitter(camera, w, h, index);
      meter.pass("\u573A\u666F\u7740\u8272", () => {
        renderer.setRenderTarget(source);
        renderer.render(world, camera);
      });
      let rgb = source.texture;
      if (cfg.ao && !debug || debug === "ao") rgb = meter.pass("\u8FD1\u573A\u906E\u853D", () => ao.render(rgb, depth, camera, w, h, high, debug === "ao"));
      if (cfg.air && !debug || debug === "sun") rgb = meter.pass("\u5927\u6C14\u6563\u5C04", () => air.render(rgb, depth, camera, w, h, high, temporal ? index : 0, debug === "sun"));
      if (temporal) {
        const resolve = () => motion.resolve(rgb, depth, camera, w, h, dt > 0, debug === "velocity");
        rgb = ext?.motion ? resolve() : meter.pass("\u8FD0\u52A8\u4E0E\u65F6\u57DF", resolve);
        index = (index + 1) % 8;
        stats.samples = motion.stats.history;
      } else stats.samples = 1;
      const print = () => film.render(rgb, w, h, cfg, dt, !!debug);
      if (ext?.film) print();
      else meter.pass("\u66DD\u5149\u4E0E\u6210\u50CF", print);
    } finally {
      if (stable) {
        camera.projectionMatrix.copy(stable);
        camera.projectionMatrixInverse.copy(stable).invert();
      }
      renderer.setRenderTarget(prior);
      finish();
    }
  }
  function draw(camera, frame = {}) {
    if (!size.x || size.x !== renderer.domElement.width || size.y !== renderer.domElement.height) resize(high);
    prepare2(camera, frame);
    render(scene, camera);
  }
  function track(root) {
    materials.register(root);
    reset();
    const off = motion.track(root), unhook = ext?.track(root);
    return () => {
      off();
      unhook?.();
    };
  }
  function dispose() {
    if (disposed) return;
    finish();
    bind(false);
    disposed = true;
    ext?.dispose();
    if (sky) {
      scene.remove(sky.mesh);
      sky.dispose();
    }
    for (const item of [materials, plane, ao, air, motion, film, source, solar, gi, ibl, meter]) item.dispose();
  }
  return { set, config: cfg, stats, draw, prepare: prepare2, render, resize, reset, track, meter, dispose };
}

// core/optics.mjs
import * as T13 from "three";
function makeOptics(renderer, hdr, pass) {
  const target = (floating = false) => new T13.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    type: hdr && floating ? T13.HalfFloatType : T13.UnsignedByteType
  });
  const tile = target(true), adapt = [target(), target()], core = target(true), halo = target(true);
  tile.setSize(8, 8);
  const u = {
    src: { value: null },
    delta: { value: -1 },
    prior: { value: null },
    fine: { value: core.texture },
    wide: { value: halo.texture },
    automatic: { value: true },
    ev: { value: 0 },
    clarity: { value: 0 },
    texel: { value: new T13.Vector2() },
    diagnostic: { value: false }
  };
  const scene = new T13.Scene(), ortho = new T13.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const meshes = [];
  function program(body) {
    const m = new T13.ShaderMaterial({
      uniforms: u,
      vertexShader: vs,
      depthTest: false,
      depthWrite: false,
      blending: T13.NoBlending,
      toneMapped: false,
      fragmentShader: `
    varying vec2 tc;
    uniform highp sampler2D src,prior;
    uniform vec2 texel;
    const vec3 Y=vec3(.2126,.7152,.0722);
    float priorEV(){
     vec2 digits=floor(texelFetch(prior,ivec2(0),0).rg*255.+.5);
     return dot(digits,vec2(256.,1.))*(2./65535.)-1.;
    }
   ` + body
    });
    meshes.push(m);
    return m;
  }
  const measure = program(`
  void main(){
   float l=0.;
   for(int y=0;y<4;y++)for(int x=0;x<4;x++){
    vec3 c=texture2D(src,tc+(vec2(float(x),float(y))-1.5)/32.).rgb;
    l+=clamp(log2(max(.002,dot(Y,c))),-7.,2.);
   }
   float weight=1.-.68*smoothstep(.09,.68,length(tc-.5));
   gl_FragColor=vec4((l/16.+7.)*(weight/9.),weight,0.,1.);
  }`);
  const adaptEV = program(`
  uniform float delta;
  void main(){
   vec2 total=vec2(0.);
   for(int y=0;y<4;y++)for(int x=0;x<4;x++)
    total+=texture2D(src,(vec2(float(x),float(y))+.5)/4.).rg;
   float mean=total.r/max(.001,total.g)*9.-7.;
   float goal=clamp(( -3.37-mean)*.55,-.68,.93);
   float before=priorEV();
   float ev=delta<0.?goal:mix(before,goal,1.-exp(-delta*(goal>before?2.05:4.15)));
   float pair=floor(clamp(ev*.5+.5,0.,1.)*65535.+.5);
   gl_FragColor=vec4(floor(pair/256.)/255.,mod(pair,256.)/255.,0.,1.);
  }`);
  function reduce(first2) {
    return program(`
   vec3 sampleAt(vec2 v){
    vec3 c=max(vec3(0.),texture2D(src,tc+texel*v).rgb);
    ${first2 ? "float l=dot(c,Y); c*=smoothstep(.55,1.8,l)*min(1.,6./max(l,.01));" : ""}
    return c;
   }
   void main(){
    vec3 x=sampleAt(vec2(-1.,-1.))+sampleAt(vec2(-1.,1.))+
           sampleAt(vec2(1.,-1.))+sampleAt(vec2(1.,1.));
    gl_FragColor=vec4(x*.25,1.);
   }`);
  }
  const first = reduce(true), second = reduce(false);
  const finish = program(`
  uniform highp sampler2D fine,wide;
  uniform bool automatic,diagnostic;
  uniform float ev,clarity;
  vec3 response(vec3 x){
   float m=dot(x,Y);
   // Luminance shoulder rolls off hot reflections. Blend into neutral
   // highlights while keeping a separation between lit and shaded timber.
   vec3 t=mix(x,vec3(m),.095);
   vec3 y=t*(2.38*t+.063)/(t*(2.36*t+.80)+.161);
   float v=dot(y,Y);
   return clamp(mix(vec3(v),y,1.13-.21*smoothstep(.57,.99,v)),0.,1.);
  }
  void main(){
   vec3 c=max(vec3(0.),texture2D(src,tc).rgb);
   if(!diagnostic){
    // Opposed bilinear footprints keep the two-tap estimate centred.
    vec3 a=texture2D(src,tc+texel*vec2(.72,.72)).rgb;
    vec3 b=texture2D(src,tc-texel*vec2(.72,.72)).rgb;
    float l=dot(c,Y);
    float high=(l-.5*dot(a+b,Y))/(l+.035);
    c*=1.+clarity*clamp(high,-.38,.38);
    vec3 flare=mix(texture2D(fine,tc).rgb,texture2D(wide,tc).rgb,.65);
    float e=ev+(automatic?priorEV():0.);
    c=response((c+flare*.038)*exp2(e));
   }
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`);
  const quad = new T13.Mesh(new T13.PlaneGeometry(2, 2), finish);
  quad.frustumCulled = false;
  scene.add(quad);
  function draw(mat, src, out) {
    u.src.value = src;
    quad.material = mat;
    renderer.setRenderTarget(out);
    renderer.render(scene, ortho);
  }
  let ready = false, slot = 0;
  function render(src, w, h, { auto, ev, clarity }, dt, debug) {
    if (auto && !debug && (!ready || dt > 0)) pass("\u6D4B\u5149\u4E0E\u9002\u5E94", () => {
      draw(measure, src, tile);
      u.prior.value = ready ? adapt[1 - slot].texture : tile.texture;
      u.delta.value = ready ? Math.min(0.12, dt) : -1;
      draw(adaptEV, tile.texture, adapt[slot]);
      slot = 1 - slot;
      ready = true;
    });
    if (!debug) pass("\u9AD8\u5149\u6269\u6563", () => {
      core.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
      halo.setSize(Math.max(1, w >> 4), Math.max(1, h >> 4));
      u.texel.value.set(1 / w, 1 / h);
      draw(first, src, core);
      u.texel.value.set(1 / core.width, 1 / core.height);
      draw(second, core.texture, halo);
    });
    u.diagnostic.value = debug;
    u.automatic.value = auto;
    u.prior.value = ready ? adapt[1 - slot].texture : tile.texture;
    u.ev.value = ev;
    u.clarity.value = clarity;
    u.texel.value.set(1 / w, 1 / h);
    pass("\u6700\u7EC8\u5408\u6210", () => draw(finish, src, null));
  }
  function dispose() {
    for (const obj of [...meshes, tile, ...adapt, core, halo, quad.geometry]) obj.dispose();
  }
  return { render, dispose, reset() {
    ready = false;
  } };
}

// core/contact.mjs
import * as T14 from "three";
var resolution = 1024;
var fragment = `
 uniform highp sampler2D shContactDepth;
 uniform mat4 shContactMatrix;
 uniform float shContactStep;
 uniform bool shContactOn;
 float shContactVisibility(vec3 world){
  vec3 clip=(shContactMatrix*vec4(world,1.)).xyz;
  vec3 t=clip*.5+.5;
  // Project the geometric receiver plane, independent of the shading normal.
  // Take derivatives before the local-frustum branch. Slope is depth/texel.
  const float size=${resolution}.;
  vec3 n=cross(dFdx(t),dFdy(t));
  vec2 slope=-n.xy*(n.z/(n.z*n.z+1.e-30))/size;
  slope=clamp(slope,vec2(-4.*shContactStep),vec2(4.*shContactStep));
  float edge=max(abs(clip.x),abs(clip.y));
  if(edge>=.995||abs(clip.z)>=1.)return 1.;
  vec2 p=t.xy*size-.5;
  vec2 centre=floor(p+.5);
  float lit=0.;
  // Quadratic B-spline weights sum to one and vary smoothly across texels.
  for(int y=-1;y<=1;++y)for(int x=-1;x<=1;++x){
   vec2 tap=centre+vec2(float(x),float(y));
   vec2 delta=tap-p;
   vec2 r=abs(delta),tail=1.5-r;
   vec2 w=mix(.75-r*r,.5*tail*tail,step(vec2(.5),r));
   float z=texture2D(shContactDepth,(tap+.5)/size).r;
   float gap=z-t.z-dot(delta,slope)+.43*shContactStep;
   lit+=w.x*w.y*smoothstep(-.2*shContactStep,.2*shContactStep,gap);
  }
  return mix(lit,1.,smoothstep(.90,.995,edge));
 }
`;
function patch(source) {
  const at = "getDirectionalLightInfo( directionalLight, directLight );";
  const code = source.replace("#include <lights_fragment_begin>", T14.ShaderChunk.lights_fragment_begin);
  const start = code.indexOf(at), end = code.indexOf("RE_Direct(", start);
  const native = /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]+);/;
  const solar = /directLight\.color\*=(eSunTest\([^;]+);/;
  const block = code.slice(start, end);
  if (start < 0 || end < 0 || !native.test(block) || block.includes("eSunTest") && !solar.test(block))
    throw Error("Contact shadows require Three r180 lighting and installation after the sun cache");
  const combined = block.replace(at, at + `
   #if UNROLLED_LOOP_INDEX == 0
    float shStaticVis=1.,shNativeVis=1.;
   #endif
 `).replace(solar, "shStaticVis=$1;").replace(native, `
   #if UNROLLED_LOOP_INDEX == 0
    shNativeVis=$1;
   #else
    $&
   #endif
 `) + `
   #if UNROLLED_LOOP_INDEX == 0
    if(shContactOn){
     vec3 shWorld=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
     directLight.color*=min(min(shStaticVis,shNativeVis),shContactVisibility(shWorld));
    }else{
     directLight.color*=shStaticVis;
     directLight.color*=shNativeVis;
    }
   #endif
 `;
  return fragment + code.slice(0, start) + combined + code.slice(end);
}
function makeContact(renderer, scene, dir) {
  if (!scene?.isScene || !dir?.isVector3 || !Number.isFinite(dir.lengthSq()) || !dir.lengthSq()) throw TypeError("Expected Scene and a direction to the sun");
  const map = new T14.WebGLRenderTarget(resolution, resolution, {
    format: T14.RedFormat,
    depthTexture: new T14.DepthTexture(resolution, resolution, T14.UnsignedIntType),
    magFilter: T14.NearestFilter,
    minFilter: T14.NearestFilter
  });
  const view = new T14.OrthographicCamera(), casters = new T14.Scene();
  if (Math.abs(dir.clone().normalize().y) > 0.98) view.up.set(0, 0, 1);
  view.position.copy(dir).normalize();
  view.lookAt(0, 0, 0);
  view.updateMatrixWorld();
  const basis = new T14.Matrix4().extractRotation(view.matrixWorld), inverse = basis.clone().transpose();
  const u = { shContactOn: { value: false }, shContactStep: { value: 0 }, shContactDepth: { value: null }, shContactMatrix: { value: new T14.Matrix4() } };
  const stats = { resolution, tracked: 0, span: 3, texel: 6 / resolution };
  const roots = /* @__PURE__ */ new Map(), records = /* @__PURE__ */ new Map(), hooks = /* @__PURE__ */ new Map(), bounds = /* @__PURE__ */ new WeakMap();
  const box = new T14.Box3(), part = new T14.Box3(), shift = new T14.Box3(), project = new T14.Matrix4(), point = new T14.Vector3();
  const depth = new T14.MeshDepthMaterial({ side: T14.DoubleSide, colorWrite: false });
  const hidden = new T14.MeshDepthMaterial({ visible: false });
  const cuts = /* @__PURE__ */ new Map();
  let disposed = false;
  function install(m) {
    if (Array.isArray(m)) {
      m.forEach(install);
      return;
    }
    if (!(m?.isMeshStandardMaterial || m?.isMeshLambertMaterial) || hooks.has(m)) return;
    const before = m.onBeforeCompile, key = m.customProgramCacheKey, id = key.call(m);
    function after(s, r) {
      before.call(this, s, r);
      Object.assign(s.uniforms, u);
      s.fragmentShader = patch(s.fragmentShader);
    }
    m.onBeforeCompile = after;
    m.customProgramCacheKey = () => id + "|sh-contact-1";
    m.needsUpdate = true;
    hooks.set(m, () => {
      if (m.onBeforeCompile === after) {
        m.onBeforeCompile = before;
        m.customProgramCacheKey = key;
        m.needsUpdate = true;
      }
    });
  }
  function track(root) {
    if (!root?.isObject3D || disposed) throw TypeError("Expected a live Object3D");
    roots.set(root, (roots.get(root) || 0) + 1);
    stats.tracked = roots.size;
    let released = false;
    return () => {
      if (released || disposed) return;
      released = true;
      if (roots.get(root) > 1) {
        roots.set(root, roots.get(root) - 1);
        return;
      }
      roots.delete(root);
      stats.tracked = roots.size;
      for (const [mesh, p] of records) {
        let a = mesh;
        while (a && !roots.has(a)) a = a.parent;
        if (!a) {
          casters.remove(p);
          records.delete(mesh);
        }
      }
      if (!roots.size) off();
    };
  }
  function material(m) {
    if (!m?.visible || !m.depthWrite || !m.colorWrite || m.transparent || m.isShaderMaterial) return hidden;
    if (!m.alphaTest && !m.displacementMap) return depth;
    let d = cuts.get(m);
    if (!d) {
      d = depth.clone();
      cuts.set(m, d);
    }
    const map2 = m.alphaTest ? m.map ?? null : null, alpha = m.alphaTest ? m.alphaMap ?? null : null, displacement = m.displacementMap ?? null;
    if (map2 !== d.map || alpha !== d.alphaMap || displacement !== d.displacementMap) d.needsUpdate = true;
    d.map = map2;
    d.alphaMap = alpha;
    d.alphaTest = m.alphaTest;
    d.opacity = m.opacity;
    d.displacementMap = displacement;
    d.displacementScale = m.displacementScale ?? 1;
    d.displacementBias = m.displacementBias ?? 0;
    return d;
  }
  function bound(attr) {
    const version = attr.isInterleavedBufferAttribute ? attr.data.version : attr.version;
    let b = bounds.get(attr);
    if (!b || b.version !== version) {
      b = { version, box: new T14.Box3().setFromBufferAttribute(attr) };
      bounds.set(attr, b);
    }
    return b.box;
  }
  function include(mesh) {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isBatchedMesh || records.get(mesh)?.visible) return;
    const g = mesh.geometry, pos = g?.attributes.position;
    if (!pos?.count || pos.isGLBufferAttribute || !g.drawRange.count || mesh.isSkinnedMesh && !mesh.skeleton) return;
    const mats = Array.isArray(mesh.material) ? mesh.material.map(material) : material(mesh.material);
    if (mats === hidden || Array.isArray(mats) && !mats.some((m) => m !== hidden)) return;
    let p = records.get(mesh);
    if (!p) {
      p = mesh.isSkinnedMesh ? new T14.SkinnedMesh(g, mats) : new T14.Mesh(g, mats);
      p.matrixAutoUpdate = false;
      p.frustumCulled = false;
      records.set(mesh, p);
      casters.add(p);
    }
    p.visible = true;
    p.geometry = g;
    p.material = mats;
    p.matrix.copy(mesh.matrixWorld);
    p.morphTargetInfluences = mesh.morphTargetInfluences;
    part.copy(bound(pos));
    if (g.morphAttributes.position?.length) {
      stats.morph++;
      for (const [i, a] of g.morphAttributes.position.entries()) {
        const weight = p.morphTargetInfluences[i];
        if (!weight) continue;
        if (!g.morphTargetsRelative) {
          part.union(bound(a));
          continue;
        }
        shift.copy(bound(a));
        part.min.addScaledVector(weight > 0 ? shift.min : shift.max, weight);
        part.max.addScaledVector(weight > 0 ? shift.max : shift.min, weight);
      }
    }
    if (p.isSkinnedMesh) {
      stats.skinned++;
      p.skeleton = mesh.skeleton;
      p.bindMode = mesh.bindMode;
      p.bindMatrix.copy(mesh.bindMatrix);
      p.bindMatrixInverse.copy(mesh.bindMatrixInverse);
      for (const bone of p.skeleton.bones) if (bone) box.expandByPoint(point.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse));
    }
    if (pos.usage === T14.DynamicDrawUsage || pos.usage === T14.StreamDrawUsage) stats.dynamic++;
    box.union(part.applyMatrix4(project.multiplyMatrices(inverse, p.matrix)));
    stats.casters++;
    stats.draws += Array.isArray(mats) ? g.groups.filter((gr) => mats[gr.materialIndex]?.visible).length : 1;
  }
  function fit() {
    const dim = box.getSize(point), extent = Math.max(dim.x, dim.y);
    let span = stats.span;
    while (extent > span * 1.7) span *= 2;
    while (span > 3 && extent < span * 0.75) span /= 2;
    const texel = 2 * span / resolution, far = Math.max(32, Math.ceil(dim.z + 6 * span));
    stats.span = span;
    stats.texel = texel;
    box.getCenter(point);
    point.x = Math.round(point.x / texel) * texel;
    point.y = Math.round(point.y / texel) * texel;
    point.z = Math.ceil(box.max.z) + span;
    view.position.copy(point).applyMatrix4(basis);
    Object.assign(view, { left: -span, right: span, top: span, bottom: -span, near: 0.05, far });
    view.updateProjectionMatrix();
    view.updateMatrixWorld();
    u.shContactMatrix.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    u.shContactStep.value = texel / (far - view.near);
  }
  function off() {
    u.shContactOn.value = false;
    u.shContactDepth.value = null;
    Object.assign(stats, { active: false, casters: 0, draws: 0, skinned: 0, morph: 0, dynamic: 0 });
  }
  function render(enabled = true) {
    off();
    if (disposed || !enabled || !roots.size) return false;
    box.makeEmpty();
    for (const p of records.values()) p.visible = false;
    for (const root of roots.keys()) {
      let a = root;
      while (a && a !== scene && a.visible) a = a.parent;
      if (a !== scene || !scene.visible) continue;
      root.parent?.updateWorldMatrix(true, false);
      root.updateMatrixWorld(true);
      root.traverseVisible(include);
    }
    for (const [mesh, p] of records) if (!p.visible) {
      casters.remove(p);
      records.delete(mesh);
    }
    if (!stats.casters || box.isEmpty() || !Number.isFinite(box.getSize(point).lengthSq())) return false;
    fit();
    const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const auto = renderer.autoClear, shadow = renderer.shadowMap, { autoUpdate, needsUpdate } = shadow;
    try {
      shadow.autoUpdate = false;
      shadow.needsUpdate = false;
      renderer.autoClear = false;
      renderer.setRenderTarget(map);
      renderer.clear(false, true, false);
      renderer.render(casters, view);
      u.shContactDepth.value = map.depthTexture;
      u.shContactOn.value = stats.active = true;
      return true;
    } finally {
      renderer.setRenderTarget(target, face, level);
      renderer.autoClear = auto;
      shadow.autoUpdate = autoUpdate;
      shadow.needsUpdate = needsUpdate;
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    off();
    stats.tracked = 0;
    for (const undo of hooks.values()) undo();
    for (const d of cuts.values()) d.dispose();
    hooks.clear();
    cuts.clear();
    records.clear();
    casters.clear();
    roots.clear();
    depth.dispose();
    hidden.dispose();
    map.dispose();
  }
  off();
  return { install, track, render, dispose, stats };
}

// core/leaves.mjs
function makeLeaves(materials) {
  const enabled = { value: false }, thin = new Set(materials);
  const stats = { materials: 0 };
  function install(mat) {
    if (!thin.has(mat) && mat.userData?.thinLeaf !== true) return;
    const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + "|sh-thin-v1";
    stats.materials++;
    mat.onBeforeCompile = function(s, r) {
      before.call(this, s, r);
      const needle = "RE_Direct( directLight,";
      const start = s.fragmentShader.indexOf("getDirectionalLightInfo( directionalLight, directLight );");
      const i = start < 0 ? -1 : s.fragmentShader.indexOf(needle, start);
      if (i < 0) return;
      s.uniforms.thinEnabled = enabled;
      s.fragmentShader = "uniform bool thinEnabled;\n" + s.fragmentShader.slice(0, i) + `
    #if UNROLLED_LOOP_INDEX == 0
     if(thinEnabled){
      float forward=pow(max(0.,dot(normalize(vViewPosition),-directLight.direction)),5.);
      float back=max(0.,-dot(normal,directLight.direction));
      vec3 tint=sqrt(max(vec3(.0),diffuseColor.rgb))*vec3(.81,.76,.34);
      reflectedLight.directDiffuse+=tint*directLight.color*(.033+.176*forward)*(.13+.87*back);
     }
    #endif
    ` + s.fragmentShader.slice(i);
    };
  }
  return { install, stats, set(on) {
    enabled.value = on;
  } };
}

// core/history.mjs
var filter = `
 vec3 past=opponent(old.rgb/old.a);
 vec3 center=opponent(now),lo=center,hi=center;
 vec3 sum=center,sq=center*center;
 for(int i=0;i<4;i++){
  ivec2 d=i<2?ivec2(i==0?1:-1,0):ivec2(0,i==2?1:-1);
  ivec2 q=clamp(id+d,ivec2(0),ivec2(sizePx)-1);
  vec3 c=opponent(texelFetch(currentRGB,q,0).rgb);
  lo=min(lo,c);hi=max(hi,c);sum+=c;sq+=c*c;
 }
 vec3 mean=sum*.2;
 vec3 sigma=sqrt(max(sq*.2-mean*mean,vec3(0.)));
 vec3 extent=sigma*(dynamicScene?1.52:1.83)+.0001;
 vec3 a=max(lo,mean-extent),b=min(hi,mean+extent);
 vec3 mid=.5*(a+b);
 vec3 outside=abs(past-mid)/max(.5*(b-a),vec3(.0001));
 float rate=max(1.,max(outside.x,max(outside.y,outside.z)));
 vec3 clipped=mid+(past-mid)/rate;
 float motion=smoothstep(.5,32.,length(travel));
 float mismatch=length(past-center)/(.021+.18*max(center.x,mean.x)+1.7*length(sigma));
 float reactive=stationary&&!dynamicScene?0.:smoothstep(.33,1.7,mismatch);
 // Stationary background gets a longer history even while the actor moves.
 // Be conservative when depth taps disagree or luminance changes rapidly.
 float limit=tracked?.69:mix(.74,.34,motion);
 float weight=min(blend,dynamicScene?limit:.875)*old.a;
 weight*=(1.-reactive*(dynamicScene?.96:.60))*(1.-motion*(tracked?.41:.23));
 gl_FragColor.rgb=mix(now,max(vec3(0.),radiance(clipped)),weight);
`;

// core/mist.mjs
import * as T15 from "three";
function makeMist(renderer, hdr, cache, dir, density) {
  const result = new T15.WebGLRenderTarget(1, 1, { depthBuffer: false, type: hdr ? T15.HalfFloatType : T15.UnsignedByteType });
  const u = {
    ...cache.u,
    src: { value: null },
    zmap: { value: null },
    eye: { value: new T15.Vector3() },
    inv: { value: new T15.Matrix4() },
    sun: { value: dir },
    strength: { value: density },
    offset: { value: 0 },
    diagnostic: { value: false }
  };
  const shader3 = new T15.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: vs, fragmentShader: `
 varying vec2 tc;
 uniform highp sampler2D src,zmap,eSunDepth;
 uniform mat4 inv,eSunMatrix;
 uniform vec3 eye,sun;
 uniform float eSunOn,strength,offset;
 uniform bool diagnostic;
 float lit(vec3 p){
  vec3 v=(eSunMatrix*vec4(p,1.)).xyz;
  float edge=smoothstep(.94,1.,max(abs(v.x),abs(v.y)));
  vec3 t=v*.5+.5;
  return mix(smoothstep(-.00056,.00056,texture2D(eSunDepth,t.xy).r-t.z+.00012),1.,edge);
 }
 void main(){
  float d=texture2D(zmap,tc).r;
  vec4 q=inv*vec4(tc*2.-1.,d*2.-1.,1.);
  vec3 p=q.xyz/q.w;
  if(diagnostic){
   gl_FragColor=vec4(vec3(.025+.86*(d>.999999?1.:lit(p))),1.);return;
  }
  vec3 diff=p-eye;
  float distanceToEye=max(.0001,length(diff));
  vec3 ray=diff/distanceToEye;
  vec3 c=texture2D(src,tc).rgb;
  float span=min(distanceToEye,51.);
  float cosine=clamp(dot(ray,sun),-1.,1.);
  float phase=.148+.089*inversesqrt(pow(1.49-1.40*cosine,3.));
  // A common transmittance plus one direct-light integral replaces a
  // three-channel recurrence. Offset within each interval for temporal AA.
  float stepLength=span/12.;
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+offset);
  float trans=1.,beam=0.;
  for(int i=0;i<12;i++){
   float x=stepLength*(float(i)+noise);
   vec3 s=eye+x*ray;
   float fog=.00215+.0097*exp2(-max(s.y,0.)*.63);
   float loss=clamp(stepLength*fog*strength*smoothstep(1.,11.,x),0.,.1);
   float a=loss*(1.-.5*loss);
   beam+=trans*a*mix(1.,lit(s),eSunOn);
   trans*=1.-a;
  }
  vec3 sky=vec3(.13,.235,.361)*(1.-trans);
  vec3 light=vec3(.91,.63,.31)*phase*beam;
  gl_FragColor=vec4(mix(c,trans*c+sky+light,d>.999999?.16:1.),1.);
 }` });
  const scene = new T15.Scene(), camera2D = new T15.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const quad = new T15.Mesh(new T15.PlaneGeometry(2, 2), shader3);
  quad.frustumCulled = false;
  scene.add(quad);
  function render(image, z, camera, w, h, high, index, debug) {
    result.setSize(w, h);
    u.src.value = image;
    u.zmap.value = z;
    u.eye.value.setFromMatrixPosition(camera.matrixWorld);
    u.inv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    u.diagnostic.value = debug;
    u.offset.value = index * 0.61803399 % 1;
    renderer.setRenderTarget(result);
    renderer.render(scene, camera2D);
    return result.texture;
  }
  return { render, dispose() {
    quad.geometry.dispose();
    shader3.dispose();
    result.dispose();
  } };
}

// core/index.mjs
var defaults2 = Object.freeze({ ...defaults, enhanced: true, contact: true, foliage: true, optics: true, reconstruct: true, mist: true });
function connect({ renderer, scene, dir, hdr, cfg, solar, density, options, meter }) {
  const pass = meter.pass;
  const contact = makeContact(renderer, scene, dir), leaves = makeLeaves(options.leaves ?? []);
  const oldAir = makeAtmosphere(renderer, hdr, solar, dir, density), newAir = makeMist(renderer, hdr, solar, dir, density);
  const air = {
    render(...args) {
      return (cfg.enhanced && cfg.mist ? newAir : oldAir).render(...args);
    },
    dispose() {
      oldAir.dispose();
      newAir.dispose();
    }
  };
  const motion = makeMotion(renderer, hdr, { filter, pass, enabled: () => cfg.enhanced && cfg.reconstruct });
  const optics = makeOptics(renderer, hdr, pass), original = makeFilm(renderer, hdr, pass);
  const film = {
    render(...args) {
      return (cfg.enhanced && cfg.optics ? optics : original).render(...args);
    },
    reset() {
      original.reset();
      optics.reset();
    },
    dispose() {
      original.dispose();
      optics.dispose();
    }
  };
  function prepare2(on) {
    const use = on && cfg.enhanced;
    leaves.set(use && cfg.foliage);
    if (use && cfg.sun && cfg.contact && contact.stats.tracked) pass("\u8FD1\u8DDD\u52A8\u5F71", () => contact.render(true));
    else contact.render(false);
  }
  return {
    prepare: prepare2,
    air,
    motion,
    film,
    track: contact.track,
    layers: [contact, leaves],
    stats: { contact: contact.stats, leaves: leaves.stats },
    dispose: contact.dispose
  };
}
function createEngine2(renderer, scene, options = {}) {
  return createEngine(renderer, scene, options, { defaults: defaults2, connect, separateTimers: true });
}
export {
  createEngine2 as createEngine,
  defaults2 as defaults,
  fitPixels,
  makeScaler
};
