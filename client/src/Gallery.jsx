// 디자인 검토용: 서버 없이 가짜 상태로 모든 화면을 그린다. (개발 서버에서만 사용: /gallery.html?scene=buzz)
import React from 'react';
import { createRoot } from 'react-dom/client';
import Landing from './Landing.jsx';
import Lobby from './Lobby.jsx';
import Game from './Game.jsx';
import Boot from './Boot.jsx';
import '@fontsource/jua/400.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './styles.css';

const NOW = 1_000_000_000_000;
const now = () => NOW;
const noop = () => {};

// Round 7 방송 화면과 같은 탑 (index 0 = 맨 위)
const ROUND7 = [[1, 8, 6], [14, 5, 2, 4], [11, 12, 15, 10, 0, 9, 3], [13, 7]];
const AFTER1 = [[6], [1, 8, 14, 5, 2, 4], [11, 12, 15, 10, 0, 9, 3], [13, 7]];
const SOLVED = [[0, 9, 6], [11, 12, 15, 10, 1, 8, 14, 5, 2, 4], [3], [13, 7]];

const players = [
  { id: 'a', num: 1, nick: '앨리스', score: 3, fails: 1, connected: true, spectator: false },
  { id: 'b', num: 2, nick: '밥', score: 2, fails: 0, connected: true, spectator: false },
  { id: 'c', num: 3, nick: '캐럴', score: 4, fails: 2, connected: true, spectator: false },
  { id: 'd', num: 4, nick: '데이브', score: -1, fails: 3, connected: false, spectator: false },
];
const base = {
  code: 'AWNYWP', round: 7, hostId: 'a', serverNow: NOW,
  settings: { difficulty: 'normal', winScore: 7, roundCap: 20, showValue: false },
  players, stacks: ROUND7, problem: { target: 4, floors: 3, difficulty: 'normal' },
  buzz: null, bids: {}, lowest: null, bidsClosing: false, challenge: null, preview: null, result: null, final: null,
};
const SOLMOVES = [{ from: 0, count: 2, to: 1, flip: false }, { from: 2, count: 4, to: 1, flip: false }, { from: 2, count: 2, to: 0, flip: false }];
const replay = { roundStart: ROUND7, moves: SOLMOVES, target: 4, floors: 3 };
const solution = ['자리1 위 2개(3 −2) → 자리2', '자리3 위 4개(−7 ×2 ×7 −5) → 자리2', '자리3 위 2개(2 −3) → 자리1'];

const S = (patch) => ({ ...base, ...patch });
const challenge = (pid, used, log = []) => ({ pid, limit: 3, used, log });
const bidState = { buzz: { pid: 'b', n: 5 }, bids: { b: 5, c: 4, d: 'pass' }, lowest: { pid: 'c', n: 4 } };

const SCENES = {
  boot: { title: '서버 깨우는 중', render: () => <Boot /> },
  landing: { title: '첫 화면', render: () => <Landing onEnter={noop} initialNick="" onError={noop} /> },
  lobby: {
    title: '대기실 (방장)',
    render: () => <Lobby state={S({ phase: 'lobby', round: 0, stacks: null, problem: null, players: players.map((p) => ({ ...p, score: 0 })) })} me="a" onLeave={noop} toast={noop} />,
  },
  'lobby-solo': {
    title: '혼자 하기 대기실',
    render: () => <Lobby state={S({ phase: 'lobby', solo: true, round: 0, stacks: null, problem: null, players: [{ ...players[0], score: 0 }] })} me="a" onLeave={noop} toast={noop} />,
  },
  prepare: { title: '문제 준비 중', game: S({ phase: 'prepare', problem: null }) },
  reveal: { title: '문제 공개', game: S({ phase: 'reveal', deadlineAt: NOW + 2000 }) },
  buzz: { title: '버저 대기 (5분)', game: S({ phase: 'buzz', deadlineAt: NOW + 3 * 60_000 + 12_000 }) },
  'buzz-fx': { title: '버저 연출', game: S({ phase: 'declare', deadlineAt: NOW + 118_000, buzz: { pid: 'b', n: null } }), fx: { type: 'buzz', pid: 'b', key: 1 } },
  declare: { title: '수 선언 (버저 누른 뒤 2분)', game: S({ phase: 'declare', deadlineAt: NOW + 97_000, buzz: { pid: 'a', n: null } }) },
  'declare-watch': { title: '수 선언 — 다른 사람 화면', me: 'b', game: S({ phase: 'declare', deadlineAt: NOW + 97_000, buzz: { pid: 'a', n: null } }) },
  bid: { title: '입찰 (내 차례)', game: S({ phase: 'bid', deadlineAt: NOW + 74_000, ...bidState }) },
  'challenge-start': { title: '도전 — 시작', game: S({ phase: 'challenge', deadlineAt: NOW + 101_000, ...bidState, challenge: challenge('a', 0) }) },
  'challenge-lift': {
    title: '도전 — 블록 들기', game: S({ phase: 'challenge', deadlineAt: NOW + 95_000, ...bidState, challenge: challenge('a', 0) }),
    initial: { sel: { from: 0, count: 2 } },
  },
  'challenge-ghost': {
    title: '도전 — 놓을 자리 미리보기', game: S({ phase: 'challenge', deadlineAt: NOW + 92_000, ...bidState, challenge: challenge('a', 0) }),
    initial: { sel: { from: 2, count: 4 }, dest: 1, flip: false },
  },
  'challenge-watch': {
    title: '도전 — 관전 화면', me: 'b',
    game: S({ phase: 'challenge', deadlineAt: NOW + 24_000, stacks: AFTER1, ...bidState, challenge: challenge('a', 1, [{ text: solution[0] }]) }),
    preview: { from: 2, count: 4, to: 1, flip: false },
  },
  'judge-ok': {
    title: '판정 — 반선언 성공 (+2)', game: S({
      phase: 'judge', stacks: SOLVED, ...bidState, challenge: challenge('a', 3),
      players: players.map((p) => ({ ...p, score: { a: 7, b: 2, c: 2, d: 4 }[p.id] })),
      result: { ok: true, reason: 'complete', pid: 'a', declared: 3, used: 3, slot: 0, value: 4, minMoves: 3, solution, stolen: true, delta: 2, tieContinue: true },
    }),
  },
  'judge-fail': {
    title: '판정 — 실패', game: S({
      phase: 'judge', stacks: AFTER1, ...bidState, challenge: challenge('c', 1),
      result: { ok: false, reason: 'timeout', pid: 'a', declared: 4, used: 1, slot: -1, value: null, minMoves: 3, solution, stolen: true, delta: -2, awaitConfirm: 'a', ...replay },
    }),
  },
  'judge-fail-watch': {
    title: '판정 — 실패 (다른 사람 화면)', me: 'b', game: S({
      phase: 'judge', stacks: AFTER1, ...bidState, challenge: challenge('a', 1),
      result: { ok: false, reason: 'timeout', pid: 'a', declared: 4, used: 1, slot: -1, value: null, minMoves: 3, solution, stolen: true, delta: -2, awaitConfirm: 'a', ...replay },
    }),
  },
  'judge-void': {
    title: '무효 라운드', game: S({ phase: 'judge', result: { void: true, minMoves: 3, solution } }),
  },
  end: {
    title: '게임 종료', game: S({
      phase: 'end', stacks: SOLVED,
      players: players.map((p) => ({ ...p, score: { a: 7, b: 2, c: 4, d: -1 }[p.id] })),
      final: {
        reason: 'win_score',
        ranking: [{ id: 'a', score: 7, fails: 1 }, { id: 'c', score: 4, fails: 2 }, { id: 'b', score: 2, fails: 0 }, { id: 'd', score: -1, fails: 3 }],
        eliminated: ['d'], reward: { pieces: 3 },
      },
    }),
  },
};

SCENES['end-lose'] = { ...SCENES.end, title: '게임 종료 (진 사람: 비)', me: 'b' };
SCENES['challenge-undo'] = { title: '도전 — 되돌리기 아이템', game: S({ phase: 'challenge', deadlineAt: NOW + 90_000, ...bidState, challenge: challenge('a', 1) }) };

function Index() {
  return (
    <main className="landing">
      <h1>화면 갤러리</h1>
      <ul>{Object.entries(SCENES).map(([k, v]) => <li key={k}><a style={{ color: '#ff8a1f' }} href={`?scene=${k}`}>{v.title}</a></li>)}</ul>
    </main>
  );
}

function Scene({ name }) {
  const sc = SCENES[name];
  if (!sc) return <Index />;
  if (sc.render) return <div className="app">{sc.render()}</div>;
  return (
    <div className="app">
      <Game state={sc.game} me={sc.me || 'a'} now={now} fx={sc.fx || null} preview={sc.preview || null}
        toast={noop} onLeave={noop} initial={sc.initial} />
    </div>
  );
}

export const SCENE_LIST = Object.entries(SCENES).map(([k, v]) => ({ key: k, title: v.title }));
document.documentElement.classList.add('badge-safe'); // Netlify 배포 화면과 같게
const name = new URLSearchParams(location.search).get('scene');
createRoot(document.getElementById('root')).render(<Scene name={name} />);
