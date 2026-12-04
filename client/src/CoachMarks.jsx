import React, { useEffect, useLayoutEffect, useState } from 'react';

// 코치마크: 화면의 버튼 하나를 밝게 비추고 옆에 짧은 설명 말풍선을 띄운다. 화면 어디를 눌러도 다음으로.
// steps: [{ sel: CSS 선택자, title, text }]. 화면에 없는 대상은 건너뛴다.
export default function CoachMarks({ steps, onDone }) {
  const list = steps.filter((s) => document.querySelector(s.sel));
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const step = list[i];

  useLayoutEffect(() => {
    if (!step) return undefined;
    const el = document.querySelector(step.sel);
    el?.scrollIntoView({ block: 'center', behavior: 'instant' });
    const measure = () => {
      const r = el?.getBoundingClientRect();
      if (r) setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    measure();
    const t = setTimeout(measure, 60);
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); };
  }, [step?.sel]);

  useEffect(() => { if (!step) onDone(); }, [step]);

  useEffect(() => {
    const h = (e) => {
      if (e.key === 'Escape') onDone();
      if (e.key === 'Enter' || e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  if (!step) return null;
  const last = i === list.length - 1;
  const next = () => (last ? onDone() : setI(i + 1));
  const pad = 6;
  const below = rect ? rect.top + rect.height / 2 < window.innerHeight * 0.55 : true;
  const bubbleStyle = rect
    ? (below ? { top: rect.top + rect.height + pad + 12 } : { bottom: window.innerHeight - rect.top + pad + 12 })
    : { top: '40%' };
  const bw = Math.min(340, window.innerWidth - 24);
  const bubbleLeft = (window.innerWidth - bw) / 2;
  const arrowLeft = rect ? Math.min(Math.max(rect.left + rect.width / 2 - bubbleLeft, 24), bw - 24) : bw / 2;

  return (
    <div className="coachmarks" onClick={next} role="dialog" aria-modal="true" aria-label={`설명 ${i + 1}/${list.length}: ${step.title}`}>
      <button className="btn small cm-skip" onClick={(e) => { e.stopPropagation(); onDone(); }}>설명 모두 건너뛰기 ✕</button>
      {rect && <div className="cm-spot" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />}
      <div className={`cm-bubble ${below ? 'below' : 'above'}`} style={bubbleStyle} onClick={(e) => e.stopPropagation()}>
        <i className="cm-arrow" style={{ left: arrowLeft - 10 }} aria-hidden="true" />
        <p className="cm-title">{step.title}</p>
        <p className="cm-text" aria-live="polite">{step.text}</p>
        <div className="cm-foot">
          <span className="cm-count">{i + 1} / {list.length}</span>
          <button className="btn primary small" onClick={next} autoFocus>{last ? '알겠어요' : '다음'}</button>
        </div>
      </div>
    </div>
  );
}
