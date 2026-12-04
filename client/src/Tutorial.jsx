import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Block } from './Block.jsx';

// 시각적 튜토리얼 (음성 없음): 자막 카드 1~2줄 + 진짜 블록이 움직이는 무대.
// 게임 전문가 회의(FTUE·UX 라이팅·모션·첫 플레이어 검수)에서 정한 원칙:
// - 목표를 먼저, 한 단계에 한 개념, 같은 예시(타깃 넘버 13, 목표 층수 3층)를 끝까지
// - 손가락으로 볼 곳을 짚고, 마지막 정답 상태에서 머문 뒤 조용히 다시 시작, 두 바퀴 뒤 멈추고 [다시 보기]
// - 직접 한 번 해 보는 단계(블록 하나 옮겨 완성)
// 용어: 숫자 블록 / 기호 블록 / 탑 / 층 / 수 / 타깃 넘버 / 목표 층수 / 도전 / 완성

const B = { n2: 0, n3: 1, n5: 2, n7: 3, p2: 4, p3: 5, m3: 9, m7: 11, x2: 12, x3: 13, x5: 14 };
const SW = 300, SH = 280;            // 무대 좌표 (화면 크기에 맞춰 통째로 확대)
const W = 80, H = 34, GAP = 5, BASE = 250;
const pos = (cx, i) => ({ left: cx - W / 2, top: BASE - (i + 1) * (H + GAP) });
const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const TUTORIAL_KEY = 'tower.tutorialDone';

/** 박자 재생: 마지막 박자에서 머문 뒤 살짝 사라졌다가 처음부터. 두 바퀴 뒤엔 마지막에서 멈춤 */
function useBeats(durations, loops) {
  const [beat, setBeat] = useState(0);
  const [round, setRound] = useState(0);
  const [fade, setFade] = useState(false); // 다시 시작할 때 무대를 잠깐 감춤(블록이 거꾸로 날아가지 않게)
  const [snap, setSnap] = useState(false); // 전환 없이 제자리로
  const stopped = round >= loops;
  useEffect(() => {
    if (stopped) return undefined;
    const last = beat === durations.length - 1;
    const timers = [];
    timers.push(setTimeout(() => {
      if (!last) { setBeat(beat + 1); return; }
      if (round + 1 >= loops) { setRound(round + 1); return; }
      setFade(true);
      timers.push(setTimeout(() => {
        setSnap(true); setBeat(0); setRound(round + 1);
        timers.push(setTimeout(() => { setSnap(false); setFade(false); }, 80));
      }, 280));
    }, durations[beat] * (round === 0 ? 1.1 : 1)));
    return () => timers.forEach(clearTimeout);
  }, [beat, round, stopped, durations, loops]);
  const replay = () => { setSnap(true); setBeat(0); setRound(0); setTimeout(() => setSnap(false), 80); };
  return { beat, fade, snap, stopped, replay };
}

/** 위치가 정해진 블록 (자리만 바꾸면 미끄러지듯 이동) */
function Piece({ id, at, cls = '' }) {
  return <Block id={id} className={`tut-piece ${cls}`} style={{ ...at, width: W, '--block-h': `${H}px` }} />;
}
/** 볼 곳을 짚는 손가락 */
function Hand({ at, press }) {
  if (!at) return null;
  return <span className={`tut-hand ${press ? 'press' : ''}`} style={at} aria-hidden="true">👆</span>;
}
/** 무대 위쪽의 짧은 상태 글 */
function Tag({ children, tone = '' }) {
  return children ? <p className={`tut-tag ${tone}`} key={String(children)}>{children}</p> : null;
}
function Col({ x, h = 200 }) { return <div className="tut-col" style={{ left: x - 50, height: h }} />; }
function Badges({ hit }) {
  return (
    <div className="tut-badges">
      <span className={`tb ${hit === 't' ? 'hit' : ''}`}>타깃 넘버 <b>13</b></span>
      <span className={`tb ${hit === 'f' ? 'hit' : ''}`}>목표 층수 <b>3층</b></span>
    </div>
  );
}

// ---------- 1. 목표: 탑 하나를 목표 층수로, 타깃 넘버가 되게 ----------
const D1 = [1300, 1500, 1400, 1500, 2400];
function Scene1({ play }) {
  const b = play.beat;
  const X = 150;
  const tower = [B.n5, B.x2, B.p3]; // 위에서부터
  return (
    <>
      <Badges hit={b === 1 ? 'f' : b === 2 ? 't' : null} />
      <Col x={X} />
      {tower.map((id, k) => <Piece key={id} id={id} at={pos(X, 2 - k)} cls={b >= 4 ? 'win' : b === 3 ? (k === 0 ? 'scan' : 'pair') : ''} />)}
      {b === 3 && <span className="tut-why" style={{ left: X - 148, top: pos(X, 2).top + 6 }}>숫자 블록 →</span>}
      {b === 1 && [0, 1, 2].map((i) => <span key={i} className="tut-floor" style={{ left: X + 46, top: pos(X, i).top + 8, animationDelay: `${i * 0.3}s` }}>{i + 1}층</span>)}
      {b >= 2 && <span className="tut-eq" style={{ left: X + 48, top: pos(X, 1).top + 2 }}>= 13</span>}
      <Tag tone={b >= 4 ? 'ok' : ''}>{['만들 숫자와 높이를 확인해요', '목표 층수는 3층! ✓', '계산값은 13! ✓', '탑 모양도 맞아야 해요 ✓', '높이·모양·계산값 모두 맞아요! 완성!'][b]}</Tag>
    </>
  );
}

// ---------- 2. 탑 모양과 읽는 법 ----------
const D2 = [1000, 800, 800, 900, 1400, 1300, 2600];
function Scene2({ play }) {
  const b = play.beat;
  const X = 100;
  const ok = [B.n5, B.x2, B.p3];          // 위에서부터
  const bad = [B.x2, B.p3, B.n5];         // 숫자 블록이 맨 아래로
  const wrong = b >= 5;
  const tower = wrong ? bad : ok;
  const tokens = ['5', '× 2', '+ 3'];
  return (
    <>
      <Col x={X} />
      {[B.n5, B.x2, B.p3].map((id) => {
        const k = tower.indexOf(id);
        return <Piece key={id} id={id} at={pos(X, 2 - k)}
          cls={`${!wrong && b >= 1 && b <= 3 && k === b - 1 ? 'scan' : ''} ${wrong && id === B.n5 && b >= 6 ? 'bad' : ''} ${b === 4 ? 'win' : ''}`} />;
      })}
      {!wrong && b >= 1 && b <= 3 && <span className="tut-order" style={{ left: X - 74, top: pos(X, 2 - (b - 1)).top + 4 }}>{['①', '②', '③'][b - 1]}</span>}
      <div className="tut-expr" style={{ left: X + 56, top: 120 }}>
        {!wrong && b >= 1 && tokens.slice(0, Math.min(b, 3)).map((t, i) => <span key={i} className="tok in">{t}</span>)}

        {wrong && b >= 6 && <span className="tok no">✕</span>}
      </div>
      <Tag tone={b === 4 ? 'ok' : b >= 6 ? 'no' : ''}>{
        ['맨 위에는 숫자 블록!', '① 숫자부터 시작해요', '② 그 아래에는 기호만!', '③ 위에서 아래로 읽어요', '5 × 2 + 3', '숫자 블록이 아래에 있으면?', '숫자 블록은 맨 위에만! (기호가 없어서)'][b]
      }</Tag>
    </>
  );
}

// ---------- 3. × 먼저 ----------
const D3 = [1000, 1300, 1300, 1200, 2600];
function Scene3({ play }) {
  const b = play.beat;
  const X = 70;
  const tower = [B.n5, B.p3, B.x2];
  let expr;
  if (b === 0) expr = <span className="tok">5 + 3 × 2</span>;
  else if (b === 1) expr = <><span className="tok">5 +</span><span className="tok grp">3 × 2</span></>;
  else if (b === 2) expr = <><span className="tok">5 +</span><span className="tok merged">6</span></>;
  else expr = <><span className="tok">5 + 6 =</span><span className="tok result">11</span></>;
  return (
    <>
      <Col x={X} />
      {tower.map((id, k) => <Piece key={id} id={id} at={pos(X, 2 - k)} cls={b === 1 && k >= 1 ? 'pair' : ''} />)}
      <div className="tut-expr big" style={{ left: X + 56, top: 128 }}>{expr}</div>
      <Tag tone={b >= 4 ? 'ok' : ''}>{['이 탑의 계산값은 얼마일까요?', '×를 먼저 계산해요!', '3 × 2 = 6 ✓', '이제 5 + 6을 계산해요!', '계산값은 11!'][b]}</Tag>
    </>
  );
}

// ---------- 4. 1수: 1개 옮기기 / 여러 개를 뒤집어 옮기기 / 같은 탑에서 뒤집기 — 모두 1수 ----------
// 박자: 0 손가락 → 1 +2 들기 → 2 놓기(1수) → 3 머묾 → 4 아래 블록 눌러 2개 선택 → 5 뒤집기 → 6 옮기기 → 7 놓기(2수) → 8 머묾 → 9 제자리 뒤집기 → 10 놓기(3수) → 11 머묾
const D4 = [900, 600, 800, 1300, 900, 1000, 800, 700, 1300, 1100, 600, 2400];
function Scene4({ play }) {
  const { beat: b, snap } = play;
  const A = 78, Bx = 222;
  const lift = 54;
  // 1) +2 한 개
  const p2 = b <= 0 ? pos(A, 3) : b === 1 ? { ...pos(A, 3), top: pos(A, 3).top - lift } : pos(Bx, 1);
  // 2) ×5·7 두 개 묶음 (위에서부터 ×5, 7)
  const grpH = 2 * H + GAP;
  const g = b <= 3 ? { left: A - W / 2, top: pos(A, 2).top }
    : b <= 5 ? { left: A - W / 2, top: pos(A, 2).top - lift }
      : b === 6 ? { left: Bx - W / 2, top: pos(Bx, 3).top - lift }
        : b === 9 ? { left: Bx - W / 2, top: pos(Bx, 3).top - 30 }
          : { left: Bx - W / 2, top: pos(Bx, 3).top };
  const flipped = b >= 5 && b <= 8; // 9~에서 제자리 뒤집기로 다시 원래 순서
  const count = b >= 10 ? 3 : b >= 7 ? 2 : b >= 2 ? 1 : 0;
  const hand = b === 0 ? { left: A + 8, top: pos(A, 3).top + 14 }
    : b === 4 ? { left: A + 8, top: pos(A, 1).top + 14 }
      : b === 9 ? { left: Bx + 8, top: pos(Bx, 2).top + 14 } : null;
  return (
    <>
      <Col x={A} /><Col x={Bx} />
      <Piece id={B.m3} at={pos(A, 0)} />
      <Piece id={B.x3} at={pos(Bx, 0)} />
      <Piece id={B.p2} at={p2} cls={`${b === 1 ? 'lifted' : ''} ${b === 2 ? 'land' : ''}`} />
      <div className={`tut-group ${(b >= 4 && b <= 6) || b === 9 ? 'lifted' : ''} ${flipped ? 'flipped' : ''} ${b === 7 || b === 10 ? 'land' : ''} ${snap ? 'no-anim' : ''}`}
        style={{ ...g, width: W, height: grpH }}>
        {[B.x5, B.n7].map((id) => <Block key={id} id={id} className={`tut-gb ${b === 4 ? 'sel' : ''}`} style={{ width: W, '--block-h': `${H}px` }} />)}
      </div>
      <Hand at={hand} press={b === 0 || b === 4 || b === 9} />
      {(b === 5 || b === 9) && <span className="tut-flipmark" style={{ left: (b === 5 ? A : Bx) + 46, top: g.top + 10 }}>⇅</span>}
      <div className="tut-count">수 <b key={count} className={count ? 'bump' : ''}>{count}</b></div>
      <Tag tone={b === 2 || b === 3 || b === 7 || b === 8 || b >= 10 ? 'ok' : ''}>{[
        '맨 위 블록 1개를 선택해요', '다른 탑으로 옮겨요', '블록 1개 옮기기 = 1수', '블록 1개 옮기기 = 1수',
        '아래쪽 블록을 누르면 그 위까지 함께 선택돼요', '놓기 전에 순서를 뒤집어요', '다른 탑 위로 옮겨요', '2개를 뒤집어 옮겨도 = 1수', '2개를 뒤집어 옮겨도 = 1수',
        '같은 탑에서 뒤집기만 해도', '= 1수', '어떻게 옮겨도 한 번이면 1수!',
      ][b]}</Tag>
    </>
  );
}

// ---------- 5. 직접 해 보기 ----------
function Scene5({ onSolved, scale }) {
  const L = 92, R = 212;
  const [done, setDone] = useState(false);
  const [drag, setDrag] = useState(null); // {dx, dy}
  const [picked, setPicked] = useState(false);
  const [miss, setMiss] = useState(0);
  const start5 = pos(R, 1);
  const place = (ok) => {
    setDrag(null); setPicked(false);
    if (ok) { setDone(true); onSolved(); } else setMiss((m) => m + 1);
  };
  const onDown = (e) => {
    if (done) return;
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const mv = (ev) => {
      const dx = (ev.clientX - x0) / scale, dy = (ev.clientY - y0) / scale;
      if (Math.hypot(dx, dy) > 6) moved = true;
      if (moved) setDrag({ dx, dy });
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      if (!moved) { setDrag(null); setPicked((p) => !p); return; }
      const dx = (ev.clientX - x0) / scale;
      place(start5.left + W / 2 + dx < (L + R) / 2); // 왼쪽 탑 쪽에 놓으면 성공
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  const at5 = done ? pos(L, 2) : drag ? { left: start5.left + drag.dx, top: start5.top + drag.dy } : picked ? { ...start5, top: start5.top - 20 } : start5;
  return (
    <>
      <Badges />
      <button type="button" className="tut-col tut-drop" style={{ left: L - 50, height: 200 }} aria-label="왼쪽 탑에 놓기"
        onClick={() => { if (picked) place(true); }} />
      <button type="button" className="tut-col tut-drop" style={{ left: R - 50, height: 200 }} aria-label="오른쪽 탑"
        onClick={() => { if (picked) place(false); }} />
      <Piece id={B.x2} at={pos(L, 1)} cls={done ? 'win' : ''} />
      <Piece id={B.p3} at={pos(L, 0)} cls={done ? 'win' : ''} />
      <Piece id={B.m7} at={pos(R, 0)} />
      <Block id={B.n5} key={`m${miss}`} className={`tut-piece tut-me ${drag ? 'dragging' : ''} ${picked ? 'lifted' : ''} ${done ? 'win land' : ''} ${miss ? 'back' : ''}`}
        style={{ ...at5, width: W, '--block-h': `${H}px` }} onPointerDown={onDown} role="button" aria-label="숫자 블록 5. 끌어서 왼쪽 탑 위에 놓으세요" />
      {!done && !drag && !picked && <span className="tut-hand guide" style={{ left: start5.left + W / 2, top: start5.top + 16 }} aria-hidden="true">👆</span>}
      {done && <span className="tut-eq" style={{ left: L + 46, top: pos(L, 1).top + 2 }}>= 13</span>}
      <Tag tone={done ? 'ok' : miss && !picked ? 'no' : ''}>{done ? '완성! 1수 만에 타깃 넘버 13을 만들었어요!' : picked ? '왼쪽 탑을 눌러 블록을 옮겨요!' : miss ? '여기에는 놓을 수 없어요. 왼쪽 탑에 놓아 보세요' : '5를 누르고 왼쪽 탑을 누르세요 (끌어도 돼요)'}</Tag>
    </>
  );
}

// ---------- 6. 여럿이 할 때: 도전 ----------
const D6 = [1000, 1000, 1300, 1500, 2800];
function Scene6({ play }) {
  const b = play.beat;
  return (
    <>
      <div className="tut-buzz-row">
        <span className={`buzzer tut-buzzer ${b === 1 ? 'press' : ''}`} aria-hidden="true"><b className="kor">도전</b></span>
      </div>
      {b <= 1 && <span className={`tut-hand ${b === 1 ? 'press' : ''}`} style={{ left: 150, top: 92 }} aria-hidden="true">👆</span>}
      <div className="tut-players">
        <div className={`tut-p ${b >= 4 ? 'dim' : ''}`}>
          <span className="avatar c0">P1</span>
          {b >= 2 && <span className={`tut-bubble ${b >= 3 ? 'old' : ''}`}>4수!</span>}
        </div>
        <div className={`tut-p ${b >= 4 ? 'win' : ''}`}>
          <span className="avatar c1">P2</span>
          {b >= 3 && <span className="tut-bubble cut">3수!</span>}
        </div>
      </div>
      <Tag tone={b >= 4 ? 'ok' : ''}>{['몇 수면 완성할 수 있을까요?', '[도전]을 누르고 수를 선언해요!', 'P1: 4수면 완성할 수 있어요!', 'P2: 나는 3수로 도전할게요!', 'P2가 도전! 정확히 3수를 써서 완성하면 점수를 얻어요!'][b]}</Tag>
    </>
  );
}

const STEPS = [
  { scene: Scene1, beats: D1, cap: [<><b>4개 탑 중 하나</b>를 <b>목표 층수</b>로 쌓고,</>, <>모양이 맞고 계산값이 <b>타깃 넘버</b>와 같으면 완성!</>] },
  { scene: Scene2, beats: D2, cap: [<>맨 위에는 <b>숫자 블록 하나</b>! 그 아래에는 <b>기호 블록만</b> 놓아요.</>, <>탑은 <b>위에서 아래로</b> 읽어요.</>] },
  { scene: Scene3, beats: D3, cap: [<>계산할 때는 <b>×를 먼저</b> 해요.</>, <>3 × 2를 먼저 계산하면 5 + 6 = <b>11</b>!</>] },
  { scene: Scene4, beats: D4, cap: [<>한 탑의 맨 위에서 원하는 개수만큼 옮기면 <b>1수</b>!</>, <>순서를 <b>뒤집어</b> 옮겨도, 같은 탑에서 뒤집기만 해도 1수예요.</>] },
  { scene: Scene5, interactive: true, cap: [<>직접 해 볼까요?</>, <>숫자 블록 <b>5</b>를 왼쪽 탑 위에 올려 타깃 넘버 <b>13</b>을 만들어요!</>] },
  { scene: Scene6, beats: D6, cap: [<>여럿이 할 때는 몇 수면 완성할지 정해 <b>[도전]</b>을 눌러요!</>, <>다른 사람이 <b>더 적은 수</b>를 선언하면 그 사람이 도전해요!</>] },
];

/** 무대를 화면 크기에 맞춰 확대 */
function useStageScale(ref) {
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      const r = el.getBoundingClientRect();
      setK(Math.max(0.7, Math.min(1.7, (r.width - 16) / SW, (r.height - 8) / SH)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return k;
}

function Stage({ step, k, onSolved }) {
  const S = step.scene;
  const play = useBeats(step.beats || [1000], step.interactive ? 0 : 1);
  return (
    <div className="tut-stage-box" style={{ width: SW * k, height: SH * k }}>
      <div className={`tut-stage ${play.fade ? 'fade' : ''} ${play.snap ? 'no-anim' : ''}`} style={{ transform: `scale(${k})` }}>
        <S play={play} onSolved={onSolved} scale={k} />
      </div>
      {!step.interactive && play.stopped && <button className="btn small tut-replay" onClick={play.replay}>↻ 다시 보기</button>}
    </div>
  );
}

export default function Tutorial({ onClose, onRules }) {
  const [i, setI] = useState(0);
  const [solved, setSolved] = useState(false);
  const wrapRef = useRef(null);
  const k = useStageScale(wrapRef);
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
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const waiting = step.interactive && !solved;
  return (
    <div className="tut" role="dialog" aria-modal="true" aria-label={`규칙 한눈에 보기 ${i + 1}/${STEPS.length}단계`}>
      <header className="tut-head">
        <span className="tut-step">{i + 1} / {STEPS.length}</span>
        <button className="btn ghost small" onClick={done}>건너뛰기</button>
      </header>
      <div className="tut-cap" aria-live="polite" key={`c${i}`}>{step.cap.map((line, n) => <p key={n}>{line}</p>)}</div>
      <div className="tut-stage-wrap" ref={wrapRef}>
        <Stage key={i} step={step} k={k} onSolved={() => setSolved(true)} />
      </div>
      <footer className="tut-foot">
        <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>이전</button>
        <span className="tut-dots" aria-hidden="true">{STEPS.map((_, n) => <i key={n} className={n === i ? 'on' : ''} />)}</span>
        {last
          ? <button className="btn primary" onClick={done}>바로 시작하기</button>
          : <button className={`btn ${waiting ? '' : 'primary'}`} onClick={() => setI(i + 1)}>{waiting ? '넘어가기' : '다음'}</button>}
      </footer>
      {last && onRules && <button className="link tut-more" onClick={() => { done(); onRules(); }}>자세한 규칙 보기 (시간·점수·승리 조건)</button>}
    </div>
  );
}
