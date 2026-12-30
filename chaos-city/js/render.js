// Lighting, sky and the camera's film pipeline: HDR scene -> ambient occlusion -> haze -> bloom -> lens and grade.
import { THREE, G, V, lerp, clamp } from './core.js';

const FS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const NOISE = `float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;

// Looks for the time of day. Colours are linear light.
const C = (r, g, b) => new THREE.Vector3(r, g, b);
export const TIMES = {
  golden: { el: 21, az: 306, sun: C(1, .68, .40), sunI: 5.6, zen: C(.10, .20, .43), hor: C(1.05, .60, .34), gnd: C(.15, .115, .09), cloud: C(1.25, .78, .55), haze: C(.80, .50, .33), hazeD: .0020, exp: 1.34, env: 1.12, night: 0, wet: .55, stars: 0, sat: 1.08, con: 1.06 },
  day: { el: 52, az: 210, sun: C(1, .93, .82), sunI: 4.6, zen: C(.13, .30, .72), hor: C(.62, .74, .92), gnd: C(.2, .18, .16), cloud: C(1.25, 1.22, 1.2), haze: C(.58, .67, .80), hazeD: .0011, exp: 1.22, env: 1.0, night: 0, wet: .22, stars: 0, sat: 1.05, con: 1.05 },
  night: { el: 38, az: 150, sun: C(.42, .55, 1), sunI: .42, zen: C(.006, .010, .024), hor: C(.050, .040, .055), gnd: C(.02, .018, .02), cloud: C(.045, .040, .050), haze: C(.055, .045, .060), hazeD: .0042, exp: 1.9, env: 1.6, night: 1, wet: 1, stars: 1, sat: 1.12, con: 1.08 },
};
export const sky = { fill: { value: C(.2, .17, .15) }, sunDir: V(0, 1, 0), t: null, night: { value: 0 }, wet: { value: .5 }, time: { value: 0 }, refl: { value: null }, reflOn: { value: 0 }, res: { value: new THREE.Vector2() } };

const QUAL = {
  low: { dpr: .8, msaa: 0, shadow: 1024, ext: 46, ao: 0, refl: 0, blur: 0, bloom: 4 },
  medium: { dpr: 1, msaa: 2, shadow: 2048, ext: 60, ao: 1, refl: 0, blur: 1, bloom: 5 },
  high: { dpr: 1.25, msaa: 4, shadow: 3072, ext: 75, ao: 1, refl: .45, blur: 1, bloom: 6 },
  ultra: { dpr: 2, msaa: 4, shadow: 4096, ext: 90, ao: 1, refl: .6, blur: 1, bloom: 6 },
};
const R = {}; let quadCam, quad, rt = {}, bl = [], W = 1, H = 1;
export const film = { exposure: 1, sat: 1, blurK: 0, focus: 0, ca: .00016, vig: .26, fade: 0, tint: V(1, 1, 1), danger: 0, near: 6 };

const pass = (fs, u, defs = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false, defines: defs }); return m; };
const draw = (m, target) => { quad.material = m; G.renderer.setRenderTarget(target); G.renderer.render(quad, quadCam); };

export function initRender(canvas) {
  const r = G.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
  const s = G.scene = new THREE.Scene(); s.matrixWorldAutoUpdate = true;
  G.camera = new THREE.PerspectiveCamera(55, 1, .15, 1400);
  quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  // sky dome
  R.sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { zen: { value: V() }, hor: { value: V() }, gnd: { value: V() }, cloud: { value: V() }, sun: { value: V() }, sd: { value: sky.sunDir }, stars: { value: 0 }, time: sky.time, disk: { value: 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 zen,hor,gnd,cloud,sun,sd; uniform float stars,time,disk; ${NOISE}
void main(){ vec3 d=normalize(vD); float y=d.y, sa=max(dot(d,sd),0.); float h=pow(1.-clamp(y,0.,1.),3.2);
 vec3 c=mix(zen,hor,h); vec2 az=normalize(d.xz+1e-5),sz=normalize(sd.xz+1e-5); float side=dot(az,sz)*.5+.5; c=mix(c,c*vec3(.62,.70,.98),(1.-side)*h*.75);
 c+=sun*(pow(sa,6.)*.22*h+pow(sa,28.)*.40+pow(sa,260.)*1.2);
 if(y>.015){ vec2 p=d.xz/(y+.13)*1.25+vec2(time*.0035,0.); float n=fbm(p*1.1+fbm(p*2.2)*.55); float cv=smoothstep(.47,.80,n)*smoothstep(.015,.2,y); float n2=fbm((p+sz*.16)*1.1+fbm(p*2.2)*.55); float lit=clamp(.55+(n-n2)*3.2,0.,1.); vec3 cc=mix(cloud*vec3(.38,.36,.48),cloud+sun*pow(sa,3.)*.8,lit); c=mix(c,cc,cv*.86);
  float ci=smoothstep(.5,.9,fbm(p*vec2(.55,2.6)+9.))*smoothstep(.1,.4,y); c=mix(c,cloud*1.05,ci*.28); }
 if(stars>0.&&y>0.){ vec2 sp=d.xz/(y+.35)*95.; vec2 id=floor(sp); float k=h12(id); if(k>.985){ float tw=.6+.4*sin(time*2.+k*900.); c+=stars*tw*(k-.985)*50.*smoothstep(.22,.0,length(fract(sp)-.5))*smoothstep(0.,.3,y); } }
 if(disk>0.) c+=sun*disk*smoothstep(.99965,.9998,dot(d,sd))*28.;
 c=mix(c,mix(hor*.62,gnd,smoothstep(0.,-.35,y)),smoothstep(.0,-.05,y)); gl_FragColor=vec4(c,1.); }` });
  R.dome = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), R.sky); R.dome.frustumCulled = false; R.dome.renderOrder = -10; s.add(R.dome);
  // sun
  const L = R.sun = new THREE.DirectionalLight('#fff', 3); L.castShadow = true; L.shadow.bias = -.00025; L.shadow.normalBias = .035; s.add(L, L.target);
  R.beam = new THREE.SpotLight('#ffe9c4', 0, 46, .52, .7, 1.2); s.add(R.beam, R.beam.target); // the player's headlights
  R.pm = new THREE.PMREMGenerator(r); R.cube = new THREE.WebGLCubeRenderTarget(192, { type: THREE.HalfFloatType, generateMipmaps: false }); R.cubeCam = new THREE.CubeCamera(.5, 900, R.cube); R.cubeCam.position.set(4, 5, 34); s.add(R.cubeCam);

  R.ao = pass(`varying vec2 vUv; uniform sampler2D tD; uniform mat4 iP; uniform vec2 px; uniform float ps,seed; ${NOISE}
vec3 vp(vec2 u){ float d=texture2D(tD,u).x; vec4 p=iP*vec4(vec3(u,d)*2.-1.,1.); return p.xyz/p.w; }
void main(){ float d0=texture2D(tD,vUv).x; if(d0>=.99999){ gl_FragColor=vec4(1.); return; } vec3 P=vp(vUv); vec3 a=vp(vUv+vec2(px.x,0.))-P,b=P-vp(vUv-vec2(px.x,0.)),c=vp(vUv+vec2(0.,px.y))-P,e=P-vp(vUv-vec2(0.,px.y)); vec3 dx=abs(a.z)<abs(b.z)?a:b,dy=abs(c.z)<abs(e.z)?c:e; vec3 N=normalize(cross(dx,dy));
 float rad=.9,rs=rad*ps/max(-P.z,.4); rs=min(rs,.16); float phi=h12(gl_FragCoord.xy+seed)*6.283,s=0.; const int K=12; for(int i=0;i<K;i++){ float t=(float(i)+.5)/float(K); float an=t*6.283*3.+phi; vec2 o=vec2(cos(an)*px.x/px.y,sin(an))*t*rs; vec3 Q=vp(vUv+o)-P; float vv=dot(Q,Q),vnn=dot(Q,N)-.012-.0016*-P.z; float f=max(rad*rad-vv,0.)/(rad*rad); s+=f*f*f*max(vnn,0.)/(sqrt(vv)*vv*.0+sqrt(vv)+.02); }
 float A=clamp(1.-s*4.2/float(K),0.,1.); gl_FragColor=vec4(mix(1.,A,smoothstep(160.,60.,-P.z)),-P.z/300.,0.,1.); }`, { tD: null, iP: new THREE.Matrix4(), px: new THREE.Vector2(), ps: 1, seed: 0 });
  R.aob = pass(`varying vec2 vUv; uniform sampler2D tA; uniform vec2 dir; void main(){ vec2 c=texture2D(tA,vUv).xy; float s=c.x,w=1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec2 q=texture2D(tA,vUv+dir*float(i)).xy; float k=exp(-abs(q.y-c.y)*300./max(.15,c.y*18.)*2.)*exp(-float(i*i)*.12); s+=q.x*k; w+=k; } gl_FragColor=vec4(s/w,c.y,0.,1.); }`, { tA: null, dir: new THREE.Vector2() });
  R.comp = pass(`varying vec2 vUv; uniform sampler2D tC,tD,tA; uniform mat4 iVP,pVP; uniform vec3 cp,haze,sun,sd; uniform float hd,ao,night,near,bk,zt; uniform vec2 sunUV; uniform float sunVis;
void main(){ float d=texture2D(tD,vUv).x; vec4 w=iVP*vec4(vec3(vUv,d)*2.-1.,1.); vec3 wp=w.xyz/w.w; vec3 r=wp-cp; float dist=length(r);
 vec3 c;
 if(bk>0.){ vec4 q=pVP*vec4(wp,1.); vec2 pv=(q.xy/q.w*.5+.5-vUv)*bk*smoothstep(near,near+7.,dist); float l=length(pv); if(l>.045) pv*=.045/l; c=vec3(0.); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float wS=1e-4; for(int i=0;i<7;i++){ vec2 sU=vUv+pv*((float(i)+j)/7.-.5); float sW=step(zt,texture2D(tD,sU).r)+1e-4; c+=min(texture2D(tC,sU).rgb,vec3(30.))*sW; wS+=sW; } c/=wS; } else c=min(texture2D(tC,vUv).rgb,vec3(60.));
 float sa=max(dot(r/dist,sd),0.);
 if(d<.99999){ if(ao>0.) c*=mix(1.,texture2D(tA,vUv).x,ao);
  float hh=max(abs(r.y),.01)*sign(r.y); float a=hd*exp(-max(cp.y,0.)*.012)*(1.-exp(-hh*.012))/(hh*.012); float f=1.-exp(-a*dist); vec3 hz=haze*(1.-night*.0)+sun*(pow(sa,5.)*.50+pow(sa,40.)*.9)*(1.-night); c=mix(c,hz,clamp(f,0.,1.)*.96); }
 if(sunVis>0.){ vec2 dl=(sunUV-vUv)*.055; vec2 u=vUv; float g=0.,wt=1.; for(int i=0;i<16;i++){ u+=dl; g+=step(.99999,texture2D(tD,u).x)*wt; wt*=.93; } c+=sun*g*.0085*sunVis*pow(max(sa,0.),5.); }
 gl_FragColor=vec4(c,1.); }`, { tC: null, tD: null, tA: null, iVP: new THREE.Matrix4(), pVP: new THREE.Matrix4(), cp: V(), haze: V(), sun: V(), sd: sky.sunDir, hd: 0, ao: 1, night: 0, near: 6, bk: 0, zt: 0, sunUV: new THREE.Vector2(), sunVis: 0 });
  R.down = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(float x,float y){ return min(texture2D(t,vUv+px*vec2(x,y)).rgb,vec3(40.)); }
void main(){ vec3 e=s(0.,0.); vec3 c=e*.125+(s(-2.,2.)+s(2.,2.)+s(-2.,-2.)+s(2.,-2.))*.03125+(s(0.,2.)+s(-2.,0.)+s(2.,0.)+s(0.,-2.))*.0625+(s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.))*.125; if(first>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,2.4,l)*.9+.06; } gl_FragColor=vec4(c,1.); }`, { t: null, px: new THREE.Vector2(), first: 0 });
  R.up = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; vec3 s(float x,float y){ return texture2D(t,vUv+px*vec2(x,y)).rgb; } void main(){ vec3 c=s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.); gl_FragColor=vec4(c/16.,1.); }`, { t: null, px: new THREE.Vector2() });
  R.up.blending = THREE.AdditiveBlending; R.up.transparent = true;
  R.final = pass(`varying vec2 vUv; uniform sampler2D t,tB; uniform float ex,sat,con,ca,vig,fade,time,danger,asp; uniform vec3 tint; ${NOISE}
vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
void main(){ vec2 q=vUv-.5; float r2=dot(q*vec2(asp,1.),q*vec2(asp,1.)); vec2 o=q*r2*ca*14.; vec3 c=vec3(texture2D(t,vUv-o).r,texture2D(t,vUv).g,texture2D(t,vUv+o).b); c+=texture2D(tB,vUv).rgb*.055; c*=ex*tint; c=aces(c*1.12);
 c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); c=mix(vec3(.46),c,con); c+=mix(vec3(-.012,.004,.020),vec3(.018,.006,-.014),smoothstep(.1,.8,l));
 c*=1.-vig*smoothstep(.18,1.05,r2*1.35); c=mix(c,c*vec3(1.1,.35,.3),danger*smoothstep(.1,.7,r2)); c+=(h12(gl_FragCoord.xy+fract(time)*311.)-.5)*.028; gl_FragColor=vec4(clamp(c,0.,1.)*(1.-fade),1.); }`, { t: null, tB: null, ex: 1, sat: 1, con: 1, ca: .00016, vig: .3, fade: 0, time: 0, danger: 0, asp: 1, tint: V(1, 1, 1) });
  setQuality(G.quality ?? 'high'); setTime('golden');
}

export function setQuality(q) {
  G.quality = q; const o = R.q = QUAL[q], S = R.sun.shadow; S.map?.dispose(); S.map = null; S.mapSize.set(o.shadow, o.shadow); const c = S.camera; c.left = c.bottom = -o.ext; c.right = c.top = o.ext; c.near = 1; c.far = 420; c.updateProjectionMatrix(); sky.reflOn.value = o.refl ? 1 : 0; resize(true);
}
export function resize(force) {
  const w = innerWidth, h = innerHeight, o = R.q, k = Math.min(o.dpr, devicePixelRatio || 1) * (G.resK ?? 1); if (!force && w === R.w && h === R.h) return; R.w = w; R.h = h;
  const r = G.renderer; r.setPixelRatio(1); W = Math.max(2, Math.round(w * k)); H = Math.max(2, Math.round(h * k)); const mx = 2560 * 1440; if (W * H > mx) { const z = Math.sqrt(mx / W / H); W = W * z | 0; H = H * z | 0; } r.setSize(W, H, false);
  for (const t of Object.values(rt)) t.dispose(); for (const t of bl) t.dispose(); bl = [];
  const hf = (w, h, x = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...x });
  rt = { scene: hf(W, H, { depthBuffer: true, samples: o.msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }), comp: hf(W, H) };
  const u8 = { type: THREE.UnsignedByteType }; if (o.ao) { rt.a = hf(W / 2, H / 2, u8); rt.b = hf(W / 2, H / 2, u8); } if (o.refl) rt.refl = hf(W * o.refl, H * o.refl, { depthBuffer: true }); sky.refl.value = rt.refl?.texture ?? null;
  for (let i = 0, x = W / 2, y = H / 2; i < o.bloom && Math.min(x, y) > 4; i++, x /= 2, y /= 2) bl.push(hf(x, y));
  G.camera.aspect = w / h; G.camera.updateProjectionMatrix(); sky.res.value.set(W, H); R.fresh = true;
}

export function setTime(name) {
  const t = sky.t = TIMES[name]; G.tod = name; sky.fill0 = { golden: C(.24, .20, .175), day: C(.16, .165, .18), night: C(.018, .018, .024) }[name]; sky.fill.value.copy(sky.fill0); const e = t.el * Math.PI / 180, a = t.az * Math.PI / 180; sky.sunDir.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
  const u = R.sky.uniforms; u.zen.value.copy(t.zen); u.hor.value.copy(t.hor); u.gnd.value.copy(t.gnd); u.cloud.value.copy(t.cloud); u.sun.value.copy(t.sun).multiplyScalar(t.night ? .12 : 1); u.stars.value = t.stars;
  R.sun.color.setRGB(t.sun.x, t.sun.y, t.sun.z); R.sun.intensity = t.sunI; sky.night.value = t.night; sky.wet.value = t.wet; film.exposure = t.exp; film.sat = t.sat; G.scene.environmentIntensity = t.env; R.envDirty = 2;
}
// Photograph the finished street in every direction, then light everything with it.
export function captureEnv() {
  const h = G.dynamic ?? [], vis = h.map(o => o.visible); h.forEach(o => { o.visible = false; }); R.sky.uniforms.disk.value = .25; const s = G.renderer.shadowMap.autoUpdate;
  const p = R.cubeCam.position; followSun(p); R.cubeCam.update(G.renderer, G.scene); const old = R.env; R.env = R.pm.fromCubemap(R.cube.texture); G.scene.environment = R.env.texture; old?.dispose(); R.sky.uniforms.disk.value = 1; h.forEach((o, i) => { o.visible = vis[i]; });
}
const _t = V(), _r = V(), _u = V();
function followSun(p) { // keep the shadow box around the action, snapped to whole texels so edges do not crawl
  const S = R.sun, d = sky.sunDir, tx = R.q.ext * 2 / R.q.shadow; _r.set(d.z, 0, -d.x).normalize(); _u.crossVectors(d, _r); const a = Math.round(p.dot(_r) / tx) * tx, b = Math.round(p.dot(_u) / tx) * tx, c = p.dot(d);
  _t.set(0, 0, 0).addScaledVector(_r, a).addScaledVector(_u, b).addScaledVector(d, c); S.target.position.copy(_t); S.position.copy(_t).addScaledVector(d, 210); S.target.updateMatrixWorld(); S.updateMatrixWorld();
}
const rc = new THREE.PerspectiveCamera(), M4 = new THREE.Matrix4(), pvp = new THREE.Matrix4(), ivp = new THREE.Matrix4(), _f = V();

export function render(dt) {
  const r = G.renderer, s = G.scene, c = G.camera, o = R.q, t = sky.t; r.info.reset(); sky.time.value = G.time; c.updateMatrixWorld();
  _f.set(0, 0, -1).applyQuaternion(c.quaternion); _f.y = 0; _f.normalize(); const foc = _t.copy(c.position).addScaledVector(_f, o.ext * .55).clone(); foc.y = 0;
  if (R.envDirty > 0 && !G.noEnv) { captureEnv(); R.envDirty--; }
  followSun(foc);
  { const v = G.player?.vehicle; if (v && t.night) { v.group.localToWorld(R.beam.position.set(0, .7, v.len / 2 + .1)); v.group.localToWorld(R.beam.target.position.set(0, -.6, v.len / 2 + 14)); R.beam.intensity = 420; } else R.beam.intensity = 0; }
  if (o.refl && rt.refl && G.road) { // the street upside down, for puddles
    M4.copy(c.matrixWorld); const e = M4.elements; e[1] *= -1; e[5] *= -1; e[9] *= -1; e[4] *= -1; e[5] *= -1; e[6] *= -1; e[13] *= -1; rc.matrixAutoUpdate = false; rc.matrixWorldAutoUpdate = false; rc.matrixWorld.copy(M4); rc.matrixWorldInverse.copy(M4).invert(); rc.projectionMatrix.copy(c.projectionMatrix); rc.projectionMatrixInverse.copy(c.projectionMatrixInverse); rc.layers.mask = 1;
    G.road.visible = false; const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt.refl); r.clear(); r.render(s, rc); r.shadowMap.autoUpdate = au; G.road.visible = true;
  }
  r.setRenderTarget(rt.scene); r.clear(); r.render(s, c);
  const D = rt.scene.depthTexture;
  if (o.ao) { const u = R.ao.uniforms; u.tD.value = D; u.iP.value.copy(c.projectionMatrixInverse); u.px.value.set(1 / W, 1 / H); u.ps.value = .5 / Math.tan(c.fov * Math.PI / 360); draw(R.ao, rt.a); const b = R.aob.uniforms; b.tA.value = rt.a.texture; b.dir.value.set(2 / W, 0); draw(R.aob, rt.b); b.tA.value = rt.b.texture; b.dir.value.set(0, 2 / H); draw(R.aob, rt.a); }
  { const u = R.comp.uniforms; ivp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (R.fresh || G.cut) { pvp.copy(ivp); R.fresh = false; G.cut = false; } u.pVP.value.copy(pvp); pvp.copy(ivp); u.iVP.value.copy(ivp).invert(); u.tC.value = rt.scene.texture; u.tD.value = D; u.tA.value = rt.a?.texture ?? null; u.ao.value = o.ao ? .92 : 0; u.cp.value.copy(c.position); u.haze.value.copy(t.haze); u.sun.value.copy(t.sun); u.hd.value = t.hazeD; u.night.value = t.night; u.near.value = film.near; { const z = film.near + .4; u.zt.value = (c.far - c.near * c.far / z) / (c.far - c.near); } u.bk.value = o.blur && dt > 0 ? clamp(.016 / dt, .3, 1) * .75 * (film.blurK || .5) : 0;
    _u.copy(c.position).addScaledVector(sky.sunDir, 400).project(c); u.sunUV.value.set(_u.x * .5 + .5, _u.y * .5 + .5); u.sunVis.value = !t.night && _u.z < 1 && Math.abs(_u.x) < 1.6 && Math.abs(_u.y) < 1.6 ? 1 : 0; draw(R.comp, rt.comp); }
  let src = rt.comp; bl.forEach((b, i) => { const u = R.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; draw(R.down, b); src = b; });
  const ac = r.autoClear; r.autoClear = false; for (let i = bl.length - 1; i > 0; i--) { const u = R.up.uniforms; u.t.value = bl[i].texture; u.px.value.set(1 / bl[i].width, 1 / bl[i].height); draw(R.up, bl[i - 1]); } r.autoClear = ac;
  { const u = R.final.uniforms; u.t.value = rt.comp.texture; u.tB.value = bl[0].texture; u.ex.value = film.exposure; u.sat.value = film.sat; u.con.value = t.con; u.ca.value = film.ca; u.vig.value = film.vig; u.fade.value = film.fade; u.time.value = G.time % 10; u.danger.value = film.danger; u.asp.value = W / H; u.tint.value.copy(film.tint); draw(R.final, null); }
}
export { R as rig };
export const lightsUniforms = () => ({ uNight: sky.night, uWet: sky.wet, uTime: sky.time, uRefl: sky.refl, uReflOn: sky.reflOn, uRes: sky.res });
