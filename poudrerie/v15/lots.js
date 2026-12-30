// Lots compacts : une seule matière pour tout le relief des quartiers (peinture, brique, pierre, métal, verre, neige, bois),
// 20 octets par sommet, faces à quatre coins et index partagé. La sorte de matière et la lumière tiennent dans l'alpha de la couleur.
import * as THREE from 'three';
export const PE = 0, BR = 1, PI = 2, ME = 3, LU = 4, NE = 5, BO = 6;
export const NEIGE = [.86, .89, .93];
let IDX = null, nIdx = 0; const index = n => { if (n > nIdx) { nIdx = Math.max(n, 160000); const a = new Uint32Array(nIdx / 4 * 6 | 0); for (let i = 0, k = 0; k < nIdx - 3; k += 4) { a[i++] = k; a[i++] = k + 1; a[i++] = k + 2; a[i++] = k; a[i++] = k + 2; a[i++] = k + 3; } IDX = new THREE.BufferAttribute(a, 1); } return IDX; };
const oct = v => { v = Math.sqrt(v < 0 ? 0 : v) * 255; return v > 255 ? 255 : v; };

export class Lot {
  constructor(uv = false, cap = 2048) { this.P = new Float32Array(cap * 3); this.N = new Int8Array(cap * 4); this.C = new Uint8Array(cap * 4); this.U = uv ? new Float32Array(cap * 2) : null; this.T = null; this.n = 0; }
  place(k) { if (this.n + k <= this.C.length / 4) return; const c = Math.max(this.n + k, this.C.length / 2), g = (A, m) => { const B = new A.constructor(c * m); B.set(A.subarray(0, this.n * m)); return B; }; this.P = g(this.P, 3); this.N = g(this.N, 4); this.C = g(this.C, 4); if (this.U) this.U = g(this.U, 2); if (this.T) this.T = g(this.T, 1); }
  // quatre points [x,y,z], normale voulue : l'ordre est corrigé tout seul
  q(a, b, c, d, nx, ny, nz, col, ty = 0, lum = 0, uv = null) {
    this.place(4); const ex = c[0] - a[0], ey = c[1] - a[1], ez = c[2] - a[2], fx = d[0] - b[0], fy = d[1] - b[1], fz = d[2] - b[2]; if ((ey * fz - ez * fy) * nx + (ez * fx - ex * fz) * ny + (ex * fy - ey * fx) * nz < 0) { const t = b; b = d; d = t; if (uv) uv = [uv[0], uv[1], uv[6], uv[7], uv[4], uv[5], uv[2], uv[3]]; }
    const { P, N, C } = this, i = this.n * 3, j = this.n * 4, r = oct(col[0]), g = oct(col[1]), h = oct(col[2]), w = ty * 32 + Math.round(lum * 31), n0 = nx * 127, n1 = ny * 127, n2 = nz * 127;
    P[i] = a[0]; P[i + 1] = a[1]; P[i + 2] = a[2]; P[i + 3] = b[0]; P[i + 4] = b[1]; P[i + 5] = b[2]; P[i + 6] = c[0]; P[i + 7] = c[1]; P[i + 8] = c[2]; P[i + 9] = d[0]; P[i + 10] = d[1]; P[i + 11] = d[2];
    for (let k = j; k < j + 16; k += 4) { N[k] = n0; N[k + 1] = n1; N[k + 2] = n2; C[k] = r; C[k + 1] = g; C[k + 2] = h; C[k + 3] = w; } if (this.U) for (let k = 0; k < 8; k++) this.U[this.n * 2 + k] = uv ? uv[k] : 0; if (this.T) this.T.fill(this.teint ? 1 : 0, this.n, this.n + 4); this.n += 4;
  }
  // la même chose, normales adoucies : une par coin (monde)
  qn(p, n, c, ty = NE) { let o = [0, 1, 2, 3]; const [a, b, d, e] = p, ex = d[0] - a[0], ey = d[1] - a[1], ez = d[2] - a[2], fx = e[0] - b[0], fy = e[1] - b[1], fz = e[2] - b[2], m = n[0]; if ((ey * fz - ez * fy) * (m[0] + n[2][0]) + (ez * fx - ex * fz) * (m[1] + n[2][1]) + (ex * fy - ey * fx) * (m[2] + n[2][2]) < 0) o = [0, 3, 2, 1]; const i0 = this.n; this.q(p[o[0]], p[o[1]], p[o[2]], p[o[3]], ...(l => [l[0], l[1], l[2]])(n[0]), c[0], ty);
    // q a pu réordonner selon la normale du premier coin : on retrouve chaque coin par sa position
    for (let k = 0; k < 4; k++) { const x = this.P[(i0 + k) * 3], y = this.P[(i0 + k) * 3 + 1], z = this.P[(i0 + k) * 3 + 2]; let j = 0, bd = 1e9; for (let u = 0; u < 4; u++) { const D = Math.abs(p[u][0] - x) + Math.abs(p[u][1] - y) + Math.abs(p[u][2] - z); if (D < bd) { bd = D; j = u; } } const v = n[j], l = 127 / (Math.hypot(v[0], v[1], v[2]) || 1), e2 = (i0 + k) * 4; this.N[e2] = v[0] * l; this.N[e2 + 1] = v[1] * l; this.N[e2 + 2] = v[2] * l; const q = c[j]; this.C[e2] = oct(q[0]); this.C[e2 + 1] = oct(q[1]); this.C[e2 + 2] = oct(q[2]); } }
  // tampon d'un modèle : repère F, position (t, o, y), échelles, teinte des faces « teintables »
  pose(K, F, t, o, y, sx = 1, sy = 1, so = 1, te = null) {
    const n = K.n; this.place(n); const { P, N, C } = this, a = K.P, b = K.N, c = K.C, T = K.T; let i = this.n * 3, j = this.n * 4; const { ox, oz, dx, dz, nx, nz } = F, mir = dx * nz - dz * nx < 0, r = te ? Math.sqrt(te[0]) : 1, g = te ? Math.sqrt(te[1]) : 1, h = te ? Math.sqrt(te[2]) : 1;
    for (let k1 = 0; k1 < n; k1++, i += 3, j += 4) { const k = mir ? k1 ^ 3 : k1, u = t + a[k * 3] * sx, v = o + a[k * 3 + 2] * so; P[i] = ox + dx * u + nx * v; P[i + 1] = y + a[k * 3 + 1] * sy; P[i + 2] = oz + dz * u + nz * v; const p = b[k * 4], q = b[k * 4 + 2]; N[j] = dx * p + nx * q; N[j + 1] = b[k * 4 + 1]; N[j + 2] = dz * p + nz * q; const e = te && T && T[k]; C[j] = e ? Math.min(255, c[k * 4] * r) : c[k * 4]; C[j + 1] = e ? Math.min(255, c[k * 4 + 1] * g) : c[k * 4 + 1]; C[j + 2] = e ? Math.min(255, c[k * 4 + 2] * h) : c[k * 4 + 2]; C[j + 3] = c[k * 4 + 3]; }
    if (this.T) for (let k = 0; k < n; k++) this.T[this.n + k] = T ? T[k] : 0; this.n += n;
  }
  mesh(mat, cast = false) {
    const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(this.C.slice(0, n * 4), 4, true)); if (this.U) g.setAttribute('uv', new THREE.BufferAttribute(this.U.slice(0, n * 2), 2));
    g.setIndex(index(n)); g.setDrawRange(0, n / 4 * 6); g.computeBoundingBox(); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  }
}
export const jette = m => { m.geometry.index = null; m.geometry.dispose(); m.removeFromParent(); }; // l'index reste : il sert à tous

// Repère d'un mur : t le long, o vers la rue, y en hauteur.
export class Repere {
  constructor(ox, oz, dx, dz, nx, nz, L = 1) { Object.assign(this, { ox, oz, dx, dz, nx, nz, L }); }
  P(t, o, y) { return [this.ox + this.dx * t + this.nx * o, y, this.oz + this.dz * t + this.nz * o]; }
  // boîte : faces a (avant), g, d, h, b, r (arrière)
  bo(B, a, b, y0, y1, o0, o1, c, ty = 0, f = 'agdhb', lum = 0) {
    if (a > b) { const t = a; a = b; b = t; } const { dx, dz, nx, nz } = this, A = this.P(a, o1, y0), Bq = this.P(b, o1, y0), C = this.P(b, o1, y1), D = this.P(a, o1, y1), E = this.P(a, o0, y0), F = this.P(b, o0, y0), G = this.P(b, o0, y1), H = this.P(a, o0, y1);
    for (let i = 0; i < f.length; i++) switch (f[i]) { case 'a': B.q(A, Bq, C, D, nx, 0, nz, c, ty, lum); break; case 'g': B.q(E, A, D, H, -dx, 0, -dz, c, ty, lum); break; case 'd': B.q(Bq, F, G, C, dx, 0, dz, c, ty, lum); break; case 'h': B.q(D, C, G, H, 0, 1, 0, c, ty, lum); break; case 'b': B.q(E, F, Bq, A, 0, -1, 0, c, ty, lum); break; case 'r': B.q(F, E, H, G, -nx, 0, -nz, c, ty, lum); }
  }
  // face quelconque donnée en (t, o, y), normale (t, o, y)
  f(B, a, b, c, d, n, col, ty = 0, lum = 0, uv = null) { const l = Math.hypot(n[0], n[1], n[2]) || 1, x = n[0] / l, z = n[1] / l; B.q(this.P(...a), this.P(...b), this.P(...c), this.P(...d), this.dx * x + this.nx * z, n[2] / l, this.dz * x + this.nz * z, col, ty, lum, uv); }
  // (dos : vrai pour un objet que l'on voit de tous côtés)
  // barre mince entre deux points (t, o, y) : deux faces tournées vers la rue, à gauche et à droite (ou dessus et devant)
  fil(B, a, b, w, c, ty = ME) { const u = Math.abs(b[0] - a[0]), v = Math.abs(b[1] - a[1]), h = Math.abs(b[2] - a[2]), k = h > Math.max(u, v) * 1.3 ? [[[.7, -.7, 0], [.7, .7, 0]], [[.7, .7, 0], [-.7, .7, 0]]] : u >= v ? [[[0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]]] : [[[0, 0, 1], [1, 0, 0]], [[0, 0, 1], [-1, 0, 0]]]; for (const [e, n] of this.dos ? k.concat(k.map(([e, n]) => [e, [-n[0], -n[1], -n[2]]])) : k) { const x = e[0] * w, y = e[1] * w, z = e[2] * w; this.f(B, [a[0] - x, a[1] - y, a[2] - z], [b[0] - x, b[1] - y, b[2] - z], [b[0] + x, b[1] + y, b[2] + z], [a[0] + x, a[1] + y, a[2] + z], n, c, ty); } }
  neige(B, a, b, y, o0, o1, h) { if (a > b) [a, b] = [b, a]; const e = Math.min(.06, (o1 - o0) * .3); this.f(B, [a, o1 + .012, y - .02], [b, o1 + .012, y - .02], [b, o1 - e, y + h], [a, o1 - e, y + h], [0, .8, .6], NEIGE, NE); this.f(B, [a, o1 - e, y + h], [b, o1 - e, y + h], [b, o0, y + h * 1.1], [a, o0, y + h * 1.1], [0, .1, 1], NEIGE, NE); }
  // cylindre ou cône vertical
  cy(B, t, o, r0, r1, y0, y1, n, c, ty = 0, f = 'ah', lum = 0) { let p = null; for (let i = 0; i <= n; i++) { const a = i / n * 6.28318, k = [Math.cos(a), Math.sin(a)]; if (p) { if (f.includes('a')) this.f(B, [t + p[0] * r0, o + p[1] * r0, y0], [t + k[0] * r0, o + k[1] * r0, y0], [t + k[0] * r1, o + k[1] * r1, y1], [t + p[0] * r1, o + p[1] * r1, y1], [p[0] + k[0], p[1] + k[1], 2 * (r0 - r1) / Math.max(.01, y1 - y0)], c, ty, lum); if (f.includes('h') && r1 > .01) this.f(B, [t, o, y1], [t, o, y1], [t + p[0] * r1, o + p[1] * r1, y1], [t + k[0] * r1, o + k[1] * r1, y1], [0, 0, 1], c, ty, lum); } p = k; } }
}
export const UNI = new Repere(0, 0, 1, 0, 0, 1); // x = t, y, z = o : sert à fabriquer les modèles
export const modele = f => { const B = new Lot(false, 256); B.T = new Uint8Array(256); f(B, v => { B.teint = v; }, UNI); return B; };

export function matiere(snowU, bruit) {
  const nuit = { value: 0 }, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, emissive: '#fff', emissiveIntensity: 0, envMapIntensity: 1.1 });
  m.onBeforeCompile = s => { s.uniforms.uSnow = snowU; s.uniforms.uBr = bruit;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp,vWn; varying float vTy,vLu;').replace('#include <color_vertex>', 'vColor=vec4(color.rgb*color.rgb,1.); { float a=floor(color.a*255.+.5); vTy=floor(a/32.); vLu=(a-vTy*32.)/31.; }').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz; vWn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp,vWn; varying float vTy,vLu; uniform float uSnow; uniform sampler2D uBr; float gR,gM,gE; vec2 gB; vec3 vColor2; float vN(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return texture2D(uBr,(i+f+.5)/256.).r;}').replace('#include <color_fragment>', `{ gB=vec2(0.); vColor2=vColor.rgb; vec3 c=vColor.rgb, N=vWn; float ty=vTy+.5, n=vN(vWp.xz*1.3+vWp.y*1.9); gR=.55; gM=0.; gE=0.; vec2 T=vec2(N.z,-N.x)/max(length(N.xz),.01); float h=dot(vWp.xz,T);
      if(ty<1.) c*=.88+.22*n; else if(ty<2.){ vec2 b=vec2(h/.23,vWp.y/.078); float fw=fwidth(b.y); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b), i=floor(b); float k=smoothstep(.75,.25,fw), j=smoothstep(.0,.14,f.y)*smoothstep(1.,.88,f.y)*smoothstep(0.,.05,f.x)*smoothstep(1.,.96,f.x); c*=(.8+.3*n)*mix(1.,.72+.55*vN(i*1.37),k); c=mix(c,vec3(.3,.28,.25)*(.6+dot(c,vec3(.5))),(1.-mix(.86,j,k))*.6); gR=.88; }
      else if(ty<3.){ c*=(.78+.3*n)*(.9+.2*vN(vWp.xy*7.+vWp.z*5.)); gR=.82; } else if(ty<4.){ c*=.9+.2*n; gR=.4; gM=.55; } else if(ty<5.){ gE=vLu; gR=.1; if(N.y>.9){ c*=.8; gR=.2; } else if(vLu<.9){ vec3 V=normalize(vWp-cameraPosition); float dz=max(.12,-dot(V,N)), kd=smoothstep(.02,.004,fwidth(h)*.12); vec2 p=vec2(h,vWp.y)+vec2(dot(V.xz,T),V.y)/dz*3.6, k=floor(p/vec2(1.7,3.4)), f=fract(p/vec2(1.7,3.4)); float a=vN(k+.5), pan=.35+.75*a; pan*=1.-.55*step(.3,f.x)*step(f.x,.62)*step(f.y,.62)*step(.5,a); pan+=1.1*smoothstep(.06,.02,abs(f.y-.9))*step(.2,f.x)*step(f.x,.8); vec3 r=mix(vec3(1.),vec3(1.,.82,.6),vN(k+7.5)); gE*=mix(.62,pan*.95,kd); vec3 t2=c*mix(vec3(1.),r,kd); c=t2; vColor2=t2; c*=.16; } else c*=.6; } else if(ty<6.){ vec2 q=vWp.xz+vWp.y*vec2(.6,.8); float d=length(vWp-cameraPosition), e=.09, k=smoothstep(60.,8.,d); mat2 R=mat2(.8,.6,-.6,.8); vec2 a=R*q*2.6, b=R*q*8.3; float h0=vN(a), h1=vN(b), h2=vN(R*q*21.); gB=k*(vec2(vN(a+vec2(e*2.6,0.))-h0,vN(a+vec2(0.,e*2.6))-h0)*1.9+vec2(vN(b+vec2(e*4.,0.))-h1,vN(b+vec2(0.,e*4.))-h1)*.9); float cr=(h0*.5+h1*.32+h2*.18); c*=mix(1.,.72+.5*cr,.75); float sa=1.-smoothstep(.35,.8,c.g); c=mix(c,c*vec3(.66,.6,.54),sa*smoothstep(.45,.7,h1*.6+h2*.4)); gR=.9; } else { float w=h/.14; c*=(.72+.4*vN(vec2(floor(w)*3.1,vWp.y*.7+h*.2)))*(1.-.45*smoothstep(.42,.5,abs(fract(w)-.5))*smoothstep(.6,.2,fwidth(w))); gR=.7; }
      float s=smoothstep(.4,.8,N.y)*smoothstep(1.-uSnow*.9-.2,1.-uSnow*.9+.1,vN(vWp.xz*.35)*.6+.35)*step(.5,abs(vTy-4.)); c=mix(c,vec3(.86,.89,.93),s); gR=mix(gR,.9,s); gM*=1.-s; diffuseColor.rgb=c; }`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal-(viewMatrix*vec4(gB.x,0.,gB.y,0.)).xyz);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=vColor2*gE;'); }; return m;
}

// petit conifère : étages en étoile, cœur sombre, pointes givrées
export function sapin(B, x, z, y0, H, R, et, n = 9, givre = .5) { for (let l = 0; l < et; l++) { const f = l / et, r = R * (1 - f * .88), y = y0 + H * f * .86, h = H / et * 1.75, tour = l * .7, p = i => { const a = tour + i / n * 3.14159, k = i % 2 ? .58 : 1.0 + .12 * Math.sin(i * 2.7 + l); return [x + Math.cos(a) * r * k, y + (i % 2 ? h * .16 : -h * .06), z + Math.sin(a) * r * k]; }, no = i => { const a = tour + i / n * 3.14159; return [Math.cos(a), .28, Math.sin(a)]; }, c0 = [.012, .034, .02], c1 = i => i % 2 ? [.016, .045, .026] : [.03 + .5 * givre, .075 + .47 * givre, .045 + .52 * givre], s = [x, y + h, z]; for (let i = 0; i < n * 2; i++) B.qn([p(i), p(i + 1), s, s], [no(i), no(i + 1), [no(i)[0], .4, no(i)[2]], [no(i)[0], .4, no(i)[2]]], [c1(i), c1(i + 1), c0, c0], PE); } }
