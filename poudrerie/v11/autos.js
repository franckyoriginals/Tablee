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
// iA : dégâts, finition (0 métal, 1 mat, 2 nacré), phares, feux ; iB : clignotant G, D, gyrophare, saleté (+2 : neige posée)
export function paintMaterial(a, garde, snowU) {
  const m = new THREE.MeshPhysicalMaterial({ map: a.c, roughness: .3, metalness: .5, clearcoat: 1, clearcoatRoughness: .025, envMapIntensity: 1.3, side: THREE.DoubleSide });
  m.onBeforeCompile = q => { q.uniforms.uM = { value: a.m }; q.uniforms.uSnow = snowU;
    q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 iA,iB; varying vec3 vL,vLN; varying vec4 vA,vB; float hq(vec3 p){ return fract(sin(dot(floor(p),vec3(12.98,78.2,37.7)))*43758.5);} float nq(vec3 p){ vec3 f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hq(p),hq(p+vec3(1,0,0)),f.x),mix(hq(p+vec3(0,1,0)),hq(p+vec3(1,1,0)),f.x),f.y),mix(mix(hq(p+vec3(0,0,1)),hq(p+vec3(1,0,1)),f.x),mix(hq(p+vec3(0,1,1)),hq(p+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position; vLN=normal; vA=iA; vB=iB; { float d=iA.x*smoothstep(.6,2.2,abs(position.z)); vec3 e=normalize(vec3(position.x,(position.y-.6)*.6,position.z)); transformed-=e*d*(nq(position*3.1+3.)*.2+nq(position*7.+9.)*.07-.03)*step(position.y,' + F(a.H * .72) + '); }')
      .replace('#include <color_vertex>', '#ifdef USE_INSTANCING_COLOR\n vColor=instanceColor;\n#endif');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL,vLN; varying vec4 vA,vB; uniform sampler2D uM; uniform float uSnow; ${BRUIT} vec3 mk; float sale,pt,nei; float cla(float v){ return step(abs(mk.r-v),.03);}`)
      .replace('#include <color_fragment>', `{ mk=texture2D(uM,vMapUv).rgb; pt=cla(1.); vec3 c=diffuseColor.rgb; if(vMapUv.y>.495) c=mix(c,vec3(.58,.61,.68),smoothstep(2.2,5.,fwidth(vMapUv.x)*256.)); float salete=fract(vB.w*.4999)*2.;
        #ifdef USE_COLOR
        vec3 base=vColor; if(vA.y>1.5) base=mix(base,base.gbr*.7+.25,pow(1.-abs(dot(normalize(vViewPosition),normalize(vNormal))),2.2)*.75); c=mix(c,base,pt);
        #endif
        if(cla(.4)>.5){ vec2 g=abs(fract(vL.xy*vec2(34.,34.)+vec2(0.,step(.5,fract(vL.x*17.))*.5))-.5); c=mix(vec3(.002),vec3(.045),smoothstep(.3,.4,max(g.x,g.y))); }
        float bas=smoothstep(.75,.15,vL.y+gn(vL.zy*vec2(4.,8.))*.35), eclat=.5*smoothstep(.55,.95,gn(vL.zy*vec2(47.,61.)+vL.x*17.)*.55+gn(vL.zy*vec2(9.,13.))*.45)*smoothstep(.95,.3,vL.y); sale=max(bas,eclat*.7)*salete*(.1+uSnow*.34)*step(mk.r,.65)+max(bas,eclat*.7)*salete*(.1+uSnow*.34)*pt; float ray=step(.93,gn(vL.zy*vec2(6.,70.)+vL.x*3.))*vA.x; c=mix(c,vec3(.25,.24,.23),ray*.8*pt); c=mix(c,vec3(.36,.355,.34),sale*.8);
        nei=step(1.999,vB.w)*uSnow*smoothstep(.55,.8,vLN.y+(gn(vL.xz*3.)-.5)*.35)*step(.75,vL.y)*step(mk.r,1.1)*${/deneigeuse|autobus/.test(a.t) ? '0.' : '1.'}; c=mix(c,vec3(.86,.89,.94),nei); diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float mat1=step(.5,vA.y)*step(vA.y,1.5); float roughnessFactor=mix(mk.g,mix(.24,.62,mat1),pt); roughnessFactor=mix(roughnessFactor,.85,clamp(max(sale,nei)+vA.x*.25,0.,1.));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(mk.b,.45*(1.-mat1),pt)*(1.-sale)*(1.-nei);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=(1.-sale)*(1.-nei)*mix(smoothstep(.35,.1,mk.g)*.6,1.-mat1*.9,pt);')
      .replace('#include <emissivemap_fragment>', `{ float g=vL.x>0.?vB.x:vB.y; totalEmissiveRadiance+=cla(.9)*vec3(.85,.93,1.)*vA.z*1.2+cla(.8)*vec3(1.,.03,.015)*vA.w*1.5+cla(.7)*vec3(5.,1.8,.1)*g+cla(.3)*vec3(1.,.72,.34)*(.25+min(vA.z,7.)*.28)+(cla(.6)*vec3(1.,.04,.03)*step(.5,vB.z)*step(vB.z,1.5)+cla(.5)*vec3(.03,.16,1.)*step(1.5,vB.z))*16.; }`); };
  m.customProgramCacheKey = () => 'auto10' + a.t; return m;
}
// Vitres et optiques : teinte et opacité dans la palette.
export function glassMaterial(a) { const m = new THREE.MeshPhysicalMaterial({ map: a.c, roughness: .03, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.9, specularIntensity: 1 }); m.onBeforeCompile = q => { q.uniforms.uM = { value: a.m }; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uM;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a=texture2D(uM,vMapUv).b;').replace('#include <opaque_fragment>', 'float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),4.); diffuseColor.a=min(1.,diffuseColor.a+fr*.55);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'verre10'; return m; }
export function wheelMaterial(a) { const m = new THREE.MeshStandardMaterial({ map: a.c, roughness: 1, metalness: 1, side: THREE.DoubleSide }); m.onBeforeCompile = q => { q.uniforms.uM = { value: a.m }; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uM; vec3 mk;').replace('#include <map_fragment>', '#include <map_fragment>\nmk=texture2D(uM,vMapUv).rgb;').replace('#include <color_fragment>', '#ifdef USE_COLOR\ndiffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vColor,step(.5,mk.b));\n#endif').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(.2,mk.g);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mk.b;'); }; m.customProgramCacheKey = () => 'roue10'; return m; }
