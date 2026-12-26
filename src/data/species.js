import raw from './species.txt?raw';
import { parseSpecies } from './parse.js';

export const SPECIES = parseSpecies(raw);
export const BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export const GROUPS = [
  ['all', '전체'], ['pet', '많이 키우는 새'], ['macaw', '금강앵무'], ['cockatoo', '유황앵무·왕관앵무'], ['amazon', '아마존·피오누스'],
  ['conure', '코뉴어'], ['parrotlet', '꼬마앵무'], ['africa', '아프리카'], ['aussie', '호주·태평양'],
  ['lory', '로리·로리킷'], ['asia', '아시아·뉴기니'], ['nz', '뉴질랜드 고유'],
];
const PETS = ['Melopsittacus undulatus', 'Nymphicus hollandicus', 'Psittacus erithacus', 'Agapornis roseicollis', 'Agapornis fischeri',
  'Agapornis personatus', 'Forpus coelestis', 'Myiopsitta monachus', 'Pyrrhura molinae', 'Aratinga solstitialis', 'Aratinga jandaya',
  'Ara ararauna', 'Ara chloropterus', 'Anodorhynchus hyacinthinus', 'Cacatua alba', 'Cacatua galerita', 'Cacatua goffiniana',
  'Amazona aestiva', 'Amazona ochrocephala', 'Eclectus polychloros', 'Psittacula krameri', 'Psittacula eupatria', 'Pionites melanocephalus',
  'Pionites leucogaster', 'Poicephalus senegalus', 'Pionus menstruus', 'Trichoglossus moluccanus', 'Bolborhynchus lineola'];
const petSet = new Set(PETS);
export const inGroup = (s, g) => g === 'all' || (g === 'pet' ? petSet.has(s.id) : s.group === g);

// 집에서 흔히 보는 색 변이와 암수 차이. 첫 항목이 기본 모습이다.
export const VARIANTS = {
  'Melopsittacus undulatus': [['초록', ''], ['노랑', 'bY uY wY nY pY jW iR qH #nobar'], ['하늘', 'bc uc hW wW nW'], ['파랑', 'bv uv hW wW nW dB']],
  'Nymphicus hollandicus': [['회색', ''], ['루티노', 'bW uW wW sW pW dy hy cy nW'], ['흰얼굴', 'hW kW yA cW uA']],
  'Agapornis roseicollis': [['초록', ''], ['노랑', 'bY uY dy mW pW'], ['파랑', 'bc uc fW kW tW rW lW']],
  'Agapornis fischeri': [['초록', ''], ['파랑', 'bc uc hA fA nA rW']],
  'Psittacula krameri': [['초록', ''], ['파랑', 'bc uc dc oK'], ['노랑', 'bY uY dY pY jW']],
  'Myiopsitta monachus': [['초록', ''], ['파랑', 'bv uc pB fW kW tW rW eW']],
  'Forpus coelestis': [['초록', ''], ['파랑', 'bc uc fW kW']],
  ...Object.fromEntries(['cornelia', 'polychloros', 'riedeli', 'roratus'].map((e) =>
    [`Eclectus ${e}`, [['수컷', ''], ['암컷', e === 'riedeli' || e === 'cornelia' ? 'bR uR hR qK dR pB' : 'bM uB hR rR nB eB qK dR pB wM']]])),
  'Alisterus scapularis': [['수컷', ''], ['암컷', 'hG uG rG eR qS sG']],
};
