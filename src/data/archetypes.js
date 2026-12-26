// 체형(form)과 음색(voice)의 기본형. 종마다 크기·깃털 색을 덧입혀 쓴다.
//  form : tail 꼬리 길이(몸통 대비), tw 꼬리깃 폭, ts 꼬리 모양, hs 머리 크기, bk 부리 크기, fat 몸통 굵기, crest 볏
//  voice: f0 말할 때 목표 음높이(Hz), fm 성도 길이 비율(클수록 작은 새), rough 거칠기, rhz 떨림 속도,
//         hp 저음 차단(Hz), pk 울림 중심(Hz), drive 갈라짐, sp 말 빠르기, inton 억양 과장, call 울음소리 종류
const F = (tail, tw, ts, hs, bk, fat, crest) => ({ tail, tw, ts, hs, bk, fat, crest });
const V = (f0, fm, rough, rhz, hp, pk, drive, sp, inton, call, ref, desc) =>
  ({ f0, fm, rough, rhz, hp, pk, drive, sp, inton, call, ref, desc });

const amazonV = V(250, 1.16, 0.22, 46, 260, 1900, 1.8, 1.0, 1.35, 'squawk', 34, '또렷하고 살짝 콧소리');
const conureV = V(420, 1.42, 0.5, 78, 480, 2900, 3.0, 1.12, 1.3, 'screech', 27, '카랑카랑하고 거친 소리');
const loryV = V(440, 1.4, 0.36, 88, 460, 3000, 2.4, 1.16, 1.5, 'chatter', 25, '날카롭고 수다스러운 소리');
const cockatooV = V(290, 1.18, 0.55, 58, 280, 2200, 3.2, 0.96, 1.4, 'squawk', 42, '쉰 듯 걸걸한 소리');
const tinyV = V(720, 1.75, 0.2, 110, 800, 4000, 1.6, 1.28, 1.35, 'chirp', 13, '가늘고 재잘거리는 소리');
const flutyV = V(480, 1.45, 0.08, 60, 420, 2700, 1.3, 1.06, 1.6, 'whistle', 28, '피리처럼 맑은 소리');
const macawV = V(205, 1.05, 0.62, 41, 200, 1500, 3.6, 0.92, 1.3, 'roar', 75, '낮고 우렁찬 쉰 소리');

export const ARCH = {
  kakapo:       { form: F(0.55, 0.17, 'round', 1.08, 0.85, 1.2), voice: V(120, 0.95, 0.15, 30, 80, 700, 1.4, 0.84, 1.1, 'boom', 62, '낮게 웅웅 울리는 소리') },
  kea:          { form: F(0.55, 0.17, 'square', 0.95, 1.15, 1.02), voice: V(330, 1.2, 0.34, 52, 300, 2300, 2.2, 0.98, 1.6, 'whistle', 47, '길게 끌며 꺾이는 소리') },
  cockatiel:    { form: F(1.25, 0.1, 'point', 0.95, 0.66, 0.92, 'wisp'), voice: V(560, 1.5, 0.06, 60, 520, 3000, 1.2, 1.08, 1.65, 'whistle', 32, '휘파람처럼 맑고 고운 소리') },
  cockatoo:     { form: F(0.55, 0.19, 'square', 1.05, 1.12, 1.05, 'fan'), voice: cockatooV },
  galah:        { form: F(0.6, 0.17, 'square', 1.05, 0.9, 1.05, 'low'), voice: { ...cockatooV, f0: 360, fm: 1.28, desc: '짧게 끊기는 쇳소리' } },
  gang:         { form: F(0.6, 0.17, 'square', 1.05, 0.95, 1.05, 'curl'), voice: { ...cockatooV, f0: 270, rough: 0.72, rhz: 34, desc: '삐걱거리는 문소리 같은 소리' } },
  palm:         { form: F(0.72, 0.18, 'square', 1.05, 1.6, 1.0, 'palm'), voice: { ...cockatooV, f0: 230, fm: 1.1, rough: 0.35, desc: '깊고 휘파람 섞인 소리' } },
  blackcockatoo:{ form: F(0.95, 0.19, 'round', 1.04, 1.2, 1.05, 'low'), voice: { ...cockatooV, f0: 310, rough: 0.65, rhz: 36, desc: '삐걱대며 울부짖는 소리' } },
  grey:         { form: F(0.42, 0.17, 'square', 1.0, 1.08, 1.03), voice: V(235, 1.1, 0.06, 40, 180, 1700, 1.25, 1.0, 1.15, 'whistle', 33, '사람 말에 가장 가까운 소리') },
  stocky:       { form: F(0.4, 0.15, 'square', 1.04, 1.0, 1.05), voice: V(350, 1.32, 0.26, 66, 380, 2500, 2.0, 1.08, 1.3, 'chirp', 24, '작고 콧소리 섞인 소리') },
  vasa:         { form: F(0.85, 0.18, 'round', 0.9, 1.0, 0.95), voice: V(260, 1.15, 0.14, 40, 240, 1900, 1.5, 0.95, 1.7, 'whistle', 42, '느리고 구슬픈 휘파람 소리') },
  lovebird:     { form: F(0.32, 0.12, 'round', 1.16, 1.05, 1.06), voice: { ...tinyV, f0: 660, rough: 0.3, desc: '짧고 높은 쇳소리' } },
  macaw:        { form: F(1.75, 0.14, 'point', 1.02, 1.45, 0.96), voice: macawV },
  conure:       { form: F(1.05, 0.11, 'point', 1.0, 1.05, 0.95), voice: conureV },
  smallconure:  { form: F(0.95, 0.1, 'point', 1.0, 0.92, 0.95), voice: { ...conureV, f0: 470, rough: 0.42, desc: '얇고 까슬까슬한 소리' } },
  monk:         { form: F(0.95, 0.12, 'point', 1.05, 0.95, 1.0), voice: { ...conureV, f0: 380, rough: 0.34, desc: '또박또박 수다스러운 소리' } },
  parakeet:     { form: F(0.7, 0.11, 'point', 1.02, 0.85, 0.98), voice: { ...tinyV, f0: 560, fm: 1.55, desc: '높고 재재거리는 소리' } },
  parrotlet:    { form: F(0.3, 0.11, 'point', 1.14, 0.95, 1.05), voice: tinyV },
  amazon:       { form: F(0.42, 0.18, 'square', 1.02, 1.08, 1.08), voice: amazonV },
  longamazon:   { form: F(0.72, 0.17, 'round', 1.0, 0.92, 1.0), voice: { ...flutyV, desc: '지빠귀처럼 노래하는 소리' } },
  fan:          { form: F(0.72, 0.18, 'round', 1.0, 1.0, 1.0, 'ruff'), voice: { ...amazonV, f0: 310, desc: '높고 콧소리 섞인 소리' } },
  caique:       { form: F(0.35, 0.16, 'square', 1.05, 0.95, 1.08), voice: { ...conureV, f0: 390, rough: 0.2, desc: '삑삑대는 장난감 같은 소리' } },
  longking:     { form: F(1.15, 0.16, 'round', 0.94, 0.85, 0.98), voice: { ...flutyV, f0: 420, desc: '맑고 종소리 같은 소리' } },
  rosella:      { form: F(1.05, 0.15, 'round', 0.94, 0.82, 0.96), voice: { ...flutyV, desc: '방울처럼 톡톡 튀는 소리' } },
  kakariki:     { form: F(0.95, 0.12, 'point', 0.95, 0.85, 0.97), voice: { ...flutyV, f0: 540, rough: 0.22, rhz: 92, call: 'chatter', desc: '염소처럼 떨리는 소리' } },
  swift:        { form: F(0.9, 0.09, 'point', 0.96, 0.78, 0.93), voice: { ...flutyV, f0: 600, desc: '빠르고 또르르 구르는 소리' } },
  parakeetAU:   { form: F(1.0, 0.11, 'point', 0.94, 0.75, 0.95), voice: { ...flutyV, f0: 580, fm: 1.52, desc: '휘익 부는 맑은 소리' } },
  grasskeet:    { form: F(0.9, 0.09, 'point', 0.96, 0.68, 0.95), voice: { ...flutyV, f0: 700, fm: 1.65, ref: 21, desc: '아주 여리고 잔잔한 소리' } },
  ground:       { form: F(1.05, 0.1, 'point', 0.95, 0.75, 1.0), voice: { ...flutyV, f0: 640, desc: '종처럼 짧고 맑은 소리' } },
  budgie:       { form: F(0.95, 0.09, 'point', 1.05, 0.72, 1.02), voice: V(640, 1.68, 0.26, 105, 620, 3700, 1.9, 1.32, 1.2, 'chirp', 18, '빠르게 웅얼거리는 작은 소리') },
  tiger:        { form: F(0.5, 0.14, 'round', 1.05, 0.95, 1.05), voice: { ...tinyV, f0: 520, fm: 1.5, ref: 19, desc: '낮게 삐익 하는 소리' } },
  lory:         { form: F(0.5, 0.15, 'round', 1.0, 0.9, 1.02), voice: loryV },
  lorikeet:     { form: F(0.85, 0.11, 'point', 0.98, 0.85, 0.97), voice: { ...loryV, f0: 500 } },
  vini:         { form: F(0.5, 0.12, 'point', 1.04, 0.8, 1.02), voice: { ...loryV, f0: 620, fm: 1.6, ref: 18, rough: 0.25, desc: '높고 쉭쉭거리는 소리' } },
  streamer:     { form: F(1.7, 0.08, 'point', 0.94, 0.8, 0.95), voice: { ...loryV, f0: 520, rough: 0.2, desc: '부드럽게 짹짹대는 소리' } },
  fig:          { form: F(0.26, 0.11, 'round', 1.16, 1.2, 1.08), voice: { ...tinyV, f0: 640, ref: 15, desc: '짧고 톡 쏘는 소리' } },
  hanging:      { form: F(0.3, 0.11, 'round', 1.08, 0.7, 1.05), voice: { ...tinyV, f0: 860, desc: '실처럼 가는 고음' } },
  racquet:      { form: F(0.5, 0.15, 'racquet', 1.0, 0.95, 1.0), voice: { ...flutyV, f0: 430, rough: 0.2, desc: '높낮이가 출렁이는 소리' } },
  eclectus:     { form: F(0.4, 0.18, 'square', 1.04, 1.1, 1.04), voice: { ...amazonV, f0: 275, rough: 0.14, desc: '부드럽고 뚜우 울리는 소리' } },
  bigbill:      { form: F(0.6, 0.16, 'round', 1.08, 1.5, 1.0), voice: { ...amazonV, f0: 240, rough: 0.4, desc: '굵고 탁한 소리' } },
  ring:         { form: F(1.75, 0.09, 'point', 0.98, 1.02, 0.93), voice: { ...conureV, f0: 400, rough: 0.24, call: 'screech', desc: '높고 또렷하게 찌르는 소리' } },
  vulturine:    { form: F(0.6, 0.18, 'square', 0.78, 1.15, 1.08), voice: { ...macawV, f0: 215, rough: 0.7, ref: 46, desc: '으르렁대는 거친 소리' } },
  pygmy:        { form: F(0.32, 0.09, 'round', 1.18, 0.8, 1.06), voice: { ...tinyV, f0: 980, fm: 1.9, hp: 1000, ref: 9, desc: '벌레처럼 가느다란 고음' } },
};
