import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { call, socket, errText } from './net.js';
import { Block } from './Block.jsx';
import { evalTower, evalSteps, blockLabel, DIFFICULTY, findComplete, applyMove, formula, towerProblem } from '../../shared/game.js';

const TOWER = ['1번 탑', '2번 탑', '3번 탑', '4번 탑'];
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const PHASE_LABEL = {
  prepare: '문제 준비 중', reveal: '문제 공개', buzz: '생각하기', declare: '수 선언', bid: '더 적은 수로 도전', challenge: '풀기', judge: '결과', end: '게임 종료',
};
const REASON = {
  complete: '완성!', complete_early: '탑을 먼저 완성했어요. 남은 수를 모두 사용해야 성공해요', not_complete: '선언한 수를 모두 사용했지만 완성 조건을 만족하지 못했어요', out_of_moves: '선언한 수를 다 썼어요',
  timeout: '시간 초과', give_up: '포기', disconnect: '연결이 끊겼어요', no_declare: '2분 안에 몇 수로 할지 정하지 못했어요',
};

function useTick(ms = 250) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t); }, [ms]);
}

const fmt = (msLeft) => {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export default function Game({ state, me, now, fx, preview, toast, onLeave, initial }) {
  useTick();
  const players = useMemo(() => Object.fromEntries(state.players.map((p) => [p.id, p])), [state.players]);
  const meP = players[me];
  const ch = state.challenge;
  const myChallenge = state.phase === 'challenge' && ch?.pid === me;
  const left = state.deadlineAt ? state.deadlineAt - now() : null;

  // ---- 도전자의 이동 조작: 블록 누르기(들기) → 탑 누르기(바로 1수), 또는 끌어서 놓기 ----
  const [sel, setSel] = useState(initial?.sel ?? null); // {from, count}
  const [flip, setFlip] = useState(initial?.flip ?? false); // 들고 있는 묶음을 뒤집어서 놓을지
  const [hover, setHover] = useState(null); // 끄는 중에 가리키는 탑
  const [dest, setDest] = useState(initial?.dest ?? null); // 놓을 탑 (미리 보기, 확정 전)
  const [shake, setShake] = useState(0);
  const reset = () => { setSel(null); setFlip(false); setHover(null); setDest(null); };
  const mounted = useRef(false);
  useEffect(() => { if (mounted.current) reset(); mounted.current = true; }, [state.phase, ch?.used, state.round]);
  useEffect(() => {
    if (!myChallenge) return;
    const to = dest ?? hover;
    socket.emit('preview', sel ? { ...sel, to, flip: to === sel.from ? true : flip } : null);
  }, [myChallenge, sel, hover, dest, flip]);

  const sendMove = async (mv) => {
    reset();
    const r = await call('move', mv);
    if (r.error) { toast(errText(r.error)); setShake((x) => x + 1); }
  };
  const pickBlock = (col, idx) => {
    if (!myChallenge) return;
    if (sel && dest !== null) { if (col === dest) return confirmMove(); return setDest(col === sel.from ? null : col); }
    if (sel && col !== sel.from) return setDest(col); // 다른 탑의 블록을 눌러도 그 탑에 놓아 보기
    if (sel && sel.count === idx + 1) return reset(); // 같은 블록 다시 누르면 내려놓기
    setSel({ from: col, count: idx + 1 }); setFlip(false);
  };
  const pickColumn = (col) => {
    if (!myChallenge) return;
    if (!sel) { if (state.stacks[col].length) setSel({ from: col, count: 1 }); return; }
    if (dest !== null && col === dest) return confirmMove(); // 미리 보는 탑을 한 번 더 누르면 확정
    if (col === sel.from) return dest !== null ? setDest(null) : reset();
    setDest(col); // 놓아 보기 → 뒤집기·확정
  };
  const confirmMove = () => { if (sel && dest !== null) sendMove({ ...sel, to: dest, flip: dest === sel.from ? true : flip }); };
  const flipInPlace = () => { if (sel && sel.count >= 2) setDest(sel.from); };
  const act = async (ev) => { const r = await call(ev); if (r.error) toast(errText(r.error)); };
  // 끌어서 놓기 (Board가 알려 준다)
  const drag = {
    start: (col, idx) => { if (myChallenge) { setSel({ from: col, count: idx + 1 }); setFlip(false); } },
    over: (col) => setHover(col),
    drop: (col, sel0) => {
      setHover(null);
      setSel(sel0);
      if (col !== null && col !== sel0.from) setDest(col); // 놓아 보기 → 뒤집기·확정
    },
  };

  // 키보드: 1~4 탑(들기/놓기), ↑↓ 개수, F 뒤집어서, R 제자리 뒤집기, Esc 취소
  const keyRef = useRef();
  keyRef.current = (e) => {
    if (e.target.closest('input,textarea')) return;
    const n = Number(e.key);
    if (myChallenge) {
      if (n >= 1 && n <= 4) pickColumn(n - 1);
      else if (e.key === 'Enter') confirmMove();
      else if (sel && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const max = state.stacks[sel.from].length;
        setSel({ ...sel, count: Math.min(max, Math.max(1, sel.count + (e.key === 'ArrowDown' ? 1 : -1))) });
      } else if (e.key === 'f' || e.key === 'F') { if (sel) setFlip((v) => !v); }
      else if (e.key === 'r' || e.key === 'R') flipInPlace();
      else if (e.key === 'Escape') reset();
    }
  };
  useEffect(() => {
    const h = (e) => keyRef.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // 방금 놓인 블록 튕기기 (서버 fx)
  const [landedFx, setLandedFx] = useState(null);
  useEffect(() => {
    if (fx?.type !== 'move' || reduceMotion()) return;
    setLandedFx({ col: fx.move.to, count: fx.move.count });
    const t = setTimeout(() => setLandedFx(null), 480);
    return () => clearTimeout(t);
  }, [fx]);

  // 관전 화면에서는 서버가 보내준 도전자의 선택 상태를 그린다
  const view = myChallenge
    ? (sel ? { ...sel, to: dest ?? hover, flip: (dest ?? hover) === sel.from ? true : flip, mine: true } : null)
    : (state.phase === 'challenge' && preview ? { ...preview, mine: false } : null);

  const showValues = state.settings.showValue || state.phase === 'judge' || state.phase === 'end';
  let resultSlot = state.phase === 'judge' && state.result?.ok ? state.result.slot : -1;

  // ---- 실패 해설: 라운드 시작 탑에서 해답을 한 수씩 재생 ----
  const res = state.result;
  const replayOn = state.phase === 'judge' && !!res?.awaitConfirm && !res.ok && !!res.roundStart && !!res.moves;
  const replayStates = useMemo(() => {
    if (!replayOn) return null;
    const out = [res.roundStart];
    for (const m of res.moves) out.push(applyMove(out[out.length - 1], m));
    return out;
  }, [replayOn, res]);
  const [rk, setRk] = useState(0);
  const [failView, setFailView] = useState('mine'); // 실패하면 먼저 내 오답, [정답 예시 보기]를 누르면 해설
  const [mine, setMine] = useState(null); // 내 오답에서 고른 탑
  const [anim, setAnim] = useState(null); // {leave: move} | {land: {col, count}}
  const animTimers = useRef([]);
  useEffect(() => { setRk(0); setAnim(null); setMine(null); setFailView(state.result?.practice ? 'answer' : 'mine'); }, [state.round, state.phase]);
  const N = replayOn ? res.moves.length : 0;
  const stepTo = (k) => {
    if (!replayOn || anim?.leave || k < 0 || k > N) return;
    animTimers.current.forEach(clearTimeout);
    if (k === rk + 1 && !reduceMotion()) {
      const mv = res.moves[rk];
      setAnim({ leave: mv });
      animTimers.current = [
        setTimeout(() => { setRk(k); setAnim({ land: { col: mv.to, count: mv.count } }); }, 260),
        setTimeout(() => setAnim(null), 760),
      ];
    } else { setRk(k); setAnim(null); }
  };
  // 판정 화면 배경색: 성공 초록, 실패 빨강 (무효·그 외는 기본)
  const mood = state.phase === 'judge' && res && !res.void ? (res.ok ? 'ok' : 'fail') : '';
  useEffect(() => {
    document.body.dataset.mood = mood;
    return () => { document.body.dataset.mood = ''; };
  }, [mood]);
  const showAnswer = replayOn && failView === 'answer';
  const myRows = replayOn && !showAnswer ? rankTowers(state.stacks, res.floors, res.target) : [];
  const boardStacks = showAnswer ? replayStates[rk] : state.stacks;
  const guide = showAnswer && rk < N ? res.moves[rk] : null;
  if (showAnswer && rk === N) resultSlot = findComplete(replayStates[N], res.floors, res.target);

  return (
    <main className="game">
      <TopBar state={state} left={left} onLeave={onLeave} />
      {replayOn || state.solo ? <div aria-hidden="true" /> : <PlayerStrip state={state} me={me} />}
      <Board stacks={boardStacks} view={view} onBlock={pickBlock} onColumn={pickColumn}
        interactive={myChallenge} showValues={showValues} highlight={resultSlot} floors={state.problem?.floors}
        guide={guide} leaving={!!anim?.leave} landed={anim?.land || landedFx} drag={myChallenge ? drag : null}
        shake={shake} mark={replayOn && !showAnswer ? (mine ?? myRows[0]?.i ?? null) : null} target={state.problem?.target} coach={myChallenge && !sel && ch?.used === 0} />
      {state.phase === 'judge' && state.result ? <ResultSheet state={state} players={players} me={me} toast={toast}
          replay={replayOn ? { k: rk, n: N, stepTo, states: replayStates, busy: !!anim?.leave, mine: mine ?? myRows[0]?.i ?? null, setMine, view: failView, setView: (v) => { setFailView(v); setRk(0); } } : null} />
        : state.phase === 'end' ? <EndSheet state={state} me={me} players={players} toast={toast} onLeave={onLeave} />
          : <ActionBar state={state} me={me} meP={meP} players={players} left={left} toast={toast}
            sel={sel} dest={dest} setDest={setDest} flip={flip} setFlip={setFlip} reset={reset} flipInPlace={flipInPlace} confirmMove={confirmMove} />}
      {state.phase === 'reveal' && state.problem && <Reveal problem={state.problem} round={state.round} />}
      {state.phase === 'prepare' && <Preparing round={state.round} difficulty={state.settings.difficulty} />}
      <FxLayer fx={fx} players={players} />
      <Announcer state={state} players={players} />
    </main>
  );
}

const DoorIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M10 16l-4-4 4-4" /><path d="M6 12h10" />
  </svg>
);

/** 진행 단계 바: 도전 › 선언 › 더 적게 › 풀기 › 결과. 지금 단계는 색으로 채우고 남은 시간이 줄어드는 게 보인다 */
const FLOW = [
  ['buzz', '생각하기', '5분'], ['declare', '수 선언', '2분'], ['bid', '더 적은 수로 도전', '2분'], ['challenge', '풀기', '2분'], ['judge', '결과', ''],
];
function PhaseBar({ state, left }) {
  const ph = state.phase;
  if (state.practice) {
    return <div className="phasebar single"><span className="pb-seg on"><b>빠른 연습</b><small>시간 제한 없음</small></span></div>;
  }
  if (!FLOW.some(([k]) => k === ph)) {
    return <div className="phasebar single"><span className="pb-seg"><b>{PHASE_LABEL[ph]}</b></span></div>;
  }
  const steps = FLOW.filter(([k]) => !(state.solo && k === 'bid'));
  const cur = steps.findIndex(([k]) => k === ph);
  const frac = left != null && state.phaseDur ? Math.max(0, Math.min(1, left / state.phaseDur)) : 1;
  const urgent = left != null && left < 30_000;
  return (
    <ol className="phasebar" aria-label={`진행: ${steps.map(([, t]) => t).join(', ')}. 지금 ${steps[cur][1]}${left != null ? `, ${fmt(left)} 남음` : ''}`}>
      {steps.map(([k, t, dur], i) => {
        const on = i === cur;
        return (
          <li key={k} className={`pb-seg ${on ? 'on' : i < cur ? 'done' : ''} ${on && urgent ? 'urgent' : ''} ${on ? 'grow' : ''}`}>
            {on && left != null && <i className="pb-fill" style={{ transform: `scaleX(${frac})` }} aria-hidden="true" />}
            <b>{i < cur ? '✓ ' : ''}{k === 'judge' && state.result?.awaitConfirm ? '해설' : t}</b>
            <small>{on && left != null ? fmt(left) : i > cur ? dur : ''}</small>
          </li>
        );
      })}
    </ol>
  );
}

function TopBar({ state, left, onLeave }) {
  const p = state.problem;
  const timed = left !== null && ['buzz', 'declare', 'bid', 'challenge'].includes(state.phase);
  const urgent = timed && left < 30_000;
  return (
    <header className="topbar">
      <div className="topbar-row">
        <button className="icon-btn" aria-label="나가기" onClick={() => { if (confirm('게임에서 나갈까요? 점수는 유지된 채 자리를 비워요.')) onLeave(); }}>
          <DoorIcon />
        </button>
        <div className="hud-pill">
          <div className="hud-seg target"><small>타깃 넘버</small><b>{p ? p.target : '—'}</b></div>
          <i aria-hidden="true" />
          <div className="hud-seg"><small>목표 층수</small><b>{p ? <>{p.floors}<em>층</em></> : '—'}</b></div>
        </div>
        <div className="hud-side">
          <div className="round-tag" aria-label={`${state.round}라운드${state.settings.roundCap && !state.practice ? ` / ${state.settings.roundCap}라운드` : ''}`}>
            <small>ROUND</small><span><b>{state.round}</b>{state.settings.roundCap > 0 && !state.practice && <em>/{state.settings.roundCap}</em>}</span>
          </div>
          <div className="diff-badge">{p ? DIFFICULTY[p.difficulty]?.label : ''}</div>
        </div>
      </div>
      <PhaseBar state={state} left={timed ? left : null} />
    </header>
  );
}

function PlayerStrip({ state, me }) {
  const players = state.players.filter((p) => !p.spectator);
  const spect = state.players.filter((p) => p.spectator).length;
  return (
    <div className="pstrip" role="list" aria-label="점수판">
      {players.map((p) => {
        let status = '';
        const bid = state.bids?.[p.id];
        if (state.buzz?.pid === p.id && state.phase === 'declare') status = '수 고르는 중';
        else if (state.buzz?.pid === p.id && ['bid', 'challenge'].includes(state.phase)) status = `도전 ${state.buzz.n}수`;
        else if (state.phase === 'bid') status = bid === 'pass' ? '패스' : bid ? `${bid}수` : '고민 중';
        else if (state.phase === 'challenge' && bid && bid !== 'pass') status = `${bid}수`;
        const chall = state.challenge?.pid === p.id && state.phase === 'challenge';
        const lowest = state.lowest?.pid === p.id && state.phase === 'bid';
        return (
          <div key={p.id} role="listitem" className={`pchip c${(p.num - 1) % 6} ${chall ? 'chall' : ''} ${lowest ? 'lowest' : ''} ${p.connected ? '' : 'off'} ${p.id === me ? 'me' : ''}`}>
            <span className={`avatar c${(p.num - 1) % 6}`}>P{p.num}</span>
            <span className="pmeta">
              <span className="pnick">{p.nick}</span>
              <span className="pstatus">{!p.connected ? '끊김' : status || (p.id === me ? '나' : '\u00a0')}</span>
            </span>
            <span className="pscore">{p.score}</span>
          </div>
        );
      })}
      {spect > 0 && <div className="pchip spect">관전 {spect}</div>}
    </div>
  );
}

/** 게임판 높이에 맞춰 블록 높이를 정한다: 가장 높은 탑이 화면 안에 다 들어오게 (스크롤 없음) */
function useFitBlockHeight(trayRef, tallest) {
  const [bh, setBh] = useState(34);
  useLayoutEffect(() => {
    const el = trayRef.current;
    if (!el) return;
    const fit = () => {
      const avail = el.clientHeight - 22 /* 트레이 안쪽 여백 */ - 38 /* 아래 = 판 */ - 6 - 12 /* 들어 올림 */;
      const n = Math.max(5, tallest);
      // 블록이 많거나 화면이 작으면 블록 사이 간격부터 줄이고, 그래도 안 되면 블록을 얇게 (잘리지 않게)
      const gap = (avail - n * 16) / (n - 1) >= 3 ? 3 : 1;
      setBh(Math.max(8, Math.min(40, Math.floor((avail - (n - 1) * gap) / n))));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [trayRef, tallest]);
  return bh;
}

function Board({ stacks, view, onBlock, onColumn, interactive, showValues, highlight, floors, guide, leaving, landed, drag, shake, target, coach, mark }) {
  const trayRef = useRef(null);
  const tallest = stacks ? Math.max(...stacks.map((s) => s.length)) + (view && view.to != null && view.to !== view.from ? view.count : 0) : 5;
  const bh = useFitBlockHeight(trayRef, tallest);
  // 끌기: 블록을 누른 채 8px 넘게 움직이면 끌기 시작, 손가락 아래 탑을 찾아 미리 보여 주고, 떼면 놓는다
  const [ghost, setGhost] = useState(null); // {x, y, ids}
  const dragRef = useRef(null);
  const suppressClick = useRef(false);
  const colAt = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest?.('[data-col]');
    return el ? Number(el.dataset.col) : null;
  };
  const onPointerDown = (e, col, idx) => {
    if (!drag || e.button > 0) return;
    dragRef.current = { x0: e.clientX, y0: e.clientY, col, idx, on: false };
    const move = (ev) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.on && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 8) return;
      if (!d.on) { d.on = true; drag.start(d.col, d.idx); }
      ev.preventDefault();
      setGhost({ x: ev.clientX, y: ev.clientY, ids: stacks[d.col].slice(0, d.idx + 1) });
      drag.over(colAt(ev.clientX, ev.clientY));
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const d = dragRef.current;
      dragRef.current = null;
      if (!d?.on) return;
      suppressClick.current = true;
      setTimeout(() => { suppressClick.current = false; }, 50);
      setGhost(null);
      drag.drop(ev.type === 'pointercancel' ? null : colAt(ev.clientX, ev.clientY), { from: d.col, count: d.idx + 1 });
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const [shakeOn, setShakeOn] = useState(false);
  useEffect(() => {
    if (!shake || reduceMotion()) return;
    setShakeOn(true);
    const t = setTimeout(() => setShakeOn(false), 420);
    return () => clearTimeout(t);
  }, [shake]);

  if (!stacks) return <div className="tray" ref={trayRef}><div className="board empty">탑을 쌓는 중…</div></div>;
  const cols = stacks.map((s) => s.map((id) => ({ id })));
  if (view) {
    const { from, count, to, flip } = view;
    if (to === null || to === undefined) {
      // 들고 있는 묶음: 뒤집어서 놓기를 켜면 그 자리에서 순서를 거꾸로 미리 보여 준다
      const seg = stacks[from].slice(0, count);
      const shown = flip ? seg.slice().reverse() : seg;
      cols[from] = shown.map((id) => ({ id, lifted: true })).concat(stacks[from].slice(count).map((id) => ({ id })));
    } else {
      const seg = stacks[from].slice(0, count);
      const placed = (flip ? seg.slice().reverse() : seg).map((id) => ({ id, ghost: true }));
      if (from === to) cols[from] = placed.concat(stacks[from].slice(count).map((id) => ({ id })));
      else {
        cols[from] = stacks[from].slice(count).map((id) => ({ id }));
        cols[to] = placed.concat(stacks[to].map((id) => ({ id })));
      }
    }
  }
  if (guide) for (let k = 0; k < guide.count; k++) if (cols[guide.from][k]) { cols[guide.from][k].guide = true; cols[guide.from][k].leaving = leaving; }
  if (landed) for (let k = 0; k < landed.count; k++) if (cols[landed.col][k]) cols[landed.col][k].landed = true;
  return (
    <div className={`tray ${shakeOn ? 'shake' : ''}`} ref={trayRef} style={{ '--block-h': `${bh}px`, '--gap': bh < 16 ? '1px' : '3px' }}>
      {guide && <GuideArrow from={guide.from} to={guide.to} />}
      {coach && !ghost && !guide && <div className="coach" aria-hidden="true">블록을 끌어서 다른 탑에 놓아 보세요</div>}
      <div className={`board ${interactive ? 'interactive' : ''}`}>
      {cols.map((col, i) => {
        const real = stacks[i];
        const ev = evalTower(real);
        const heightOk = floors && real.length === floors;
        const isDest = (view && view.to === i) || (guide && guide.to === i);
        const isFrom = (view && view.from === i) || (guide && guide.from === i);
        const canDrop = interactive && view && view.to == null && view.from !== i;
        const label = `${i + 1}번 탑: ${real.length}층${heightOk ? '(목표 높이)' : ''}, ${ev.valid ? (showValues ? `값 ${ev.value}` : '올바른 수식') : '수식 아님'}. 위에서부터 ${real.map(blockLabel).join(', ') || '비어 있음'}`;
        return (
          <div key={i} data-col={i}
            className={`column ${isDest ? 'dest' : ''} ${isFrom ? 'from' : ''} ${canDrop ? 'can-drop' : ''} ${highlight === i ? 'win' : ''} ${mark === i ? 'mark' : ''} ${guide && guide.from === i ? 'guide-from' : ''} ${guide && guide.to === i ? 'guide-to' : ''}`}
            onClick={() => { if (!suppressClick.current) onColumn(i); }}
            aria-label={label}>
            <div className="stack">
              {col.map((b, k) => (
                <Block key={`${b.id}-${b.ghost ? 'g' : ''}`} id={b.id}
                  className={`${b.lifted ? 'lifted' : ''} ${b.ghost ? 'ghost' : ''} ${b.guide ? 'guide' : ''} ${b.leaving ? 'leaving' : ''} ${b.landed ? 'landed' : ''} ${k === 0 && real.length && !b.ghost ? 'top' : ''}`}
                  role={interactive ? 'button' : undefined}
                  onPointerDown={!b.ghost && !b.lifted ? (e) => onPointerDown(e, i, k) : undefined}
                  onClick={(e) => { e.stopPropagation(); if (suppressClick.current) return; if (b.ghost) onColumn(i); else onBlock(i, k); }} />
              ))}
            </div>
            <div className={`base ${heightOk ? 'h-ok' : ''} ${ev.valid ? 'valid' : real.length ? 'invalid' : ''}`} aria-hidden="true">
              <span className="tname">{i + 1}<small>번</small></span>
              {showValues && ev.valid && <span className="eq">={ev.value}</span>}
              {floors
                ? <span className={`hchip ${heightOk ? 'ok' : ''}`} title="지금 높이 / 목표 층수">{heightOk && '✓'}{real.length}<small>/{floors}층</small></span>
                : <span className="hchip">{real.length}<small>층</small></span>}
            </div>
          </div>
        );
      })}
      </div>
      {ghost && (
        <div className="drag-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
          {(view?.flip ? ghost.ids.slice().reverse() : ghost.ids).map((id, k) => <Block key={k} id={id} />)}
        </div>
      )}
    </div>
  );
}

/** 출발 탑 → 도착 탑 화살표 (게임판 위쪽에 겹쳐 그림, 4칸 균등 폭 기준) */
function GuideArrow({ from, to }) {
  const x = (i) => (i + 0.5) * 100;
  if (from === to) {
    const cx = x(from);
    return (
      <svg className="guide-arrow" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true">
        <path d={`M ${cx - 22} 44 A 22 18 0 1 1 ${cx + 22} 44`} markerEnd="url(#gh)" />
        <defs><marker id="gh" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="8" refY="8" orient="auto"><path d="M0,1 L16,8 L0,15 z" /></marker></defs>
      </svg>
    );
  }
  const a = x(from), b = x(to);
  return (
    <svg className="guide-arrow" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M ${a} 52 Q ${(a + b) / 2} ${-14} ${b} 52`} markerEnd="url(#gh)" />
      <defs><marker id="gh" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="8" refY="8" orient="auto"><path d="M0,1 L16,8 L0,15 z" /></marker></defs>
    </svg>
  );
}

function Stepper({ value, min, max, onChange }) {
  return (
    <div className="stepper" role="group" aria-label="이동 횟수">
      <button className="btn round" aria-label="줄이기" disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output aria-live="polite"><b>{value}</b><small>수</small></output>
      <button className="btn round" aria-label="늘리기" disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

function ActionBar({ state, me, meP, players, left, toast, sel, dest, setDest, flip, setFlip, reset, flipInPlace, confirmMove }) {
  const startN = ['kids', 'beginner'].includes(state.settings?.difficulty) ? 2 : 6; // 어린이·초급은 2수부터
  const [n, setN] = useState(startN);
  useEffect(() => { if (state.phase === 'declare') setN(startN); }, [state.phase, state.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [bidN, setBidN] = useState(1);
  useEffect(() => { if (state.lowest) setBidN(Math.max(1, state.lowest.n - 1)); }, [state.lowest?.n]);
  const spectator = !meP || meP.spectator;
  const act = async (ev, d) => { const r = await call(ev, d); if (r.error) toast(errText(r.error)); };

  // 버저 단계 Space 키
  useEffect(() => {
    const h = (e) => {
      if (e.code === 'Space' && state.phase === 'buzz' && !spectator && !e.target.closest('input,button')) { e.preventDefault(); act('buzz'); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  let body;
  switch (state.phase) {
    case 'prepare':
      body = <p className="msg">문제를 만드는 중…</p>;
      break;
    case 'reveal':
      body = <p className="msg">문제 공개!</p>;
      break;
    case 'buzz':
      body = spectator ? <p className="msg">관전 중 — 누가 도전할지 기다리는 중</p> : (
        <div className="buzz-row">
          <button className="buzzer" onClick={() => act('buzz')}>
            <b className="kor">도전</b><small>몇 수로 완성할지 정했다면</small>
          </button>
          <p className="rule-hint">누르면 2분 안에 완성할 수를 선언해요. 시간 안에 선언하지 못하면 <b className="delta-minus">−1점</b></p>
        </div>
      );
      break;
    case 'declare': {
      const bp = players[state.buzz?.pid];
      body = state.buzz?.pid === me ? (
        <>
          <p className="msg">몇 수로 도전할까요?</p>
          <div className="bid-row">
            <Stepper value={n} min={1} max={12} onChange={setN} />
            <button className="btn primary" onClick={() => act('declare', { n })}>{n}수로 선언</button>
          </div>
          <p className="rule-hint">정확히 {n}수를 써서 완성하면 <b className="delta-plus">+1점</b>! 실패하면 <b className="delta-minus">−1점</b>.{state.solo ? '' : ' 다른 사람이 더 적은 수로 도전할 수 있어요.'}</p>
        </>
      ) : <p className="msg">P{bp?.num} <b>{bp?.nick}</b>님이 몇 수로 할지 정하는 중…</p>;
      break;
    }
    case 'bid': {
      const low = state.lowest;
      const mine = state.bids?.[me];
      const lowP = players[low.pid];
      const head = <>
        <p className="msg">현재 최저 <b className="big">{low.n}수</b> · P{lowP?.num} {lowP?.nick}{state.bidsClosing ? ' — 곧 도전 시작' : ''}</p>
        <p className="rule-hint">더 적은 수로 완성할 수 있다면 도전하세요! 성공 <b className="delta-plus">+2점</b>, 실패 <b className="delta-minus">−2점</b>. 도전은 한 번만 할 수 있어요.</p>
      </>;
      if (spectator || mine !== undefined || low.n <= 1) body = <>{head}<p className="sub">{mine === 'pass' ? '패스했어요.' : mine ? '불렀어요. 다른 사람을 기다리는 중…' : ''}</p></>;
      else body = (
        <>
          {head}
          <div className="bid-row">
            <Stepper value={bidN} min={1} max={low.n - 1} onChange={setBidN} />
            <button className="btn primary" onClick={() => act('bid', { n: bidN })}>{bidN}수로 도전</button>
            <button className="btn" onClick={() => act('pass')}>패스</button>
          </div>
        </>
      );
      break;
    }
    case 'challenge': {
      const ch = state.challenge;
      const cp = players[ch.pid];
      const practice = ch.practice;
      const stake = state.buzz && state.buzz.pid !== ch.pid ? 2 : 1;
      const remain = practice ? null : ch.limit - ch.used;
      // 가장 궁금한 숫자를 가장 크게: 대결은 남은 수, 연습은 지금까지 쓴 수
      const counter = (
        <div className="moves-big" aria-label={practice ? `${ch.used}수 사용` : `남은 수 ${remain}, 정확히 ${ch.limit}수째에 완성돼 있으면 성공`}>
          {practice ? <><b>{ch.used}</b><span>수 사용</span></> : <><span>남은 수</span><b className={remain <= 1 ? 'last' : ''}>{remain}</b><small>정확히 {ch.limit}수를 써야 성공 · ±{stake}점</small></>}
        </div>
      );
      if (ch.pid === me) {
        const earlyDone = !practice && ch.used < ch.limit && findComplete(state.stacks, state.problem.floors, state.problem.target) !== -1;
        body = (
          <>
            <div className="ch-row">
              {counter}
              <p className={`msg ${earlyDone && !sel ? 'warn' : ''}`}>
                {sel && dest !== null ? (dest === sel.from ? <>맨 위 블록 {sel.count}개의 <b>순서를 뒤집어요</b>. [확정]을 누르면 1수!</> : <>{dest + 1}번 탑에 놓을게요. 순서를 뒤집을지 정한 뒤 <b>[확정]</b>을 누르세요.</>)
                  : sel ? <>블록 {sel.count}개를 선택했어요. <b>놓을 탑</b>을 선택하세요.</>
                  : earlyDone ? `탑은 완성됐어요! 하지만 아직 ${remain}수가 남았어요. 정확히 ${ch.limit}수째에 완성해야 성공해요.`
                    : '옮길 블록을 선택하고, 놓을 탑을 선택하세요. (누른 블록 위까지 함께 선택돼요)'}
              </p>
            </div>
            <div className="move-row">
              {sel && dest !== null ? (
                <>
                  {dest !== sel.from && sel.count >= 2 && <button className={`btn toggle ${flip ? 'on' : ''}`} aria-pressed={flip} onClick={() => setFlip(!flip)}>⇅ 뒤집기</button>}
                  <button className="btn ghost" onClick={() => setDest(null)}>취소</button>
                  <button className="btn primary confirm" onClick={confirmMove}>확정</button>
                </>
              ) : sel ? (
                <>
                  {sel.count >= 2 && <button className="btn" onClick={flipInPlace}>제자리 뒤집기</button>}
                  <button className="btn ghost" onClick={reset}>내려놓기</button>
                </>
              ) : practice ? (
                <>
                  <button className="btn" disabled={!ch.used} onClick={() => act('restart')}>처음부터</button>
                  <button className="btn ghost" onClick={() => act('giveUp')}>해답 보기</button>
                </>
              ) : <>
                <button className={`btn item-undo ${(meP?.undoLeft ?? 1) > 0 && ch.used > 0 ? '' : 'used'}`} disabled={!((meP?.undoLeft ?? 1) > 0) || !ch.used}
                  aria-label={(meP?.undoLeft ?? 1) > 0 ? '되돌리기 아이템 1개 남음: 방금 둔 수를 무르고 수도 돌려받아요' : '되돌리기 아이템을 썼어요'}
                  onClick={() => act('undo')}>↶ 되돌리기 <span className="item-count">{(meP?.undoLeft ?? 1) > 0 ? '×1' : '다 씀'}</span></button>
                <button className={`btn item-undo item-plus ${(meP?.plusLeft ?? 1) > 0 ? '' : 'used'}`} disabled={!((meP?.plusLeft ?? 1) > 0)}
                  aria-label={(meP?.plusLeft ?? 1) > 0 ? '1수 추가 아이템 1개 남음: 이번 도전에서 쓸 수를 하나 늘려요' : '1수 추가 아이템을 썼어요'}
                  onClick={() => act('plus')}>＋1수 <span className="item-count">{(meP?.plusLeft ?? 1) > 0 ? '×1' : '다 씀'}</span></button>
                <button className="btn ghost small" onClick={() => { if (confirm(`포기하면 −${stake}점이에요. 포기할까요?`)) act('giveUp'); }}>포기</button>
              </>}
            </div>
          </>
        );
      } else {
        body = (
          <>
            <div className="ch-row">
              {counter}
              <p className="msg">P{cp?.num} <b>{cp?.nick}</b> 푸는 중 {cp && !cp.connected ? '(연결 끊김 — 20초 기다려요)' : ''}</p>
            </div>
            <ol className="movelog">{ch.log.map((l, i) => <li key={i}>{l.text}</li>)}</ol>
          </>
        );
      }
      break;
    }
    default:
      body = null;
  }
  return <section className="actionbar" aria-label="행동">{body}</section>;
}

function Reveal({ problem, round }) {
  return (
    <div className="reveal" aria-hidden="true">
      <div className="reveal-card">
        <small>Round {round}</small>
        <div>타깃 넘버 <b>{problem.target}</b></div>
        <div>목표 층수 <b>{problem.floors}층</b></div>
      </div>
    </div>
  );
}

function ResultSheet({ state, players, me, toast, replay }) {
  const onConfirm = async () => { const r2 = await call('confirm'); if (r2.error) toast(errText(r2.error)); };
  const r = state.result;
  const p = players[r.pid];
  const steps = r.ok && r.slot >= 0 ? evalSteps(state.stacks[r.slot]) : [];
  return (
    <div className={`sheet result ${r.void ? 'void' : r.ok ? 'ok' : 'fail'} ${replay?.view === 'answer' ? 'answer' : ''}`} role="dialog" aria-label="라운드 결과">
      <div className="res-head">
        <h3>{r.void ? '무효 라운드' : r.practice ? (r.ok ? '완성!' : '해답') : r.ok ? '성공!' : '실패'}</h3>
        {!r.void && !r.practice && <b className={`res-delta ${r.ok ? 'delta-plus' : 'delta-minus'}`}>{r.delta > 0 ? `+${r.delta}점` : `−${-r.delta}점`}</b>}
        {!r.void && <span className="res-reason">{r.practice
          ? (r.ok ? `${r.used}수 만에 완성${r.exact && r.used <= r.minMoves ? ' · 최소로 풀었어요!' : ` · ${r.exact ? '최소' : '예시 해답'} ${r.minMoves}수`}` : '해답을 한 수씩 볼게요')
          : REASON[r.reason]}</span>}
      </div>
      {r.void
        ? <p>아무도 도전하지 않았어요. 탑은 그대로, 다음 문제로 넘어갑니다.</p>
        : !r.practice && replay?.view !== 'answer' && <p className="res-who">P{p?.num} {p?.nick}{r.declared == null ? '' : ` · ${r.stolen ? '더 적은 수로 도전 · ' : ''}${r.declared}수 선언, ${r.used}수 사용${r.minMoves ? ` · 최소 ${r.minMoves}수` : ''}`}</p>}
      {r.tieContinue && <p className="tie-note">{state.settings.winScore}점 도달! 하지만 최하위가 동률이라 게임을 계속합니다.</p>}
      {steps.length > 0 && (
        <div className="calc">
          {steps.map((s, i) => (
            <span key={i} style={{ animationDelay: `${i * 0.35}s` }}>
              <Block id={s.id} className="mini" />
              {i === steps.length - 1 && <b className="eqv">= {s.value}</b>}
            </span>
          ))}
        </div>
      )}
      {replay && replay.view === 'mine' && !r.practice ? (
        <>
          <MyTowers stacks={state.stacks} floors={r.floors} target={r.target} mine={replay.mine} setMine={replay.setMine} />
          <div className="fail-actions">
            <button className="btn answer-btn" onClick={() => replay.setView('answer')}>
              정답 풀이 보기 <small>{r.exact ? `최소 ${r.minMoves}수` : `${r.minMoves}수`}</small>
            </button>
            {r.awaitConfirm === me && <button className="btn primary" onClick={onConfirm}>다음 문제</button>}
          </div>
        </>
      ) : replay ? (
        <>
          {!r.practice && <button className="link back-mine" onClick={() => replay.setView('mine')}>← 내 탑 다시 보기</button>}
          <ReplayCard r={r} replay={replay} onConfirm={r.awaitConfirm === me ? onConfirm : null} />
        </>
      ) : (
        <div className="solution">
          {r.exact ? <><b>최소 {r.minMoves}수</b> 해답 예시</> : <><b>{r.minMoves}수</b> 해답 예시 <small>(더 짧은 해가 있을 수도 있어요)</small></>}
          <ol>{(r.moves && r.roundStart ? summaryLines(r.roundStart, r.moves) : r.solution).map((t, i) => <li key={i}>{t}</li>)}</ol>
        </div>
      )}
      {r.awaitConfirm && !(replay && r.awaitConfirm === me && (replay.view === 'mine' || replay.k === replay.n)) && (() => {
        const ch = players[r.awaitConfirm];
        const atEnd = !replay || replay.k === replay.n;
        if (r.awaitConfirm === me) {
          return atEnd
            ? <div className="confirm-bar"><button className="btn primary big" onClick={onConfirm}>다음 문제</button></div>
            : <p className="confirm-wait"><button className="link" onClick={onConfirm}>해설 그만 보고 다음 문제</button></p>;
        }
        if (ch && !ch.connected) {
          return <div className="confirm-bar"><button className="btn big" onClick={onConfirm}>다음 문제로 넘어가기 <small>(P{ch.num} 연결 끊김)</small></button></div>;
        }
        return <p className="confirm-wait">P{ch?.num} {ch?.nick}님이 확인하면 다음 문제로 넘어가요.</p>;
      })()}
    </div>
  );
}

/** 승자에게는 폭죽, 나머지에게는 비 */
function EndFx({ win }) {
  const n = win ? 16 : 40;
  const items = useMemo(() => Array.from({ length: n }, (_, i) => ({
    x: Math.random() * 100, d: Math.random() * (win ? 2.4 : 1.2), s: 0.6 + Math.random() * 0.7, h: Math.floor(Math.random() * 360), y: i % 2 ? 5 + Math.random() * 22 : 70 + Math.random() * 22, k: i,
  })), [win, n]);
  if (win) {
    return (
      <div className="endfx fireworks" aria-hidden="true">
        {items.map((it) => (
          <span key={it.k} className="fw" style={{ left: `${it.x}%`, top: `${it.y}%`, animationDelay: `${it.d}s`, '--hue': it.h, '--s': it.s }}>
            {Array.from({ length: 12 }, (_, j) => <i key={j} style={{ '--a': `${j * 30}deg` }} />)}
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="endfx rain" aria-hidden="true">
      <span className="cloud">☁️</span>
      {items.map((it) => <i key={it.k} style={{ left: `${it.x}%`, animationDelay: `${it.d}s`, animationDuration: `${0.6 + it.s * 0.5}s` }} />)}
    </div>
  );
}

function EndSheet({ state, me, players, toast, onLeave }) {
  const f = state.final;
  const isHost = state.hostId === me;
  const iWon = f.ranking[0]?.id === me;
  const inGame = !!players[me] && !players[me].spectator;
  const back = async () => { const r = await call('lobby'); if (r.error) toast(errText(r.error)); };
  const again = async () => { const r = await call('rematch'); if (r.error) toast(errText(r.error)); };
  return (
    <>
    {(inGame || iWon) && <EndFx win={iWon} />}
    <div className="end-backdrop" />
    <div className="sheet end popup" role="dialog" aria-modal="true" aria-label="최종 결과">
      <h3>{iWon ? '🎉 우승!' : inGame ? '아쉬워요 · 다음엔 꼭!' : '게임 종료'}</h3>
      <p className="sub">{f.reason === 'round_cap' ? `라운드 상한(${state.settings.roundCap}) 도달` : `${state.settings.winScore}점 선착`}</p>
      <ol className="ranking">
        {f.ranking.map((r, i) => {
          const p = players[r.id];
          const out = f.eliminated.includes(r.id);
          return (
            <li key={r.id} className={`${out ? 'out' : ''} ${i === 0 ? 'first' : ''}`}>
              <span className="rk">{i + 1}</span>
              <span className="nm">P{p?.num} {p?.nick}{r.id === me ? ' (나)' : ''}</span>
              <span className="sc">{r.score}점</span>
              <small>실패 {r.fails}</small>
              {i === 0 && f.reward && <span className="tag reward">피스 {f.reward.pieces}개</span>}
              {out && <span className="tag danger">탈락</span>}
            </li>
          );
        })}
      </ol>
      <div className="end-actions">
        <button className="btn primary" onClick={again}>다시 하기</button>
        <button className="btn" onClick={onLeave}>나가기</button>
      </div>
      <p className="end-note">누구든 [다시 하기]를 누르면 같은 설정으로 새 게임이 바로 시작돼요.{isHost && <> <button className="link" onClick={back}>설정 바꾸러 대기실로</button></>}</p>
    </div>
    </>
  );
}

function FxLayer({ fx, players }) {
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!fx || !['buzz', 'declare', 'bid'].includes(fx.type)) return;
    setShown(fx);
    const t = setTimeout(() => setShown(null), 1400);
    return () => clearTimeout(t);
  }, [fx]);
  if (!shown) return null;
  const p = players[shown.pid];
  return (
    <div className={`fx ${shown.type}`} key={shown.key} aria-hidden="true">
      <div className="fx-card">
        <small>{shown.type === 'buzz' ? '도전!' : shown.type === 'declare' ? '선언!' : '더 적게!'}</small>
        <b>P{p?.num} {p?.nick}</b>
        {shown.n ? <span>{shown.n}수!</span> : null}
      </div>
    </div>
  );
}

// 화면낭독기용 안내
function Announcer({ state, players }) {
  let text = PHASE_LABEL[state.phase] || '';
  if (state.phase === 'buzz' && state.problem) text = `라운드 ${state.round}. 타깃 ${state.problem.target}, ${state.problem.floors}층. 도전 대기`;
  if (state.phase === 'declare' && state.buzz) text = `${players[state.buzz.pid]?.nick} 도전. 2분 안에 몇 수 만에 만들지 선언`;
  if (state.phase === 'bid' && state.lowest) text = `더 적은 수로 도전. 현재 최저 ${state.lowest.n}수, ${players[state.lowest.pid]?.nick}`;
  if (state.phase === 'challenge' && state.challenge) {
    const c = state.challenge;
    text = `${players[c.pid]?.nick} 도전. ${c.used}수 사용, 최대 ${c.limit}수. ${c.log.at(-1)?.text || ''}`;
  }
  if (state.phase === 'judge' && state.result) text = state.result.void ? '무효 라운드' : state.result.ok ? '성공' : '실패';
  return <div className="sr-only" aria-live="polite">{text}</div>;
}

/** 해설 요약 한 줄씩: "왼쪽 탑 2개(3 −2) → 두 번째 탑" */
function summaryLines(start, moves) {
  let st = start;
  return moves.map((m) => {
    const seg = st[m.from].slice(0, m.count).map(blockLabel).join(' ');
    const line = m.from === m.to
      ? `${TOWER[m.from]} 맨 위 ${m.count}개(${seg}) 뒤집기`
      : `${TOWER[m.from]} ${m.count}개(${seg}) → ${TOWER[m.to]}${m.flip ? ' (뒤집어서)' : ''}`;
    st = applyMove(st, m);
    return line;
  });
}

/** 실패 해설 카드: 단계 안내 + 이전/다음 */
function ReplayCard({ r, replay, onConfirm }) {
  const { k, n, stepTo, states, busy } = replay;
  const [showAll, setShowAll] = useState(false);
  const header = `정답 풀이 ${n}수${r.exact ? '(최소)' : ''} · 시작 모습부터`;
  let body;
  if (k < n) {
    const m = r.moves[k];
    const seg = states[k][m.from].slice(0, m.count);
        const inplace = m.from === m.to;
    body = (
      <>
        <p className="step-count">{k + 1}수째 <small>/ 전체 {n}수</small></p>
        <p className="sr-only">{inplace ? `${TOWER[m.from]} 맨 위 ${m.count}개를 제자리에서 뒤집어요.` : `${TOWER[m.from]} 맨 위 ${m.count}개를 ${TOWER[m.to]}로 옮겨요.`}</p>
        <div className="route" aria-hidden="true">
          <span className="tchip from">{m.from + 1}번 탑</span>
          <span className="route-blocks">{seg.map((id, i) => <Block key={i} id={id} className="mini" />)}</span>
          <span className="arrow">{inplace ? '⟲' : '→'}</span>
          <span className="tchip to">{inplace ? '제자리' : `${m.to + 1}번 탑`}</span>
        </div>
        <p className="step-sub">{inplace ? `맨 위 블록 ${m.count}개의 순서를 뒤집어요.` : m.flip ? `블록 ${m.count}개의 순서를 뒤집어 옮겨요.` : `블록 ${m.count}개를 순서 그대로 옮겨요.`}</p>
      </>
    );
  } else {
    const slot = findComplete(states[n], r.floors, r.target);
    const steps = slot >= 0 ? evalSteps(states[n][slot]) : [];
    body = (
      <>
        <p className="step-count">완성 · {n}수</p>
        <p className="step-title">{slot >= 0 ? `${TOWER[slot]} 완성!` : '완성!'}</p>
        <div className="step-blocks">
          {steps.map((s, i) => <Block key={i} id={s.id} className="mini" />)}
        </div>
        {slot >= 0 && <p className="formula">{formula(states[n][slot])} = <b>{r.target}</b>{formula(states[n][slot]).includes('×') && <small> (× 먼저 계산)</small>}</p>}
      </>
    );
  }
  return (
    <div className="replay">
      <div className="replay-head">
        <span>{header}</span>
        <button className="link small-link" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>{showAll ? '단계 보기' : '전체 풀이'}</button>
      </div>
      {showAll
        ? <ol className="replay-all">{summaryLines(r.roundStart, r.moves).map((t, i) => <li key={i} className={i === k ? 'now' : ''}>{t}</li>)}</ol>
        : <div className="step" aria-live="polite">{body}</div>}
      <div className="replay-nav">
        <button className="btn" onClick={() => stepTo(k - 1)} disabled={k === 0 || busy} aria-label="이전 이동 보기">◀ 이전</button>
        <span className="replay-dots" aria-hidden="true">{Array.from({ length: n + 1 }, (_, i) => <i key={i} className={i === k ? 'on' : i < k ? 'done' : ''} />)}</span>
        {k === n && onConfirm
          ? <button className="btn primary" onClick={onConfirm}>다음 문제</button>
          : <button className="btn primary" onClick={() => stepTo(k + 1)} disabled={k === n || busy} aria-label="다음 이동 보기">다음 ▶</button>}
      </div>
    </div>
  );
}

/** 문제 만드는 중 팝업 (서버가 계산하는 동안). 나가기 버튼은 눌리도록 클릭은 통과시킨다 */
function Preparing({ round, difficulty }) {
  const [t0] = useState(() => Date.now());
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(t); }, []);
  const sec = Math.floor((Date.now() - t0) / 1000);
  return (
    <div className="prep-back" role="status" aria-live="polite">
      <div className="prep-card">
        <div className="prep-tower" aria-hidden="true">
          {[13, 6, 8, 1].map((id, i) => <Block key={id} id={id} style={{ animationDelay: `${i * 0.18}s` }} />)}
        </div>
        <p className="prep-title">{round > 1 ? `Round ${round}` : '첫 문제'} 만드는 중…</p>
        <p className="prep-sub">풀 수 있는 문제만 골라 내요{difficulty === 'hard' ? ' · 어려움은 조금 더 걸려요' : ''}{sec >= 3 ? ` · ${sec}초` : ''}</p>
      </div>
    </div>
  );
}

/** 실패했을 때 내 탑이 왜 안 됐는지: 목표에 가장 가까운 탑을 조건별 ✓/✕ 칩으로 */
function towerCheck(st, floors, target) {
  const ev = evalTower(st);
  const shape = st.length === 0 ? 'empty' : !isNumId(st[0]) ? 'top' : st.slice(1).some(isNumId) ? 'mid' : 'ok';
  return {
    floorsOk: st.length === floors,
    shapeOk: shape === 'ok',
    shape,
    value: ev.valid ? ev.value : null,
    valueOk: ev.valid && ev.value === target,
  };
}
const isNumId = (id) => id >> 2 === 0;
/** 목표에 가까운 탑 순서: 맞은 조건 수 → 높이 차이가 작은 순, 최대 2개 */
function rankTowers(stacks, floors, target) {
  return stacks.map((st, i) => ({ st, i, c: towerCheck(st, floors, target) }))
    .filter((x) => x.st.length)
    .sort((a, b) => (b.c.floorsOk + b.c.shapeOk + b.c.valueOk) - (a.c.floorsOk + a.c.shapeOk + a.c.valueOk)
      || Math.abs(a.st.length - floors) - Math.abs(b.st.length - floors))
    .slice(0, 2);
}
function MyTowers({ stacks, floors, target, mine, setMine }) {
  // 목표에 가까운 순: 맞은 조건 수 → 높이 차이가 작은 순, 최대 2개
  const rows = rankTowers(stacks, floors, target);
  return (
    <div className="mytowers">
      <div className="mt-head">
        <b>내 탑 확인</b>
        <small>누르면 판에서 그 탑을 표시해요</small>
      </div>
      {rows.map(({ st, i, c }) => (
        <button key={i} className={`mt-row ${mine === i ? 'on' : ''}`} onClick={() => setMine(i)}
          aria-label={`${i + 1}번 탑, ${st.length}층, ${c.value != null ? `값 ${c.value}` : '수식 아님'}. ${!c.floorsOk ? `목표 ${floors}층이 아님. ` : ''}${!c.shapeOk ? '모양이 맞지 않음. ' : ''}${c.value != null && !c.valueOk ? `목표 ${target}이 아님` : ''}`}>
          <span className="mt-name">{i + 1}번 탑</span>
          <span className="mt-blocks" aria-hidden="true">{st.map((id, k) => <Block key={k} id={id} className="mini" />)}</span>
          <span className="mt-chips">
            <i className={c.floorsOk ? 'ok' : 'no'}>{c.floorsOk ? '✓' : '✕'} {st.length}층{!c.floorsOk && <small> (목표 {floors}층)</small>}</i>
            <i className={c.shapeOk ? 'ok' : 'no'}>{c.shapeOk ? '✓ 모양' : c.shape === 'top' ? '✕ 맨 위가 숫자 블록이 아님' : '✕ 아래에 숫자 블록이 있음'}</i>
            <i className={c.valueOk ? 'ok' : 'no'}>{c.value == null ? '✕ 올바른 수식이 아님' : <>{c.valueOk ? '✓' : '✕'} 계산값 {c.value}{!c.valueOk && <small> (타깃 {target})</small>}</>}</i>
          </span>
        </button>
      ))}
    </div>
  );
}
