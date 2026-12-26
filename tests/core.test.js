import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpecies, describe } from '../src/data/parse.js';
import { ARCH } from '../src/data/archetypes.js';
import { Listener, call, parrotize, trackPitch } from '../src/audio/dsp.js';

const S = parseSpecies(readFileSync(new URL('../src/data/species.txt', import.meta.url), 'utf8'));
const SR = 48000;
// 'ㅏ' 비슷한 모음: 성대 펄스 + 공명
function vowel(f, sec) {
  const x = new Float32Array(SR * sec); let ph = 0;
  for (let i = 0; i < x.length; i++) { ph += f / SR; let s = 0; for (let h = 1; h < 30; h++) { const F = f * h; s += Math.sin(2 * Math.PI * ph * h) * (1 / (1 + ((F - 750) / 160) ** 2) + 0.6 / (1 + ((F - 1200) / 180) ** 2) + 0.2 / (1 + ((F - 2600) / 250) ** 2)); } x[i] = s * 0.2; }
  return x;
}
test('전 종의 자료가 빠짐없고 겹치지 않는다', () => {
  assert.equal(S.length, 393); assert.equal(new Set(S.map((s) => s.id)).size, 393); assert.equal(new Set(S.map((s) => s.ko)).size, 393);
  for (const s of S) {
    assert.ok(ARCH[s.arch], s.id); assert.ok(s.cm >= 8 && s.cm <= 100, s.id);
    const d = describe(s); for (const k of 'bucfnkltrevwspmdxizqgy') assert.match(d.c[k] ?? '', /^#[0-9a-f]{6}$/, `${s.id} ${k}`);
  }
});
test('목소리 높이가 새마다 다르게 옮겨진다', () => {
  const pick = (id) => describe(S.find((s) => s.id === id)).voice;
  const got = {};
  for (const base of [110, 220]) for (const id of ['Psittacus erithacus', 'Ara ararauna', 'Agapornis roseicollis']) {
    const v = pick(id), y = parrotize(vowel(base, 0.8), SR, { ...v, rough: 0 }, () => 0.5);
    assert.ok(y.every(Number.isFinite)); assert.ok(Math.max(...y) <= 0.86);
    // 최대 검출 높이가 520Hz라 높은 새는 느린 재생으로 잰다
    const slow = new Float32Array(y.length * 2); for (let i = 0; i < slow.length; i++) slow[i] = (y[i >> 1] + (y[Math.min(y.length - 1, (i + 1) >> 1)])) / 2;
    const f = trackPitch(slow, SR).f0.filter(Boolean).sort((a, b) => a - b), m = f[f.length >> 1] * 2, want = v.f0 * (base / 170) ** 0.22;
    assert.ok(Math.abs(m / want - 1) < 0.08, `${id} ${base}: ${m} != ${want}`); got[id] = m;
  }
  assert.ok(got['Ara ararauna'] < got['Psittacus erithacus'] && got['Psittacus erithacus'] < got['Agapornis roseicollis']);
});
test('모든 새의 울음소리가 만들어진다', () => { for (const k in ARCH) { const y = call(SR, ARCH[k].voice); assert.ok(y.length > SR * 0.2 && y.every(Number.isFinite) && y.reduce((a, b) => Math.max(a, b), 0) > 0.3, k); } });
test('말이 끝나면 한 번만 알아챈다', () => {
  const got = []; const L = new Listener(SR, (x) => got.push(x.length / SR));
  const x = new Float32Array(SR * 4); for (let i = 0; i < x.length; i++) x[i] = (Math.random() - 0.5) * 0.004; x.set(vowel(150, 1.2), SR);
  for (let i = 0; i + 1024 <= x.length; i += 1024) L.push(x.slice(i, i + 1024));
  assert.equal(got.length, 1); assert.ok(got[0] > 1.2 && got[0] < 1.9, String(got[0]));
});
