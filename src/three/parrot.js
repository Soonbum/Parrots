import * as THREE from 'three';

// ── 작은 도구들 ───────────────────────────────────────────────
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;

function spline(pts) {
  // pts: [[t, v0, v1...], ...] 를 부드럽게 잇는 Catmull-Rom
  const n = pts.length;
  return (t) => {
    let i = 0;
    while (i < n - 2 && t > pts[i + 1][0]) i++;
    const p1 = pts[i], p2 = pts[i + 1], p0 = pts[Math.max(0, i - 1)], p3 = pts[Math.min(n - 1, i + 2)];
    const h = p2[0] - p1[0], u = clamp((t - p1[0]) / h), u2 = u * u, u3 = u2 * u;
    return p1.slice(1).map((_, k) => {
      const j = k + 1;
      const m1 = p2 === p0 ? 0 : ((p2[j] - p0[j]) / (p2[0] - p0[0])) * h, m2 = p3 === p1 ? 0 : ((p3[j] - p1[j]) / (p3[0] - p1[0])) * h;
      return (2 * u3 - 3 * u2 + 1) * p1[j] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[j] + (u3 - u2) * m2;
    });
  };
}

// ── 몸통: 꼬리 밑에서 정수리까지 이어지는 하나의 곡면 ─────────────
const HEAD_Y = 2.0;
function makeBody(form) {
  const R = 0.4 * form.hs;
  const f = form.fat;
  const centre = spline([[0, 0.1, -0.7], [0.25, 0.3, -0.5], [0.5, 0.52, -0.33], [0.9, 0.86, -0.12], [1.35, 1.27, 0.05], [1.75, 1.65, 0.15], [2.1, HEAD_Y, 0.2], [2.7, 2.6, 0.24]]);
  const prof = spline([[0, 0.1], [0.2, 0.2], [0.5, 0.36 * f], [0.9, 0.5 * f], [1.25, 0.54 * f], [1.6, 0.49 * f], [1.85, 0.4 * f * form.hs], [2.1, 0.2], [2.7, 0]]);
  const sH = 2.1, sTop = sH + R * 1.0;
  // 한 줄을 칠하는 동안 s가 같으므로 직전 값을 기억해 둔다
  const memo = (fn) => { let k = NaN, v; return (s) => { if (s !== k) { v = fn(s); k = s; } return v; }; };
  const radius = memo((s) => {
    const d = s - sH;
    const head = Math.sqrt(Math.max(0, R * R - d * d));
    const body = s < sH ? prof(s)[0] : 0;
    const k = 6;
    const v = Math.pow(Math.pow(Math.max(body, 1e-4), k) + Math.pow(Math.max(head, 1e-4), k), 1 / k);
    return v;
  });
  const frame = memo((s) => {
    const [y, z] = centre(s), [y2, z2] = centre(s + 0.02), [y1, z1] = centre(Math.max(0, s - 0.02));
    const ty = y2 - y1, tz = z2 - z1, l = Math.hypot(ty, tz) || 1;
    return { y, z, ny: -tz / l, nz: ty / l };
  });
  // s: 등줄기를 따라간 위치, a: 둘레 각도(0 = 앞, ±PI = 등)
  const point = (s, a, off = 0) => {
    const fr = frame(s), r = radius(s) + off;
    const c = Math.cos(a) * r * (s < 1.7 ? lerp(0.96, 1.0, ss(1, 1.7, s)) : 1);
    return [Math.sin(a) * r, fr.y + fr.ny * c, fr.z + fr.nz * c];
  };
  return { R, sH, sTop, radius, frame, point, head: { y: HEAD_Y, z: 0.2 } };
}

// 깃털 한 장 한 장이 기와처럼 겹치는 무늬. 셀 중심과 가장자리 거리를 돌려준다.
function featherCell(q, a, cols, out) {
  const row = Math.floor(q), fy = q - row;
  const at = (r) => {
    const n = cols(r), x = (a / (2 * Math.PI) + 0.5) * n + (r & 1 ? 0.5 : 0);
    const j = Math.floor(x), fx = (x - j - 0.5) * 2;
    return { n, j, fx, tip: 0.62 * Math.sqrt(Math.max(0, 1 - fx * fx * 0.94)) };
  };
  const up = at(row + 1);
  let r, c, y;
  if (fy > 1 - up.tip) { r = row + 1; c = up; y = fy - (1 - up.tip); } else { r = row; c = at(row); y = fy + c.tip; }
  out.row = r; out.col = c.j; out.edge = y; out.fx = c.fx;
  out.a = ((c.j + 0.5 - (r & 1 ? 0.5 : 0)) / c.n - 0.5) * 2 * Math.PI;
  return out;
}

const EYE = new THREE.Vector3(0.79, 0.17, 0.55).normalize();

// ── 부위별 색 ────────────────────────────────────────────────
function painter(look, B) {
  const c = {};
  for (const k in look.c) if (look.c[k]) c[k] = rgb(look.c[k]);
  const { flags, arch } = look;
  const out = [0, 0, 0];
  const put = (col, m) => { if (!col || m <= 0) return; for (let i = 0; i < 3; i++) out[i] += (col[i] - out[i]) * m; };
  const macawFace = arch === 'macaw' && c.a && !flags.noface;

  const zone = (s, a) => {
    const p = B.point(s, a), hx = p[0] / B.R, hy = (p[1] - B.head.y) / B.R, hz = (p[2] - B.head.z) / B.R;
    const front = Math.cos(a), ax = Math.abs(hx);
    out[0] = c.b[0]; out[1] = c.b[1]; out[2] = c.b[2];
    // 몸
    const under = ss(-0.12, 0.2, front);
    put(c.u, under);
    put(c.r, under * ss(1.05, 1.25, s));
    put(c.e, under * ss(0.98, 0.8, s) * ss(-0.05, 0.35, front));
    put(c.v, ss(0.48, 0.3, s) * ss(-0.35, 0.1, front));
    put(c.m, ss(0.75, 0.5, s) * ss(-0.1, -0.4, front));
    // 머리
    const head = ss(1.62, 1.76, s + front * 0.06);
    put(c.h, head);
    put(c.n, ss(1.5, 1.62, s) * ss(0.0, -0.3, hz) * ss(0.75, 0.45, hy));
    put(c.t, ss(1.56, 1.68, s) * ss(-0.2, -0.36, hy) * ss(0.05, 0.35, hz));
    put(c.c, ss(0.34, 0.46, hy) * ss(-0.75, -0.5, hz));
    if (arch !== 'cockatiel') put(c.k, ss(0.62, 0.5, Math.hypot((hy + 0.24) * 1.1, (hz - 0.2) * 0.95)) * ss(0.4, 0.55, ax));
    put(c.f, ss(0.42, 0.55, hz) * ss(0.12, 0.26, hy));
    put(c.l, ss(0.62, 0.72, hz) * ss(0.72, 0.6, ax) * ss(-0.3, -0.15, hy) * ss(0.45, 0.3, hy));
    if (c.o) put(c.o, arch === 'ring' ? ss(1.56, 1.59, s) * ss(1.68, 1.65, s) : ss(1.5, 1.57, s) * ss(1.76, 1.7, s));
    if (c.j && arch === 'ring') {
      put(c.j, ss(0.17, 0.1, Math.abs(hy + 0.52 + (hz - 0.5) * 0.35)) * ss(0.95, 0.8, hz) * ss(-0.35, -0.1, hz));
      put(c.j, ss(0.1, 0.05, Math.abs(hy - 0.1)) * ss(0.62, 0.72, hz) * ss(0.62, 0.55, ax) * 0.8);
    } else if (c.j && arch !== 'budgie' && !flags.scalbreast && !(arch === 'macaw' && look.c.a === look.c.b)) {
      put(c.j, ss(-0.42, -0.52, hy) * ss(0.25, 0.45, hz) * ss(-0.95, -0.8, hy));
    }
    return out;
  };

  const detail = (s, a, cell, px) => {
    // px: 셀 색(배열)을 무늬·음영으로 다듬는다
    const p = B.point(s, a), hx = p[0] / B.R, hy = (p[1] - B.head.y) / B.R, hz = (p[2] - B.head.z) / B.R;
    const ax = Math.abs(hx), front = Math.cos(a), isHead = ss(1.6, 1.85, s);
    const j = 1 + (hash(cell.row, cell.col) - 0.5) * lerp(0.1, 0.035, isHead);
    const L = lum(px);
    const edge = ss(0.2, 0.02, cell.edge);
    let k = j * (1 - (1 - ss(0.0, 0.9, cell.edge)) * -0.05) * (1 - ss(0.35, 1.1, cell.edge) * lerp(0.075, 0.015, isHead));
    k *= 1 + (hash(Math.floor(a * 140), Math.floor(s * 40)) - 0.5) * 0.05; // 보송한 결
    k *= 1 + 0.05 * Math.sin(a * 3 + s * 7) * Math.sin(s * 5 - a) * (1 - isHead);
    for (let i = 0; i < 3; i++) px[i] *= k;
    const blend = (col, m) => { for (let i = 0; i < 3; i++) px[i] += (col[i] - px[i]) * m; };
    // 비늘 무늬: 깃 가장자리만 어둡거나 밝게
    let sc = 0;
    if (flags.scal) sc = lerp(0.6, 0.5, isHead) * (s > 0.5 ? 1 : 0.4);
    if (flags.scalbreast) sc = Math.max(sc, 0.65 * ss(0.95, 1.15, s) * ss(1.95, 1.75, s) * ss(-0.5, 0, front));
    if (flags.scalhead) sc = Math.max(sc, 0.5 * ss(1.4, 1.7, s));
    if (flags.barback) sc = Math.max(sc, 0.75 * ss(0.1, -0.2, front) * ss(1.75, 1.6, s));
    if (flags.backscale) {
      const m = ss(0.0, -0.25, front) * ss(1.72, 1.6, s) * ss(0.55, 0.75, s);
      blend([24, 24, 28], m * ss(0.16, 0.3, cell.edge));
    }
    if (flags.scalyellow) blend([238, 214, 70], 0.85 * ss(0.24, 0.1, cell.edge) * ss(0.4, 0.7, s) * ss(1.95, 1.8, s));
    if (sc) blend(L > 0.72 ? [150, 146, 142] : L < 0.22 ? [120, 118, 116] : arch === 'grey' ? [208, 211, 214] : [28, 32, 34], sc * edge);
    if (flags.streak) blend([236, 214, 90], 0.75 * ss(0.3, 0.12, Math.abs(cell.fx)) * ss(0.95, 1.2, s) * ss(0.12, 0.3, cell.edge));
    if (flags.redspots) blend([208, 34, 40], hash(cell.col, cell.row * 3) > 0.93 && s > 1.2 ? 0.9 : 0);
    if (flags.salmon) blend([246, 170, 150], 0.35 * ss(0.1, 0.4, cell.edge) * ss(1.0, 1.4, s));
    if (flags.reddot) blend([214, 32, 40], ss(0.2, 0.12, Math.hypot(hz + 0.1, ax)) * (hy > 0 ? 1 : 0));
    if (flags.bar && arch === 'budgie' && !flags.nobar) {
      const m = Math.max(ss(1.45, 1.55, s) * ss(0.18, -0.02, hz) * ss(0.88, 0.7, hy), ss(1.5, 1.4, s) * ss(0.7, 0.85, s) * ss(-0.05, -0.25, front));
      blend([34, 32, 36], m * ss(0.42, 0.5, (s * 15 + Math.sin(a * 5) * 0.12) % 1) * 0.92);
    } else if (flags.bar && arch !== 'budgie') {
      const n = hash(cell.row * 7 + Math.floor(cell.fx * 3), cell.col * 5 + Math.floor(cell.edge * 5));
      blend(n > 0.55 ? [48, 42, 26] : [196, 190, 92], (n > 0.55 ? 0.55 : n < 0.25 ? 0.4 : 0) * lerp(1, 0.45, isHead));
    }
    if (arch === 'budgie') {
      if (!flags.nobar) for (const sx of [0.16, 0.42, 0.66]) blend([26, 26, 32], ss(0.095, 0.07, Math.hypot(ax - sx, (hy + 0.86 - sx * sx * 0.45) * 0.9)) * ss(-0.1, 0.1, hz));
      blend(c.j, 0.95 * ss(0.17, 0.12, Math.hypot(hy + 0.55, (hz - 0.45) * 1.25)) * ss(0.5, 0.62, ax));
    }
    if (arch === 'cockatiel') blend(rgb(look.c.k), 0.97 * ss(0.3, 0.23, Math.hypot(hy + 0.24, hz - 0.16)) * (ax > 0.5 ? 1 : 0));
    if (arch === 'monk') blend([240, 240, 236], 0.4 * edge * ss(1.0, 1.2, s) * ss(0, 0.3, front));
    if (arch === 'grey') blend([226, 228, 230], 0.45 * edge * ss(1.0, 1.5, s));
    // 얼굴의 맨살
    const ed = Math.hypot(ax - EYE.x, hy - EYE.y, hz - EYE.z);
    if (c.a && !flags.noface) {
      let m;
      if (arch === 'macaw' && look.c.b === look.c.u && look.form.tail > 1.5 && c.a[2] > 200 && c.a[0] < 100) { // 히아신스 계열: 부리 옆 노란 살
        m = 0;
      } else if (arch === 'grey') m = ss(0.4, 0.3, Math.hypot((hy - 0.12) * 1.15, (hz - 0.62) * 0.85)) * ss(0.3, 0.42, ax);
      else if (arch === 'macaw') m = flags.smallface
        ? ss(0.34, 0.27, Math.hypot((hy - 0.08) * 1.2, (hz - 0.62) * 0.8)) * ss(0.25, 0.4, ax)
        : ss(0.56, 0.5, Math.hypot((hy + 0.14) * 0.95, (hz - 0.56) * 1.0)) * ss(0.26, 0.38, ax);
      else if (flags.bald) m = ss(-0.35, -0.2, hz) * ss(1.7, 1.82, s) * 0.85;
      else m = ss(0.42, 0.34, Math.hypot((hy + 0.2), (hz - 0.6))) * ss(0.35, 0.5, ax);
      blend(c.a, m);
      if (arch === 'macaw' && m > 0.5 && c.a[0] > 200) {
        const line = ss(0.13, 0.05, Math.abs(((hy + hz * 0.25) * 8.5 + 100) % 1 - 0.5)) * ss(0.3, 0.42, ed) * ss(0.1, 0.35, Math.abs(((hz * 11 + 50) % 1) - 0.5) + 0.25);
        blend(look.c.b === '#d8202b' || flags.facelines ? [186, 40, 48] : [52, 60, 58], line * 0.75);
      }
      if (arch === 'palm') blend([190, 40, 50], m * 0.5);
    }
    if (look.arch === 'macaw' && look.c.j && look.c.z === '#fbd01c') // 히아신스·리어: 노란 턱살
      blend([250, 208, 40], ss(0.17, 0.12, Math.abs(hy + 0.42 + (hz - 0.7) * 0.6)) * ss(0.42, 0.52, hz) * ss(0.3, 0.42, ax));
    // 눈테
    const zr = c.z[0] > 225 && c.z[1] > 200 ? 0.24 : 0.21;
    if (!(c.a && (arch === 'macaw' || arch === 'grey') && !flags.noface)) blend(c.z, ss(zr, zr - 0.05, ed) * 0.95);
  };
  return { zone, detail, c };
}

function canvasTex(cv, srgb) {
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function bodyMaterial(look, B, W, H) {
  const { zone, detail } = painter(look, B);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const bv = document.createElement('canvas'); bv.width = W; bv.height = H;
  const g = cv.getContext('2d'), bg = bv.getContext('2d');
  const img = g.createImageData(W, H), bump = bg.createImageData(W, H);
  // 머리 쪽으로 갈수록 깃털이 잘아진다
  const sz = (s) => lerp(0.085, 0.036, ss(1.35, 1.95, s));
  const steps = 400, qOf = new Float32Array(steps + 1);
  for (let i = 1; i <= steps; i++) qOf[i] = qOf[i - 1] + (B.sTop / steps) / sz((i / steps) * B.sTop);
  const sOf = (q) => { let i = 0; while (i < steps && qOf[i] < q) i++; return (i / steps) * B.sTop; };
  const rows = Math.ceil(qOf[steps]) + 3, rowS = [], rowN = [];
  for (let r = 0; r < rows; r++) { rowS[r] = Math.min(sOf(r - 0.1), B.sTop - 0.01); rowN[r] = Math.max(5, Math.round((2 * Math.PI * B.radius(rowS[r])) / (sz(rowS[r]) * 1.15))); }
  const cache = new Map(), cell = {}, px = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    const s = (1 - (y + 0.5) / H) * B.sTop, fi = (s / B.sTop) * steps, i0 = Math.floor(fi);
    const q = lerp(qOf[i0], qOf[Math.min(steps, i0 + 1)], fi - i0);
    for (let x = 0; x < W; x++) {
      const a = ((x + 0.5) / W - 0.5) * 2 * Math.PI;
      featherCell(q, a, (r) => rowN[Math.min(rows - 1, r)], cell);
      const key = cell.row * 1000 + cell.col;
      let col = cache.get(key);
      if (!col) { col = [...zone(rowS[Math.min(rows - 1, cell.row)], cell.a)]; cache.set(key, col); }
      px[0] = col[0]; px[1] = col[1]; px[2] = col[2];
      detail(s, a, cell, px);
      const o = (y * W + x) * 4;
      img.data[o] = px[0]; img.data[o + 1] = px[1]; img.data[o + 2] = px[2]; img.data[o + 3] = 255;
      const h = 255 * clamp(1 - cell.edge * 0.75) * ss(0, 0.07, cell.edge);
      bump.data[o] = bump.data[o + 1] = bump.data[o + 2] = h; bump.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0); bg.putImageData(bump, 0, 0);
  return new THREE.MeshStandardMaterial({ map: canvasTex(cv, true), bumpMap: canvasTex(bv), bumpScale: 0.45, roughness: 0.82, envMapIntensity: 0.5 });
}

function gridGeometry(nu, nv, fn) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ── 접은 날개 ────────────────────────────────────────────────
function wingTexture(look, W, H) {
  const c = {}; for (const k in look.c) if (look.c[k]) c[k] = rgb(look.c[k]);
  const { flags, arch } = look;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const bv = document.createElement('canvas'); bv.width = W; bv.height = H;
  const g = cv.getContext('2d'), bg = bv.getContext('2d');
  const img = g.createImageData(W, H), bump = bg.createImageData(W, H);
  const cell = {}, tail = [0, 0, 0];
  const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const q = (x + 0.5) / W, p = (y + 0.5) / H; // p: 0 어깨 -> 1 날개끝, q: 0 등쪽 -> 1 배쪽
    let col, h, k = 1;
    const cov = 0.5 + 0.07 * Math.sin(q * Math.PI) - q * 0.08;
    const wob = Math.sqrt(Math.max(0, 1 - Math.pow(((q * 9) % 1) * 2 - 1, 2))) * 0.045;
    if (p < cov + wob) {
      // 덮깃: 어깨 쪽은 잘고 아래로 갈수록 길다
      const r = Math.pow(p / 0.6, 0.72) * 11;
      featherCell(40 - r, (q - 0.5) * 2 * Math.PI, (row) => Math.round(lerp(9, 19, clamp((row - 29) / 11))), cell);
      const cp = Math.pow((40 - cell.row + 0.4) / 11, 1 / 0.72) * 0.6, cq = cell.a / (2 * Math.PI) + 0.5;
      const sh = arch === 'cockatiel' ? ss(0.62, 0.7, cq) : ss(0.2, 0.13, cp - (cq - 0.55) * 0.18) * ss(0.35, 0.55, cq);
      col = mixc(c.w, c.s, sh);
      if (arch === 'macaw' && look.c.b === '#d8202b' && cp > 0.3) col = look.c.w === '#fbd01c' ? mixc(c.w, [60, 150, 70], ss(0.4, 0.46, cp)) : c.w;
      else if (arch === 'macaw' && cp < 0.26 && look.c.b === '#d8202b') col = c.b;
      k = 1 + (hash(cell.row, cell.col) - 0.5) * 0.14 - ss(0.3, 1.1, cell.edge) * 0.16;
      const L = lum(col);
      const edge = ss(0.2, 0.03, cell.edge);
      if (flags.bar && arch === 'budgie') { if (!flags.nobar) col = mixc(col, [38, 36, 40], ss(0.2, 0.36, cell.edge) * ss(0.98, 0.8, Math.abs(cell.fx))); }
      else if (flags.bar) col = mixc(col, hash(cell.row * 3 + Math.floor(cell.edge * 5), cell.col * 7 + Math.floor(cell.fx * 3)) > 0.5 ? [46, 42, 26] : [190, 186, 92], 0.42);
      else if (flags.backscale) col = mixc(col, [26, 26, 30], ss(0.18, 0.34, cell.edge) * ss(0.75, 0.55, cq) * ss(1, 0.8, Math.abs(cell.fx)));
      else if (flags.scal || arch === 'grey') col = mixc(col, L > 0.72 ? [170, 166, 160] : arch === 'grey' ? [176, 180, 184] : [30, 34, 36], edge * 0.4);
      else if (flags.scalyellow) col = mixc(col, [238, 214, 70], edge * 0.6);
      else col = mixc(col, [255, 255, 255], edge * 0.1);
      h = clamp(1 - cell.edge * 0.75) * ss(0, 0.07, cell.edge);
    } else {
      // 날개깃: 끝을 향해 길게 뻗은 깃
      const n = 8, fan = q * n + (p - 0.5) * 1.1 * (0.5 - q), i = Math.floor(fan), fx = (fan - i) * 2 - 1;
      const prim = ss(0.36, 0.5, (i + 0.5) / n + (p - 0.55) * 0.7);
      col = mixc(c.w, c.p, prim);
      if (flags.bar && arch === 'budgie' && !flags.nobar) col = mixc(mixc(c.w, c.b, 0.25), [40, 38, 42], ss(0.92, 0.72, Math.abs(fx)) * 0.92);
      const L = lum(col);
      k = 1 - 0.2 * ss(0.4, 1, fx) + 0.07 * ss(-0.4, -0.9, fx) + (hash(i, 3) - 0.5) * 0.08 + Math.sin(p * 330 + fx * 9) * 0.012;
      k -= ss(0.09, 0.03, Math.abs(fx - 0.05)) * (L < 0.2 ? -0.25 : 0.12);
      k -= ss(0.05, 0, p - cov - wob) * 0.3;
      if (fx < -0.86) col = mixc(col, [255, 255, 255], 0.16);
      h = 0.5 - fx * 0.4;
    }
    const o = (y * W + x) * 4;
    for (let i = 0; i < 3; i++) img.data[o + i] = clamp(col[i] * k, 0, 255);
    img.data[o + 3] = 255;
    bump.data[o] = bump.data[o + 1] = bump.data[o + 2] = clamp(h) * 255; bump.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); bg.putImageData(bump, 0, 0);
  return new THREE.MeshStandardMaterial({ map: canvasTex(cv, true), bumpMap: canvasTex(bv), bumpScale: 1.4, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.5 });
}

function wingGeometry(B, form, side) {
  const long = form.tail > 0.8 ? 0.36 : 0.24;
  const sA = 1.5, sB = -long;
  const e0 = B.frame(0), e1 = B.frame(0.2);
  const dy = (e0.y - e1.y) / 0.2, dz = (e0.z - e1.z) / 0.2;
  const surf = (s, a, off) => {
    if (s >= 0.12) return B.point(s, a, off);
    const fr = B.frame(0.12), d = 0.12 - s, r = lerp(B.radius(0.12), 0.06, clamp(d / 0.6)) + off;
    const c = Math.cos(a) * r;
    return [Math.sin(a) * r, fr.y + dy * d * 0.85 + fr.ny * c, fr.z + dz * d * 1.05 + fr.nz * c];
  };
  const g = gridGeometry(22, 40, (q, v) => {
    const p = 1 - v;
    const w = Math.pow(Math.sin(Math.PI * Math.pow(clamp(p * 0.985 + 0.015), 0.5)), 0.62);
    const mid = lerp(0.6, 0.84, ss(0, 0.85, p)) * Math.PI, half = 0.265 * Math.PI * w * lerp(1.06, 0.95, p);
    const a = mid + (0.5 - q) * 2 * half;
    const rim = Math.pow(Math.sin(Math.PI * clamp(q, 0.0, 1)), 0.45);
    const off = lerp(-0.03, 0.05 + 0.03 * Math.sin(Math.PI * p), Math.min(rim, ss(0, 0.07, p))) + (1 - q) * 0.012;
    const s = lerp(sA - 0.1 * (1 - q) * 0 - 0.16 * Math.pow(Math.abs(q - 0.55) * 2, 2) * (1 - p), sB, p);
    const P = surf(s, Math.min(a, Math.PI * 0.995), off);
    return [P[0] * side, P[1], P[2]];
  });
  return g;
}

// ── 깃 한 장(꼬리·볏) ────────────────────────────────────────
function blade({ len, w, bend = 0, cup = 0.25, base, tip, tipAt = 0.75, shape = 'round', edgeCol, edgeAmt = 0 }) {
  const nu = 6, nv = 16;
  const g = gridGeometry(nu, nv, (u, v) => {
    const x = u * 2 - 1;
    let prof = Math.pow(v, 0.35) * 0.9;
    if (shape === 'point') prof = Math.pow(clamp(v * 5), 0.5) * (1 - 0.35 * v) * Math.sqrt(clamp((1 - v) * 3.2));
    else if (shape === 'racquet') prof = v < 0.8 ? 0.12 : 0.95 * Math.sin(Math.PI * clamp((v - 0.78) / 0.22));
    else if (shape === 'wisp') prof = Math.pow(clamp(v * 6), 0.5) * (1 - 0.72 * v) * Math.sqrt(clamp((1 - v) * 10));
    else prof = Math.pow(clamp(v * 4), 0.5) * lerp(0.75, 1, v) * Math.sqrt(clamp((1 - v) * 7));
    const ang = bend * v, y = bend ? (Math.sin(ang) / bend) * len : v * len, z = bend ? ((1 - Math.cos(ang)) / bend) * len : 0;
    return [x * prof * w, y, z - cup * w * (x * x) * prof];
  });
  const A = rgb(base), T = rgb(tip ?? base), E = edgeCol ? rgb(edgeCol) : null, col = [];
  const c3 = new THREE.Color();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = j / nv, x = Math.abs((i / nu) * 2 - 1), m = ss(tipAt - 0.12, tipAt + 0.12, v);
    const p = A.map((a, k) => { let r = a + (T[k] - a) * m; if (E) r += (E[k] - r) * edgeAmt * ss(0.5, 0.9, x); return (r * (1 - 0.12 * (1 - x) * (x < 0.2 ? 1 : 0)) * (i < nu / 2 ? 0.95 : 1.02)) / 255; });
    c3.setRGB(clamp(p[0]), clamp(p[1]), clamp(p[2]), THREE.SRGBColorSpace);
    col.push(c3.r, c3.g, c3.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function loft(path, seg = 20, rings = 22, flatBottom = 0) {
  const f = spline(path);
  return gridGeometry(seg, rings, (u, v) => {
    const [y, z, w, h] = f(v), [y2, z2] = f(Math.min(1, v + 0.01)), [y1, z1] = f(Math.max(0, v - 0.01));
    const ty = y2 - y1, tz = z2 - z1, l = Math.hypot(ty, tz) || 1, a = -u * Math.PI * 2;
    let c = Math.cos(a); if (c < 0) c *= 1 - flatBottom;
    return [Math.sin(a) * Math.max(0, w), y + (tz / l) * c * h, z - (ty / l) * c * h];
  });
}

// ── 앵무새 한 마리 ───────────────────────────────────────────
export function buildParrot(look, quality = 1) {
  const { form, c, arch, flags } = look;
  const B = makeBody(form), R = B.R;
  const root = new THREE.Group(), pose = new THREE.Group();
  root.add(pose);
  const std = (color, rough = 0.5, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const vcol = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.5 });

  // 뼈대: 몸 + 머리
  const neck = new THREE.Vector3(0, 1.58, 0.12);
  const bBody = new THREE.Bone(), bHead = new THREE.Bone();
  bHead.position.copy(neck); bBody.add(bHead); pose.add(bBody);

  const nv = 84, nu = 56;
  const geo = gridGeometry(nu, nv, (u, v) => B.point(Math.min(v * B.sTop, B.sTop - 1e-4), (u - 0.5) * 2 * Math.PI));
  // 등 쪽 이음새의 법선을 맞춘다
  const N = geo.attributes.normal;
  for (let j = 0; j <= nv; j++) {
    const a = j * (nu + 1), b = a + nu, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1;
    N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l);
  }
  const si = [], sw = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const w = ss(1.42, 1.86, (j / nv) * B.sTop); si.push(0, 1, 0, 0); sw.push(1 - w, w, 0, 0); }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const T = quality > 0.7 ? 1024 : 768;
  const body = new THREE.SkinnedMesh(geo, bodyMaterial(look, B, T, T));
  body.frustumCulled = false;
  pose.add(body); pose.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton([bBody, bHead]));

  // 머리 부속의 원점은 머리 중심, 단위는 머리 반지름
  const head = new THREE.Group();
  head.position.set(0, B.head.y - neck.y, B.head.z - neck.z); head.scale.setScalar(R);
  bHead.add(head);

  // 부리
  const k = form.bk, billCol = c.q, light = lum(rgb(billCol)) > 0.35;
  const billMat = new THREE.MeshPhysicalMaterial({ color: billCol, roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  const long = flags.longbill ? 1.25 : 1;
  const upper = loft([
    [0, 0.06, 0.8, 0.33 * k, 0.3 * k], [0.25, 0.05, 0.86 + 0.24 * k, 0.29 * k, 0.27 * k], [0.52, -0.11 * k, 0.86 + 0.46 * k, 0.21 * k, 0.22 * k],
    [0.78, -0.38 * k * long, 0.86 + 0.52 * k, 0.125 * k, 0.14 * k], [1, -0.68 * k * long, 0.86 + 0.4 * k, 0.014, 0.014]], 24, 24, 0.12);
  head.add(new THREE.Mesh(upper, billMat));
  const jaw = new THREE.Group(); jaw.position.set(0, -0.2 * k, 0.74); head.add(jaw);
  const lowerMat = arch === 'macaw' && light ? std('#26242a', 0.4) : billMat;
  jaw.add(new THREE.Mesh(loft([[0, -0.08 * k, 0, 0.25 * k, 0.15 * k], [0.45, -0.13 * k, 0.2 * k, 0.21 * k, 0.13 * k], [0.8, -0.13 * k, 0.36 * k, 0.13 * k, 0.09 * k], [1, -0.09 * k, 0.43 * k, 0.03, 0.02]], 20, 14), lowerMat));
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.2 * k, 16, 12), std('#5b2326', 0.6)); mouth.scale.set(0.95, 0.5, 1.15); mouth.position.set(0, -0.2 * k, 0.86); head.add(mouth);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.11 * k, 14, 10), std(arch === 'cockatoo' || arch === 'macaw' ? '#3a3236' : '#d58b86', 0.45)); tongue.scale.set(0.8, 0.5, 1.6); tongue.position.set(0, 0.01, 0.2 * k); jaw.add(tongue);
  // 납막과 콧구멍
  const cereCol = arch === 'budgie' ? (flags.nobar ? '#e6a5b4' : '#4a6fd0') : light ? new THREE.Color(billCol).lerp(new THREE.Color('#e9ddd0'), 0.45) : '#4a4a50';
  const cere = new THREE.Mesh(new THREE.SphereGeometry(0.22 * k, 20, 14), std(cereCol, 0.6)); cere.scale.set(1.15, 0.55, 0.62); cere.position.set(0, 0.05 + 0.24 * k, 0.83 + 0.07 * k); cere.rotation.x = 0.5; head.add(cere);
  for (const s of [-1, 1]) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 8, 8), std('#1d1a1c', 0.9)); n.position.set(s * 0.12 * k, 0.05 + 0.31 * k, 0.86 + 0.17 * k); head.add(n); }

  // 눈
  const lids = [], er = 0.145 * (look.scale < 0.85 ? 1.14 : look.scale > 1.2 ? 0.86 : 1);
  const irisCol = new THREE.Color(c.i), rim = std(new THREE.Color(c.z).multiplyScalar(0.8), 0.7), lidMat = std(new THREE.Color(c.z).lerp(new THREE.Color(c.h), 0.4), 0.8);
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    const d = new THREE.Vector3(EYE.x * s, EYE.y, EYE.z);
    e.position.copy(d).multiplyScalar(0.925); e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(er, 24, 18), new THREE.MeshPhysicalMaterial({ color: irisCol, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }));
    const pr = er * (lum(rgb(c.i)) > 0.5 ? 0.62 : 0.78);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(pr, 20, 16), new THREE.MeshPhysicalMaterial({ color: '#060608', roughness: 0.05, clearcoat: 1 }));
    pupil.scale.z = 0.45; pupil.position.z = er - pr * 0.36;
    const glint = new THREE.Mesh(new THREE.SphereGeometry(er * 0.17, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' })); glint.position.set(-er * 0.28 * s * 0 + er * 0.25, er * 0.36, er * 0.95);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(er * 0.98, er * 0.16, 10, 30), rim); ring.position.z = er * 0.3;
    const lid = new THREE.Mesh(new THREE.SphereGeometry(er * 1.13, 20, 14), lidMat); lid.visible = false; lids.push(lid);
    e.add(ball, pupil, glint, ring, lid); head.add(e);
  }

  // 볏
  const crest = new THREE.Group(); const crestBlades = [];
  const addCrest = (geoB, x, y, z, rest, up, yaw = 0, roll = 0) => {
    const m = new THREE.Mesh(geoB, vcol), g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.order = 'YZX'; g.rotation.y = yaw; g.rotation.z = roll; g.add(m); m.rotation.x = rest;
    crest.add(g); crestBlades.push({ m, rest, up });
  };
  const ct = form.crest;
  if (ct === 'fan' || ct === 'low' || ct === 'palm') {
    const n = ct === 'palm' ? 16 : ct === 'fan' ? 13 : 8, len = { fan: 0.95, low: 0.42, palm: 1.65 }[ct];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), x = (i % 3 - 1) * 0.15;
      const L = len * (0.6 + 0.4 * Math.sin(Math.PI * (0.25 + t * 0.6)));
      addCrest(blade({ len: L, w: ct === 'palm' ? 0.075 : 0.15, bend: ct === 'palm' ? 0.75 : flags.salmon || c.y === '#f7f5ef' ? 0.5 : -0.75, base: arch === 'cockatoo' && c.y !== c.c ? c.y : c.c, tip: c.y, tipAt: 0.4, shape: ct === 'palm' ? 'wisp' : 'round' }),
        x, 0.96 - t * t * 0.28 - Math.abs(x) * 0.12, 0.34 - t * 0.85, -0.72 - t * 0.6, -0.05 - t * 0.7, 0, -x * 0.9);
    }
  } else if (ct === 'wisp') {
    for (let i = 0; i < 9; i++) { const t = i / 8, x = (i % 3 - 1) * 0.09;
      addCrest(blade({ len: 0.72 + 0.5 * Math.sin(Math.PI * (0.15 + 0.7 * t)), w: 0.075, bend: -0.7, base: c.c, tip: c.y, shape: 'wisp' }), x, 0.92 - t * 0.02, 0.36 - t * 0.42, -0.75 - t * 0.3, -0.1 - t * 0.35, 0, -x * 1.2); }
  } else if (ct === 'curl') {
    for (let i = 0; i < 14; i++) { const t = i / 13, x = (hash(i, 1) - 0.5) * 0.4;
      addCrest(blade({ len: 0.62, w: 0.06, bend: 1.7, base: c.c, tip: c.y, shape: 'wisp' }), x, 0.93 - t * 0.15, 0.25 - t * 0.55, -0.7 - t * 0.3, -0.35 - t * 0.3, (hash(i, 2) - 0.5) * 1.6, -x); }
  } else if (ct === 'horn') {
    for (const s of flags.scal ? [0] : [-1, 1]) addCrest(blade({ len: 0.85, w: 0.045, bend: -0.5, base: '#1d1c22', tip: '#d8202b', tipAt: 0.7, shape: 'wisp' }), s * 0.07, 0.96, 0.15, -1.0, -0.5, 0, -s * 0.12);
  } else if (ct === 'ruff') {
    for (let i = 0; i < 34; i++) { const t = (i % 17) / 16, a = lerp(-1.15, 1.15, t), lay = i > 16 ? 1 : 0;
      addCrest(blade({ len: 0.62 - lay * 0.14, w: 0.13, bend: -0.2, base: '#8e1f2c', tip: '#3f86d0', tipAt: 0.82, shape: 'round' }), Math.sin(a) * 0.75, 0.25 + Math.cos(a) * 0.45 - lay * 0.03, -0.55 + lay * 0.09, -2.55, -1.25, 0, -a * 0.95); }
  }
  head.add(crest);

  // 날개
  const wmat = wingTexture(look, T / 2, T);
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group(); const P = new THREE.Vector3(s * 0.42 * form.fat, 1.38, 0.0);
    const m = new THREE.Mesh(wingGeometry(B, form, s), wmat);
    pivot.position.copy(P); m.position.copy(P).negate(); pivot.add(m); pose.add(pivot);
    return pivot;
  });

  // 꼬리
  const tail = new THREE.Group(); tail.position.set(0, 0.3, -0.5);
  const tl = form.tail * 1.55 + 0.42, n = 10, dir = Math.atan2(-0.66, -0.72);
  tail.rotation.x = -(Math.PI / 2 - dir) - 0; // 깃의 +Y 축을 꼬리 방향으로
  tail.rotation.x = Math.PI + 0.72 - (form.tail > 1 ? 0.2 : 0);
  const tip = look.c.x;
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, r = Math.floor(i / 2); // 0 = 가운데
    let L = tl, shape = 'round', fan = 0.055;
    if (form.ts === 'point') { L = tl * [1, 0.8, 0.62, 0.48, 0.36][r]; shape = 'point'; fan = 0.03; }
    else if (form.ts === 'round') { L = tl * [1, 0.97, 0.9, 0.8, 0.68][r]; fan = 0.04; }
    else L = tl * [1, 1, 0.99, 0.97, 0.94][r], fan = 0.032;
    let g = blade({ len: L, w: form.tw * 0.92, bend: 0.12, cup: 0.12, base: r === 0 ? c.d : c.d, tip: r === 0 && form.ts === 'point' ? c.d : tip, tipAt: arch === 'eclectus' ? 0.85 : 0.6, shape, edgeCol: c.x, edgeAmt: 0.35 });
    if (arch === 'blackcockatoo' && r > 0) g = blade({ len: L, w: form.tw * 0.92, bend: 0.12, cup: 0.12, base: '#1d1c22', tip: c.x, tipAt: 0.45, shape });
    const m = new THREE.Mesh(g, vcol);
    m.position.set(s * (0.03 + r * form.tw * 0.24), 0, r * 0.014 + (s > 0 ? 0.004 : 0)); m.rotation.z = -s * (0.02 + r * fan);
    tail.add(m);
  }
  if (form.ts === 'racquet') for (const s of [-1, 1]) {
    const m = new THREE.Mesh(blade({ len: 1.75, w: 0.13, bend: 0.1, cup: 0.05, base: '#2c3440', tip: '#26407c', shape: 'racquet' }), vcol);
    m.position.set(s * 0.05, 0, -0.012); m.rotation.z = -s * 0.07; tail.add(m);
  }
  pose.add(tail);

  // 다리와 발가락(앞 둘, 뒤 둘)으로 가지를 움켜쥔다
  const legMat = std(c.g, 0.8), clawMat = std('#2d2a2a', 0.45), PR = 0.13;
  const thighMat = std(new THREE.Color(c.e).lerp(new THREE.Color(c.v), 0.3), 0.9);
  const feet = new THREE.Group(); root.add(feet);
  for (const s of [-1, 1]) {
    const x = s * 0.23 * form.fat;
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), thighMat); thigh.scale.set(0.72, 1.5, 0.8); thigh.position.set(x * 0.95, 0.4, -0.13); thigh.rotation.x = -0.25; pose.add(thigh);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.26, 12), legMat); leg.position.set(x, 0.13, -0.02); leg.rotation.x = -0.28; feet.add(leg);
    [[-0.055, 1, 1], [0.075, 1, 0.88], [-0.05, -1, 0.72], [0.06, -1, 0.9]].forEach(([dx, d, l]) => {
      const pts = [];
      for (let i = 0; i <= 8; i++) { const a = (i / 8) * 1.75 * l, rr = PR + 0.034 + (i % 2 ? 0.006 : 0); pts.push(new THREE.Vector3(x + dx * (0.35 + 0.85 * (i / 8)) * 1.4, -PR + Math.cos(a) * rr, d * Math.sin(a) * rr)); }
      const curve = new THREE.CatmullRomCurve3(pts);
      feet.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.037, 8), legMat));
      const end = pts[8], tan = curve.getTangent(1), claw = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 8), clawMat);
      claw.position.copy(end).addScaledVector(tan, 0.045); claw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan); feet.add(claw);
    });
  }

  root.scale.setScalar(look.scale);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // ── 움직임 ────────────────────────────────────────────────
  const st = { yaw: 0, pitch: 0, roll: 0, ty: 0, tp: 0, tr: 0, next: 0, blink: 1 + Math.random() * 3, mouth: 0, crest: 0, flap: 0, hop: 0, seed: Math.random() * 10 };
  const api = {
    root, look, height: 2.45 + (ct === 'palm' ? 0.4 : ct === 'fan' || ct === 'wisp' ? 0.2 : 0), tailLen: tl,
    talk: 0, listening: false, excited: 0,
    flutter() { st.flap = 1; st.hop = 1; api.excited = 1; },
    update(dt, t) {
      st.next -= dt;
      if (st.next <= 0) {
        st.next = api.listening ? 0.7 + Math.random() * 1.2 : 1.2 + Math.random() * 3.2;
        st.ty = api.listening ? (Math.random() - 0.5) * 0.3 : (Math.random() - 0.5) * 1.5;
        st.tp = (Math.random() - 0.5) * 0.25; st.tr = api.listening ? (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.2) : (Math.random() - 0.5) * 0.22;
      }
      if (api.talk > 0.05) { st.ty *= 0.9; st.tr *= 0.9; }
      const e = 1 - Math.exp(-dt * 11);
      st.yaw += (st.ty - st.yaw) * e; st.pitch += (st.tp - st.pitch) * e; st.roll += (st.tr - st.roll) * e;
      st.mouth += (api.talk - st.mouth) * (1 - Math.exp(-dt * 38));
      api.excited = Math.max(0, api.excited - dt * 0.5);
      const wantCrest = clamp(api.excited + api.talk * 1.2 + (api.listening ? 0.55 : 0) + (ct === 'wisp' ? 0.45 : 0));
      st.crest += (wantCrest - st.crest) * (1 - Math.exp(-dt * 7));
      const br = Math.sin(t * 2.1 + st.seed);
      bHead.rotation.set(st.pitch - st.mouth * 0.16 + br * 0.012, st.yaw, st.roll, 'YXZ');
      jaw.rotation.x = st.mouth * 0.62; 
      for (const b of crestBlades) b.m.rotation.x = lerp(b.rest, b.up, st.crest);
      st.flap = Math.max(0, st.flap - dt * 0.9); st.hop = Math.max(0, st.hop - dt * 2.2);
      const fl = st.flap > 0 ? st.flap * (0.22 + 0.2 * Math.sin(t * 34)) : 0;
      wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.z = s * (fl + st.mouth * 0.05); w.rotation.y = -s * fl * 0.4; });
      pose.rotation.x = st.mouth * 0.05 + br * 0.006; pose.rotation.z = Math.sin(t * 0.7 + st.seed) * 0.012;
      pose.scale.set(1 + br * 0.006, 1, 1 + br * 0.008);
      pose.position.y = Math.sin(Math.min(1, st.hop) * Math.PI) * 0.0 + st.mouth * 0.015;
      tail.rotation.z = Math.sin(t * 1.3 + st.seed) * 0.02 + fl * 0.1 * Math.sin(t * 30);
      st.blink -= dt; const shut = st.blink < 0.11; if (st.blink < 0) st.blink = 1.5 + Math.random() * 4;
      for (const l of lids) l.visible = shut;
    },
    dispose() {
      root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const m = o.material; m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); } });
      body.skeleton.dispose();
    },
  };
  return api;
}
