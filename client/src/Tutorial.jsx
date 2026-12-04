import React, { useEffect, useState } from 'react';
import { Block } from './Block.jsx';

// 시각적 튜토리얼: 자막 1~2줄 + 진짜 블록이 움직이는 5단계 시연 (음성 없음).
// 각 단계는 짧은 박자(beat) 목록을 반복 재생하고, 블록 위치·상태는 박자에 따라 바뀐다.
// 움직임은 CSS 전환(하나의 튕김 곡선 --pop)으로 처리해서, 위치만 바꾸면 블록이 부드럽게 옮겨 간다.

// 블록 id (shared/game.js 규칙: 종류*4 + [2,3,5,7]의 순번)
const B = { n2: 0, n5: 2, n7: 3, p2: 4, p3: 5, p7: 7, m3: 9, m7: 11, x2: 12, x3: 13, x5: 14 };

const W = 76, H = 30, GAP = 4, BASE = 236; // 무대 좌표 (무대 크기 300 × 260)
const pos = (cx, i) => ({ left: cx - W / 2, top: BASE - (i + 1) * (H + GAP) });

export const TUTORIAL_KEY = 'tower.tutorialDone';

function useBeats(durations, key) {
  const [beat, setBeat] = useState(0);
  useEffect(() => { setBeat(0); }, [key]);
  useEffect(() => {
    const t = setTimeout(() => setBeat((b) => (b + 1) % durations.length), durations[beat]);
    return () => clearTimeout(t);
  }, [beat, key, durations]);
  return beat;
}

/** 위치가 정해진 블록들 (같은 key면 자리를 옮길 때 미끄러지듯 이동) */
function Piece({ id, at, cls = '', style }) {
  return <Block id={id} className={`tut-piece ${cls}`} style={{ ...at, width: W, '--block-h': `${H}px`, ...style }} />;
}

// ---------- 1. 탑의 조건 ----------
const D1 = [900, 1500, 1700, 1300];
function Scene1() {
  const b = useBeats(D1, 1);
  const good = [B.n5, B.x2, B.p3];
  const bad = [B.p3, B.n5, B.x2];
  return (
    <div className="tut-stage s1">
      <div className={`tut-tower ${b >= 1 ? 'ok' : ''}`} style={{ left: 30 }}>
        {good.map((id, i) => <Block key={i} id={id} className="tut-b" style={{ animationDelay: `${i * 0.18}s` }} />)}
        <span className="tut-mark ok">{b >= 1 ? '✓' : ''}</span>
        <small className="tut-why">{b >= 1 ? '맨 위 숫자 · 아래는 기호' : ''}</small>
      </div>
      <div className={`tut-tower ${b >= 2 ? 'bad' : ''}`} style={{ left: 174 }}>
        {bad.map((id, i) => <Block key={i} id={id} className={`tut-b ${b >= 2 && (i === 0 || i === 1) ? 'wrong' : ''}`} />)}
        <span className="tut-mark bad">{b >= 2 ? '✕' : ''}</span>
        <small className="tut-why">{b >= 2 ? '맨 위가 기호 · 가운데에 숫자' : ''}</small>
      </div>
      <div className="tut-legend" aria-label="블록 색: 보라는 숫자, 빨강은 더하기, 초록은 빼기, 노랑은 곱하기">
        <span><Block id={B.n5} className="mini" /><b>숫자</b></span>
        <span><Block id={B.p3} className="mini" /><b>더하기</b></span>
        <span><Block id={B.m3} className="mini" /><b>빼기</b></span>
        <span><Block id={B.x2} className="mini" /><b>곱하기</b></span>
      </div>
    </div>
  );
}

// ---------- 2. 한 번의 이동 & 뒤집기 ----------
const D2 = [900, 700, 1100, 650, 1400, 900];
function Scene2() {
  const b = useBeats(D2, 2);
  const A = 72, Bx = 228;
  // 출발 탑(아래→위): −3, 7, ×5, +2 / 도착 탑: ×3
  const groupUp = [B.n7, B.x5, B.p2];          // 들기 전(아래→위)
  const flippedUp = [B.p2, B.x5, B.n7];        // 뒤집은 뒤(아래→위): 위에서 보면 7, ×5, +2
  const order = b >= 2 ? flippedUp : groupUp;
  const at = {};
  at[B.m3] = pos(A, 0);
  at[B.x3] = pos(Bx, 0);
  order.forEach((id, k) => {
    if (b === 0) at[id] = pos(A, 1 + groupUp.indexOf(id));
    else if (b <= 2) { const p = pos(A, 1 + k); at[id] = { ...p, top: p.top - 44 }; }
    else if (b === 3) { const p = pos(Bx, 1 + k); at[id] = { ...p, top: p.top - 44 }; }
    else at[id] = pos(Bx, 1 + k);
  });
  const lifted = b >= 1 && b <= 3;
  return (
    <div className="tut-stage s2">
      <div className="tut-count">수 <b key={b >= 4 ? 1 : 0} className={b >= 4 ? 'bump' : ''}>{b >= 4 ? 1 : 0}</b></div>
      <div className="tut-col" style={{ left: A - 46 }} /><div className="tut-col" style={{ left: Bx - 46 }} />
      {[B.m3, B.x3, ...groupUp].map((id) => (
        <Piece key={id} id={id} at={at[id]} cls={`${groupUp.includes(id) && lifted ? 'lifted' : ''} ${groupUp.includes(id) && b === 4 ? 'land' : ''}`} />
      ))}
      {b === 2 && <div className="tut-flip" style={{ left: A + 44, top: BASE - 4 * (H + GAP) - 40 }}>⇅<small>뒤집기</small></div>}
      {b === 3 && <div className="tut-arrow" style={{ left: A + 40, top: 30 }}>→</div>}
      <p className="tut-sub">{b <= 1 ? '위에서 3개를 들어요' : b === 2 ? '놓기 전에 뒤집기 (아직 0수)' : b === 3 ? '다른 탑으로' : '옮기기 + 뒤집기 = 1수'}</p>
    </div>
  );
}

// ---------- 3. 수식 읽기와 계산 순서 ----------
const D3 = [700, 550, 550, 800, 1200, 1000, 1700];
function Scene3() {
  const b = useBeats(D3, 3);
  const tower = [B.n5, B.p3, B.x2];
  const scan = b >= 1 && b <= 3 ? b - 1 : -1;
  let expr;
  if (b === 0) expr = null;
  else if (b <= 3) expr = ['5', '+ 3', '× 2'].slice(0, b).map((t, i) => <span key={i} className="tok in">{t}</span>);
  else if (b === 4) expr = <><span className="tok">5 +</span><span className="tok grp">(3 × 2)</span></>;
  else if (b === 5) expr = <><span className="tok">5 +</span><span className="tok merged">6</span></>;
  else expr = <><span className="tok">5 + 6 =</span><span className="tok result">11</span></>;
  return (
    <div className="tut-stage s3">
      <div className="tut-tower read" style={{ left: 26 }}>
        {tower.map((id, i) => <Block key={i} id={id} className={`tut-b ${scan === i ? 'scan' : ''} ${b === 4 && i >= 1 ? 'pair' : ''}`} />)}
      </div>
      <div className="tut-expr">{expr}</div>
      {b >= 4 && <p className="tut-sub">{b === 4 ? '× 먼저!' : b === 5 ? '3 × 2 = 6' : '그다음 + 계산'}</p>}
    </div>
  );
}

// ---------- 4. 타깃·층수 맞추기 & 탑은 이어진다 ----------
// 박자: 0 목표 보기 → 1 들기 → 2 놓기 → 3 층수 세기 → 4 값 계산 → 5 성공 → 6 다음 라운드(탑 그대로)
const D4 = [1500, 600, 700, 1700, 1800, 1300, 2200];
function Scene4() {
  const b = useBeats(D4, 4);
  const X = [58, 150, 242];
  const at = {
    [B.x2]: pos(X[0], 0), [B.p3]: pos(X[0], 1),
    [B.m7]: pos(X[1], 0),
    [B.n2]: pos(X[2], 0), [B.x5]: pos(X[2], 1),
  };
  if (b === 0) at[B.n5] = pos(X[1], 1);
  else if (b === 1) { const p = pos(X[1], 1); at[B.n5] = { ...p, top: p.top - 40 }; }
  else at[B.n5] = pos(X[0], 2);
  const next = b >= 6;
  const tower = [B.x2, B.p3, B.n5];
  return (
    <div className="tut-stage s4">
      <div className="tut-badges">
        <span className={`tb ${b === 0 || next ? 'flash' : ''} ${b === 4 ? 'hit' : ''}`} key={`t${next}`}>타깃 <b>{next ? 17 : 11}</b></span>
        <span className={`tb ${b === 0 || next ? 'flash' : ''} ${b === 3 ? 'hit' : ''}`} key={`f${next}`}>목표 <b>{next ? 4 : 3}층</b></span>
        <span className={`tb round ${next ? 'flash' : ''}`} key={`r${next}`}>ROUND <b>{next ? 2 : 1}</b></span>
      </div>
      <div className="tut-checks">
        {b === 0 && <p>아무 탑이나 하나를 3층 · 11로 만들면 돼요</p>}
        {b >= 3 && b <= 4 && <p className={b === 3 ? 'now' : ''}>블록 3개 = <b>3층</b> {b >= 3 && '✓'}</p>}
        {b === 4 && <p className={b === 4 ? 'now' : ''}>5 + 3 × 2 = <b>11</b> ✓</p>}
        {next && <p className="keep">문제만 바뀌고, <b>탑은 그대로</b> 이어져요</p>}
      </div>
      {X.map((x) => <div key={x} className="tut-col small" style={{ left: x - 42 }} />)}
      {b === 5 && <div className="tut-glow" style={{ left: X[0] - 44, top: BASE - 3 * (H + GAP) - 8 }} />}
      {[B.x2, B.p3, B.m7, B.n2, B.x5, B.n5].map((id) => (
        <Piece key={id} id={id} at={at[id]} cls={`${id === B.n5 && b === 1 ? 'lifted' : ''} ${id === B.n5 && b === 2 ? 'land' : ''} ${b === 5 && tower.includes(id) ? 'win' : ''}`} />
      ))}
      {/* 층수 세기: 아래부터 1층, 2층, 3층 */}
      {b === 3 && tower.map((id, i) => (
        <span key={i} className="tut-floor" style={{ left: X[0] + 26, top: pos(X[0], i).top + 6, animationDelay: `${i * 0.35}s` }}>{i + 1}층</span>
      ))}
      {b === 5 && <div className="tut-burst">성공!</div>}
    </div>
  );
}

// ---------- 5. 도전 & 더 적은 수로 도전 ----------
const D5 = [900, 1000, 1500, 1600, 2000, 800];
function Scene5() {
  const b = useBeats(D5, 5);
  return (
    <div className="tut-stage s5">
      <div className="tut-buzz-row">
        <button type="button" tabIndex={-1} className={`buzzer tut-buzzer ${b === 1 ? 'press' : ''}`} aria-hidden="true"><b className="kor">도전!</b></button>
      </div>
      <div className="tut-players">
        <div className={`tut-p ${b >= 4 ? 'dim' : ''}`}>
          <span className="avatar c0">P1</span>
          {b >= 1 && <span className={`tut-bubble ${b >= 3 ? 'old' : ''}`}>{b === 1 ? '도전!' : '4수!'}</span>}
          {b >= 2 && <small className="tut-mean">4번 옮겨서 만들게요</small>}
        </div>
        <div className={`tut-p ${b >= 4 ? 'win' : ''}`}>
          <span className="avatar c1">P2</span>
          {b >= 3 && <span className="tut-bubble cut">3수로 도전!</span>}
          {b >= 3 && <small className="tut-mean">나는 3번이면 돼요</small>}
        </div>
      </div>
      <p className="tut-sub">{b <= 1 ? '몇 수에 될지 보이면 [도전]' : b === 2 ? 'P1: 4수 만에 만들 수 있다고 선언' : b === 3 ? 'P2: 더 적은 3수로 할 수 있으면 도전 가능' : 'P2가 풀어요 · 정확히 3수로 완성하면 +2'}</p>
    </div>
  );
}

// 자막: 한 단계에 두 줄(문장 하나씩). 핵심 낱말만 형광펜으로
const STEPS = [
  { scene: Scene1, cap: [<><b>보라색은 숫자</b>, 나머지 색은 기호 블록이에요.</>, <>완성된 탑은 <b>맨 위가 숫자</b>, 그 아래는 <b>모두 기호</b>예요.</>] },
  { scene: Scene2, cap: [<>한 탑의 위에서 원하는 만큼 들어 다른 탑에 놓으면 <b>1수</b>예요.</>, <>놓기 전에 든 묶음을 <b>뒤집어서</b> 놓을 수 있고, 이때도 옮기기와 뒤집기를 합쳐 <b>1수</b>로 쳐요.</>] },
  { scene: Scene3, cap: [<>탑은 <b>위에서 아래로</b> 읽어요.</>, <>일반 수식처럼 <b>×를 먼저</b>, 그다음 +와 −를 계산해요.</>] },
  { scene: Scene4, cap: [<><b>목표 층수</b>는 탑의 블록 개수, <b>타깃 넘버</b>는 그 탑을 계산한 값이에요.</>, <><b>어느 탑이든 하나</b>만 둘 다 맞추면 성공! 다음 라운드는 지금 탑 그대로 이어져요.</>] },
  { scene: Scene5, cap: [<>목표 층수와 타깃 넘버를 <b>몇 수 만에</b> 만들 수 있을지 보이면 <b>도전</b>을 누르고 선언해요.</>, <>다른 사람이 <b>더 적은 수</b>로 할 수 있다면 그 사람도 도전할 수 있어요. 가장 적은 수를 부른 사람이 풀어요.</>] },
];

export default function Tutorial({ onClose, onRules }) {
  const [i, setI] = useState(0);
  const done = () => {
    try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch { /* 저장 불가 */ }
    onClose();
  };
  useEffect(() => {
    const h = (e) => {
      if (e.key === 'Escape') done();
      if (e.key === 'ArrowRight') setI((x) => Math.min(STEPS.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  const S = STEPS[i].scene;
  const last = i === STEPS.length - 1;
  return (
    <div className="tut" role="dialog" aria-modal="true" aria-label={`규칙 한눈에 보기 ${i + 1}/${STEPS.length}단계`}>
      <header className="tut-head">
        <span className="tut-step">{i + 1} / {STEPS.length}</span>
        <button className="btn ghost small" onClick={done}>건너뛰기</button>
      </header>
      <div className="tut-cap" aria-live="polite" key={`c${i}`}>{STEPS[i].cap.map((line, k) => <p key={k}>{line}</p>)}</div>
      <div className="tut-stage-wrap" key={`s${i}`}><S /></div>
      <footer className="tut-foot">
        <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>이전</button>
        <span className="tut-dots" aria-hidden="true">{STEPS.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</span>
        {last
          ? <button className="btn primary" onClick={done}>바로 시작하기</button>
          : <button className="btn primary" onClick={() => setI(i + 1)}>다음</button>}
      </footer>
      {last && onRules && <button className="link tut-more" onClick={() => { done(); onRules(); }}>자세한 규칙 보기</button>}
    </div>
  );
}
