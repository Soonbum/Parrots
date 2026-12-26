import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };

// 깃털 한 장의 무늬. R 깃가지의 명암, G 가장자리, B 넓은 가장자리, A 윤곽
function featherTexture(W, H, fn) {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = fn(((x + 0.5) / W) * 2 - 1, (y + 0.5) / H), o = (y * W + x) * 4;
    for (let i = 0; i < 4; i++) d[o + i] = clamp(r[i]) * 255;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; t.userData = { shared: true };
  return t;
}
let contour, vane;
// 몸깃: 끝이 보송하게 풀린 둥근 깃
export const CONTOUR = () => (contour ??= featherTexture(128, 192, (x, y) => {
  const ax = Math.abs(x), t = y - ax * 0.42, sd = x < 0 ? 0 : 50, b = t * 46, i = Math.floor(b), f = b - i, n = hash(i, sd) * (1 - f) + hash(i + 1, sd) * f;
  const w = 0.93 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(y * 0.9 + 0.06), 0.8)), 0.55), edge = w * (0.8 + 0.26 * n) - ax, tip = 1 - y - ax * ax * 0.22 - n * 0.07;
  const a = ss(-0.03, 0.05, edge) * ss(-0.01, 0.04, tip), m = Math.min(edge, tip * 1.7);
  return [0.68 + 0.26 * n + 0.1 * Math.sin(b * 6.28) - 0.12 * ss(0.05, 0.0, ax) * (1 - y), ss(0.24, 0.05, m) * ss(0.25, 0.6, y), ss(0.42, 0.3, m) * ss(0.12, 0.45, y), a];
}));
// 날개깃·꼬리깃: 깃대가 뚜렷하고 가장자리가 매끈한 깃
export const VANE = () => (vane ??= featherTexture(128, 512, (x, y) => {
  const c = x + 0.12, ax = Math.abs(c), t = y - ax * 0.12, b = t * 150, i = Math.floor(b), f = b - i, n = hash(i, c < 0 ? 3 : 8) * (1 - f) + hash(i + 1, c < 0 ? 3 : 8) * f;
  const m = Math.min(1 - Math.abs(x), (1 - y) * 4), split = hash(Math.floor(t * 23), c < 0 ? 1 : 2) > 0.88 ? ss(0.5, 1, Math.abs(x)) * 0.16 : 0;
  return [0.74 + 0.16 * n - 0.32 * ss(0.05, 0.015, ax) - 0.1 * ss(0, 1, c) - split, ss(0.2, 0.04, m), ss(0.36, 0.22, m), ss(0, 0.05, 1 - Math.abs(x) - 0.03 * n)];
}));

export function featherMaterial(tex, bodyMap = null, twoSided = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, envMapIntensity: 0.45, side: twoSided ? THREE.DoubleSide : THREE.FrontSide, alphaTest: 0.4, alphaToCoverage: true });
  m.userData.feather = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uF = { value: tex }; if (bodyMap) sh.uniforms.uB = { value: bodyMap };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 fuv; attribute vec4 edge; varying vec2 vF; varying vec4 vE;\n${bodyMap ? 'attribute vec2 buv; varying vec2 vB;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvF = fuv; vE = edge;${bodyMap ? ' vB = buv;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uF; varying vec2 vF; varying vec4 vE;\n${bodyMap ? 'uniform sampler2D uB; varying vec2 vB;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 fe = texture2D(uF, vF);
        ${bodyMap ? 'diffuseColor.rgb *= texture2D(uB, vB).rgb;' : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, vE.rgb, vE.a > 1.5 ? fe.b : fe.g * vE.a);
        diffuseColor.rgb *= (0.3 + 0.95 * fe.r) * mix(0.7, 1.04, smoothstep(0.0, 0.8, vF.y));
        diffuseColor.a = fe.a;`);
  };
  m.customProgramCacheKey = () => `feather${bodyMap ? 1 : 0}`;
  return m;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// 휘어진 작은 깃털 판을 수천 장 모아 한 덩어리 도형으로 만든다
export class Cards {
  constructor(nu, nv) { this.nu = nu; this.nv = nv; this.pos = []; this.nor = []; this.uv = []; this.buv = []; this.col = []; this.edge = []; this.w = []; this.idx = []; this.n = 0; this.c3 = new THREE.Color(); }
  lin(c) { this.c3.setRGB(clamp(c[0] / 255), clamp(c[1] / 255), clamp(c[2] / 255), THREE.SRGBColorSpace); return [this.c3.r, this.c3.g, this.c3.b]; }
  faces(flip) {
    const { nu, nv } = this, b = this.n;
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = b + j * nu + i, c = a + 1, d = a + nu, e = d + 1; if (flip) this.idx.push(a, e, c, a, d, e); else this.idx.push(a, c, e, a, e, d); }
    this.n += nu * nv;
  }
  // 점 p에서 방향 d로 누운 깃. k, kd는 바탕 표면의 휘어짐
  surface({ p, n, d, len, wd, lift, up, k, kd, color, edge, buv, weight }) {
    const side = cross(d, n), col = this.lin(color), ec = this.lin(edge);
    for (let j = 0; j < this.nv; j++) for (let i = 0; i < this.nu; i++) {
      const v = j / (this.nv - 1), u = (i / (this.nu - 1)) * 2 - 1, x = u * wd, y = v * len, h = lift + up * y * (1 - u * u * 0.3) - (x * x * k + y * y * kd) / 2;
      const dx = [side[0] * x + d[0] * y, side[1] * x + d[1] * y, side[2] * x + d[2] * y];
      this.pos.push(p[0] + dx[0] + n[0] * h, p[1] + dx[1] + n[1] * h, p[2] + dx[2] + n[2] * h);
      const nk = 0.22 * u + x * k, nd = y * kd - 0.1 * (0.5 - v); // 깃 가장자리를 살짝 둥글려 결을 살린다
      this.nor.push(...unit([n[0] + side[0] * nk + d[0] * nd, n[1] + side[1] * nk + d[1] * nd, n[2] + side[2] * nk + d[2] * nd]));
      this.uv.push(u / 2 + 0.5, v); this.col.push(...col); this.edge.push(...ec, edge[3]); this.w.push(weight ?? 0);
      if (buv) this.buv.push(...buv(dx));
    }
    this.faces(false);
  }
  // 매개변수 곡면 S(p, q) 위에 p 방향으로 놓인 깃 (날개용)
  param(S, { p, q, len, wq, lift, up, side, slant, color, edge }) {
    const col = this.lin(color), ec = this.lin(edge), e = 0.01;
    for (let j = 0; j < this.nv; j++) for (let i = 0; i < this.nu; i++) {
      const v = j / (this.nv - 1), u = (i / (this.nu - 1)) * 2 - 1, P = Math.min(0.995, p + len * v), Q = clamp(q + slant * v * 0.3 + u * wq * Math.min(1, 0.55 + v), 0.0, 1);
      const a = S(P, Q, lift + up * v - u * 0.003), b = S(P + e, Q, lift), c = S(P - e, Q, lift), f = S(P, Math.min(1, Q + e), lift), g = S(P, Math.max(0, Q - e), lift);
      const tp = b.map((x, m) => x - c[m]), tq = unit(f.map((x, m) => x - g[m])); let n = unit(cross(tq, tp)); n = n.map((x) => x * side);
      if (n[0] * side < -0.3 && n[2] > 0) n = n.map((x) => -x);
      this.pos.push(...a); this.nor.push(...unit(n.map((x, m) => x + tq[m] * u * 0.22)));
      this.uv.push(u / 2 + 0.5, v); this.col.push(...col); this.edge.push(...ec, edge[3]); this.w.push(0);
    }
    this.faces(side < 0);
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    f('position', this.pos, 3); f('normal', this.nor, 3); f('fuv', this.uv, 2); f('color', this.col, 3); f('edge', this.edge, 4);
    if (this.buv.length) {
      f('buv', this.buv, 2); const si = new Uint16Array(this.n * 4), sw = new Float32Array(this.n * 4);
      for (let i = 0; i < this.n; i++) { si[i * 4 + 1] = 1; sw[i * 4] = 1 - this.w[i]; sw[i * 4 + 1] = this.w[i]; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    g.setIndex(this.idx); return g;
  }
}
