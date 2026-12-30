// Ciel, soleil, nuages, étoiles, pluie et reflets d'ambiance.
import * as THREE from 'three';
import { clamp, lerp, smooth, RNG } from './util.js';

const C = h => new THREE.Color(h), mix = (a, b, t) => a.clone().lerp(b, t);
const K = { nT: C('#070d17'), nH: C('#22323e'), dT: C('#2766a8'), dH: C('#a9c6d2'), sT: C('#46658c'), sH: C('#d9a583'), g: C('#5d6a70'), gH: C('#8b979b') };

const moonless = el => smooth(0, .12, el);
export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.wet = 0; this.cover = .42; this.rain = 0; this.envT = -99;
    this.u = { top: { value: C(0) }, hor: { value: C(0) }, sunC: { value: C(0) }, sun: { value: new THREE.Vector3() }, night: { value: 0 }, cover: { value: .4 }, t: { value: 0 }, disc: { value: 1 }, ville: { value: 0 }, neige: { value: .75 }, sol: { value: C(0) }, tJ: { value: null }, tS: { value: null }, tC: { value: null }, foto: { value: 0 }, jour: { value: 1 }, soir: { value: 0 }, gris: { value: 0 }, eclat: { value: 1 } };
    // trois vrais ciels photographiés (Poly Haven, CC0), tournés vers le soleil du jeu
    this.pret = Promise.all(['jour', 'soir', 'couvert'].map(n => new THREE.TextureLoader().loadAsync(`./data/ciel/${n}.webp`))).then(L => { ['tJ', 'tS', 'tC'].forEach((k, i) => { const x = L[i]; x.colorSpace = THREE.SRGBColorSpace; x.wrapS = THREE.RepeatWrapping; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; this.u[k].value = x; renderer.initTexture(x); }); this.u.foto.value = 1; this.envT = -99; }).catch(() => {});
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 top,hor,sunC,sun; uniform float night,cover,t,disc,ville,neige; uniform vec3 sol; uniform sampler2D tJ,tS,tC; uniform float foto,jour,soir,gris,eclat;
      vec3 pano(sampler2D T,vec3 v,float us,float es){ float a=(atan(v.z,v.x)-atan(sun.z,sun.x))/6.28318, e=asin(clamp(v.y,0.,1.))/1.5708, g=clamp(asin(clamp(sun.y,0.,1.))/1.5708,es*.55,min(es*1.6,.8)); e=e<g?e/g*es:mix(es,1.,(e-g)/(1.-g)); return texture2D(T,vec2(fract(us+a),clamp(e,.004,.996))).rgb; }
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float f(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.), s=max(dot(v,sun),0.);
        vec3 c=mix(hor,top,pow(y,.48)); c+=sunC*(pow(s,7.)*.22+pow(s,90.)*.5)*(1.-cover*.6); c+=sunC*smoothstep(.9994,.9998,s)*24.*disc*(1.-smoothstep(.6,.9,cover));
        if(night>.05&&v.y>0.){ vec2 q=v.xz/(v.y+.25)*150.; float r=h(floor(q)); c+=vec3(.8,.9,1.)*step(.9965,r)*smoothstep(.45,.05,length(fract(q)-.5))*night*1.1*(1.-cover); }
        if(v.y>.01){ vec2 p=v.xz/(v.y+.34)*1.7+t*.004; float a=f(p), b=f(p+sun.xz*.16); float m=smoothstep(1.-cover-.12,1.-cover+.24,a+.18)*smoothstep(.02,.3,v.y);
          vec3 lit=mix(hor*.9+top*.35,sunC*.95+hor*.45,clamp(.55+(a-b)*4.,0.,1.)); c=mix(c,lit*mix(1.,.62,smoothstep(.6,.95,cover)*a*1.6),m*.93); }
        if(foto>.5){ vec3 q=vec3(0.); if(jour>.002){ vec3 j=pano(tJ,v,.6,.425); j=mix(vec3(dot(j,vec3(.3,.59,.11))),j,1.18); q+=j*(1.25+1.6*smoothstep(.55,.95,j.b*.5+j.r*.5))*jour; } if(soir>.002){ vec3 j=pano(tS,v,.637,.09); q+=j*(1.05+2.2*smoothstep(.6,1.,j.r))*soir; } if(gris>.002) q+=pano(tC,v,.591,.26)*1.05*gris; q*=eclat; q=mix(q,hor*1.02,smoothstep(.16,.0,v.y)*.72); q+=sunC*(pow(s,9.)*.16+pow(s,120.)*.6)*(1.-gris); q+=sunC*smoothstep(.9994,.9998,s)*24.*disc*(1.-gris); if(night>.05&&v.y>0.){ vec2 k=v.xz/(v.y+.25)*150.; float r=h(floor(k)); q+=vec3(.8,.9,1.)*step(.9965,r)*smoothstep(.45,.05,length(fract(k)-.5))*night*1.1*(1.-gris)*smoothstep(.06,.02,q.b); } c=q; }
        if(v.y<0.) c=mix(c,hor*.55,smoothstep(0.,-.25,v.y)); if(ville>.5){ float az=atan(v.x,v.z)*9., b=floor(az), f=fract(az), el=v.y/max(length(v.xz),.001), H=.16+.42*h(vec2(b,3.))*h(vec2(b,9.)); vec3 lat=normalize(vec3(sun.x,0.,sun.z)); float la=clamp(-dot(normalize(vec3(v.x,0.,v.z)),lat)*.5+.55,0.,1.); vec3 mur=mix(vec3(.24,.21,.19),vec3(.33,.13,.09),step(.62,h(vec2(b,5.))))*mix(.7,1.4,h(vec2(b,7.))); vec3 cm=mur*(hor*.55+sunC*la*.75); vec2 w=vec2(f*7.,el*46.); float fe=step(.28,fract(w.x))*step(fract(w.x),.78)*step(.3,fract(w.y))*step(fract(w.y),.8); cm=mix(cm,mix(hor*.35,vec3(1.,.72,.4)*1.6*step(.55,h(floor(w)+b*7.)),night),fe); if(el<H&&el>-.02) c=cm; vec3 g=mix(vec3(.09,.092,.1),vec3(.8,.84,.9),neige*smoothstep(-.9,-.12,v.y)*.75)*sol; if(el<=-.02) c=g; } gl_FragColor=vec4(c,1.); }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -1; scene.add(this.dome);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(this.dome.geometry, mat)); this.pm = new THREE.PMREMGenerator(renderer);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(2048, 2048); s.camera.near = 1; s.camera.far = 520; s.bias = -.0003; s.normalBias = .035; s.radius = 1.6; this.setShadow(95); scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x554a40, .4); scene.add(this.hemi); scene.fog = new THREE.FogExp2(0xffffff, .0008);
    const r = RNG(4), p = []; for (let k = 0; k < 2600; k++) { const x = r.range(-22, 22), y = r.range(-6, 18), z = r.range(-22, 22); p.push(x, y, z, x + .05, y + .75, z); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.drops = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#b9ccd2', transparent: true, opacity: .32 })); this.drops.frustumCulled = false; this.drops.visible = false; scene.add(this.drops);
    const f = [], n = 5200; for (let k = 0; k < n; k++) f.push(r() * 44, r() * 26, r() * 44); const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(f, 3)); this.fu = { t: { value: 0 }, c: { value: new THREE.Vector3() }, l: { value: 1 }, h: { value: 800 } };
    this.flakes = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.fu, vertexShader: 'uniform float t,h; uniform vec3 c; void main(){ vec3 B=vec3(44.,26.,44.); vec3 p=position+vec3(t*2.6+sin(t+position.y)*.5,-t*(2.2+fract(position.x)*1.3),t*1.1+cos(t*.8+position.x)*.5); p=mod(p-c,B)-B*.5+c; vec4 m=viewMatrix*vec4(p,1.); gl_PointSize=clamp(h*.034/max(.4,-m.z),1.2,16.); gl_Position=projectionMatrix*m; }', fragmentShader: 'uniform float l; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(l),smoothstep(1.,.2,d)*.8); }' })); this.flakes.frustumCulled = false; this.flakes.visible = false; scene.add(this.flakes);
  }
  setShadow(r) { const c = this.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); this.R = r; }
  // hour : 0 à 24 ; focus : point suivi par les ombres
  update(hour, focus, cam, dt, time) {
    this.cover = lerp(this.cover, this.rain || this.snow ? .9 : .4, 1 - Math.exp(-dt * .25)); this.wet = lerp(this.wet, this.rain ? 1 : 0, 1 - Math.exp(-dt * (this.rain ? .3 : .06)));
    const a = (hour - 6) / 12 * Math.PI, el = Math.sin(a), dir = this.u.sun.value.set(Math.cos(a) * .9, el * .72, .52).normalize(), day = smooth(-.06, .28, el), dusk = smooth(-.2, .02, el) * (1 - smooth(.08, .42, el)), night = 1 - smooth(-.14, .08, el), ov = smooth(.5, .92, this.cover);
    let top = mix(mix(K.nT, K.dT, day), K.sT, dusk * .65), hor = mix(mix(K.nH, K.dH, day), K.sH, dusk * .85); const lum = lerp(.05, 1, Math.max(day, dusk * .5));
    top = mix(top, K.g.clone().multiplyScalar(lum * .75), ov * .85); hor = mix(hor, K.gH.clone().multiplyScalar(lum * .85), ov * .85);
    this.u.top.value.copy(top); this.u.hor.value.copy(hor); const sc = mix(C('#ffb27c'), C('#fff0d8'), smooth(.02, .45, el)); this.u.sunC.value.copy(sc).multiplyScalar(smooth(-.12, .1, el)); this.u.night.value = night; this.u.cover.value = this.cover; this.u.t.value = time; { const s = dusk * .95 * (1 - ov) + night * (1 - ov), j = day * (1 - dusk) * (1 - ov), n = Math.max(1e-3, s + j + ov); this.u.jour.value = j / n; this.u.soir.value = s / n; this.u.gris.value = ov / n; this.u.eclat.value = lerp(.035, 1, Math.max(day, dusk * .8)); } this.jourS = moonless(el) * (1 - ov); this.night = night; this.dark = clamp(1 - smooth(.02, .24, el) + ov * .35);
    const moon = el < -.02, L = this.sun, dl = moon ? new THREE.Vector3(-dir.x, Math.max(.35, -dir.y), .5).normalize() : new THREE.Vector3(dir.x, Math.max(.07, dir.y), dir.z).normalize();
    L.color.copy(moon ? C('#7f9fc4') : sc); L.intensity = (moon ? .32 * night : 4.6 * smooth(-.02, .22, el)) * (1 - ov * .86);
    const s0 = this.sun.shadow.mapSize.x, step = this.R * 2 / s0 * 4, fx = Math.round(focus.x / step) * step, fz = Math.round(focus.z / step) * step; L.target.position.set(fx, focus.y, fz); L.position.set(fx, focus.y, fz).addScaledVector(dl, 260);
    this.hemi.intensity = lerp(.95, .18, day); this.hemi.color.copy(hor).lerp(C('#ffffff'), .25).multiplyScalar(lerp(3.4, 1, day)); this.scene.fog.color.copy(hor).multiplyScalar(.92); this.scene.fog.density = lerp(.00042, .0019, ov * (this.snow ? 1 : .6));
    this.dome.position.copy(cam.position); this.flakes.visible = !!this.snow; this.fu.t.value = time; this.fu.c.value.copy(cam.position); this.fu.l.value = lerp(.95, .3, night); this.fu.h.value = innerHeight;
    this.drops.visible = this.wet > .35 && !!this.rain; if (this.drops.visible) { this.drops.position.set(cam.position.x, cam.position.y - (time * 26 % 8), cam.position.z); }
    if (Math.abs(time - this.envT) > 10) { this.envT = time; const d = this.u.disc.value; this.u.disc.value = 0; this.u.ville.value = 1; this.u.sol.value.copy(hor).multiplyScalar(.6).add(this.u.sunC.value.clone().multiplyScalar(.75 * Math.max(0, el) * (1 - ov * .8))); const rt = this.pm.fromScene(this.envScene, 0, .1, 100); this.u.disc.value = d; this.u.ville.value = 0; this.rt?.dispose(); this.rt = rt; this.scene.environment = rt.texture; }
  }
}
