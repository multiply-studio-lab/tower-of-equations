import React, { useState } from 'react';
import { call, errText } from './net.js';
import { DIFFICULTY } from '../../shared/game.js';
import { RulesModal } from './Landing.jsx';
import Tutorial from './Tutorial.jsx';

export default function Lobby({ state, me, onLeave, toast }) {
  const isHost = state.hostId === me;
  const s = state.settings;
  const [copied, setCopied] = useState(false);
  const [rules, setRules] = useState(false);
  const [tut, setTut] = useState(false);
  const link = `${location.origin}/?room=${state.code}`;
  const connectedPlayers = state.players.filter((p) => p.connected).length;
  const need = state.solo ? 1 : 2;

  const set = async (patch) => { const r = await call('settings', patch); if (r.error) toast(errText(r.error)); };
  const start = async () => { const r = await call('start'); if (r.error) toast(errText(r.error)); };
  const copy = async () => {
    try {
      if (navigator.share && /Mobi/.test(navigator.userAgent)) await navigator.share({ title: '수식의 탑', url: link });
      else { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    } catch { /* 사용자가 취소 */ }
  };

  return (
    <main className="lobby">
      <header className="lobby-head">
        <button className="btn ghost small" onClick={onLeave}>← 나가기</button>
        <h2>{state.solo ? '혼자 하기' : '대기실'}</h2>
        <button className="btn ghost small rules-btn" onClick={() => setTut(true)}>규칙</button>
      </header>

      {state.solo && (
        <p className="solo-line">{s.practice
          ? '문제가 뜨면 바로 풀어요 · 수 제한 없음 · 되돌리기·힌트 있음'
          : '버저 → 몇 수로 풀지 선언 → 그 수 안에 완성하면 +1, 못 하면 −1'}</p>
      )}

      {!state.solo && <section className="card room-card">
        <div className="code-row">
          <div>
            <div className="code-label">방 코드</div>
            <div className="room-code" aria-label={`방 코드 ${state.code.split('').join(' ')}`}>{state.code}</div>
          </div>
          <button className="btn" onClick={copy}>{copied ? '복사됨!' : '초대 공유'}</button>
        </div>
        <ul className="lobby-players" aria-label={`참가자 ${state.players.length}명, 최대 6명`}>
          {state.players.map((p) => (
            <li key={p.id} className={`${p.connected ? '' : 'off'} ${p.id === me ? 'me' : ''}`}>
              <span className={`avatar c${(p.num - 1) % 6}`}>P{p.num}</span>
              <span className="pnick">{p.nick}</span>
              {p.id === state.hostId && <span className="tag">방장</span>}
            </li>
          ))}
        </ul>
      </section>}

      <section className="card settings">
        {!isHost && <p className="hint host-only">설정은 방장만 바꿀 수 있어요</p>}
        <Seg label="난이도" value={s.difficulty} disabled={!isHost}
          options={Object.entries(DIFFICULTY).map(([k, v]) => [k, v.label])}
          onChange={(v) => set({ difficulty: v })} />
        {state.solo && <Seg label="방식" value={!!s.practice} disabled={!isHost}
          options={[[true, '빠른 연습'], [false, '실전처럼']]} onChange={(v) => set({ practice: v })} />}
        {!(state.solo && s.practice) && <Seg label="목표 점수" value={s.winScore} disabled={!isHost}
          options={[[5, '5점'], [7, '7점'], [10, '10점']]} onChange={(v) => set({ winScore: v })} />}
        {!(state.solo && s.practice) && <Seg label="라운드" value={s.roundCap} disabled={!isHost}
          options={[[10, '10'], [20, '20'], [30, '30'], [0, '없음']]} onChange={(v) => set({ roundCap: v })} />}
        <Seg label="탑의 값" value={s.showValue} disabled={!isHost}
          options={[[false, '숨김'], [true, '보이기']]} onChange={(v) => set({ showValue: v })} />
      </section>

      <div className="lobby-foot">
        {isHost
          ? <button className="btn primary big" disabled={connectedPlayers < need} onClick={start}>
              {connectedPlayers < need ? '2명 이상 모이면 시작' : '게임 시작'}
            </button>
          : <p className="wait">방장이 시작하기를 기다리는 중…</p>}
      </div>

      {rules && <RulesModal onClose={() => setRules(false)} />}
      {tut && <Tutorial onClose={() => setTut(false)} onRules={() => setRules(true)} />}
    </main>
  );
}

function Seg({ label, value, options, onChange, disabled }) {
  return (
    <div className="seg-row">
      <span className="seg-label">{label}</span>
      <div className="seg" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={String(v)} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''}
            disabled={disabled} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}
