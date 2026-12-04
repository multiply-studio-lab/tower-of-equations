import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import CoachMarks from './CoachMarks.jsx';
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
  const [qr, setQr] = useState(false);
  // 처음 대기실에 오면 설정 버튼마다 짧게 설명 (기기에 기억)
  const COACH_KEY = state.solo ? 'tower.coachSolo' : 'tower.coachLobby';
  const [coach, setCoach] = useState(false);
  useEffect(() => {
    try { if (isHost && !localStorage.getItem(COACH_KEY) && localStorage.getItem('tower.tutorialDone')) setCoach(true); } catch { /* */ }
  }, [isHost, COACH_KEY]);
  const endCoach = () => { try { localStorage.setItem(COACH_KEY, '1'); } catch { /* */ } setCoach(false); };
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
          ? '문제가 뜨면 바로 풀어요 · 수 제한 없음 · 막히면 해답 보기'
          : '도전 → 몇 수 만에 만들지 선언 → 정확히 그 수로 완성하면 +1, 못 하면 −1'}</p>
      )}

      {!state.solo && <section className="card room-card">
        <div className="code-row">
          <div>
            <div className="code-label">방 코드</div>
            <div className="room-code" aria-label={`방 코드 ${state.code.split('').join(' ')}`}>{state.code}</div>
          </div>
          <div className="invite-btns">
            <button className="btn" data-coach="qr" onClick={() => setQr(true)}>QR</button>
            <button className="btn" data-coach="share" onClick={copy}>{copied ? '복사됨!' : '초대 공유'}</button>
          </div>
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
        <button className="link settings-help" onClick={() => setCoach(true)}>설정 설명 보기</button>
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
          ? <button className="btn primary big" data-coach="start" disabled={connectedPlayers < need} onClick={start}>
              {connectedPlayers < need ? '2명 이상 모이면 시작' : '게임 시작'}
            </button>
          : <p className="wait">방장이 시작하기를 기다리는 중…</p>}
      </div>

      {rules && <RulesModal onClose={() => setRules(false)} />}
      {tut && <Tutorial onClose={() => setTut(false)} onRules={() => setRules(true)} />}
      {qr && <QrModal link={link} code={state.code} onClose={() => setQr(false)} />}
      {coach && !tut && <CoachMarks onDone={endCoach} steps={[
        { sel: '[data-coach="qr"]', title: 'QR로 부르기', text: 'QR 코드를 보여 주세요. 친구가 카메라로 찍으면 같은 방에 들어와요.' },
        { sel: '[data-coach="share"]', title: '초대 공유', text: '방 링크를 복사하거나 메신저로 공유해 친구를 초대해요.' },
        { sel: '[data-coach="난이도"]', title: '난이도', text: '쉬운 난이도일수록 적은 수로 풀 수 있는 문제가 나와요. 처음이라면 쉬움부터 시작해 보세요!' },
        { sel: '[data-coach="방식"]', title: '방식', text: '빠른 연습은 도전이나 수 선언 없이 바로 풀어요. 실전처럼은 여럿이 할 때처럼 도전하고, 수를 선언한 뒤 풀어요.' },
        { sel: '[data-coach="목표 점수"]', title: '목표 점수', text: '목표 점수에 먼저 도달하면 게임이 끝나요.' },
        { sel: '[data-coach="라운드"]', title: '라운드', text: '진행할 라운드 수를 정해요. 정한 라운드가 끝나면 점수가 가장 높은 사람이 이겨요. 없음은 목표 점수에 도달할 때까지 진행해요.' },
        { sel: '[data-coach="탑의 값"]', title: '탑의 값', text: '보이기를 고르면 각 탑의 계산값이 보여요. 숨기면 직접 계산해야 해요.' },
        { sel: '[data-coach="start"]', title: '게임 시작', text: state.solo ? '준비되면 시작!' : '2명 이상 모이면 방장이 게임을 시작할 수 있어요.' },
      ]} />}
    </main>
  );
}

function Seg({ label, value, options, onChange, disabled }) {
  return (
    <div className="seg-row" data-coach={label}>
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

/** QR 코드 창: 다른 사람이 폰 카메라로 찍으면 바로 이 방으로 들어온다 */
function QrModal({ link, code, onClose }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    QRCode.toDataURL(link, { width: 560, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1d2150', light: '#ffffff' } })
      .then(setSrc).catch(() => setSrc(''));
  }, [link]);
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal card qr-modal" role="dialog" aria-modal="true" aria-label={`방 ${code} QR 코드`} onClick={(e) => e.stopPropagation()}>
        <p className="qr-title">폰 카메라로 찍으면 바로 들어와요</p>
        {src ? <img className="qr-img" src={src} alt={`방 ${code}로 들어오는 QR 코드`} /> : <div className="qr-img qr-wait">{src === '' ? 'QR을 만들지 못했어요' : '만드는 중…'}</div>}
        <p className="qr-code">방 코드 <b>{code}</b></p>
        <button className="btn primary" onClick={onClose} autoFocus>닫기</button>
      </div>
    </div>
  );
}
