import * as THREE from 'three';
import { COL } from '../data/parse.js';
import { CONTOUR, VANE, Cards, featherMaterial } from './feathers.js';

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
const HEAD = { y: 1.72, z: 0.16 };
function makeBody(form) {
  const R = 0.385 * form.hs, f = form.fat;
  // 등에서 꼬리까지 한 줄로 흐르도록 몸을 뒤로 눕힌다
  const centre = spline([[0, -0.04, -0.98], [0.25, 0.11, -0.79], [0.5, 0.28, -0.6], [0.9, 0.59, -0.34], [1.35, 0.99, -0.09], [1.75, 1.37, 0.07], [2.1, HEAD.y, HEAD.z], [2.7, 2.31, 0.2]]);
  const prof = spline([[0, 0.07], [0.2, 0.165], [0.5, 0.32 * f], [0.9, 0.455 * f], [1.25, 0.49 * f], [1.6, 0.445 * f], [1.88, 0.385 * f * form.hs], [2.1, 0.2], [2.7, 0]]);
  const sH = 2.1, sTop = sH + R;
  const memo = (fn) => { let k = NaN, v; return (s) => { if (s !== k) { v = fn(s); k = s; } return v; }; };
  const radius = memo((s) => {
    const d = s - sH, hd = Math.sqrt(Math.max(0, R * R - d * d)), bd = s < sH ? prof(s)[0] : 0, k = 5;
    return Math.pow(Math.pow(Math.max(bd, 1e-4), k) + Math.pow(Math.max(hd, 1e-4), k), 1 / k);
  });
  const frame = memo((s) => {
    const [y, z] = centre(s), [y2, z2] = centre(s + 0.02), [y1, z1] = centre(Math.max(0, s - 0.02));
    const ty = y2 - y1, tz = z2 - z1, l = Math.hypot(ty, tz) || 1;
    return { y, z, ny: -tz / l, nz: ty / l };
  });
  // s: 등줄기를 따라간 위치, a: 둘레 각도(0 = 앞, ±PI = 등)
  const point = (s, a, off = 0) => {
    const fr = frame(s), r = radius(s) + off, ca = Math.cos(a), c = ca * r;
    let x = Math.sin(a) * r, y = fr.y + fr.ny * c, z = fr.z + fr.nz * c;
    const w = ss(1.7, 2.0, s);
    if (w > 0) {
      // 공 모양 머리를 새 머리로: 이마는 부리로 비스듬히 흐르고, 정수리는 낮고, 뺨은 도톰하게
      const hx = x / R, hy = (y - HEAD.y) / R, hz = (z - HEAD.z) / R;
      const ny = hy * (hy > 0 ? 0.93 : 1) - 0.13 * ss(0.25, 1, hz) * ss(-0.1, 0.6, hy), nz = hz * (hz > 0 ? 1.1 : 1.05) + 0.05 * ss(0.4, 1, hz);
      const nx = hx * (0.95 + 0.06 * ss(0.1, -0.4, hy) - 0.1 * ss(0.4, 1, hz));
      x += (nx * R - x) * w; y += (ny * R + HEAD.y - y) * w; z += (nz * R + HEAD.z - z) * w;
    } else if (s < 1.45) { // 가슴은 앞으로, 등은 납작하게
      const k = ss(1.45, 1.1, s); z += ca < 0 ? -fr.nz * c * 0.1 * k : fr.nz * c * 0.05 * k; y += ca < 0 ? -fr.ny * c * 0.1 * k : 0;
    }
    return [x, y, z];
  };
  // 표면의 위치·법선·접선
  const E = 0.012, at = (s, a) => {
    const p = point(s, a), sa = Math.min(s + E, sTop - 1e-3), sb = sa - 2 * E, P = point(sa, a), Q = point(sb, a), U = point(s, a + E), V = point(s, a - E);
    const Ts = P.map((v, i) => (v - Q[i]) / (2 * E)), Ta = U.map((v, i) => (v - V[i]) / (2 * E));
    let n = [Ta[1] * Ts[2] - Ta[2] * Ts[1], Ta[2] * Ts[0] - Ta[0] * Ts[2], Ta[0] * Ts[1] - Ta[1] * Ts[0]];
    const l = Math.hypot(...n) || 1, fr = frame(s), o = [p[0], p[1] - fr.y, p[2] - fr.z], sg = n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0 ? -1 : 1;
    return { p, n: n.map((v) => (v * sg) / l), Ts, Ta };
  };
  return { R, sH, sTop, radius, frame, point, at, head: HEAD };
}

const EYE = new THREE.Vector3(0.76, 0.2, 0.61).normalize();
const vnoise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };

// ── 부위별 색 ────────────────────────────────────────────────
function painter(look, B) {
  const c = {};
  for (const k in look.c) if (look.c[k]) c[k] = rgb(look.c[k]);
  const { flags, arch } = look, out = [0, 0, 0];
  const put = (col, m) => { if (!col || m <= 0) return; for (let i = 0; i < 3; i++) out[i] += (col[i] - out[i]) * m; };
  const local = (s, a) => { const p = B.point(s, a); return [p[0] / B.R, (p[1] - B.head.y) / B.R, (p[2] - B.head.z) / B.R]; };
  const hyacinth = arch === 'macaw' && look.c.a === look.c.b;

  // 맨살(깃털이 나지 않는 곳)의 정도
  const bare = (s, a, h = local(s, a)) => {
    if (!c.a || flags.noface || hyacinth || s < 1.7) return 0;
    const [hx, hy, hz] = h, ax = Math.abs(hx);
    if (arch === 'grey') return ss(0.4, 0.31, Math.hypot((hy - 0.13) * 1.2, (hz - 0.66) * 0.85)) * ss(0.3, 0.42, ax);
    if (arch === 'macaw') return flags.smallface
      ? ss(0.36, 0.28, Math.hypot((hy - 0.08) * 1.2, (hz - 0.7) * 0.8)) * ss(0.25, 0.4, ax)
      : ss(0.6, 0.53, Math.hypot((hy + 0.14) * 0.95, (hz - 0.62) * 0.95)) * ss(0.24, 0.36, ax);
    if (flags.bald) return ss(-0.35, -0.2, hz) * ss(1.72, 1.84, s) * 0.9;
    return ss(0.44, 0.35, Math.hypot(hy + 0.2, hz - 0.66)) * ss(0.35, 0.5, ax);
  };

  const zone = (s, a) => {
    const [hx, hy, hz] = local(s, a), front = Math.cos(a), ax = Math.abs(hx);
    out[0] = c.b[0]; out[1] = c.b[1]; out[2] = c.b[2];
    const under = ss(-0.12, 0.2, front);
    put(c.u, under);
    put(c.r, under * ss(1.0, 1.22, s));
    put(c.e, under * ss(0.98, 0.78, s) * ss(-0.05, 0.35, front));
    put(c.v, ss(0.5, 0.3, s) * ss(-0.35, 0.1, front));
    put(c.m, ss(0.75, 0.5, s) * ss(-0.1, -0.4, front));
    const lowHead = ss(1.6, 1.76, s + front * 0.06);
    put(c.h, lowHead);
    put(c.n, ss(1.48, 1.62, s) * ss(0.0, -0.3, hz) * ss(0.75, 0.45, hy));
    put(c.t, ss(1.54, 1.68, s) * ss(-0.2, -0.36, hy) * ss(0.05, 0.35, hz));
    put(c.c, ss(0.3, 0.44, hy) * ss(-0.75, -0.5, hz));
    if (arch !== 'cockatiel') put(c.k, ss(0.64, 0.5, Math.hypot((hy + 0.24) * 1.1, (hz - 0.2) * 0.95)) * ss(0.4, 0.55, ax));
    put(c.f, ss(0.42, 0.58, hz) * ss(0.1, 0.24, hy));
    put(c.l, ss(0.66, 0.78, hz) * ss(0.72, 0.6, ax) * ss(-0.3, -0.15, hy) * ss(0.45, 0.3, hy));
    if (c.o) put(c.o, arch === 'ring' ? ss(1.55, 1.59, s) * ss(1.69, 1.65, s) : ss(1.48, 1.57, s) * ss(1.78, 1.7, s));
    if (c.j && arch === 'ring') {
      put(c.j, ss(0.17, 0.1, Math.abs(hy + 0.52 + (hz - 0.5) * 0.35)) * ss(1.1, 0.9, hz) * ss(-0.35, -0.1, hz));
      put(c.j, ss(0.1, 0.05, Math.abs(hy - 0.1)) * ss(0.62, 0.72, hz) * ss(0.62, 0.55, ax) * 0.8);
    } else if (c.j && arch !== 'budgie' && !flags.scalbreast && !hyacinth) put(c.j, ss(-0.42, -0.52, hy) * ss(0.25, 0.45, hz) * ss(-0.95, -0.8, hy));
    return out;
  };

  const detail = (s, a, px) => {
    const h = local(s, a), [hx, hy, hz] = h, ax = Math.abs(hx), front = Math.cos(a), isHead = ss(1.6, 1.85, s);
    const blend = (col, m) => { if (m > 0) for (let i = 0; i < 3; i++) px[i] += (col[i] - px[i]) * Math.min(1, m); };
    // 실제 깃털처럼 색이 고르지 않게
    const n = vnoise(a * 4 + 40, s * 7) * 0.6 + vnoise(a * 13 + 90, s * 22) * 0.4;
    const g = lerp(0.9, 1.08, n); for (let i = 0; i < 3; i++) px[i] *= g;
    if (flags.redspots) blend([196, 34, 38], hash(Math.floor(a * 9), Math.floor(s * 26)) > 0.94 && s > 1.2 ? 0.85 : 0);
    if (flags.reddot) blend([200, 32, 40], ss(0.2, 0.12, Math.hypot(hz + 0.1, ax)) * (hy > 0 ? 1 : 0));
    if (flags.bar && arch === 'budgie' && !flags.nobar) {
      const m = Math.max(ss(1.45, 1.55, s) * ss(0.2, -0.02, hz) * ss(0.92, 0.74, hy), ss(1.5, 1.4, s) * ss(0.7, 0.85, s) * ss(-0.05, -0.25, front));
      const f = lerp(17, 25, ss(1.6, 2.1, s)), w = (s * f + Math.sin(a * 6) * 0.14 + vnoise(a * 9 + 30, s * 9) * 0.35) % 1;
      blend([44, 40, 42], m * ss(0.36, 0.5, w) * ss(1.0, 0.92, w) * 0.9);
    } else if (flags.bar && arch !== 'budgie') {
      const q = vnoise(a * 11 + 60, s * 34), r = vnoise(a * 17 + 20, s * 16);
      blend([54, 48, 28], ss(0.5, 0.68, q) * lerp(0.75, 0.4, isHead)); blend([190, 184, 92], ss(0.6, 0.75, r) * lerp(0.6, 0.3, isHead));
    }
    if (arch === 'budgie') {
      if (!flags.nobar) for (const sx of [0.17, 0.43, 0.68]) blend([24, 24, 30], ss(0.09, 0.055, Math.hypot(ax - sx, (hy + 0.86 - sx * sx * 0.45) * 0.85)) * ss(-0.1, 0.1, hz));
      blend(c.j, 0.95 * ss(0.19, 0.11, Math.hypot(hy + 0.55, (hz - 0.45) * 1.15)) * ss(0.5, 0.62, ax));
    }
    if (arch === 'cockatiel') blend(c.k, 0.95 * ss(0.31, 0.19, Math.hypot(hy + 0.22, hz - 0.16)) * (ax > 0.5 ? 1 : 0));
    const ed = Math.hypot(ax - EYE.x, hy - EYE.y, hz - EYE.z), m = bare(s, a, h);
    if (m) {
      blend(c.a, m); blend([214, 176, 160], m * 0.14 * vnoise(hz * 30 + 50, hy * 30 + 50));
      if (arch === 'macaw' && m > 0.4 && c.a[0] > 200) { // 뺨에 줄지어 난 잔깃
        const row = ((hy + hz * 0.3) * 9 + 100) % 1, dash = vnoise(hz * 16 + 70, Math.floor((hy + hz * 0.3) * 9 + 100) * 7);
        blend(look.c.b === COL.R || flags.facelines ? [160, 34, 42] : [52, 60, 58], ss(0.13, 0.05, Math.abs(row - 0.5)) * ss(0.24, 0.34, ed) * ss(0.25, 0.5, dash) * 0.85);
      }
    }
    if (hyacinth) { blend([238, 196, 40], ss(0.15, 0.1, Math.abs(hy + 0.46 + (hz - 0.8) * 0.5)) * ss(0.55, 0.68, hz) * ss(0.24, 0.36, ax)); }
    const zr = c.z[0] > 225 && c.z[1] > 200 ? 0.25 : 0.2;
    if (!m) blend(c.z, ss(zr, zr - 0.035, ed) * 0.95);
    blend([30, 24, 22], ss(0.175, 0.13, ed) * 0.55);
  };
  return { zone, detail, bare, local, c };
}

function bodyTexture(paint, B, W, H) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), img = g.createImageData(W, H), px = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    const s = (1 - (y + 0.5) / H) * B.sTop;
    for (let x = 0; x < W; x++) {
      const a = ((x + 0.5) / W - 0.5) * 2 * Math.PI;
      // 색 경계를 깃털 결대로 들쭉날쭉하게
      const j = (vnoise(a * 14 + 50, s * 9) - 0.5) * lerp(0.13, 0.05, ss(1.5, 1.8, s)) + (vnoise(a * 40 + 200, s * 14) - 0.5) * 0.04;
      const z = paint.zone(clamp(s + j, 0, B.sTop - 0.002), a + j * 0.35 * Math.sign(a) * Math.min(1, Math.abs(a) * 3) * Math.min(1, (Math.PI - Math.abs(a)) * 3));
      px[0] = z[0]; px[1] = z[1]; px[2] = z[2]; paint.detail(s, a, px);
      const o = (y * W + x) * 4; img.data[o] = px[0]; img.data[o + 1] = px[1]; img.data[o + 2] = px[2]; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping; return t;
}

const NO_EDGE = [0, 0, 0, 0];
const headWeight = (s) => ss(1.4, 1.86, s);

// 몸과 머리를 깃털로 덮는다. 깃은 부리에서 뒤로, 목에서 꼬리로 흐른다.
function coverBody(look, B, paint, q) {
  const cards = new Cards(3, 3), { flags, arch } = look, c = paint.c;
  const beak = [0, B.head.y - 0.1 * B.R, B.head.z + 1.1 * B.R], beakR = 0.3 * look.form.bk;
  const size = (s) => lerp(0.098, 0.05, ss(1.2, 1.95, s)) / q;
  const L = lum(c.u), dark = [28, 32, 34], edgeOf = (s, a) => {
    const f = Math.cos(a), hd = ss(1.6, 1.85, s); let m = 0, col = L < 0.2 ? [104, 102, 102] : L > 0.72 ? [168, 160, 152] : dark;
    if (flags.scal) m = 0.5;
    if (flags.scalbreast) { m = Math.max(m, 0.75 * ss(0.95, 1.15, s) * ss(1.95, 1.75, s) * ss(-0.5, 0, f)); if (look.c.k !== look.c.a && arch === 'smallconure') col = [226, 206, 160]; }
    if (flags.scalhead) m = Math.max(m, 0.6 * hd);
    if (arch === 'grey') { col = [222, 225, 228]; m = lerp(0.5, 0.75, hd); }
    if (arch === 'monk') { col = [238, 238, 234]; m = 0.55 * ss(1.0, 1.2, s) * ss(0, 0.3, f); }
    if (flags.backscale && f < -0.05 && s < 1.7 && s > 0.55) return [...c.w === c.b ? c.b : c.b, 2];
    if (flags.barback && f < 0.05 && s < 1.75) return [...dark, 1.0];
    if (flags.scalyellow && s > 0.5 && s < 1.9) return [232, 208, 74, 0.95];
    if (flags.salmon) { col = [246, 176, 158]; m = 0.3; }
    return m > 0.02 ? [...col, m] : NO_EDGE;
  };
  for (let s = 0.06, r = 0; s < B.sTop - 0.004; r++) {
    const sz = size(s), n = Math.max(4, Math.round((2 * Math.PI * B.radius(s)) / (sz * 0.62)));
    for (let i = 0; i < n; i++) {
      const s1 = clamp(s + (hash(r, i) - 0.5) * sz * 0.5, 0.04, B.sTop - 0.004), a = ((i + (r & 1) * 0.5 + (hash(i, r + 9) - 0.5) * 0.5) / n - 0.5) * 2 * Math.PI;
      const h = paint.local(s1, a);
      if (s1 > 1.65) {
        if (Math.hypot(Math.abs(h[0]) - EYE.x, h[1] - EYE.y, h[2] - EYE.z) < 0.235) continue;
        if (h[2] > 0.8 && Math.hypot(h[0], h[1] - 0.12 * look.form.bk) < beakR + 0.06) continue;
        if (paint.bare(s1, a, h) > 0.35) continue;
      }
      const t = B.at(s1, a), down = t.Ts.map((v) => -v);
      const away = [t.p[0] - beak[0], t.p[1] - beak[1], t.p[2] - beak[2]], w = ss(1.68, 1.98, s1), al = Math.hypot(...away) || 1, dl = Math.hypot(...down) || 1;
      let d = down.map((v, k) => (v / dl) * (1 - w) + (away[k] / al) * w); d[0] += (hash(i * 3, r) - 0.5) * 0.3; // 결을 살짝 흐트러뜨린다
      const dn = d[0] * t.n[0] + d[1] * t.n[1] + d[2] * t.n[2]; d = d.map((v, k) => v - dn * t.n[k]); const l = Math.hypot(...d) || 1; d = d.map((v) => v / l);
      const near = Math.min(1, 0.45 + al / B.R * 0.55), len = sz * (1.75 + hash(i, r * 5) * 0.6) * near, wd = sz * 0.62 * (0.85 + hash(i + 5, r) * 0.3) * near;
      const ta2 = t.Ta.reduce((x, v) => x + v * v, 0) || 1, ts2 = t.Ts.reduce((x, v) => x + v * v, 0) || 1;
      const tone = 0.94 + hash(i + 11, r + 3) * 0.12;
      cards.surface({ p: t.p, n: t.n, d, len, wd, lift: 0.006 + hash(i, r + 21) * 0.008, up: 0.13 + hash(i + 2, r) * 0.1, k: 1 / Math.max(0.12, B.radius(s1)), kd: lerp(0.35, 1 / B.R, w), color: [tone * 255, tone * 255, tone * 255], edge: edgeOf(s1, a),
        // 깃 하나의 색은 뿌리 쪽 색을 많이 따른다
        buv: (dx) => { const da = (dx[0] * t.Ta[0] + dx[1] * t.Ta[1] + dx[2] * t.Ta[2]) / ta2, ds = (dx[0] * t.Ts[0] + dx[1] * t.Ts[1] + dx[2] * t.Ts[2]) / ts2; return [(a + clamp(da, -0.5, 0.5) * 0.75) / (2 * Math.PI) + 0.5, clamp((s1 + ds * 0.65) / B.sTop, 0.002, 0.998)]; }, weight: headWeight(s1) });
    }
    s += sz * 0.52;
  }
  return cards.build();
}

// ── 접은 날개 ────────────────────────────────────────────────
function wingSurface(B, form, side) {
  const long = form.tail > 0.8 ? 0.42 : 0.26, sA = 1.52, sB = -long, F = B.frame(0.12), e0 = B.frame(0), e1 = B.frame(0.2), dy = (e0.y - e1.y) / 0.2, dz = (e0.z - e1.z) / 0.2;
  const surf = (s, a, off) => {
    if (s >= 0.12) return B.point(s, a, off);
    const d = 0.12 - s, r = lerp(B.radius(0.12), 0.05, clamp(d / 0.6)) + off, c = Math.cos(a) * r;
    return [Math.sin(a) * r, F.y + dy * d * 0.95 + F.ny * c, F.z + dz * d + F.nz * c];
  };
  return (p, q, lift = 0) => {
    const w = Math.pow(Math.sin(Math.PI * Math.pow(clamp(p * 0.975 + 0.02), 0.5)), 0.6), mid = lerp(0.585, 0.86, ss(0, 0.9, p)) * Math.PI, half = 0.26 * Math.PI * w;
    const a = Math.min(mid + (0.5 - q) * 2 * half, Math.PI * 0.99), rim = Math.pow(Math.max(0, Math.sin(Math.PI * clamp(q))), 0.5);
    const off = lerp(-0.025, 0.035 + 0.03 * Math.sin(Math.PI * p), Math.min(rim, ss(0, 0.1, p))) + (1 - q) * 0.008 + lift;
    const P = surf(lerp(sA - 0.62 * Math.pow(Math.abs(q - 0.5), 2) * (1 - p), sB, p), a, off);
    return [P[0] * side, P[1], P[2]];
  };
}
function wingColor(look) {
  const c = {}; for (const k in look.c) if (look.c[k]) c[k] = rgb(look.c[k]);
  const { flags, arch } = look, mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  return (p, q, kind, id) => {
    let col, edge = NO_EDGE;
    if (kind === 'covert') {
      const sh = arch === 'cockatiel' ? ss(0.58, 0.7, q) : ss(0.22, 0.12, p - (q - 0.55) * 0.18) * ss(0.35, 0.55, q);
      col = mixc(c.w, c.s, sh);
      if (arch === 'macaw' && look.c.b === COL.R) col = p < 0.24 ? c.b : look.c.w === COL.Y ? mixc(c.w, [60, 140, 66], ss(0.4, 0.47, p)) : c.w;
      const L = lum(col);
      if (flags.bar && arch === 'budgie') { if (!flags.nobar) { edge = [...mixc(c.w, [255, 255, 255], 0.1), 2]; col = [44, 41, 44]; } }
      else if (flags.bar) { edge = [184, 178, 88, 0.9]; col = mixc(col, [50, 46, 28], hash(id, 4) * 0.6); }
      else if (flags.backscale) { if (q < 0.72) { edge = [...col, 2]; col = [28, 28, 32]; } }
      else if (arch === 'grey') edge = [184, 188, 192, 0.6];
      else if (flags.scal) edge = [...(L > 0.72 ? [170, 164, 156] : [30, 34, 36]), 0.45];
      else if (flags.scalyellow) edge = [232, 208, 74, 0.8];
      else edge = [...mixc(col, L < 0.3 ? [255, 255, 255] : [20, 30, 20], 0.35), 0.4];
    } else {
      col = mixc(c.w, c.p, kind === 'primary' ? 1 : ss(0.35, 0.75, q));
      if (kind === 'primary') col = mixc(col, [30, 32, 38], 0.18);
      if (flags.bar && arch === 'budgie' && !flags.nobar) { edge = [...mixc(c.w, c.b, 0.25), 1]; col = [46, 43, 48]; }
      else edge = [...mixc(col, lum(col) < 0.75 ? [235, 235, 220] : [150, 146, 138], 0.4), 0.5];
    }
    const t = 0.93 + hash(id, 17) * 0.14;
    return { color: col.map((v) => v * t), edge };
  };
}
function coverWing(look, S, side) {
  const cov = new Cards(3, 4), fl = new Cards(3, 9), color = wingColor(look); let id = 0;
  const row = (p0, len, n, w, kind, lift, q0 = 0.03, q1 = 0.97, jit = 0.25) => {
    for (let i = 0; i < n; i++) {
      id++; const q = lerp(q0, q1, (i + 0.5 + (hash(id, 1) - 0.5) * jit) / n), l = len * (0.92 + hash(id, 2) * 0.16);
      (kind === 'covert' ? cov : fl).param(S, { p: p0 + (hash(id, 3) - 0.5) * 0.012, q, len: l, wq: w, lift: lift + hash(id, 5) * 0.003 + q * 0.006, up: kind === 'covert' ? 0.014 : 0.006, side, slant: (0.5 - q) * 0.12, ...color(p0 + l * 0.5, q, kind, id) });
    }
  };
  // 날개끝의 긴 깃부터 어깨의 잔깃까지, 지붕을 이듯 겹친다
  for (let i = 0; i < 8; i++) row(0.4 + i * 0.012, 0.6 - i * 0.045, 1, 0.12, 'primary', 0.002 + i * 0.0022, 0.42 + i * 0.062, 0.48 + i * 0.062, 0);
  row(0.46, 0.33, 10, 0.095, 'secondary', 0.019, 0.02, 0.8);
  row(0.36, 0.27, 11, 0.082, 'covert', 0.024); row(0.29, 0.2, 12, 0.074, 'covert', 0.028); row(0.24, 0.16, 13, 0.066, 'covert', 0.03);
  for (let i = 0, p = 0.2; p > 0.005; i++, p -= 0.023) row(p, 0.12 - i * 0.004, 14, 0.062, 'covert', 0.031);
  return [cov.build(), fl.build()];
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
  g.setAttribute('fuv', g.attributes.uv);
  g.setAttribute('edge', new THREE.Float32BufferAttribute(new Float32Array(col.length / 3 * 4), 4));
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

let scuteTex;
function scute() { // 발가락의 가로 비늘
  if (scuteTex) return scuteTex;
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 32; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 32);
  g.strokeStyle = '#333'; g.lineWidth = 2; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 8 + 1, 0); g.quadraticCurveTo(i * 8 + 5, 16, i * 8 + 1, 32); g.stroke(); }
  scuteTex = new THREE.CanvasTexture(cv); scuteTex.wrapS = scuteTex.wrapT = THREE.RepeatWrapping; scuteTex.userData = { shared: true }; return scuteTex;
}

// ── 앵무새 한 마리 ───────────────────────────────────────────
export function buildParrot(look, quality = 1) {
  const { form, c, arch, flags } = look;
  const B = makeBody(form), R = B.R;
  const root = new THREE.Group(), pose = new THREE.Group();
  root.add(pose);
  const std = (color, rough = 0.5, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const vcol = featherMaterial(VANE(), null, true), T = quality > 0.7 ? 1024 : 512;
  const paint = painter(look, B), map = bodyTexture(paint, B, T, T);

  // 뼈대: 몸 + 머리
  const neck = new THREE.Vector3(0, 1.3, 0.05);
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
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const w = headWeight((j / nv) * B.sTop); si.push(0, 1, 0, 0); sw.push(1 - w, w, 0, 0); }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const body = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.95, envMapIntensity: 0.4 }));
  const plumage = new THREE.SkinnedMesh(coverBody(look, B, paint, quality > 0.7 ? 1 : 0.8), featherMaterial(CONTOUR(), map));
  body.frustumCulled = plumage.frustumCulled = false;
  pose.add(body, plumage); pose.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([bBody, bHead]);
  body.bind(skeleton); plumage.bind(skeleton);

  // 머리 부속의 원점은 머리 중심, 단위는 머리 반지름
  const head = new THREE.Group();
  head.position.set(0, B.head.y - neck.y, B.head.z - neck.z); head.scale.setScalar(R);
  bHead.add(head);

  // 부리
  const k = form.bk, billCol = c.q, light = lum(rgb(billCol)) > 0.35;
  const billMat = new THREE.MeshPhysicalMaterial({ color: billCol, roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  const long = flags.longbill ? 1.25 : 1;
  const Z = 0.97; // 부리 뿌리는 얼굴 깃털 속에 묻힌다
  const upper = loft([
    [0, 0.05, Z - 0.12, 0.33 * k, 0.33 * k], [0.24, 0.06, Z + 0.17 * k, 0.31 * k, 0.31 * k], [0.5, -0.08 * k, Z + 0.4 * k, 0.225 * k, 0.24 * k],
    [0.77, -0.36 * k * long, Z + 0.47 * k, 0.13 * k, 0.15 * k], [1, -0.66 * k * long, Z + 0.33 * k, 0.012, 0.012]], 28, 30, 0.12);
  // 부리 끝은 짙고 뿌리는 옅게, 세로로 가는 결
  { const P = upper.attributes.uv, col = [], q = new THREE.Color(); for (let i = 0; i < P.count; i++) { const v = P.getY(i), f = lerp(1.05, light ? 0.72 : 0.8, ss(0.55, 1, v)) * (0.95 + 0.1 * vnoise(P.getX(i) * 26, v * 7)); q.set(billCol).multiplyScalar(f); col.push(q.r, q.g, q.b); } upper.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); }
  const upperMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, clearcoat: 0.12, clearcoatRoughness: 0.5 });
  head.add(new THREE.Mesh(upper, upperMat));
  const jaw = new THREE.Group(); jaw.position.set(0, -0.2 * k, Z - 0.16); head.add(jaw);
  const lowerMat = arch === 'macaw' && light ? std('#26242a', 0.4) : billMat;
  jaw.add(new THREE.Mesh(loft([[0, -0.08 * k, 0, 0.25 * k, 0.17 * k], [0.45, -0.14 * k, 0.17 * k, 0.21 * k, 0.15 * k], [0.8, -0.13 * k, 0.31 * k, 0.13 * k, 0.1 * k], [1, -0.08 * k, 0.37 * k, 0.03, 0.02]], 20, 14), lowerMat));
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.2 * k, 16, 12), std('#4c1f22', 0.7)); mouth.scale.set(0.9, 0.5, 1); mouth.position.set(0, -0.18 * k, Z); head.add(mouth);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.11 * k, 14, 10), std(arch === 'cockatoo' || arch === 'macaw' ? '#3a3236' : '#b9706c', 0.5)); tongue.scale.set(0.8, 0.5, 1.4); tongue.position.set(0, 0, 0.16 * k); jaw.add(tongue);
  // 납막과 콧구멍
  const cereCol = arch === 'budgie' ? (flags.nobar ? '#d9a0ab' : '#5673b8') : light ? new THREE.Color(billCol).lerp(new THREE.Color('#d8c8ba'), 0.5) : '#4a484c';
  const cs = arch === 'budgie' ? 1 : 0.8, cere = new THREE.Mesh(new THREE.SphereGeometry(0.2 * k * cs, 24, 16), std(cereCol, 0.75)); cere.scale.set(1.3, 0.62, 0.6); cere.position.set(0, 0.05 + 0.27 * k, Z + 0.14 * k); cere.rotation.x = 0.65; head.add(cere);
  for (const s of [-1, 1]) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.03 * k, 10, 8), std('#171416', 1)); n.position.set(s * 0.12 * k * cs, 0.05 + 0.32 * k, Z + 0.14 * k + 0.1 * k * cs); head.add(n); }

  // 눈
  const lids = [], er = 0.15 * (look.scale < 0.85 ? 1.12 : look.scale > 1.2 ? 0.84 : 0.98);
  const irisCol = new THREE.Color(c.i), pale = lum(rgb(c.i)) > 0.5, lidCol = new THREE.Color(c.a && c.a !== c.b ? c.a : c.z);
  const rim = std(lidCol.clone().multiplyScalar(0.62), 0.8), lidMat = std(lidCol.clone().multiplyScalar(0.7), 0.95);
  // 변형된 머리 표면에서 눈 자리를 찾는다
  let best = 9, spot; for (let s = 1.95; s < 2.35; s += 0.01) for (let a = 0.5; a < 1.6; a += 0.02) { const h = paint.local(s, a), d = Math.hypot(h[0] - EYE.x, h[1] - EYE.y, h[2] - EYE.z); if (d < best) { best = d; spot = [h, B.at(s, a).n]; } }
  for (const s of [-1, 1]) {
    const e = new THREE.Group(), d = new THREE.Vector3(spot[1][0] * s, spot[1][1], spot[1][2]).normalize();
    e.position.set(spot[0][0] * s, spot[0][1], spot[0][2]).addScaledVector(d, -er * 0.52); e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(er, 32, 24), new THREE.MeshPhysicalMaterial({ color: irisCol, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 }));
    const pr = er * (pale ? 0.56 : 0.74), pupil = new THREE.Mesh(new THREE.SphereGeometry(pr, 24, 18), new THREE.MeshPhysicalMaterial({ color: '#050506', roughness: 0.04, clearcoat: 1 }));
    pupil.scale.z = 0.4; pupil.position.z = Math.sqrt(er * er - pr * pr) + er * 0.015 - pr * 0.02;
    const glint = new THREE.Mesh(new THREE.SphereGeometry(er * 0.11, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' })); glint.position.set(er * 0.26, er * 0.36, er * 0.93);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(er * 0.86, er * 0.1, 10, 40), rim); ring.position.z = er * 0.52;
    const lid = new THREE.Mesh(new THREE.SphereGeometry(er * 1.06, 24, 16), lidMat); lid.visible = false; lids.push(lid);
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
    const n = ct === 'palm' ? 16 : ct === 'fan' ? 13 : 8, len = { fan: 1.25, low: 0.45, palm: 1.65 }[ct];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), x = (i % 3 - 1) * 0.15;
      const L = len * (0.6 + 0.4 * Math.sin(Math.PI * (0.25 + t * 0.6)));
      addCrest(blade({ len: L, w: ct === 'palm' ? 0.075 : 0.15, bend: ct === 'palm' ? 0.75 : flags.salmon || c.y === COL.W ? 0.5 : -0.75, base: arch === 'cockatoo' && c.y !== c.c ? c.y : c.c, tip: c.y, tipAt: 0.4, shape: ct === 'palm' ? 'wisp' : 'round' }),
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
  const covMat = featherMaterial(CONTOUR()), flyMat = featherMaterial(VANE());
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group(), S = wingSurface(B, form, s), P = new THREE.Vector3(...S(0.05, 0.6)), inner = new THREE.Group();
    const under = gridGeometry(14, 26, (u, v) => S(1 - v, u, -0.004)); if (s < 0) under.index.array.reverse(); under.computeVertexNormals();
    inner.add(new THREE.Mesh(under, new THREE.MeshStandardMaterial({ color: new THREE.Color(c.w).lerp(new THREE.Color(c.p), 0.6).multiplyScalar(0.7), roughness: 1, side: THREE.DoubleSide })));
    const [cov, fly] = coverWing(look, S, s); inner.add(new THREE.Mesh(cov, covMat), new THREE.Mesh(fly, flyMat));
    pivot.position.copy(P); inner.position.copy(P).negate(); pivot.add(inner); pose.add(pivot);
    return pivot;
  });

  // 꼬리
  const tail = new THREE.Group(); tail.position.set(0, 0.07, -0.86);
  const tl = form.tail * 1.5 + 0.4, n = 10;
  tail.rotation.x = Math.PI + 0.74;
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
  const legMat = new THREE.MeshStandardMaterial({ color: c.g, roughness: 0.85, bumpMap: scute(), bumpScale: 2.2 }), clawMat = std('#2b2726', 0.4), PR = 0.13;
  const thighCol = new THREE.Color(c.e), tc = rgb('#' + thighCol.getHexString());
  const feet = new THREE.Group(); root.add(feet);
  const limb = (curve, len, r) => { const g = new THREE.TubeGeometry(curve, len, 1, 10), P = g.attributes.position, C = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { const t = Math.floor(i / 11) / len; curve.getPointAt(Math.min(1, t), C); const f = r(t); P.setXYZ(i, C.x + (P.getX(i) - C.x) * f, C.y + (P.getY(i) - C.y) * f, C.z + (P.getZ(i) - C.z) * f); } g.computeVertexNormals(); return g; };
  const trousers = new Cards(3, 3);
  for (const s of [-1, 1]) {
    const x = s * 0.2 * form.fat, C = [x * 0.98, 0.27, -0.19], A = [0.118, 0.21, 0.14];
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), std(thighCol, 0.95)); thigh.scale.set(...A); thigh.position.set(...C); pose.add(thigh);
    for (let j = 0; j < 12; j++) for (let i = 0; i < 15; i++) {
      const v = lerp(0.95, -0.9, (j + hash(i, j)) / 12), a = ((i + (j & 1) / 2) / 15) * Math.PI * 2, h = Math.sqrt(1 - v * v), u = [Math.sin(a) * h, v, Math.cos(a) * h];
      const nn = u.map((q, k2) => q / A[k2]), l = Math.hypot(...nn), nrm = nn.map((q) => q / l), d = [0.0, -1, 0.12], dn = d.reduce((q, w, k2) => q + w * nrm[k2], 0), dd = d.map((q, k2) => q - dn * nrm[k2]), dl = Math.hypot(...dd) || 1, tn = 0.92 + hash(i, j + 40) * 0.14;
      trousers.surface({ p: u.map((q, k2) => C[k2] + q * A[k2]), n: nrm, d: dd.map((q) => q / dl), len: 0.13, wd: 0.045, lift: 0.004, up: 0.1, k: 6, kd: 3, color: tc.map((q) => q * tn), edge: NO_EDGE, weight: 0 });
    }
    const V = (...q) => new THREE.Vector3(...q);
    feet.add(new THREE.Mesh(limb(new THREE.CatmullRomCurve3([V(x, 0.26, -0.13), V(x, 0.13, -0.06), V(x, 0.045, 0)]), 12, (t) => lerp(0.05, 0.047, t) + 0.012 * ss(0.75, 1, t)), legMat));
    [[-0.05, 1, 0.92], [0.07, 1, 1.05], [-0.045, -1, 0.72], [0.055, -1, 0.95]].forEach(([dx, dir, l]) => {
      const pts = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * 1.6 * l, rr = PR + 0.03; pts.push(V(x + dx * (0.25 + 1.1 * Math.sqrt(i / 8)) * 1.25, -PR + Math.cos(a) * rr, dir * Math.sin(a) * rr)); }
      const curve = new THREE.CatmullRomCurve3(pts);
      feet.add(new THREE.Mesh(limb(curve, 26, (t) => lerp(0.043, 0.027, t) * (1 + 0.13 * Math.pow(Math.abs(Math.sin(t * Math.PI * 3)), 3))), legMat));
      const end = pts[8], tan = curve.getTangent(1), a = 1.6 * l, inn = V(0, -Math.cos(a), -dir * Math.sin(a)), tip = end.clone().addScaledVector(tan, 0.085).addScaledVector(inn, 0.035);
      feet.add(new THREE.Mesh(limb(new THREE.CatmullRomCurve3([end.clone().addScaledVector(tan, -0.02), end.clone().addScaledVector(tan, 0.045).addScaledVector(inn, -0.004), tip]), 8, (t) => 0.023 * (1 - t) + 0.002), clawMat));
    });
  }
  pose.add(new THREE.Mesh(trousers.build(), covMat));

  root.scale.setScalar(look.scale);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.material.userData.feather || o.material === vcol; o.receiveShadow = true; } });

  // ── 움직임 ────────────────────────────────────────────────
  const st = { yaw: 0, pitch: 0, roll: 0, ty: 0, tp: 0, tr: 0, next: 0, blink: 1 + Math.random() * 3, mouth: 0, crest: 0, flap: 0, hop: 0, seed: Math.random() * 10 };
  const api = {
    root, look, height: 2.13 + (ct === 'palm' ? 0.4 : ct === 'fan' || ct === 'wisp' ? 0.2 : 0), drop: tl * 0.74 - 0.07,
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
      jaw.rotation.x = st.mouth * 0.62; mouth.visible = tongue.visible = st.mouth > 0.04;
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
      root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const m = o.material; m.map?.dispose(); if (m.bumpMap && !m.bumpMap.userData.shared) m.bumpMap.dispose(); m.dispose(); } });
      skeleton.dispose();
    },
  };
  return api;
}
