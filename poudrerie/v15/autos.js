// Véhicules : modèles « vinish.dev » (CC BY 4.0) convertis par autos3d/flotte.py. Une palette de matières par modèle ;
// le canal rouge de _m dit ce que c'est : 1 peinture, .9 phare, .8 feu, .7 clignotant, .6/.5 gyrophare, .4 calandre, .3 enseigne.
import * as THREE from 'three';
export const AUTOS = {};
const img = async (u, srgb) => { const b = await fetch(u).then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })), t = new THREE.CanvasTexture(b); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
export async function loadAutos() {
  const J = await fetch('./data/autos/autos10.json').then(r => r.json());
  await Promise.all(Object.keys(J).map(async t => {
    const o = J[t], D = './data/autos/' + t + '10', [bin, c, m] = await Promise.all([fetch(D + '_g.json').then(r => r.json()).then(j => Uint8Array.from(atob(j.b), c => c.charCodeAt(0)).buffer), img(D + '_c.webp', true), img(D + '_m.webp')]), al = v => v + 3 & ~3;
    const part = e => { let p = e.o; const g = new THREE.BufferGeometry(), P = new Int16Array(bin, p, e.n * 3), f = new Float32Array(P.length); for (let i = 0; i < f.length; i++) f[i] = P[i] / 4000; p = al(p + e.n * 6); g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, p, e.n * 3), 3, true)); p = al(p + e.n * 3); g.setAttribute('uv', new THREE.BufferAttribute(new Int16Array(bin, p, e.n * 2), 2, true)); p = al(p + e.n * 4); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, p, e.i), 1)); return g; };
    AUTOS[t] = { ...o, t, c, m, body: part(o.b), mi: part(o.mi), lo: part(o.l), wheel: part(o.w), wl: part(o.wl), verre: part(o.v) };
  }));
}
const F = v => v.toFixed(3), BRUIT = 'float gz(vec2 p){ return fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453);} float gn(vec2 p){ vec2 f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gz(p),gz(p+vec2(1,0)),f.x),mix(gz(p+vec2(0,1)),gz(p+vec2(1,1)),f.x),f.y);}';
const NQ = 'float hq(vec3 p){ return fract(sin(dot(floor(p),vec3(12.98,78.2,37.7)))*43758.5);} float nq(vec3 p){ vec3 f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hq(p),hq(p+vec3(1,0,0)),f.x),mix(hq(p+vec3(0,1,0)),hq(p+vec3(1,1,0)),f.x),f.y),mix(mix(hq(p+vec3(0,0,1)),hq(p+vec3(1,0,1)),f.x),mix(hq(p+vec3(0,1,1)),hq(p+vec3(1,1,1)),f.x),f.y),f.z);}';
// Tôle enfoncée : même déformation pour la carrosserie et pour les vitres et optiques.
const bosses = a => `vD=0.;
        if(iA.x+iC.x+iC.y+iC.z+iC.w>.004){ float HL=${F(a.L / 2)}, HW=${F(a.W * .45)}, z=position.z/HL, x=position.x/HW, ce=1.-smoothstep(.55,.95,abs(z));
          float av=iC.x*smoothstep(.3,.95,z), ar=iC.y*smoothstep(.4,1.,-z), co=max(iC.z*smoothstep(.05,.5,x),iC.w*smoothstep(.05,.5,-x))*ce, d=max(iA.x*.5*smoothstep(.6,2.2,abs(position.z)),max(max(av,ar),co*.75)), bas=step(position.y,${F(a.H * .72)});
          vec3 pn=position*vec3(step(co,.02),1.,1.); float n1=nq(pn*3.1+3.), n2=nq(pn*7.+9.), n3=nq(pn*15.+1.); vec3 e=normalize(vec3(position.x,(position.y-.6)*.6,position.z)); transformed-=e*d*(n1*.24+n2*.1+n3*.05-.05)*bas;
          transformed.z-=(av*av-ar*ar)*(.1+n1*.2)*bas; transformed.x-=sign(x)*co*co*.12*n1*bas; transformed.y+=av*smoothstep(.35,.62,z)*(1.-smoothstep(.62,.95,z))*step(${F(a.H * .4)},position.y)*bas*.09; vD=d*bas*(.35+n2);
          float pb=${F(a.H > 2.2 ? .72 : a.H * .37)}; // pare-chocs qui pend d'un côté
          float pv=smoothstep(.4,.75,iC.x)*smoothstep(HL-.52,HL-.48,position.z)*smoothstep(pb+.03,pb-.03,position.y), pr=smoothstep(.45,.8,iC.y)*smoothstep(HL-.44,HL-.4,-position.z)*smoothstep(pb+.03,pb-.03,position.y); transformed.y-=(pv*(x*.5+.5)+pr*(.5-x*.5))*min(.2,pb*.34); transformed.z+=pv*(x*.5+.5)*.07-pr*(.5-x*.5)*.06; }`;
export const METEO = { value: new THREE.Vector4(0, 0, .75, 0) }; // temps, précipitations (0 à 1), neige au sol, nuit
// iC : enfoncement avant, arrière, gauche, droite ; iG (vitres) : fêlure avant, fêlure ailleurs, neige posée, essuie-glaces.
// iA : dégâts, finition (0 métal, 1 mat, 2 nacré), phares, feux ; iB : clignotant G, D, gyrophare, saleté (+2 : neige posée)
export function paintMaterial(a, garde, snowU) {
  const m = new THREE.MeshPhysicalMaterial({ map: a.c, roughness: .3, metalness: .5, clearcoat: 1, clearcoatRoughness: .025, envMapIntensity: 1.3, side: THREE.DoubleSide });
  m.onBeforeCompile = q => { q.uniforms.uM = { value: a.m }; q.uniforms.uSnow = snowU;
    q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 iA,iB,iC; varying vec3 vL,vLN; varying vec4 vA,vB,vC; varying float vD; uniform sampler2D uM; ${NQ}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvL=position; vLN=normal; vA=iA; vB=iB; vC=iC; ${bosses(a)}
        { float cx=max(iC.z*step(.3,position.x),iC.w*step(.3,-position.x)); if(cx>.01&&texture2D(uM,uv).r<.97) transformed.x-=sign(position.x)*min(.08,cx*.12); } // la doublure sombre recule plus que la tôle`)
      .replace('#include <color_vertex>', '#ifdef USE_INSTANCING_COLOR\n vColor=instanceColor;\n#endif');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL,vLN; varying vec4 vA,vB,vC; varying float vD; uniform sampler2D uM; uniform float uSnow; float cas; ${BRUIT} vec3 mk; float sale,pt,nei; float cla(float v){ return step(abs(mk.r-v),.03);}`)
      .replace('#include <color_fragment>', `{ mk=texture2D(uM,vMapUv).rgb; pt=cla(1.); vec3 c=diffuseColor.rgb; if(vMapUv.y>.495) c=mix(c,vec3(.58,.61,.68),smoothstep(2.2,5.,fwidth(vMapUv.x)*256.)); float salete=fract(vB.w*.4999)*2.;
        #ifdef USE_COLOR
        vec3 base=vColor; if(vA.y>1.5) base=mix(base,base.gbr*.7+.25,pow(1.-abs(dot(normalize(vViewPosition),normalize(vNormal))),2.2)*.75); c=mix(c,base,pt);
        #endif
        if(cla(.4)>.5){ vec2 g=abs(fract(vL.xy*vec2(34.,34.)+vec2(0.,step(.5,fract(vL.x*17.))*.5))-.5); c=mix(vec3(.002),vec3(.045),smoothstep(.3,.4,max(g.x,g.y))); }
        float bas=smoothstep(.75,.15,vL.y+gn(vL.zy*vec2(4.,8.))*.35), eclat=.5*smoothstep(.55,.95,gn(vL.zy*vec2(47.,61.)+vL.x*17.)*.55+gn(vL.zy*vec2(9.,13.))*.45)*smoothstep(.95,.3,vL.y); sale=max(bas,eclat*.7)*salete*(.1+uSnow*.34)*step(mk.r,.65)+max(bas,eclat*.7)*salete*(.1+uSnow*.34)*pt; float dg=max(vA.x*.6,vD), ray=smoothstep(.9-.3*min(1.,dg),.94,gn(vL.zy*vec2(3.5,85.)+vL.x*3.))*smoothstep(.05,.3,dg)*step(gn(vL.zy*vec2(1.3,2.7)+7.),.25+dg*.7), ecl=smoothstep(.72,.8,gn(vL.zy*vec2(16.,19.)+vL.x*23.))*smoothstep(.3,.8,vD); c=mix(c,vec3(.5,.49,.47),ecl*.7*pt); c=mix(c,vec3(.3,.29,.28),ray*.85*pt); c*=1.-pt*vD*.22;
        cas=max(cla(.9)*step(vL.x>0.?.34:.66,vC.x),cla(.8)*step(vL.x>0.?.66:.34,vC.y)); c=mix(c,vec3(.02,.022,.025)+.12*step(.6,gn(vL.xy*41.)),cas*.85); c*=1.-.8*smoothstep(.86,1.,vA.x*1.3)*smoothstep(.3,.75,gn(vL.xz*2.3)*.6+vL.y*.4); c=mix(c,vec3(.36,.355,.34),sale*.8);
        nei=step(1.999,vB.w)*uSnow*smoothstep(.55,.8,vLN.y+(gn(vL.xz*3.)-.5)*.35)*step(.75,vL.y)*step(mk.r,1.1)*${/deneigeuse|autobus/.test(a.t) ? '0.' : '1.'}; c=mix(c,vec3(.86,.89,.94),nei); diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float mat1=step(.5,vA.y)*step(vA.y,1.5); float roughnessFactor=mix(mk.g,mix(.24,.62,mat1),pt); roughnessFactor=mix(roughnessFactor,.85,clamp(max(sale,nei)+vA.x*.25+vD*.3,0.,1.));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(mk.b,.45*(1.-mat1),pt)*(1.-sale)*(1.-nei);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=(1.-sale)*(1.-nei)*mix(smoothstep(.35,.1,mk.g)*.6,1.-mat1*.9,pt)*(1.-min(.75,vD*.8));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(vD>.03){ vec3 nf=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); nf*=sign(dot(nf,normal)); normal=normalize(mix(normal,nf,min(.7,vD*1.6))); }')
      .replace('#include <emissivemap_fragment>', `{ float g=vL.x>0.?vB.x:vB.y; totalEmissiveRadiance+=(1.-cas)*(cla(.9)*vec3(.85,.93,1.)*vA.z*1.2+cla(.8)*vec3(1.,.03,.015)*vA.w*1.5)+cla(.7)*vec3(5.,1.8,.1)*g+cla(.3)*vec3(1.,.72,.34)*(.25+min(vA.z,7.)*.28)+(cla(.6)*vec3(1.,.04,.03)*step(.5,vB.z)*step(vB.z,1.5)+cla(.5)*vec3(.03,.16,1.)*step(1.5,vB.z))*16.; }`); };
  m.customProgramCacheKey = () => 'auto11' + a.t; return m;
}
// Vitres et optiques : teinte et opacité dans la palette ; fêlures en étoile, neige qui se pose sur le pare-brise et essuie-glaces.
export function glassMaterial(a, s) {
  const P = a.verre.attributes.position, N = a.verre.attributes.normal; let y0 = 9, y1 = 0, z1 = -9, z0 = 9; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < .4 && N.getZ(i) > .2 && P.getZ(i) > -.4 && P.getY(i) > a.H * .45) { y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); z1 = Math.max(z1, P.getZ(i)); z0 = Math.min(z0, P.getZ(i)); } if (y1 <= y0) { y0 = a.H * .6; y1 = a.H * .9; z0 = 0; z1 = 1; } const lg = Math.hypot(y1 - y0, z1 - z0);
  const m = new THREE.MeshPhysicalMaterial({ map: a.c, roughness: .03, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.9, specularIntensity: 1 }); m.onBeforeCompile = q => {
    q.uniforms.uM = { value: a.m }; q.uniforms.uMet = METEO; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA,iC,iG; varying vec3 vL,vLN; varying vec4 vG; varying float vD; ' + NQ).replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position; vLN=normal; vG=iG; ' + bosses(a));
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uM; uniform vec4 uMet; varying vec3 vL,vLN; varying vec4 vG; ${BRUIT}
      float etoile(vec2 p,float k){ float r=length(p), t=atan(p.y,p.x), w=min(.006,fwidth(r)*.8)+.0008, n=9.+floor(k*7.), j=t*n/6.2832+gn(vec2(r*9.,k*13.))*.55, s=abs(fract(j)-.5)*6.2832/n*r, a=abs(fract(r*(5.+k*3.)+gn(vec2(t*3.,2.))*.5)-.5)/(5.+k*3.); float R=.12+k*.75; return max(smoothstep(w*1.6,0.,s)*step(gz(vec2(floor(j),3.)),.35+k*.6),smoothstep(w,0.,a)*step(.55,gn(vec2(t*4.,floor(r*(5.+k*3.)))))*.7)*smoothstep(R,R*.35,r)+smoothstep(.03,.008,r)*.7; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.a=texture2D(uM,vMapUv).b; float pb=step(.12,vLN.z)*step(${F(y0 - .03)},vL.y)*step(${F(z0 - .1)},vL.z)*step(vL.z,${F(z1 + .05)}); vec2 pw=vec2(vL.x,(vL.y-${F(y0)})*${F(lg / (y1 - y0))});
        float fe=vG.x>.3?etoile(pw-vec2(.34,.3),vG.x)*pb+(vG.x>.7?etoile(pw-vec2(-.4,.42),vG.x-.2)*pb:0.):0.; if(vG.y>.35) fe+=(1.-pb)*max(etoile(vec2(vL.z-.35,vL.y-${F((y0 + y1) / 2)}),vG.y),etoile(vec2(vL.x*.8+vL.z+1.6,vL.y-${F((y0 + y1) / 2)}),vG.y-.15)); fe=min(1.,fe);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.86,.88),fe); diffuseColor.a=max(diffuseColor.a,fe*.62);
        if(vG.z>.5&&vLN.y>.12){ float ne=smoothstep(.2,.45,gn(vL.xz*3.+vL.y)+.35*vLN.y)*uMet.z; diffuseColor=mix(diffuseColor,vec4(.86,.89,.94,.97),ne); }
        else if(uMet.y>.01&&pb>.5){ float ph=uMet.x*2.4, an=1.45*(.5-.5*cos(ph)), R=${F(Math.min(lg * .98, .68))}, neuf=1., lame=0.; for(int i=0;i<2;i++){ vec2 d=pw-vec2(i==0?.56:-.08,-.02); float r=length(d), t=atan(d.y,-d.x)-.05; if(r<R&&r>.09&&t>0.&&t<1.45){ float u=acos(1.-2.*clamp(t/1.45,0.,1.)), p=mod(ph,6.2832), q=min(mod(p-u,6.2832),mod(p-6.2832+u,6.2832))/6.2832; neuf=min(neuf,q*1.5); } lame=max(lame,smoothstep(.014,.006,abs(t-an)*r)*step(r,R)*step(0.,d.y)); }
          float av2=vG.w; neuf=mix(1.,neuf,av2); vec2 g=pw*46.; float fl=smoothstep(.72-.2*neuf,.86,gn(g)*.7+gn(g*2.3+floor(uMet.x*.6))*.35)*smoothstep(.02,.5,neuf)*uMet.y; diffuseColor=mix(diffuseColor,vec4(.8,.85,.9,.8),fl*.6); diffuseColor=mix(diffuseColor,vec4(.01,.01,.012,1.),lame*av2); }`)
      .replace('#include <opaque_fragment>', 'float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),4.); diffuseColor.a=min(1.,diffuseColor.a+fr*.55);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'verre11' + a.t; return m;
}
export function wheelMaterial(a) { const m = new THREE.MeshStandardMaterial({ map: a.c, roughness: 1, metalness: 1, side: THREE.DoubleSide }); m.onBeforeCompile = q => { q.uniforms.uM = { value: a.m }; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uM; vec3 mk;').replace('#include <map_fragment>', '#include <map_fragment>\nmk=texture2D(uM,vMapUv).rgb;').replace('#include <color_fragment>', '#ifdef USE_COLOR\ndiffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vColor,step(.5,mk.b));\n#endif').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(.2,mk.g);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mk.b;'); }; m.customProgramCacheKey = () => 'roue10'; return m; }
