// Real-proportioned people: loads a baked body, gives it skin/cloth/hair shading and a flat-driven skeleton.
import { THREE, V } from './core.js';
import { lamps } from './mat.js';
import { sky } from './render.js';

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'fingL', 'fing2_L', 'thumbL', 'clavR', 'armR', 'foreR', 'handR', 'fingR', 'fing2_R', 'thumbR', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR', 'jaw', 'eyeL', 'eyeR', 'lidL', 'lidR', 'browL', 'browR', 'lipL', 'lipR'];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const TY = { f32: Float32Array, u32: Uint32Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, i16: Int16Array };
const cache = new Map(), base = new URL('../people/', import.meta.url).href;

export function decode(buf) {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, a = {};
  for (const [name, ty, k, off, len] of h.attrs) a[name] = { k, d: new TY[ty](buf.slice(o + off, o + off + len * TY[ty].BYTES_PER_ELEMENT)) };
  const g = new THREE.BufferGeometry(), p = new Float32Array(a.position.d.length), q = a.position.d;
  for (let i = 0; i < p.length; i++) { const x = i % 3; p[i] = h.lo[x] + q[i] / 65535 * (h.hi[x] - h.lo[x]); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const nr = new Int8Array(p.length / 3 * 4); for (let i = 0, j = 0; i < a.normal.d.length; i += 3, j += 4) { nr[j] = a.normal.d[i]; nr[j + 1] = a.normal.d[i + 1]; nr[j + 2] = a.normal.d[i + 2]; }
  const ib = new THREE.InterleavedBuffer(nr, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true));
  g.setAttribute('uv', new THREE.BufferAttribute(a.uv.d, 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(a.skinIndex.d, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(a.skinWeight.d, 4, true));
  const mt = new Uint8Array(p.length / 3 * 4); a.mat.d.forEach((m, i) => { mt[i * 4] = m; }); g.setAttribute('mat', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(mt, 4), 1, 0));
  g.setIndex(new THREE.BufferAttribute(a.index.d, 1)); if (a.index2) g.userData.low = new THREE.BufferAttribute(a.index2.d, 1);
  h.inv = h.bones.map(b => new THREE.Matrix4().makeBasis(V(...b.c.slice(0, 3)), V(...b.c.slice(3, 6)), V(...b.c.slice(6, 9))).multiply(new THREE.Matrix4().makeTranslation(-b.h[0], -b.h[1], -b.h[2])));
  h.par = h.bones.map(b => b.p ? BONES.indexOf(b.p) : -1); h.off = h.bones.map(b => V(...b.o)); return { g, h };
}

// Region 1 = cloth, 0 = skin, 2 = hair, 3 = shoes, 4 = eyes, 5 = brows/lashes, 6 = gloss plastic (glasses), 7 = puffer nylon
export function humanMaterial(map, nmap, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0, side: THREE.DoubleSide, envMapIntensity: o.env ?? 1 });
  m.userData.u = { nMap: { value: nmap }, cloth: { value: new THREE.Color(o.cloth ?? '#fff') }, hurt: { value: 0 }, wet: { value: 0 }, bald: { value: 0 }, legC: { value: new THREE.Color('#fff') }, legY: { value: -9 }, legS: { value: 9 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u); s.uniforms.uFill = sky.fill; lamps(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float mat; varying float vMat,vRY;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMat=mat; vRY=position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vMat,vRY; uniform vec3 uFill,legC; uniform float bald,legY,legS; uniform sampler2D nMap; uniform vec3 cloth; float gSkin; float gMat;
float hN(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);} float vN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hN(i),hN(i+vec2(1,0)),f.x),mix(hN(i+vec2(0,1)),hN(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <map_fragment>', `gMat=floor(vMat+.5); gSkin=gMat<.5?1.:0.;
vec4 tx=texture2D(map,vMapUv); diffuseColor.rgb*=tx.rgb;
if(gMat==2.&&bald>.5) discard;
if(gMat==2.||gMat==5.){ float al=texture2D(map,vMapUv+(gMat==2.?vec2(512./1792.,0.):vec2(0.,-.25))).g; if(al<(gMat==2.?.42:.3)) discard; diffuseColor.rgb*=gMat==2.?mix(.55,1.,al):1.; }
if(gMat==1.) diffuseColor.rgb=vRY<legY?legC*(.72+.28*min(1.,dot(tx.rgb,vec3(.6)))):diffuseColor.rgb*cloth; if(gMat<.5&&vRY<legY&&vRY>legS) diffuseColor.rgb=legC*.9; if(gMat==6.) diffuseColor.rgb=vec3(.012); if(gMat==7.) diffuseColor.rgb=vec3(.0125,.0128,.0145); if(gMat==8.) diffuseColor.rgb=vec3(.2);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=gMat<.5?.5:gMat==1.?.88:gMat==2.?.46:gMat==3.?.5:gMat==4.?.04:gMat==6.?.12:gMat==7.?.4:gMat==8.?.25:.8;
if(gMat<.5) roughnessFactor+=.22*(.5-dot(tx.rgb,vec3(.333)));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if(gMat==7.){ vec2 k=vMapUv*vec2(70.,30.); float fw=clamp(1.-max(fwidth(k.x),fwidth(k.y))*1.6,0.,1.); float H=(vN(k)*.7+vN(k*2.1+7.)*.3)*fw; vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition); vec3 r1=cross(dpy,normal),r2=cross(normal,dpx); float dt=dot(dpx,r1); float a=dFdx(H)*.0028,b=dFdy(H)*.0028; normal=normalize(abs(dt)*normal-sign(dt)*(a*r1+b*r2)); }
if(gMat==1.){ vec2 nu=vec2(vMapUv.x*1792./768.,(vMapUv.y-.25)/.75); vec3 mn=texture2D(nMap,nu).xyz*2.-1.; mn.xy*=1.1;
 vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(nu),s1=dFdy(nu); vec3 q1p=cross(q1,normal),q0p=cross(normal,q0); vec3 T=q1p*s0.x+q0p*s1.x,Bt=q1p*s0.y+q0p*s1.y; float dt=max(dot(T,T),dot(Bt,Bt)); float sc=dt==0.?0.:inversesqrt(dt);
 normal=normalize(T*mn.x*sc+Bt*mn.y*sc+normal*mn.z); }`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(/directSpecular \+= irradiance/g, 'directSpecular += irrS').replace('vec3 irradiance = dotNL * directLight.color;',
        `vec3 irradiance = dotNL * directLight.color; vec3 irrS=irradiance; if(gSkin>.5){ float nl=dot(geometryNormal,directLight.direction); vec3 w=vec3(.22,.10,.07); irradiance=pow(clamp((nl+w)/(1.+w),0.,1.),vec3(1.25))*directLight.color; }`))
      .replace('#include <opaque_fragment>', `if(gSkin>.5||gMat==1.){ float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.); outgoingLight+=diffuseColor.rgb*fr*(gSkin>.5?.25:.35)*irradiance; }
outgoingLight+=diffuseColor.rgb*uFill*(.3+.7*saturate(dot(normal,normalize(vViewPosition))));
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'human8'; return m;
}

// the page host serves no raw binary files, so meshes travel as base64 text inside JSON
function bytes(b64) { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
export async function loadHuman(id, R) {
  if (cache.has(id)) return cache.get(id);
  const job = (async () => {
    const tex = (f, srgb) => new THREE.TextureLoader().loadAsync(base + f).then(t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
    const [buf, map, n] = await Promise.all([fetch(base + id + '.json').then(r => { if (!r.ok) throw Error('people/' + id); return r.json(); }).then(j => bytes(j.data)), tex(id + '.jpg', true), tex(id + '_n.jpg', false)]);
    const { g, h } = decode(buf); return { id, g, h, map, n, mat: humanMaterial(map, n) };
  })(); cache.set(id, job); return job;
}

const depthMats = new Map();
export function buildHuman(src, o = {}) {
  const { h, g } = src;
  const bones = h.off.map((p, i) => { const b = new THREE.Bone(); b.position.copy(p); b.userData.rest = p.clone(); b.name = BONES[i]; return b; });
  bones[0].userData.rest.y -= h.ground; bones[0].position.y -= h.ground;
  h.par.forEach((p, i) => { if (p >= 0) bones[p].add(bones[i]); });
  const root = new THREE.Object3D(); root.add(bones[0]);
  const mat = o.cloth ? humanMaterial(src.map, src.n, o) : src.mat;
  let geo = g; if (o.low && g.userData.low) { geo = src.lowG ??= (() => { const k = g.clone(); k.setIndex(g.userData.low); return k; })(); }
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.bindMode = 'detached'; mesh.bind(new THREE.Skeleton(bones, h.inv.map(m => m.clone())), new THREE.Matrix4());
  if (!depthMats.has(src.id)) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); depthMats.set(src.id, d); }
  mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.boundingSphere = new THREE.Sphere(V(), 2);
  return { mesh, bones, root, parent: h.par, height: h.height, src };
}
