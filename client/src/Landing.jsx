import Tutorial, { TUTORIAL_KEY } from './Tutorial.jsx';
import React, { useState } from 'react';
import { call, savedNick } from './net.js';
import { Block } from './Block.jsx';

export default function Landing({ onEnter, initialNick, onError }) {
  const params = new URLSearchParams(location.search);
  const [nick, setNick] = useState(initialNick);
  const [code, setCode] = useState((params.get('room') || '').toUpperCase());
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);
  // 처음 온 사람에게는 튜토리얼을 한 번 자동으로 보여 준다
  const [tut, setTut] = useState(() => { try { return !localStorage.getItem(TUTORIAL_KEY); } catch { return false; } });

  const go = async (ev, data) => {
    if (!nick.trim()) { onError('닉네임을 입력해 주세요.'); return; }
    setBusy(true);
    savedNick.set(nick.trim());
    onEnter(await call(ev, { ...data, nick: nick.trim() }));
    setBusy(false);
  };

  return (
    <main className="landing">
      <div className="top-actions">
        <button className="btn ghost small" onClick={() => setRules(true)}>자세한 규칙</button>
      </div>
      <div className="hero">
        <div className="hero-tower" aria-hidden="true">
          <Block id={1} /><Block id={8} /><Block id={6} /><Block id={13} />
        </div>
        <h1>수식의 탑</h1>
        <p className="tagline">블록을 옮기고 뒤집어, 타깃 넘버를 만드는 탑을 쌓아라</p>
        <button className="tut-open" onClick={() => setTut(true)}>
          <span className="tut-play" aria-hidden="true">▶</span>
          <span><b>규칙 튜토리얼 보기</b><small>움직이는 화면으로 30초</small></span>
        </button>
      </div>

      <section className="card">
        <label className="field">
          <span>닉네임</span>
          <input value={nick} maxLength={12} onChange={(e) => setNick(e.target.value)} placeholder="최대 12자" autoComplete="nickname" />
        </label>
        <div className="start-row">
          <button className="btn primary big" disabled={busy} onClick={() => go('create', {})}>방 만들기</button>
          <button className="btn big solo" disabled={busy} onClick={() => go('create', { solo: true })}>혼자 하기</button>
        </div>
        <div className="or"><span>또는 초대 코드로 입장</span></div>
        <form className="join-row" onSubmit={(e) => { e.preventDefault(); go('join', { code }); }}>
          <input className="code-input" value={code} maxLength={6} aria-label="방 코드"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="ABC123" />
          <button className="btn" disabled={busy || code.length !== 6}>입장</button>
        </form>
      </section>

      {rules && <RulesModal onClose={() => setRules(false)} />}
      {tut && <Tutorial onClose={() => setTut(false)} onRules={() => setRules(true)} />}
    </main>
  );
}

export function Rules() {
  return (
    <div className="rules-body">
      <p><b>블록 16개</b>: 숫자 2·3·5·7, 그리고 각 숫자에 +, −, ×가 붙은 기호 블록. 탑 4개에 무작위로 쌓여 시작합니다.</p>
      <p><b>완성</b>: 한 탑의 높이가 목표 층수와 같고, 맨 위만 숫자, 나머지는 모두 기호. 위에서 아래로 읽고 ×를 먼저 계산한 값이 타깃 넘버면 완성. 4개 탑 중 어느 탑이든 하나만 맞추면 돼요.</p>
      <p><b>1수</b>: 한 탑의 맨 위부터 원하는 만큼 들어 다른 탑 위에 놓기(끌어서 놓아도 돼요). 놓기 전에 든 묶음을 뒤집어서 놓을 수 있고, 이때도 옮기기와 뒤집기를 합쳐 1수예요. 2개 이상을 들어 같은 탑에서 뒤집기만 해도 1수.</p>
      <p><b>도전</b>: 문제가 공개되면 5분 동안 블록을 만지지 않고 머리로 계산합니다. 목표 층수와 타깃 넘버를 몇 수 만에 만들 수 있을지 보이면 [도전]! 누른 사람은 2분 안에 몇 수인지 선언합니다(못 정하면 −1).</p>
      <p><b>더 적은 수로 도전</b>: 선언이 나오면 다른 사람들에게 2분이 주어지고, 각자 한 번만 더 적은 수를 부를 수 있습니다. 가장 적게 부른 사람만 도전합니다.</p>
      <p><b>풀기</b>: 2분 안에 선언한 수와 <b>정확히 같은 수</b>로 완성해야 성공. 첫 선언자는 성공 +1 / 실패 −1, 더 적은 수로 도전한 사람은 성공 +2 / 실패 −2. 실패해도 다른 사람이 이어 풀지 않고 다음 문제로 넘어갑니다. 아무도 도전하지 않으면 무효.</p>
      <p><b>탑은 이어진다</b>: 성공해도 실패해도 탑 상태는 다음 라운드로 그대로 넘어갑니다.</p>
      <p><b>혼자 하기</b>: 여럿이 할 때와 똑같이 [도전]을 누르고 몇 수 만에 완성할지 선언한 뒤 풀어요. 정확히 그 수로 완성하면 +1, 못 하면 −1. 결과 화면에서 최소 수와 비교해 볼 수 있어요.</p>
      <p><b>승리</b>: 누군가 목표 점수(기본 7점)에 먼저 닿으면 게임 종료, 최하위는 탈락. 최하위가 동률이면 동률이 풀릴 때까지 계속합니다. 1위는 피스 3개를 얻습니다.</p>
    </div>
  );
}

/** 규칙 창: 화면 맨 아래(호스팅 로고 자리)에 카드를 두지 않으려고 버튼으로 띄운다 */
export function RulesModal({ onClose }) {
  React.useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal card" role="dialog" aria-modal="true" aria-label="규칙" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>규칙</h3>
          <button className="btn small" onClick={onClose} autoFocus>닫기</button>
        </div>
        <Rules />
      </div>
    </div>
  );
}
