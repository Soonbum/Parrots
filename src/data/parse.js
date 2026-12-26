import { ARCH } from './archetypes.js';

// 깃털 색 약호
export const COL = {
  G: '#3b8a35', g: '#8bba3c', D: '#24572d', O: '#6f8236', Y: '#f3c81e', y: '#f7ec9c', R: '#c62329', M: '#74202c',
  P: '#e8849a', p: '#f3b7c0', V: '#5b3a94', B: '#2b62b9', b: '#4bb4e6', N: '#1b2c74', K: '#1d1c22', W: '#f7f5ef',
  A: '#95999e', a: '#cbced1', S: '#565d68', T: '#97704c', t: '#dcc092', C: '#54402f', H: '#ea7a22', h: '#f8b283',
  Q: '#1c8e80', q: '#46c1a4', o: '#f2857a', c: '#4fb3cf', v: '#6489e6', e: '#b3b8be', f: '#fbdccb',
};

const parseSpec = (str, into) => {
  for (const tok of str.split(/\s+/)) {
    if (!tok) continue;
    if (tok[0] === '#') into.flags[tok.slice(1)] = true;
    else into.c[tok[0]] = COL[tok[1]];
  }
  return into;
};

export function parseSpecies(raw) {
  const out = [];
  let genus, group, arch, base;
  for (const line of raw.trim().split('\n')) {
    const f = line.split('|');
    if (line[0] === '@') { [genus, group, arch, base] = [f[0].slice(1), f[1], f[2], f[3]]; continue; }
    out.push({ id: `${genus} ${f[0]}`, genus, group, arch, ko: f[1], en: f[2], cm: +f[3], base, own: f[4] || '' });
  }
  return out;
}

const mix = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

// 종 + 색 변이 -> 부위별 색과 체형, 음색
export function describe(sp, variantSpec = '') {
  const own = parseSpec(`${sp.base} ${sp.own}`, { c: {}, flags: {} });
  parseSpec(variantSpec, own);
  const s = own.c, c = {};
  const isGreen = s.b === COL.G;
  c.b = s.b;
  c.u = s.u ?? mix(s.b, '#ffffff', 0.15);
  if (isGreen && c.u === COL.g) c.u = '#69a63a';
  c.h = s.h ?? s.b;
  c.c = s.c ?? c.h; c.f = s.f ?? c.c; c.n = s.n ?? (s.h ? c.h : s.b);
  c.k = s.k ?? c.h; c.l = s.l ?? s.f ?? (s.k && s.k === s.t ? s.k : c.h); c.t = s.t ?? s.h ?? c.u;
  c.r = s.r ?? c.u; c.e = s.e ?? c.u; c.v = s.v ?? c.e;
  c.w = s.w ?? s.b; c.s = s.s ?? c.w; c.p = s.p ?? mix(c.w, '#20242c', 0.35);
  c.m = s.m ?? s.b; c.d = s.d ?? s.b; c.x = s.x ?? mix(c.d, '#ffffff', 0.12);
  c.o = s.o; c.j = s.j; c.a = s.a;
  c.i = s.i ?? '#5a3a1c'; c.z = s.z ?? '#6d6a66'; c.q = s.q ?? COL.S;
  c.g = s.g ?? (s.q === COL.H || s.q === COL.P || s.q === COL.h ? '#c98f7c' : '#77716e');
  c.y = s.y ?? c.c;

  const a = ARCH[sp.arch];
  const form = { ...a.form };
  if (own.flags.lowcrest) form.crest = 'low';
  if (own.flags.longbill || own.flags.bigbill) form.bk *= 1.2;
  if (own.flags.small) { form.tail *= 0.75; form.bk *= 0.85; }
  if (sp.genus === 'Eunymphicus') form.crest = 'horn';
  if (sp.genus === 'Rhynchopsitta') form.tail = 0.85;
  // 같은 계통에서도 큰 새일수록 음이 낮고 성도가 길다
  const k = Math.pow(a.voice.ref / sp.cm, 0.35);
  const voice = { ...a.voice, f0: a.voice.f0 * k, fm: 1 + (a.voice.fm - 1) * k, pk: a.voice.pk * Math.sqrt(k) };
  const bodyCm = sp.cm / (1 + a.form.tail * 0.45);
  const scale = Math.min(1.5, Math.max(0.62, Math.pow(bodyCm / 22, 0.42)));
  return { c, flags: own.flags, form, voice, scale, arch: sp.arch };
}

// 목록에 보여 줄 대표 깃털 색 띠
export function swatch(sp) {
  const { c } = describe(sp);
  return [c.y, c.k, c.r, c.e, c.w, c.d];
}
