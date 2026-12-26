import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { GROUPS, SPECIES, inGroup } from '../data/species.js';
import { swatch } from '../data/parse.js';

const norm = (s) => s.toLowerCase().replace(/[\s'’-]/g, '');
const INDEX = SPECIES.map((s) => ({ s, key: norm(s.ko + s.en + s.id), sw: swatch(s) }));

const Row = memo(function Row({ item, count, onAdd }) {
  const { s, sw } = item;
  return (
    <li>
      <button className="row" onClick={() => onAdd(s.id)} aria-label={`${s.ko} 불러오기`}>
        <span className="plume" aria-hidden="true">{sw.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
        <span className="names"><b>{s.ko}</b><small lang="en">{s.en}</small></span>
        <span className="cm">{count ? <em>{count}마리</em> : `${s.cm}cm`}</span>
      </button>
    </li>
  );
});

export default function Catalog({ counts, onAdd, onRandom, open, onClose }) {
  const [g, setG] = useState('pet'), [text, setText] = useState(''), q = useDeferredValue(norm(text)), list = useRef(null);
  const items = useMemo(() => INDEX.filter((i) => (q ? i.key.includes(q) : inGroup(i.s, g))), [q, g]);
  useEffect(() => { list.current?.scrollTo(0, 0); }, [items]);
  return (
    <aside className={`catalog ${open ? 'open' : ''}`} aria-label="앵무새 목록">
      <header>
        <h2>새 고르기</h2>
        <button className="plain" onClick={onRandom}>아무 새나 부르기</button>
        <button className="plain close" onClick={onClose}>닫기</button>
      </header>
      <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={`${SPECIES.length}종에서 이름으로 찾기`} aria-label="이름으로 찾기" />
      <div className="groups" role="group" aria-label="무리">
        {GROUPS.map(([k, n]) => <button key={k} aria-pressed={!q && g === k} onClick={() => { setG(k); setText(''); }}>{n}</button>)}
      </div>
      <ul ref={list}>
        {items.map((i) => <Row key={i.s.id} item={i} count={counts[i.s.id] || 0} onAdd={onAdd} />)}
        {!items.length && <li className="none">‘{text}’와 맞는 새가 없어요. 영어 이름이나 학명으로도 찾아보세요.</li>}
      </ul>
    </aside>
  );
}
