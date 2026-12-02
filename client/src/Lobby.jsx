import React, { useState } from 'react';
import { call, errText } from './net.js';
import { DIFFICULTY } from '../../shared/game.js';
import { RulesModal } from './Landing.jsx';

export default function Lobby({ state, me, onLeave, toast }) {
  const isHost = state.hostId === me;
  const s = state.settings;
  const [copied, setCopied] = useState(false);
  const [rules, setRules] = useState(false);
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
        <button className="btn ghost small rules-btn" onClick={() => setRules(true)}>규칙</button>
      </header>

      {state.solo && (
        <section className="card solo-card">
          <h3>혼자 연습하기</h3>
          <p className="sub">버저를 누르고 2분 안에 횟수를 선언하면 입찰 없이 바로 도전합니다. 정확히 그 수로 완성하면 +1, 못 하면 −1. 목표 점수에 닿으면 끝나요.</p>
        </section>
      )}

      {!state.solo && <section className="card code-card">
        <div className="code-label">방 코드</div>
        <div className="room-code" aria-label={`방 코드 ${state.code.split('').join(' ')}`}>{state.code}</div>
        <button className="btn" onClick={copy}>{copied ? '복사됨!' : '초대 링크 공유'}</button>
      </section>}

      {!state.solo && <section className="card">
        <h3>참가자 <small>{state.players.length}/6</small></h3>
        <ul className="lobby-players">
          {state.players.map((p) => (
            <li key={p.id} className={p.connected ? '' : 'off'}>
              <span className="pnum">P{p.num}</span>
              <span className="pnick">{p.nick}</span>
              {p.id === state.hostId && <span className="tag">방장</span>}
              {p.id === me && <span className="tag me">나</span>}
              {!p.connected && <span className="tag">연결 끊김</span>}
            </li>
          ))}
        </ul>
      </section>}

      <section className="card settings">
        <h3>설정 {!isHost && <small>방장만 바꿀 수 있어요</small>}</h3>
        <Seg label="난이도" value={s.difficulty} disabled={!isHost}
          options={Object.entries(DIFFICULTY).map(([k, v]) => [k, v.label])}
          onChange={(v) => set({ difficulty: v })} />
        <Seg label="승리 점수" value={s.winScore} disabled={!isHost}
          options={[[5, '5점'], [7, '7점'], [10, '10점']]} onChange={(v) => set({ winScore: v })} />
        <Seg label="라운드 상한" value={s.roundCap} disabled={!isHost}
          options={[[10, '10'], [20, '20'], [30, '30'], [0, '없음']]} onChange={(v) => set({ roundCap: v })} />
        <Seg label="계산값 표시" value={s.showValue} disabled={!isHost}
          options={[[false, '끔'], [true, '켬']]} onChange={(v) => set({ showValue: v })} />
        <p className="hint">{state.solo ? '계산값 표시를 켜면 각 자리의 현재 수식 값이 보여요. 처음 연습할 때 추천해요.' : '계산값 표시를 켜면 각 자리의 현재 수식 값이 모두에게 보여요(쉬워짐).'}</p>
      </section>

      <div className="lobby-foot">
        {isHost
          ? <button className="btn primary big" disabled={connectedPlayers < need} onClick={start}>
              {connectedPlayers < need ? '2명 이상 모이면 시작' : '게임 시작'}
            </button>
          : <p className="wait">방장이 시작하기를 기다리는 중…</p>}
      </div>

      {rules && <RulesModal onClose={() => setRules(false)} />}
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
