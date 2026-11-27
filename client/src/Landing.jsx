import React, { useState } from 'react';
import { call, savedNick } from './net.js';
import { Block } from './Block.jsx';

export default function Landing({ onEnter, initialNick, onError }) {
  const params = new URLSearchParams(location.search);
  const [nick, setNick] = useState(initialNick);
  const [code, setCode] = useState((params.get('room') || '').toUpperCase());
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);

  const go = async (ev, data) => {
    if (!nick.trim()) { onError('닉네임을 입력해 주세요.'); return; }
    setBusy(true);
    savedNick.set(nick.trim());
    onEnter(await call(ev, { ...data, nick: nick.trim() }));
    setBusy(false);
  };

  return (
    <main className="landing">
      <div className="hero">
        <div className="hero-tower" aria-hidden="true">
          <Block id={1} /><Block id={8} /><Block id={6} /><Block id={13} />
        </div>
        <h1>수식의 탑</h1>
        <p className="tagline">블록을 옮기고 뒤집어, 타깃 넘버를 만드는 탑을 쌓아라</p>
      </div>

      <section className="card">
        <label className="field">
          <span>닉네임</span>
          <input value={nick} maxLength={12} onChange={(e) => setNick(e.target.value)} placeholder="최대 12자" autoComplete="nickname" />
        </label>
        <button className="btn primary big" disabled={busy} onClick={() => go('create', {})}>방 만들기</button>
        <div className="or"><span>또는 초대 코드로 입장</span></div>
        <form className="join-row" onSubmit={(e) => { e.preventDefault(); go('join', { code }); }}>
          <input className="code-input" value={code} maxLength={6} aria-label="방 코드"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="ABC123" />
          <button className="btn" disabled={busy || code.length !== 6}>입장</button>
        </form>
      </section>

      <section className="card rules">
        <button className="link" onClick={() => setRules(!rules)} aria-expanded={rules}>
          {rules ? '규칙 닫기' : '규칙 보기'}
        </button>
        {rules && <Rules />}
      </section>
    </main>
  );
}

export function Rules() {
  return (
    <div className="rules-body">
      <p><b>블록 16개</b>: 숫자 2·3·5·7, 그리고 각 숫자에 +, −, ×가 붙은 기호 블록. 4자리에 무작위로 쌓여 시작합니다.</p>
      <p><b>완성</b>: 한 자리의 높이가 목표 층수와 같고, 맨 위만 숫자, 나머지는 모두 기호. 위에서 아래로 읽고 ×를 먼저 계산한 값이 타깃 넘버면 완성.</p>
      <p><b>이동 1회</b>: 한 자리의 맨 위부터 원하는 만큼 들어 다른 자리 위에 놓기. 놓을 때 묶음을 뒤집을 수 있고, 2개 이상이면 제자리에서 뒤집기만 해도 1회.</p>
      <p><b>진행</b>: 5분 안에 버저와 함께 "N수로 된다"를 선언 → 나머지는 2분 동안 더 적은 수를 한 번씩 입찰 → 가장 적게 부른 사람이 2분 안에 그 횟수 이하로 완성하면 +1, 못 하면 −1.</p>
      <p><b>탑은 이어진다</b>: 성공해도 실패해도 탑 상태는 다음 라운드로 그대로 넘어갑니다. 먼저 목표 점수에 닿으면 끝, 최하위는 탈락.</p>
    </div>
  );
}
