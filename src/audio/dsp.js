// 녹음된 사람 목소리(Float32Array)를 앵무새 음색으로 바꾸는 순수 계산 모듈.
// 원리: 성대 주기마다 짧은 조각(grain)을 떼어, 간격(음높이)과 조각 길이(성도 크기)를 따로 바꿔 다시 잇는다(PSOLA).
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function trackPitch(x, sr) {
  const dec = Math.max(1, Math.round(sr / 8000)), r = sr / dec, n = Math.floor(x.length / dec), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < dec; j++) s += x[i * dec + j]; y[i] = s / dec; }
  const hop = Math.round(r * 0.01), win = Math.round(r * 0.032), lo = Math.floor(r / 520), hi = Math.ceil(r / 72);
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(y[i]));
  const f0 = [];
  const cor = new Float32Array(hi + 2);
  for (let p = 0; p + win + hi + 1 < n; p += hop) {
    let e0 = 0; for (let i = 0; i < win; i++) e0 += y[p + i] * y[p + i];
    if (Math.sqrt(e0 / win) < peak * 0.03) { f0.push(0); continue; }
    let best = 0;
    for (let L = lo - 1; L <= hi + 1; L++) {
      let s = 0, e = 0; for (let i = 0; i < win; i++) { const b = y[p + i + L]; s += y[p + i] * b; e += b * b; }
      cor[L] = s / Math.sqrt(e0 * e + 1e-9); if (L >= lo && L <= hi && cor[L] > best) best = cor[L];
    }
    let f = 0;
    if (best > 0.55) for (let L = lo; L <= hi; L++) // 옥타브 아래로 잘못 잡지 않도록 첫 봉우리를 고른다
      if (cor[L] > best * 0.88 && cor[L] >= cor[L - 1] && cor[L] >= cor[L + 1]) {
        const d = cor[L - 1] - 2 * cor[L] + cor[L + 1]; f = r / (L + (d ? (0.5 * (cor[L - 1] - cor[L + 1])) / d : 0)); break;
      }
    f0.push(f);
  }
  const med = f0.map((v, i) => { const w = f0.slice(Math.max(0, i - 2), i + 3).filter(Boolean).sort((a, b) => a - b); return w.length >= 3 ? w[w.length >> 1] : 0; });
  return { f0: med, hop: 0.01 };
}

function biquad(x, sr, type, f, Q, gain = 0) {
  const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * Q), A = Math.pow(10, gain / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
  return x;
}

function finish(x, sr, level = 0.85) {
  let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v));
  const g = pk > 1e-5 ? level / pk : 0, f = Math.min(x.length >> 1, Math.round(sr * 0.006));
  for (let i = 0; i < x.length; i++) x[i] *= g * Math.min(1, i / f, (x.length - 1 - i) / f);
  return x;
}

export function parrotize(x, sr, v, rand = Math.random) {
  const { f0, hop } = trackPitch(x, sr), voiced = f0.filter(Boolean).sort((a, b) => a - b), med = voiced.length ? voiced[voiced.length >> 1] : 160;
  // 낮은 목소리든 높은 목소리든 그 새의 음높이로 모이게 하되, 말한 사람의 차이는 조금 남긴다
  const target = v.f0 * Math.pow(clamp(med, 80, 400) / 170, 0.22), ratio = target / med;
  const at = (t) => f0[Math.round(t / sr / hop)] || 0;
  const marks = [], per = [], vo = [];
  for (let t = 0; t < x.length;) {
    const f = at(t), P = f ? sr / f : sr * 0.007; let m = Math.round(t);
    if (f) { let b = -1; const w = Math.round(P * 0.22); for (let i = Math.max(0, m - w); i < Math.min(x.length, m + w); i++) if (x[i] > b) { b = x[i]; m = i; } if (marks.length && m - marks[marks.length - 1] < P * 0.6) m = Math.round(marks[marks.length - 1] + P); }
    marks.push(m); per.push(P); vo.push(!!f); t = m + P;
  }
  const out = new Float32Array(Math.ceil(x.length / v.sp) + sr * 0.05), sum = new Float32Array(out.length);
  for (let t = 0, k = 0, ph = 0; t < out.length;) {
    const src = t * v.sp; while (k < marks.length - 1 && Math.abs(marks[k + 1] - src) <= Math.abs(marks[k] - src)) k++;
    const P = per[k], m = marks[k]; let step;
    ph += 1;
    if (vo[k]) {
      const rel = Math.pow((sr / P) / med, v.inton); // 억양을 과장한다
      const wob = 1 + 0.012 * Math.sin((t / sr) * 2 * Math.PI * 6.5) + (rand() - 0.5) * 0.02 * (1 + v.rough);
      step = sr / clamp(med * ratio * rel * wob, 70, 1500);
    } else step = P * 0.7;
    const half = Math.max(24, Math.round((vo[k] ? P : P * 1.3) / v.fm)), g = vo[k] ? 1 - v.rough * 0.28 * (ph % 2) : 0.8; // 한 박 걸러 약해지면 쉰 소리가 난다
    const c = Math.round(t);
    for (let i = -half; i <= half; i++) {
      const o = c + i; if (o < 0 || o >= out.length) continue;
      const p = m + i * v.fm, a = Math.floor(p); if (a < 0 || a + 1 >= x.length) continue;
      const w = 0.5 + 0.5 * Math.cos((Math.PI * i) / half);
      out[o] += (x[a] + (x[a + 1] - x[a]) * (p - a)) * w * g; sum[o] += w;
    }
    t += step;
  }
  for (let i = 0; i < out.length; i++) out[i] /= Math.max(1, Math.sqrt(sum[i]) * 1.0);
  // 울대(명관) 색깔: 저음을 걷어내고, 부리 안 울림을 세우고, 떨림과 갈라짐을 얹는다
  biquad(out, sr, 'hp', v.hp, 0.8); biquad(out, sr, 'hp', v.hp * 0.8, 0.7);
  biquad(out, sr, 'pk', v.pk, 1.3, 8); biquad(out, sr, 'pk', v.pk * 1.75, 2.2, 5);
  finish(out, sr, 1);
  let env = 0, nz = 0;
  for (let i = 0; i < out.length; i++) {
    env += (Math.abs(out[i]) - env) * 0.004; nz += (rand() * 2 - 1 - nz) * 0.45;
    const am = 1 - v.rough * 0.5 * (0.5 + 0.5 * Math.sin((2 * Math.PI * v.rhz * i) / sr + 1.5 * Math.sin((2 * Math.PI * 7 * i) / sr)));
    out[i] = Math.tanh((out[i] * am + nz * env * v.rough * 0.45) * v.drive * 1.6);
  }
  biquad(out, sr, 'lp', Math.min(11000, v.pk * 3.6), 0.7);
  return finish(out, sr);
}

// 새를 눌렀을 때 내는 본래 울음소리
const CALLS = {
  // [길이초, 배음수, 음높이 곡선(0~1 -> 배수), 진폭 떨림Hz, 떨림 깊이, 잡음]
  whistle: [[0.32, 2, (t) => 3.2 + 1.5 * Math.sin(t * Math.PI), 0, 0, 0.01], [0.42, 2, (t) => 4.6 - 1.7 * t + 0.25 * Math.sin(t * 40), 0, 0, 0.01]],
  chirp: [[0.09, 3, (t) => 4.2 + 1.6 * Math.sin(t * 3), 30, 0.4, 0.03], [0.08, 3, (t) => 5.2 - 1.4 * t, 30, 0.4, 0.03], [0.13, 3, (t) => 4.4 + 1.2 * Math.sin(t * 9), 45, 0.6, 0.04]],
  chatter: [[0.13, 6, (t) => 3.3 + 0.9 * Math.sin(t * 12), 95, 0.7, 0.12], [0.12, 6, (t) => 3.9 - 0.8 * t, 95, 0.7, 0.12], [0.2, 6, (t) => 3.5 + Math.sin(t * 7), 95, 0.7, 0.12]],
  screech: [[0.2, 9, (t) => 3.1 + 0.8 * Math.sin(t * Math.PI), 82, 0.6, 0.2], [0.34, 9, (t) => 3.5 - 0.9 * t * t, 82, 0.6, 0.22]],
  squawk: [[0.24, 12, (t) => 2.1 + 0.9 * Math.sin(t * Math.PI), 62, 0.6, 0.2], [0.44, 12, (t) => 2.7 - 0.9 * t * t, 58, 0.7, 0.26]],
  roar: [[0.62, 16, (t) => 2.6 + 0.5 * Math.sin(t * Math.PI) - 0.7 * t * t, 44, 0.8, 0.34]],
  boom: [[0.5, 2, () => 0.62, 0, 0, 0], [0.5, 2, () => 0.62, 0, 0, 0], [0.5, 2, () => 0.6, 0, 0, 0]],
};
export function call(sr, v, rand = Math.random) {
  const notes = CALLS[v.call], gap = v.call === 'boom' ? 0.4 : 0.07, total = notes.reduce((a, n) => a + n[0] + gap, 0.05);
  const out = new Float32Array(Math.ceil(total * sr)); let pos = 0.02 * sr;
  for (const [d, H, curve, hz, depth, noise] of notes) {
    const n = Math.round(d * sr), vary = 1 + (rand() - 0.5) * 0.08; let ph = 0, nz = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, f = v.f0 * curve(t) * vary; ph += (2 * Math.PI * f) / sr; let s = 0;
      for (let h = 1; h <= H && f * h < sr * 0.45; h++) s += Math.sin(ph * h) / Math.pow(h, 0.7) * (1 / (1 + Math.pow((f * h - v.pk) / (v.pk * 0.9), 2)));
      nz += (rand() * 2 - 1 - nz) * 0.6;
      const env = Math.min(1, t * 14) * Math.pow(1 - t, 0.55), am = 1 - depth * (0.5 + 0.5 * Math.sin((2 * Math.PI * hz * i) / sr));
      const o = Math.round(pos + i); if (o < out.length) out[o] = Math.tanh((s * am + nz * noise * 2) * 1.6) * env;
    }
    pos += n + gap * sr;
  }
  return finish(out, sr, 0.6);
}

// 부리 움직임에 쓸 소리 크기 곡선 (20ms 간격)
export function envelope(x, sr) {
  const h = Math.round(sr * 0.02), e = []; let m = 1e-6;
  for (let i = 0; i < x.length; i += h) { let s = 0; const n = Math.min(h, x.length - i); for (let j = 0; j < n; j++) s += x[i + j] * x[i + j]; const r = Math.sqrt(s / n); e.push(r); m = Math.max(m, r); }
  return e.map((r) => Math.min(1, Math.pow(r / m, 0.7) * 1.05));
}

// 말의 시작과 끝을 스스로 알아채는 감지기. 결과가 나오면 onUtterance를 부른다.
export class Listener {
  constructor(sr, onUtterance) { this.sr = sr; this.cb = onUtterance; this.floor = 0.004; this.reset(); }
  reset() { this.pre = []; this.buf = null; this.quiet = 0; this.loud = 0; this.len = 0; }
  push(block) {
    let s = 0; for (const v of block) s += v * v; const rms = Math.sqrt(s / block.length), d = block.length / this.sr;
    const th = Math.max(0.01, this.floor * 3.2);
    if (!this.buf) {
      this.floor += (rms - this.floor) * (rms < this.floor ? 0.2 : 0.01);
      this.pre.push(block); let n = 0; for (const b of this.pre) n += b.length; while (n > this.sr * 0.3) n -= this.pre.shift().length;
      this.loud = rms > th ? this.loud + d : 0;
      if (this.loud > 0.05) { this.buf = this.pre; this.pre = []; this.quiet = 0; this.len = 0; this.act = 0; }
    } else {
      this.buf.push(block); this.len += d;
      if (rms > th * 0.7) { this.quiet = 0; this.act += d; } else this.quiet += d;
      if (this.quiet > 0.75 || this.len > 9) {
        const all = this.buf, act = this.act, cut = this.quiet - 0.12; this.reset();
        if (act > 0.15) {
          const n = all.reduce((a, b) => a + b.length, 0), x = new Float32Array(n); let o = 0; for (const b of all) { x.set(b, o); o += b.length; }
          this.cb(x.slice(0, Math.max(1, n - Math.round(Math.max(0, cut) * this.sr))));
        }
      }
    }
    return Math.min(1, rms / Math.max(0.05, th * 5));
  }
}
