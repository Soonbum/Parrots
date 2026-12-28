import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as Native } from '@capacitor/app';
import { Stage } from './three/stage.js';
import { ParrotAudio } from './audio/engine.js';
import { BY_ID, SPECIES, VARIANTS } from './data/species.js';
import { describe } from './data/parse.js';
import Catalog from './components/Catalog.jsx';

const MAX = 5;
const START = [['Melopsittacus undulatus', 2], ['Nymphicus hollandicus', 1], ['Psittacus erithacus', 0]];
let uid = 1;
const make = (sid, v = 0) => ({ id: `p${uid++}`, sid, v });
const load = () => {
  try { const a = JSON.parse(localStorage.getItem('parrots')); if (Array.isArray(a)) { const ok = a.filter(([s, v]) => BY_ID[s] && Number.isInteger(v)).slice(0, MAX); if (ok.length) return ok.map(([s, v]) => make(s, v)); } } catch { /* 저장된 새가 없음 */ }
  return START.map(([s, v]) => make(s, v));
};
const MIC = {
  unsupported: '이 브라우저에서는 마이크를 쓸 수 없어요. 크롬이나 사파리에서 열어 주세요.',
  denied: Capacitor.isNativePlatform()
    ? '마이크가 막혀 있어요. 휴대폰 설정의 앱 권한에서 마이크를 허용한 뒤 다시 눌러 주세요.'
    : '마이크가 막혀 있어요. 주소창 옆 사이트 설정에서 마이크를 허용한 뒤 다시 눌러 주세요.',
  missing: '연결된 마이크가 없어요. 마이크를 연결한 뒤 다시 눌러 주세요.',
  failed: '마이크를 켜지 못했어요. 다른 앱이 마이크를 쓰고 있는지 확인해 주세요.',
};

export default function App() {
  const host = useRef(null), stage = useRef(null), ring = useRef(null);
  const [audio] = useState(() => new ParrotAudio());
  const [birds, setBirds] = useState(load), [sel, setSel] = useState(null), [sheet, setSheet] = useState(false);
  const [mic, setMic] = useState({ on: false, busy: false, heard: false }), [msg, setMsg] = useState(''), [together, setTogether] = useState(false), [glError, setGl] = useState(false);
  const full = useMemo(() => birds.map((b) => { const sp = BY_ID[b.sid]; return { ...b, sp, key: `${b.sid}@${b.v}`, look: describe(sp, VARIANTS[b.sid]?.[b.v]?.[1] ?? '') }; }), [birds]);
  const live = useRef(full); live.current = full;
  const cur = full.find((b) => b.id === sel) ?? full[full.length - 1];
  const counts = useMemo(() => birds.reduce((a, b) => ({ ...a, [b.sid]: (a[b.sid] || 0) + 1 }), {}), [birds]);

  const pick = useCallback((id) => { setSel(id); const b = live.current.find((x) => x.id === id); stage.current?.birds.get(id)?.flutter(); if (b) audio.chirp(b).catch(() => {}); }, [audio]);

  useEffect(() => {
    let st; try { st = new Stage(host.current, { onPick: pick }); } catch { setGl(true); return undefined; }
    stage.current = st; st.levels = (id) => audio.mouth(id);
    audio.getBirds = () => live.current; audio.onState = () => { st.listening = audio.on && !audio.busy; setMic({ on: audio.on, busy: audio.busy, heard: !!audio.last }); };
    st.setBirds(live.current);
    let raf; const tick = () => { ring.current?.style.setProperty('--level', audio.on && !audio.busy ? audio.level.toFixed(3) : 0); raf = requestAnimationFrame(tick); }; tick();
    if (import.meta.env.DEV) window.__app = { audio, st };
    return () => { cancelAnimationFrame(raf); st.dispose(); audio.hush(); audio.stop(); };
  }, [audio, pick]);
  useEffect(() => { stage.current?.setBirds(full); try { localStorage.setItem('parrots', JSON.stringify(birds.map((b) => [b.sid, b.v]))); } catch { /* 저장 불가 */ } }, [full, birds]);
  useEffect(() => { audio.together = together; }, [audio, together]);
  useEffect(() => { if (!msg) return undefined; const t = setTimeout(() => setMsg(''), 6000); return () => clearTimeout(t); }, [msg]);
  // 화면을 벗어나면 마이크를 끈다
  useEffect(() => { const h = () => { if (document.hidden) { audio.hush(); audio.stop(); } }; document.addEventListener('visibilitychange', h); return () => document.removeEventListener('visibilitychange', h); }, [audio]);
  // 안드로이드 뒤로 가기: 목록이 열려 있으면 닫고, 아니면 앱을 나간다
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    const l = Native.addListener('backButton', () => (sheet ? setSheet(false) : Native.exitApp()));
    return () => { l.then((x) => x.remove()); };
  }, [sheet]);
  useEffect(() => { const k = (e) => e.key === 'Escape' && setSheet(false); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);

  const add = useCallback((sid) => {
    if (live.current.length >= MAX) { setMsg(`가지에는 ${MAX}마리까지 앉을 수 있어요. 한 마리를 보내고 다시 불러 주세요.`); setSheet(false); return; }
    const b = make(sid); setBirds((a) => [...a, b]); setSel(b.id); setSheet(false);
  }, []);
  const random = () => add(SPECIES[Math.floor(Math.random() * SPECIES.length)].id);
  const send = (id) => { if (birds.length > 1) { setBirds((a) => a.filter((b) => b.id !== id)); setSel(null); } };
  const vary = (v) => { setSel(cur.id); setBirds((a) => a.map((b) => (b.id === cur.id ? { ...b, v } : b))); };
  const toggle = async () => { setMsg(''); if (audio.on) { audio.hush(); audio.stop(); return; } try { await audio.listen(); } catch (e) { audio.stop(); setMsg(MIC[e.kind] ?? MIC.failed); } };

  const status = msg || (mic.busy ? '따라 하는 중이에요' : mic.on ? '듣고 있어요. 말을 마치면 따라 할게요' : '마이크를 켜고 말을 걸어 보세요');
  const variants = VARIANTS[cur.sid];
  return (
    <div className="app">
      <main className="stage">
        <div className="canvas" ref={host} role="img" aria-label={`가지에 앉은 앵무새: ${full.map((b) => b.sp.ko).join(', ')}`} />
        {glError && <p className="glerr">3D 화면을 열 수 없어요. 브라우저 설정에서 하드웨어 가속을 켜거나 다른 브라우저에서 열어 주세요.</p>}
        <h1>따라쟁이 앵무새</h1>
        <section className="card" aria-label="고른 새">
          <h2>{cur.sp.ko}</h2>
          <p className="sci"><i lang="la">{cur.sp.id}</i> {cur.sp.cm}cm</p>
          <p className="voice">{cur.look.voice.desc}</p>
          {variants && <div className="variants" role="group" aria-label="깃털 색">{variants.map(([n], i) => <button key={n} aria-pressed={cur.v === i} onClick={() => vary(i)}>{n}</button>)}</div>}
          <div className="acts"><button className="plain" onClick={() => pick(cur.id)} disabled={mic.busy}>울음소리 듣기</button>{birds.length > 1 && <button className="plain" onClick={() => send(cur.id)}>날려 보내기</button>}</div>
        </section>
        <div className="bar">
          <p className={`status ${msg ? 'warn' : ''}`} role="status">{status}</p>
          <div className="controls">
            <button className="side pickbtn" onClick={() => setSheet(true)}>새 고르기</button>
            <div className="order" role="group" aria-label="따라 하는 순서"><button aria-pressed={!together} onClick={() => setTogether(false)}>차례로</button><button aria-pressed={together} onClick={() => setTogether(true)}>다 같이</button></div>
            <button ref={ring} className={`mic ${mic.on ? 'on' : ''} ${mic.busy ? 'busy' : ''}`} onClick={toggle} aria-pressed={mic.on} aria-label={mic.on ? '마이크 끄기' : '마이크 켜기'}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" /><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22M8.5 22h7" /></svg>
            </button>
            <button className="side" onClick={() => audio.repeat()} disabled={!mic.heard || mic.busy}>다시 듣기</button>
          </div>
        </div>
      </main>
      {sheet && <div className="scrim" onClick={() => setSheet(false)} />}
      <Catalog counts={counts} onAdd={add} onRandom={random} open={sheet} onClose={() => setSheet(false)} />
    </div>
  );
}
