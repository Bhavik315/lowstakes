// Materials for the city: facades with rooms behind the glass, wet asphalt, painted metal. Every one also gets the street-lamp light.
import { THREE, G } from './core.js';
import { sky } from './render.js';

export const N2 = `float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.55+vn(p*2.1+3.7)*.28+vn(p*4.3+9.1)*.17;}`;
// Street lamps sit on a regular lattice, so their light can be worked out exactly instead of costing hundreds of real lights.
const LAMP = `
if(uNight>0.){ vec3 wpL=cameraPosition+transpose(mat3(viewMatrix))*geometryPosition; vec2 cl=round(wpL.xz/58.); vec2 rl=wpL.xz-cl*58.; vec2 sg=vec2(rl.x<0.?-1.:1.,rl.y<0.?-1.:1.); 
 for(int k=0;k<2;k++){ vec2 lp=(k==0?vec2(5.6,14.5):vec2(14.5,5.6))*sg; vec3 L=vec3(cl.x*58.+lp.x,6.9,cl.y*58.+lp.y)-wpL; float d2=dot(L,L),dl=sqrt(d2); vec3 Ln=L/dl; float cone=smoothstep(.12,.75,Ln.y); float fk=h21(cl*7.+sg*3.+float(k)); float on=fk<.06?step(.3,fract(sin(uTime*13.+fk*90.)*3.)):1.; IncidentLight ll; ll.direction=normalize((viewMatrix*vec4(Ln,0.)).xyz); ll.color=mix(vec3(1.,.50,.17),vec3(.75,.86,1.),step(.82,fk))*(uNight*on*cone*105./(d2+3.)); ll.visible=true; RE_Direct(ll,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); } }`;
export function lamps(s, noise = true) {
  s.uniforms.uNight = sky.night; s.uniforms.uTime = sky.time;
  s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform float uNight,uTime;' + (noise ? N2 : '') + '\n#include <common>').replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n' + LAMP);
}
const wpos = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwpp=instanceMatrix*wpp;\n#endif\nvWP=(modelMatrix*wpp).xyz;'); };

export async function loadArray(url, srgb) {
  const im = await new THREE.ImageLoader().loadAsync(url), w = im.width, n = im.height / w, c = document.createElement('canvas'); c.width = w; c.height = im.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, w, w * n).data.buffer), w, w, n);
  t.format = THREE.RGBAFormat; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// fd = type, texture layer, seed, cell width.   Types: 0 wall, 1 flats, 2 glass office, 3 shop, 4 roof, 5 pavement, 6 kerb, 7 shutter, 8 lawn, 9 dirt
export function cityMaterial(tex, nor) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
  m.onBeforeCompile = s => {
    lamps(s); wpos(s); s.uniforms.tA = { value: tex }; s.uniforms.tN = { value: nor }; s.uniforms.uWet = sky.wet;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fd; attribute vec2 fuv; flat varying vec4 vFd; varying vec2 vF; varying vec3 vWN;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvFd=fd; vF=fuv; vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray tA,tN; uniform float uWet; flat varying vec4 vFd; varying vec2 vF; varying vec3 vWN; varying vec3 vWP;
float gR,gMt,gNs; vec3 gEm; vec2 gUv; float gLay; vec3 gCol;
vec3 room(vec2 q,vec2 sz,vec3 rd,float seed,float lit,float shop){ // q = point on the glass, room is sz wide and deep
 float dp=shop>0.?4.6:3.4; vec3 iv=1./max(abs(rd),vec3(1e-4)); vec3 bmax=vec3(rd.x>0.?sz.x-q.x:q.x,rd.y>0.?sz.y-q.y:q.y,dp)*iv; float t=min(bmax.x,min(bmax.y,bmax.z)); vec3 h=vec3(q,0.)+rd*t; h.z=abs(h.z);
 vec3 wc=mix(vec3(.62,.55,.45),vec3(.42,.58,.60),h21(vec2(seed,3.))); wc=mix(wc,vec3(.75,.42,.35),step(.75,h21(vec2(seed,8.)))); vec3 c;
 if(t==bmax.z){ c=wc; float a=smoothstep(.06,.0,abs(abs(h.x-sz.x*.5)-.55)-.02)*step(1.1,h.y)*step(h.y,2.); c=mix(c,vec3(.15,.1,.07),a*.7); if(shop>0.){ vec2 g=vec2(h.x*6.5,h.y*2.7); vec2 gi=floor(g),gf=fract(g); float hu=h21(gi+floor(seed)+.5); vec3 pc=.42+.34*cos(6.283*(hu*.55+h21(vec2(gi.y,floor(seed)))*.6+vec3(0.,.33,.67))); pc=mix(pc,vec3(dot(pc,vec3(.33))),.3)*(.10+.42*h21(gi+3.)); float it=step(.12,gf.x)*step(gf.x,.55+.4*hu)*step(.10,gf.y)*step(gf.y,.40+.45*h21(gi+floor(seed)+4.)); c=mix(vec3(.13,.10,.08)*(.6+.8*gf.y),pc*(.7+.4*sin(gf.x*9.)),it*step(.3,h.y)); c=mix(c,vec3(.34,.25,.17),step(gf.y,.06)); if(h.y<1.05&&abs(h.x-sz.x*.5)<sz.x*.34) c=mix(vec3(.24,.14,.08),vec3(.5,.45,.38),step(.98,h.y)); } else if(h.y<.95&&abs(h.x-sz.x*.45)<.9) c=mix(vec3(.35,.16,.12),vec3(.18,.24,.34),h21(vec2(seed,5.))); }
 else if(t==bmax.y) c=rd.y>0.?vec3(.85)*(1.+2.5*lit*smoothstep(.45,.1,length(h.xz-vec2(sz.x*.5,dp*.45)))):vec3(.32,.24,.18); else { c=wc*.8; if(shop>0.){ vec2 g=vec2(h.z*3.,h.y*2.3); vec2 gi=floor(g); vec3 pc=.40+.30*cos(6.283*(h21(gi+floor(seed)+9.)+vec3(0.,.33,.67))); c=mix(vec3(.16,.12,.09),mix(pc,vec3(dot(pc,vec3(.33))),.35),step(.15,fract(g.x))*step(fract(g.y),.6)*.85); } }
 float occ=mix(.55,1.,smoothstep(0.,.5,min(min(h.x,sz.x-h.x),min(h.y,sz.y-h.y)))); return c*occ*mix(1.,.45,h.z/dp); }
void wall(vec2 uv,float lay,vec3 tint,float soot){ float sc=lay==2.?.52:lay==3.?.42:lay==5.?.45:lay==4.?.34:.30; gUv=uv*sc; gLay=lay; vec3 t=texture(tA,vec3(gUv,lay)).rgb; float l=dot(t,vec3(.333)); if(lay<1.5) t=vec3(1.)*(.55+l*1.35); else if(lay==4.) t*=1.35; 
 float big=fb(uv*.16+vFd.z*3.),st=vn(vec2(uv.x*1.9+vFd.z*9.,uv.y*.13)); t*=tint*1.42; t*=mix(.72,1.12,big); t*=mix(1.,smoothstep(.12,.75,st)*.5+.55,.5*soot); t=mix(t,t*vec3(.62,.60,.55),smoothstep(1.6,-.1,vWP.y+st*.9)*.75); gCol=t; gR=lay==2.||lay==3.?.93:.86; gNs=.9; }`)
      .replace('#include <color_fragment>', `gR=.9;gMt=0.;gNs=0.;gEm=vec3(0.);gUv=vec2(0.);gLay=0.; vec3 tint=vColor.rgb; float ty=floor(vFd.x+.5),lay=floor(vFd.y+.5),sd=vFd.z; vec2 fw=fwidth(vF)+1e-5; float gGl=0.;
if(ty<.5) {wall(vF,lay,tint,1.);diffuseColor.rgb=gCol;}
else if(ty<3.5){ float cw=vFd.w,fh=ty>2.5?3.9:3.2; vec2 cell=vec2(cw,fh),id=floor(vF/cell),f=vF-id*cell; float r=h21(id+sd*17.),r2=h21(id*1.7+sd*5.+2.); vec4 w; float fr;
 if(ty<1.5){ float ww=min(1.55,cw*.56); w=vec4((cw-ww)*.5,.92,(cw+ww)*.5,2.42); fr=.07; if(mod(sd*31.,4.)<1.){ w.y=.12; } } else if(ty<2.5){ w=vec4(.045,.72,cw-.045,3.12); fr=.05; } else { w=vec4(.16,.12,cw-.16,3.02); fr=.07; }
 vec2 a=smoothstep(w.xy-fw,w.xy+fw,f)*smoothstep(w.zw+fw,w.zw-fw,f); float inw=a.x*a.y; vec2 q=f-w.xy,sz=w.zw-w.xy; 
 {wall(vF,lay,tint,1.);diffuseColor.rgb=gCol;} float ed=max(max(w.x-f.x,f.x-w.z),max(w.y-f.y,f.y-w.w)); if(ty<1.5){ diffuseColor.rgb*=mix(1.,.6,smoothstep(.0,.9,w.y-f.y)*smoothstep(1.7,.2,w.y-f.y)*vn(vec2(vF.x*6.,vF.y*.5))*step(abs(f.x-cw*.5),sz.x*.5+.1)); float sur=smoothstep(.13+fw.x,.13-fw.x,ed)*(1.-inw); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.72,.69,.62),tint*1.25,.4),sur*.75); }
 if(ty>1.5&&ty<2.5) diffuseColor.rgb=mix(diffuseColor.rgb*.8,vec3(.10,.11,.12),smoothstep(.0,.05,.72-f.y)*0.);
 if(inw>.001){ float mx=ty<1.5?abs(q.x-sz.x*.5):ty<2.5?min(q.x,sz.x-q.x):min(abs(q.x-sz.x*.5),1.); float bd=min(min(q.x,sz.x-q.x),min(q.y,sz.y-q.y)); float frm=max(1.-smoothstep(fr-fw.x,fr+fw.x,bd),1.-smoothstep(.028-fw.x*.5,.028+fw.x,mx)); vec3 fc=ty<1.5?mix(vec3(.30,.18,.10),mix(vec3(.75),vec3(.12,.25,.27),step(.6,h21(vec2(sd,4.)))),step(.35,h21(vec2(sd,1.)))):vec3(.09,.095,.1);
  vec3 N=normalize(vWN),T=normalize(vec3(N.z,0.,-N.x)); vec3 V=normalize(vWP-cameraPosition); vec3 rd=vec3(dot(V,T),V.y,max(-dot(V,N),.02)); float shop=ty>2.5?1.:0.; float on=step(shop>0.?.14:.60,r)*uNight; float day=1.-uNight; vec3 rc=room(q+vec2((cw-sz.x)*.5,w.y),vec2(cw,fh-.1),rd,h21(id+sd),on,shop); vec3 lc=mix(vec3(1.,.72,.40),vec3(.82,.93,1.),step(.68,r2));
  vec3 em=rc*(day*(shop>0.?.20:.085)+on*lc*(shop>0.?1.25:.62)+uNight*.004); if(ty<1.5&&r2>.42){ float cv=.22+.28*h21(id+sd*3.); float cx=min(q.x,sz.x-q.x)/sz.x; float cu=r2>.8?1.:step(cx,cv*.8); vec3 cc=.45+.4*cos(6.283*(r+vec3(.0,.28,.6))); cc=mix(cc,vec3(.8,.74,.62),.45); float fold=.72+.28*sin(q.x*38.+r*9.); em=mix(em,cc*fold*(day*.13+on*lc*.42+uNight*.003),cu); }
  float rec=smoothstep(.0,.26,sz.y-q.y)*smoothstep(0.,.12,min(q.x,sz.x-q.x)); em*=mix(.35,1.,rec); float bars=0.; if(ty<1.5&&mod(sd*13.,3.)<1.8){ float bx=abs(fract(q.x/.14)-.5)*.14; bars=(1.-smoothstep(.009,.009+fw.x,bx))*clamp(.03/fw.x,0.,1.); bars=max(bars,(1.-smoothstep(.012,.012+fw.y,abs(fract(q.y/.5)-.5)*.5))*clamp(.03/fw.y,0.,1.)); }
  float g=inw*(1.-frm)*(1.-bars); gGl=g; diffuseColor.rgb=mix(diffuseColor.rgb,fc*mix(.5,1.,rec),inw*max(frm,bars)); vec3 gt=ty>1.5&&ty<2.5?mix(vec3(.30,.44,.50),vec3(.44,.40,.34),step(.5,fract(sd*3.7))):vec3(.42,.46,.48); diffuseColor.rgb=mix(diffuseColor.rgb,gt*(ty>1.5&&ty<2.5?.9:.62),g); gMt=g*(ty>1.5&&ty<2.5?.86:.42); gR=mix(gR,.045+.05*r,g); gEm=em*g*(ty>1.5&&ty<2.5?.7:1.); gNs*=1.-inw; } 
 if(ty<2.5&&ty>1.5){ gR=mix(.35,gR,step(.5,inw)); } }
else if(ty<4.5){ wall(vF,4.,tint,0.); diffuseColor.rgb=gCol; diffuseColor.rgb*=.55+.6*fb(vF*.35); gR=.95; }
else if(ty<5.5){ gLay=6.; gUv=vF*.42; vec3 t=texture(tA,vec3(gUv,6.)).rgb; vec2 sl=abs(fract(vF/1.2)-.5)*1.2; float jo=smoothstep(.6-fw.x*1.2,.592-fw.x*1.2,max(sl.x,sl.y)); vec2 si=floor(vF/1.2); diffuseColor.rgb=mix(vec3(.30,.27,.235),t*vec3(.72,.66,.58),.42)*(.72+.38*h21(si))*mix(.45,1.,jo)*mix(.6,1.1,fb(vF*.5)); float sp=smoothstep(.80,.84,vn(vF*2.1+31.)); diffuseColor.rgb*=1.-.35*sp; float wt=uWet*smoothstep(.40,.72,fb(vF*.23+4.)); diffuseColor.rgb*=1.-.45*wt; gR=mix(.86,.22,wt); gNs=.7*(1.-wt); }
else if(ty<6.5){ float k=step(.5,fract(vF.x/1.6)); float wr=smoothstep(.30,.62,fb(vF*vec2(1.4,3.)+sd)); vec3 pc=mix(vec3(.012),vec3(.72,.43,.02),k); diffuseColor.rgb=mix(vec3(.24,.22,.20),pc,wr*.9)*mix(.6,1.,smoothstep(0.,.14,vF.y)); gR=.75; }
else if(ty<7.5){ float sl=vF.y/.095; float c1=sin(sl*6.283); diffuseColor.rgb=tint*(.62+.3*c1*clamp(.06/fw.y,0.,1.))*mix(.7,1.1,fb(vF*vec2(.7,.35)+sd*7.)); float rs=smoothstep(.62,.85,fb(vF*vec2(1.6,.8)+sd*5.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.07,.03),rs*.65); gR=.52+.3*rs; gMt=.35*(1.-rs); }
else if(ty<8.5){ float a=fb(vF*.22),b=vn(vF*5.),c=vn(vF*vec2(23.,17.)); diffuseColor.rgb=mix(vec3(.055,.10,.018),vec3(.16,.17,.045),smoothstep(.35,.75,a))*(.55+.5*b+.35*c); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.14,.085),smoothstep(.66,.80,a+.16*b)); gR=.95; }
else { float a=fb(vF*.3),b=vn(vF*3.),c=vn(vF*19.); diffuseColor.rgb=mix(vec3(.26,.18,.115),vec3(.17,.115,.075),a)*(.7+.3*b+.25*c); gR=.96; float wt=uWet*smoothstep(.55,.7,a); diffuseColor.rgb*=1.-.5*wt; gR=mix(gR,.12,wt); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMt;')
      .replace('#include <normal_fragment_maps>', `if(gNs>0.){ vec3 mn=texture(tN,vec3(gUv,gLay)).xyz*2.-1.; mn.xy*=gNs; vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(gUv),s1=dFdy(gUv); vec3 q1p=cross(q1,normal),q0p=cross(normal,q0); vec3 T=q1p*s0.x+q0p*s1.x,Bt=q1p*s0.y+q0p*s1.y; float dt=max(dot(T,T),dot(Bt,Bt)); float sc=dt==0.?0.:inversesqrt(dt); normal=normalize(T*mn.x*sc+Bt*mn.y*sc+normal*mn.z); }
if(gGl>.5){ vec2 k=h22(floor(vF/vec2(vFd.w,3.2))+sd)-.5; normal=normalize(normal+(viewMatrix*vec4(k.x*vWN.z*.05,k.y*.035,-k.x*vWN.x*.05,0.)).xyz+ (viewMatrix*vec4(0.,(vn(vF*1.3)-.5)*.02,0.,0.)).xyz); }
if(floor(vFd.x+.5)==7.) normal=normalize(normal+(viewMatrix*vec4(0.,.55*cos(vF.y/.095*6.283)*clamp(.05/fwidth(vF.y),0.,1.),0.,0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEm;');
  };
  m.customProgramCacheKey = () => 'city5'; return m;
}

export function roadMaterial(u) {
  const m = new THREE.MeshStandardMaterial({ roughness: .9 });
  m.onBeforeCompile = s => {
    lamps(s); wpos(s); Object.assign(s.uniforms, { uWet: sky.wet, uRefl: sky.refl, uReflOn: sky.reflOn, uRes: sky.res });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uRefl; uniform float uReflOn,uWet; uniform vec2 uRes; varying vec3 vWP; float gPud,gR; vec2 gW;
float cr(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=h22(i+g); float d=length(g+o-f); if(d<a){b=a;a=d;}else if(d<b)b=d; } return b-a; }`)
      .replace('#include <color_fragment>', `vec2 P=vWP.xz; vec2 rr=P-58.*round(P/58.); bool ax=abs(rr.x)<7.2,az=abs(rr.y)<7.2; float across=ax&&!az?rr.x:rr.y,along=ax&&!az?rr.y:rr.x; bool cross_=ax&&az; float fwp=max(fwidth(P.x),fwidth(P.y));
float n1=fb(P*.11),n2=vn(P*1.7),ag=vn(P*31.)*.6+vn(P*67.)*.4; ag=mix(ag,.5,clamp(fwp*30.,0.,1.)); vec3 c=vec3(.060,.058,.057)*(.62+.5*n1+.35*n2)*(.55+.9*ag); 
vec2 pc=floor(P/vec2(5.3,7.1)); vec2 pf=fract(P/vec2(5.3,7.1)); if(h21(pc)>.84&&pf.x>.15&&pf.x<.75&&pf.y>.2&&pf.y<.7) c*=mix(.62,1.35,h21(pc+5.));
float ck=cr(P*.42+vn(P*.9)*.7); c*=mix(1.,smoothstep(.0,.035+fwp,ck)*.5+.5,smoothstep(.42,.62,n1)*clamp(1.-fwp*8.,0.,1.));
if(!cross_){ float wt=abs(abs(across)-3.4); c*=1.-.22*smoothstep(1.4,.2,abs(wt-.8)); c=mix(c,vec3(.16,.135,.105)*(.7+.5*n2),smoothstep(5.7,7.,abs(across)+n2*.8)*.75);
 float wear=smoothstep(.25,.6,fb(P*vec2(1.3,1.3)))*.8+.12; float aa=fwp*.8; float cl=smoothstep(.075+aa,.075-aa,abs(across))*step(.42,fract(along/6.))*step(12.5,abs(along)); float el=smoothstep(.06+aa,.06-aa,abs(abs(across)-6.35))*step(12.5,abs(along)); 
 float zb=step(8.1,abs(along))*step(abs(along),11.)*smoothstep(.27+aa*.5,.27-aa*.5,abs(fract(across/1.05)-.5)*1.05)*step(abs(across),6.4); float sp=step(11.9,abs(along))*step(abs(along),12.3)*step(abs(across),6.4)*step(0.,across*along*(ax?-1.:1.)); c=mix(c,vec3(.56,.55,.50),max(max(cl,el*.7),max(zb,sp))*wear); }
vec2 mh=P-58.*round(P/58.)-vec2(3.2,3.2); float ml=length(mh); if(ml<.42){ c=vec3(.05)*(.6+.7*step(.5,fract((mh.x+mh.y)*8.))*step(.5,fract((mh.x-mh.y)*8.))+.4*step(.38,ml)); }
vec2 bl=abs(P)-vec2(123.2); if(max(bl.x,bl.y)>0.) c=vec3(.17,.14,.11)*(.6+.6*n1);
float pn=fb(P*.085+20.)*.75+fb(P*.4)*.25; float edge=cross_?0.:smoothstep(3.5,6.9,abs(across))*.10; gPud=uWet*smoothstep(.60-.13*uWet,.665-.13*uWet,pn+edge); float damp_=uWet*smoothstep(.25,.60,pn+edge); c*=1.-.5*damp_; c=mix(c,c*.55+vec3(.006,.005,.004),gPud); gR=mix(mix(.88,.40,damp_*(.6+.4*ag)),.03,gPud); diffuseColor.rgb=c; gW=(vec2(vn(P*2.3+uTime*.35),vn(P*2.3+9.-uTime*.3))-.5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', `{ float k=(1.-gPud)*.16*clamp(1.-fwidth(vWP.x)*22.,0.,1.); vec3 wn=normalize(vec3((vn(vWP.xz*47.)-vn(vWP.xz*47.+vec2(.5,0.)))*k+gW.x*.018*gPud,1.,(vn(vWP.xz*47.)-vn(vWP.xz*47.+vec2(0.,.5)))*k+gW.y*.018*gPud)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`)
      .replace('#include <opaque_fragment>', `if(uReflOn>.5){ vec2 su=gl_FragCoord.xy/uRes; su.x=1.-su.x; float dw=clamp(1.-gPud,0.,1.)*uWet; su+=gW*(.012+.05*dw)*clamp(7./length(vViewPosition),.04,1.); vec3 rf=texture2D(uRefl,su).rgb; if(dw>.02){ rf=(rf+texture2D(uRefl,su+vec2(.004,.012)).rgb+texture2D(uRefl,su+vec2(-.004,.024)).rgb+texture2D(uRefl,su-vec2(.003,.012)).rgb)*.25; } float cz=clamp(dot(normalize(vViewPosition),normal),0.,1.); float F=.03+.97*pow(1.-cz,4.2); float am=clamp(gPud*(F*1.1+.10)+dw*F*.62*smoothstep(.95,.35,gR),0.,1.); outgoingLight=mix(outgoingLight*(1.-gPud*.35),min(rf,vec3(14.)),am); }
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'road4'; return m;
}

// Vertex-coloured solid objects. gloss: 0 matt .. 1 polished; above 1 = glowing at night, 2 = always glowing
export function paint(o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84, ...o });
  m.onBeforeCompile = s => {
    lamps(s); wpos(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float gloss; varying float vGloss;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvGloss=gloss;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGloss; varying vec3 vWP;')
      .replace('#include <roughnessmap_fragment>', 'float gls=vGloss>1.01?0.:vGloss; float roughnessFactor=mix(roughness,.14,gls); { float g1=vn(vec2(vWP.x+vWP.z*.8,vWP.y)*1.3),g2=vn(vec2(vWP.x-vWP.z,vWP.y*.7)*9.); diffuseColor.rgb*=mix(.74+.3*g1+.12*g2,1.,gls*.8); roughnessFactor=clamp(roughnessFactor+(g2-.5)*.22,.05,1.); }')
      .replace('#include <emissivemap_fragment>', 'if(vGloss>1.01) totalEmissiveRadiance+=diffuseColor.rgb*(vGloss>1.9?2.4:uNight*9.);');
  };
  m.customProgramCacheKey = () => 'paint5'; return m;
}
// Printed boards; glow like backlit flex banners after dark
export function boardMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .55 });
  m.onBeforeCompile = s => { lamps(s); wpos(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <color_fragment>', 'diffuseColor.rgb*=.72+.32*vn(vWP.xy*1.7+vWP.zz*1.3);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.85;'); };
  m.customProgramCacheKey = () => 'board3'; return m;
}
export function leafMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .42, side: THREE.DoubleSide, roughness: .72, vertexColors: true });
  m.onBeforeCompile = s => {
    lamps(s); s.uniforms.uSun = { value: sky.sunDir }; 
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `vec3 transformed=position; { float ph=0.;\n#ifdef USE_INSTANCING\nph=instanceMatrix[3].x*.7+instanceMatrix[3].z;\n#endif\ntransformed.x+=sin(uTime*1.1+ph+position.y*.5)*.012*position.y+sin(uTime*4.3+position.x*5.+ph)*.022; transformed.z+=cos(uTime*.9+ph+position.y*.4)*.010*position.y+cos(uTime*3.7+position.z*5.)*.02; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal; float faceDirection=1.;')
      .replace('#include <opaque_fragment>', `
#if NUM_DIR_LIGHTS > 0
{ vec3 sv=directionalLights[0].direction; float tr=pow(clamp(dot(-normalize(vViewPosition),sv)*.5+.5,0.,1.),3.); outgoingLight+=diffuseColor.rgb*vec3(1.1,1.25,.5)*directionalLights[0].color*tr*.045; }
#endif
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'leaf3'; return m;
}
