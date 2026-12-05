import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Block } from './Block.jsx';

// 시각적 튜토리얼 (음성 없음)
// - 단계마다 설명을 하나씩: [다음]을 눌러야 다음 설명·모션으로 넘어감 (자동으로 넘어가지 않음)
// - 글은 위쪽 자막 카드 한 곳에만. 무대 안에는 블록·수식·손가락만 (글이 버튼·배지를 가리지 않게)
// - 같은 예시(타깃 넘버 13, 목표 층수 3층)를 끝까지
// 용어: 숫자 블록(보라) / 기호 블록(노랑·빨강·초록) / 탑 / 층 / 수 / 타깃 넘버 / 목표 층수 / 도전 / 우선권 / 완성

const B = { n2: 0, n3: 1, n5: 2, n7: 3, p2: 4, p3: 5, m3: 9, m7: 11, x2: 12, x3: 13, x5: 14 };
const SW = 300, SH = 280;            // 무대 좌표 (화면 크기에 맞춰 통째로 확대)
const W = 80, H = 34, GAP = 5;
const posAt = (cx, i, { w = W, h = H, gap = GAP, base = 236 } = {}) => ({ left: cx - w / 2, top: base - (i + 1) * (h + gap) });
const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const TUTORIAL_KEY = 'tower.tutorialDone';

/** 한 설명 안의 짧은 모션 순서: 한 번만 재생하고 마지막 모습에서 멈춤 */
function useBeats(durs) {
  const [st, setSt] = useState({ d: durs, b: 0 });
  const b = st.d === durs ? st.b : 0;
  useEffect(() => {
    if (!durs || b >= durs.length - 1) return undefined;
    const t = setTimeout(() => setSt({ d: durs, b: b + 1 }), durs[b]);
    return () => clearTimeout(t);
  }, [durs, b]);
  if (durs && reduce()) return durs.length - 1;
  return b;
}

function Piece({ id, at, w = W, h = H, cls = '', ...rest }) {
  return <Block id={id} className={`tut-piece ${cls}`} style={{ ...at, width: w, '--block-h': `${h}px` }} {...rest} />;
}
function Hand({ at, tap = true }) {
  if (!at) return null;
  return <span className={`tut-hand ${tap ? 'tap' : ''}`} style={at} aria-hidden="true">👆</span>;
}
/** 탑 자리 (base = 맨 아래 블록의 바닥) */
function Col({ x, w = 100, h = 200, base = 236, cls = '', ...rest }) {
  const Tag = rest.onClick ? 'button' : 'div';
  return <Tag type={rest.onClick ? 'button' : undefined} className={`tut-col ${cls}`} style={{ left: x - w / 2, width: w, top: base + 8 - h, height: h, bottom: 'auto' }} {...rest} />;
}
function Badges({ hit }) {
  return (
    <div className="tut-badges">
      <span className={`tb ${hit === 't' || hit === 'both' ? 'hit' : ''}`}>타깃 넘버 <b>13</b></span>
      <span className={`tb ${hit === 'f' || hit === 'both' ? 'hit' : ''}`}>목표 층수 <b>3층</b></span>
    </div>
  );
}
/** 블록에서 숫자가 날아와 수식이 만들어짐 → 마지막에 = 결과 */
function Expr({ x, y, parts, result, delay = 0 }) {
  const step = 0.45;
  return (
    <div className="tut-fx" style={{ left: x, top: y }}>
      <div className="row">
        {parts.map((p, n) => (
          <span key={n} className="fly" style={{ '--fx': `${p.dx}px`, '--fy': `${p.dy}px`, animationDelay: `${delay + n * step}s` }}>{p.t}</span>
        ))}
      </div>
      <div className="row res" style={{ animationDelay: `${delay + parts.length * step + 0.1}s` }}>= <b>{result}</b></div>
    </div>
  );
}

// ---------- 1. 목표: 탑 4개 중 하나 → 타깃 넘버 → 목표 층수 → 완성 ----------
const SMALL = { w: 56, h: 26, gap: 4, base: 236 };
const T1 = [[B.m7, B.n2], [B.p3, B.x2, B.n5], [B.x3, B.n7], [B.p2]]; // 탑마다 아래에서부터
const XS = [42, 114, 186, 258];
function Scene1({ sub }) {
  const big = sub >= 1;
  const X = 78;
  return (
    <>
      {big && <Badges hit={sub === 1 ? 't' : sub === 2 ? 'f' : 'both'} />}
      {T1.map((tw, t) => {
        const chosen = t === 1;
        const gone = big && !chosen;
        return (
          <React.Fragment key={t}>
            <Col x={chosen && big ? X : XS[t]} w={chosen && big ? 100 : 66} h={chosen && big ? 150 : 140} cls={`${gone ? 'gone' : ''} ${chosen && !big ? 'pick' : ''}`} />
            {tw.map((id, i) => {
              const o = chosen && big ? { base: 236 } : SMALL;
              return <Piece key={id} id={id} at={posAt(chosen && big ? X : XS[t], i, o)} w={o.w || W} h={o.h || H}
                cls={`${gone ? 'gone' : ''} ${sub >= 3 && chosen ? 'win' : ''}`} />;
            })}
          </React.Fragment>
        );
      })}
      {!big && <span className="tut-pin" style={{ left: XS[1], top: 54 }}>이 탑 하나만!</span>}
      {!big && <span className="tut-num4" style={{ left: 0, right: 0, top: 14 }}>탑 <b>4개</b></span>}
      {big && <Expr x={136} y={98} result="13"
        parts={[{ t: '5', dx: -66, dy: 21 }, { t: '× 2', dx: -100, dy: 60 }, { t: '+ 3', dx: -150, dy: 99 }]} />}
      {sub >= 2 && [0, 1, 2].map((i) => (
        <span key={i} className="tut-floor" style={{ left: 2, top: posAt(X, i).top + 8, animationDelay: `${i * 0.4}s` }}>{i + 1}층</span>
      ))}
      {sub >= 3 && <span className="tut-done" style={{ left: 136, top: 188 }}>완성!</span>}
    </>
  );
}

// ---------- 2. 탑 모양: 숫자 블록(보라)은 꼭 맨 위 ----------
const D2c = [700, 900, 1];
function Scene2({ sub, beat }) {
  const X = 96;
  const wrong = sub === 2 && beat >= 1;
  const order = wrong ? [B.x2, B.p3, B.n5] : [B.n5, B.x2, B.p3]; // 위에서부터
  return (
    <>
      <Col x={X} cls={wrong && beat >= 2 ? 'bad' : ''} />
      {[B.n5, B.x2, B.p3].map((id) => {
        const k = order.indexOf(id);
        let cls = '';
        if (sub === 0 && id === B.n5) cls = 'scan';
        if (sub === 1 && id !== B.n5) cls = 'pair';
        if (wrong && beat >= 2 && id === B.n5) cls = 'bad';
        return <Piece key={id} id={id} at={posAt(X, 2 - k)} cls={cls} />;
      })}
      {sub === 0 && <span className="tut-why" style={{ left: X + 50, top: posAt(X, 2).top + 2 }}>← 숫자 블록(보라)<small>꼭 맨 위에!</small></span>}
      {sub === 1 && <span className="tut-why" style={{ left: X + 50, top: posAt(X, 1).top + 10 }}>← 기호 블록<small>노랑·빨강·초록</small></span>}
      {wrong && beat >= 2 && <>
        <span className="tut-x" style={{ left: X + 66, top: posAt(X, 0).top - 14 }}>✕</span>
        <span className="tut-why no" style={{ left: X + 50, top: posAt(X, 0).top + 40 }}>숫자 블록이 아래에!</span>
      </>}
    </>
  );
}

// ---------- 3. 계산: 위에서 아래로, ×는 먼저 ----------
function Scene3() {
  const X = 78;
  return (
    <>
      <Col x={X} />
      {[B.n5, B.p3, B.x2].map((id, k) => <Piece key={id} id={id} at={posAt(X, 2 - k)} />)}
      <Expr x={134} y={98} result="11"
        parts={[{ t: '5', dx: -66, dy: 21 }, { t: '+ (3', dx: -96, dy: 60 }, { t: '× 2)', dx: -150, dy: 99 }]} />
    </>
  );
}

// ---------- 4. 1수로 치는 3가지: 옮기기 / 뒤집어 옮기기 / 제자리 뒤집기 ----------
const BASE4 = 200;
const BAR = 222;
const BTN = {
  inplace: { l: 34, w: 126, t: '제자리 뒤집기' }, putdown: { l: 168, w: 98, t: '내려놓기' },
  flip: { l: 20, w: 100, t: '⇅ 뒤집기' }, cancel: { l: 128, w: 66, t: '취소' }, ok: { l: 202, w: 78, t: '확정' },
  cancel2: { l: 72, w: 70, t: '취소' }, ok2: { l: 150, w: 78, t: '확정' },
};
const D4 = { move: [1100, 1100, 1100, 1], flip: [1100, 1100, 1100, 1100, 1], inplace: [1100, 1100, 1100, 1] };
const btnHand = (k) => ({ left: BTN[k].l + BTN[k].w / 2, top: BAR + 18 });

function MiniBar({ keys, hint, on = [] }) {
  return (
    <div className="tut-bar">
      {keys.map((k) => (
        <span key={k} className={`tb-btn ${k.startsWith('ok') ? 'primary' : ''} ${hint === k ? 'hint' : ''} ${on.includes(k) ? 'on' : ''}`}
          style={{ left: BTN[k].l, width: BTN[k].w }}>{BTN[k].t}</span>
      ))}
    </div>
  );
}

function Scene4({ kind, beat: b }) {
  const A = 80, R = 220;
  const last = D4[kind].length - 1;
  const landed = b === last;
  const sel = b >= 1 && !landed;
  const dest = kind === 'inplace' ? (b >= 2 ? 'A' : null) : (b >= 2 ? 'R' : null);
  const flipped = kind === 'flip' ? b >= 3 : kind === 'inplace' ? b >= 2 : false;
  const atR = kind !== 'inplace' && (dest === 'R' || landed);
  const gTop = posAt(A, 2, { base: BASE4 }).top - (sel ? 22 : 0);
  const g = { left: (atR ? R : A) - W / 2, top: gTop };
  let keys = [], hint = null, hand = null;
  if (b === 0) hand = { left: A + 12, top: posAt(A, 1, { base: BASE4 }).top + 10 };
  if (sel && !dest) { keys = ['inplace', 'putdown']; }
  if (sel && dest === 'R') keys = ['flip', 'cancel', 'ok'];
  if (sel && dest === 'A') keys = ['cancel2', 'ok2'];
  if (kind === 'move') {
    if (b === 1) hand = { left: R + 12, top: 120 };
    if (b === 2) { hint = 'ok'; hand = btnHand('ok'); }
  } else if (kind === 'flip') {
    if (b === 1) hand = { left: R + 12, top: 120 };
    if (b === 2) { hint = 'flip'; hand = btnHand('flip'); }
    if (b === 3) { hint = 'ok'; hand = btnHand('ok'); }
  } else {
    if (b === 1) { hint = 'inplace'; hand = btnHand('inplace'); }
    if (b === 2) { hint = 'ok2'; hand = btnHand('ok2'); }
  }
  return (
    <>
      <Col x={A} h={170} base={BASE4} />
      <Col x={R} h={170} base={BASE4} cls={kind !== 'inplace' && b === 1 ? 'target' : ''} />
      <Piece id={B.m3} at={posAt(A, 0, { base: BASE4 })} />
      <Piece id={B.x5} at={posAt(R, 0, { base: BASE4 })} />
      <div className={`tut-group ${sel ? 'lifted' : ''} ${flipped ? 'flipped' : ''} ${landed ? 'land' : ''}`} style={{ ...g, width: W, height: 2 * H + GAP }}>
        {[B.p2, B.x3].map((id) => <Block key={id} id={id} className={`tut-gb ${sel ? 'sel' : ''}`} style={{ width: W, '--block-h': `${H}px` }} />)}
      </div>
      {keys.length > 0 && <MiniBar keys={keys} hint={hint} on={flipped && kind === 'flip' ? ['flip'] : []} />}
      {!sel && !landed && <p className="tut-bar-note">블록을 눌러 골라요</p>}
      {landed && <p className="tut-bar-note ok">1수!</p>}
      <div className="tut-count">수 <b key={landed ? 1 : 0} className={landed ? 'bump' : ''}>{landed ? 1 : 0}</b></div>
      <Hand at={hand} />
    </>
  );
}
const Scene4a = (p) => <Scene4 kind="move" {...p} />;
const Scene4b = (p) => <Scene4 kind="flip" {...p} />;
const Scene4c = (p) => <Scene4 kind="inplace" {...p} />;

// ---------- 5. 직접 해 보기: 누르기 → 탑 누르기 → 뒤집기 → 확정 ----------
const B5 = [B.n5, B.x2, B.p3]; // 오른쪽 탑, 아래에서부터 (위에서 읽으면 +3 ×2 5 → 모양이 틀림)
function Scene5({ onSolved, setGuide }) {
  const L = 80, R = 220;
  const o = { base: BASE4 };
  const [sel, setSel] = useState(0);
  const [dest, setDest] = useState(false);
  const [flip, setFlip] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const [miss, setMiss] = useState(0);

  let guide;
  if (done) guide = <>완성! <b>1수</b> 만에 타깃 넘버 <b>13</b>, 목표 층수 <b>3층</b>을 만들었어요!</>;
  else if (err === 'count') guide = <>3층이 되려면 <b>3개</b>를 모두 옮겨야 해요. 맨 아래 <b>5</b>를 눌러 보세요.</>;
  else if (err === 'shape') guide = <>숫자 블록(보라)이 맨 아래에 있어요! <b>[⇅ 뒤집기]</b>로 맨 위에 올려요.</>;
  else if (!sel) guide = <>맨 아래 <b>5</b>를 눌러요. 그 위 블록까지 <b>3개</b>가 함께 골라져요.</>;
  else if (!dest) guide = sel === 3 ? <>왼쪽 <b>빈 탑</b>을 눌러 옮길 곳을 정해요.</> : <>이번엔 <b>3개</b>를 모두 옮겨야 해요. 맨 아래 <b>5</b>를 눌러 보세요.</>;
  else if (!flip && sel >= 2) guide = <>숫자 블록(보라)이 맨 위로 오게 <b>[⇅ 뒤집기]</b>를 눌러요.</>;
  else guide = <>이제 <b>[확정]</b>을 누르면 <b>1수</b>!</>;
  const gKey = `${done}-${err}-${sel}-${dest}-${flip}`;
  useEffect(() => { setGuide(guide); }, [gKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (idx) => {
    if (done) return;
    const n = 3 - idx;
    setErr(''); setDest(false); setFlip(false);
    setSel(sel === n && !dest ? 0 : n);
  };
  const confirm = () => {
    if (sel < 3) { setErr('count'); setSel(0); setDest(false); setFlip(false); return; }
    if (!flip) { setErr('shape'); setMiss((m) => m + 1); return; }
    setErr(''); setDone(true); onSolved();
  };
  const posOf = (idx) => {
    if (done) return posAt(L, 2 - idx, o);
    const moving = sel && idx >= 3 - sel;
    if (!moving) return posAt(R, idx, o);
    const j = idx - (3 - sel);
    if (dest) { const p = posAt(L, flip ? sel - 1 - j : j, o); return { ...p, top: p.top - 22 }; }
    const p = posAt(R, idx, o);
    return { ...p, top: p.top - 22 };
  };
  let hand = null;
  if (!done) {
    if (!sel || (sel < 3 && !dest)) hand = { left: R + 12, top: posAt(R, 0, o).top + (sel ? -12 : 10) };
    else if (!dest) hand = { left: L + 12, top: 120 };
    else if (!flip && sel >= 2) hand = btnHand('flip');
    else hand = btnHand('ok');
  }
  return (
    <>
      <Badges hit={done ? 'both' : null} />
      <Col x={L} h={170} base={BASE4} cls={`tut-drop ${sel === 3 && !dest && !done ? 'target' : ''}`} aria-label="왼쪽 빈 탑"
        onClick={() => { if (sel && !dest && !done) { setErr(''); setDest(true); } }} />
      {!done && !dest && <span className="tut-empty" style={{ left: L - 50, top: 120 }}>빈 탑</span>}
      <Col x={R} h={170} base={BASE4} cls="tut-drop" aria-label="오른쪽 탑" onClick={() => { if (dest) { setDest(false); setFlip(false); } }} />
      {B5.map((id, idx) => (
        <Piece key={`${id}-${err === 'shape' ? miss : 0}`} id={id} at={posOf(idx)} role="button" aria-label={`${idx + 1}층 블록 누르기`}
          cls={`tut-me ${sel && idx >= 3 - sel && !done ? 'lifted sel' : ''} ${done ? 'win' : ''} ${err === 'shape' && dest ? 'back' : ''}`}
          onClick={() => { if (!dest) pick(idx); }} />
      ))}
      {!done && sel > 0 && (
        <div className="tut-bar live">
          {dest ? <>
            {sel >= 2 && <button type="button" className={`tb-btn ${flip ? 'on' : ''} ${!flip ? 'hint' : ''}`} style={{ left: BTN.flip.l, width: BTN.flip.w }} onClick={() => { setErr(''); setFlip(!flip); }}>⇅ 뒤집기</button>}
            <button type="button" className="tb-btn" style={{ left: BTN.cancel.l, width: BTN.cancel.w }} onClick={() => { setDest(false); setFlip(false); setErr(''); }}>취소</button>
            <button type="button" className={`tb-btn primary ${flip || sel < 2 ? 'hint' : ''}`} style={{ left: BTN.ok.l, width: BTN.ok.w }} onClick={confirm}>확정</button>
          </> : <button type="button" className="tb-btn" style={{ left: 101, width: 98 }} onClick={() => { setSel(0); setErr(''); }}>내려놓기</button>}
        </div>
      )}
      {done && <Expr x={138} y={98} result="13" parts={[{ t: '5', dx: -70, dy: -12 }, { t: '× 2', dx: -104, dy: 27 }, { t: '+ 3', dx: -154, dy: 66 }]} />}
      {done && <div className="tut-count low">수 <b className="bump">1</b></div>}
      <Hand at={hand} />
    </>
  );
}

// ---------- 6. 도전과 점수 ----------
const D6a = [800, 700, 1];
function Scene6({ sub, beat }) {
  const P = [80, 220];
  const pressed = sub > 0 || beat >= 1;
  const owner = sub >= 3 ? 1 : 0;
  return (
    <>
      <span className={`buzzer tut-buzzer tut-buzz6 ${sub === 0 && beat === 1 ? 'press' : ''}`} aria-hidden="true"><b className="kor">도전</b></span>
      {sub === 0 && beat <= 1 && <Hand at={{ left: 168, top: 40 }} />}
      {pressed && <span className="tut-crown" style={{ left: P[owner] }}>👑 우선권</span>}
      {P.map((x, n) => (
        <div key={n} className={`tut-p6 ${pressed && owner === n ? 'win' : ''} ${sub >= 3 && n === 0 ? 'dim' : ''}`} style={{ left: x }}>
          <span className={`avatar c${n}`}>P{n + 1}</span>
        </div>
      ))}
      {sub >= 1 && <span className={`tut-bubble b6 ${sub >= 3 ? 'old' : ''}`} style={{ left: P[0] }}>4수로 할게요!</span>}
      {sub >= 2 && <span className="tut-bubble b6 cut" style={{ left: P[1] }}>3수로 도전!</span>}
      {sub >= 4 && <>
        <div className="tut-score" style={{ left: P[0] }}><b>+1점</b><small>먼저 도전해 성공</small></div>
        <div className="tut-score two" style={{ left: P[1] }}><b>+2점</b><small>더 적은 수로 성공</small></div>
        <p className="tut-score-note">실패하면 −1점 · −2점</p>
      </>}
    </>
  );
}

const STEPS = [
  { title: '목표', scene: Scene1, subs: [
    { cap: <>게임판에는 탑이 <b>4개</b> 있어요. 그중 <b>아무 탑 하나</b>만 완성하면 돼요.</> },
    { cap: <>탑을 계산한 값이 <b>타깃 넘버 13</b>과 같아야 해요.</> },
    { cap: <>탑의 높이는 <b>목표 층수 3층</b>과 같아야 해요.</> },
    { cap: <>타깃 넘버와 목표 층수를 모두 맞추면 <b>완성</b>!</> },
  ] },
  { title: '탑 모양', scene: Scene2, subs: [
    { cap: <><b>숫자 블록(보라)</b> 하나가 꼭 <b>맨 위</b>에 올라가야 해요.</> },
    { cap: <>그 아래에는 <b>기호 블록(노랑·빨강·초록)</b>만 놓아요.</> },
    { cap: <>숫자 블록이 <b>아래로 내려오면 안 돼요.</b> 숫자 블록에는 기호가 없어서 계산할 수 없어요.</>, beats: D2c },
  ] },
  { title: '계산', scene: Scene3, subs: [
    { cap: <>탑은 <b>위에서 아래로</b> 읽고, <b>×는 먼저</b> 계산해요.</> },
  ] },
  { title: '1수', remount: true, subs: [
    { scene: Scene4a, beats: D4.move, cap: <>① 블록을 골라 <b>다른 탑으로 옮기면 1수</b>. 아래 블록을 누르면 그 위까지 함께 골라져요.</> },
    { scene: Scene4b, beats: D4.flip, cap: <>② 옮길 때 <b>[⇅ 뒤집기]</b>로 순서를 바꿔도 <b>1수</b>예요.</> },
    { scene: Scene4c, beats: D4.inplace, cap: <>③ 옮기지 않고 <b>제자리에서 뒤집기</b>만 해도 <b>1수</b>예요.</> },
  ] },
  { title: '직접 해 보기', scene: Scene5, interactive: true, subs: [{ cap: null }] },
  { title: '도전과 점수', scene: Scene6, subs: [
    { cap: <><b>[도전]</b>을 먼저 누른 사람에게 <b>우선권</b>이 가요.</>, beats: D6a },
    { cap: <>우선권을 가진 사람은 <b>몇 수 만에 완성할지</b> 선언해요. 혼자 할 때도 똑같아요.</> },
    { cap: <>다른 사람은 <b>더 적은 수</b>로 도전할 수 있어요.</> },
    { cap: <>더 적은 수로 도전하면 <b>우선권이 그 사람에게</b> 넘어가요.</> },
    { cap: <>선언한 수를 <b>정확히</b> 써서 완성하면 점수! 먼저 도전 <b>+1점</b>, 더 적은 수로 도전 <b>+2점</b></> },
  ] },
];

/** 무대를 화면 크기에 맞춰 확대 */
function useStageScale(ref) {
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      const r = el.getBoundingClientRect();
      setK(Math.max(0.5, Math.min(1.7, (r.width - 16) / SW, (r.height - 8) / SH)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return k;
}

function Player({ step, s, onSolved, setGuide }) {
  const sub = step.subs[s];
  const S = sub.scene || step.scene;
  const beat = useBeats(sub.beats);
  return <S sub={s} beat={beat} onSolved={onSolved} setGuide={setGuide} />;
}

export default function Tutorial({ onClose, onRules }) {
  const [i, setI] = useState(0);
  const [s, setS] = useState(0);
  const [rep, setRep] = useState(0);
  const [solved, setSolved] = useState(false);
  const [guide, setGuide] = useState(null);
  const wrapRef = useRef(null);
  const k = useStageScale(wrapRef);
  const step = STEPS[i];
  const lastStep = i === STEPS.length - 1;
  const lastSub = s === step.subs.length - 1;
  const done = () => {
    try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch { /* 저장 불가 */ }
    onClose();
  };
  const next = () => {
    if (!lastSub) { setS(s + 1); return; }
    if (lastStep) { done(); return; }
    setI(i + 1); setS(0); setSolved(false); setGuide(null);
  };
  const prev = () => {
    if (s > 0) { setS(s - 1); return; }
    if (i > 0) { setI(i - 1); setS(STEPS[i - 1].subs.length - 1); setSolved(false); setGuide(null); }
  };
  useEffect(() => {
    const h = (e) => {
      if (e.key === 'Escape') done();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  const waiting = step.interactive && !solved;
  const cap = step.interactive ? guide : step.subs[s].cap;
  const playKey = `${i}-${step.remount ? s : ''}-${rep}`;
  return (
    <div className="tut" role="dialog" aria-modal="true" aria-label={`규칙 한눈에 보기 ${i + 1}/${STEPS.length}단계`}>
      <header className="tut-head">
        <span className="tut-step">{i + 1} / {STEPS.length}</span>
        <button className="btn ghost small" onClick={done}>건너뛰기</button>
      </header>
      <div className="tut-cap" aria-live="polite">
        <div className="tut-cap-head">
          <span>{i + 1}. {step.title}</span>
          <span className="tut-cap-tools">
          {!step.interactive && <button type="button" className="tut-again" onClick={() => setRep(rep + 1)}>↻ 다시 보기</button>}
          {step.interactive && solved && <button type="button" className="tut-again" onClick={() => { setSolved(false); setRep(rep + 1); }}>↻ 다시 해 보기</button>}
          {step.subs.length > 1 && <span className="tut-subdots" aria-label={`설명 ${s + 1}/${step.subs.length}`}>{step.subs.map((_, n) => <i key={n} className={n <= s ? 'on' : ''} />)}</span>}
          </span>
        </div>
        <p key={`${i}-${s}-${step.interactive ? String(solved) : ''}`}>{cap}</p>
      </div>
      <div className="tut-stage-wrap" ref={wrapRef}>
        <div className="tut-stage-box" style={{ width: SW * k, height: SH * k }}>
          <div className="tut-stage" style={{ transform: `scale(${k})` }}>
            <Player key={playKey} step={step} s={s} onSolved={() => setSolved(true)} setGuide={setGuide} />
          </div>
        </div>
      </div>
      <footer className="tut-foot">
        <button className="btn" disabled={i === 0 && s === 0} onClick={prev}>이전</button>
        <span className="tut-dots" aria-hidden="true">{STEPS.map((_, n) => <i key={n} className={n === i ? 'on' : ''} />)}</span>
        {lastStep && lastSub
          ? <button className="btn primary" onClick={done}>바로 시작하기</button>
          : <button className={`btn ${waiting ? '' : 'primary'}`} onClick={next}>{waiting ? '넘어가기' : '다음'}</button>}
      </footer>
      {lastStep && lastSub && onRules && <button className="link tut-more" onClick={() => { done(); onRules(); }}>자세한 규칙 보기 (시간·점수·승리 조건)</button>}
    </div>
  );
}
