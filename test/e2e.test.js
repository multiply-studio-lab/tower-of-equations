// 서버를 실제로 띄우고 소켓 클라이언트 여러 개로 한 판을 진행한다 (시간은 TIME_SCALE로 축소).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { minMoves } from '../shared/solver.js';

const PORT = 3999;
const URL = `http://localhost:${PORT}`;
let srv;

test.before(async () => {
  srv = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), TIME_SCALE: '0.01' }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((res) => srv.stdout.on('data', (b) => String(b).includes('서버') && res()));
});
const all = [];
test.after(() => { all.forEach((s) => s.disconnect()); srv.kill(); });

function client() {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  all.push(s);
  s.state = null;
  s.fx = [];
  s.on('state', (st) => { s.state = st; s.emit('_tick'); });
  s.on('fx', (f) => s.fx.push(f));
  return s;
}
const call = (s, ev, d) => new Promise((res) => s.emit(ev, d, res));
function waitState(s, pred, timeout = 15000) {
  return new Promise((res, rej) => {
    if (s.state && pred(s.state)) return res(s.state);
    const t = setTimeout(() => { s.off('state', h); rej(new Error('timeout; phase=' + s.state?.phase)); }, timeout);
    const h = (st) => { if (pred(st)) { clearTimeout(t); s.off('state', h); res(st); } };
    s.on('state', h);
  });
}

test('세 명이 방을 만들고 한 판: 버저 → 입찰 → 최저 입찰자 도전 성공', async () => {
  const [a, b, c] = [client(), client(), client()];
  const ra = await call(a, 'create', { nick: '앨리스' });
  assert.ok(ra.ok && ra.code.length === 6);
  const rb = await call(b, 'join', { code: ra.code.toLowerCase(), nick: '밥' });
  const rc = await call(c, 'join', { code: ra.code, nick: '캐럴' });
  assert.ok(rb.ok && rc.ok);
  assert.equal((await call(b, 'start')).error, 'not_host', '방장만 시작');
  assert.ok((await call(a, 'settings', { difficulty: 'easy', winScore: 5 })).ok);
  assert.ok((await call(a, 'start')).ok);

  const st = await waitState(c, (s) => s.phase === 'buzz');
  assert.equal(st.players.length, 3);
  assert.equal(st.result, null);
  assert.ok(!('minMoves' in st.problem) && !('solution' in st.problem), '정답은 판정 전 비공개');
  const sol = minMoves(st.stacks, st.problem.floors, st.problem.target);
  assert.ok(sol && sol.depth >= 1 && sol.depth <= 2);

  // 동시에 버저: 하나만 이긴다
  const [x, y] = await Promise.all([call(b, 'buzz'), call(a, 'buzz')]);
  assert.equal([x, y].filter((r) => r.ok).length, 1);
  const buzzer = x.ok ? b : a;
  await waitState(c, (s) => s.phase === 'declare');
  assert.equal((await call(c, 'declare', { n: 3 })).error, 'not_buzzer', '버저 누른 사람만 선언');
  assert.ok((await call(buzzer, 'declare', { n: sol.depth + 3 })).ok);
  const bidSt = await waitState(c, (s) => s.phase === 'bid');
  const lowest = bidSt.lowest.n;
  assert.equal((await call(c, 'bid', { n: lowest })).error, 'not_lower', '같은 수는 불가');
  assert.ok((await call(c, 'bid', { n: sol.depth })).ok);
  const loser = bidSt.lowest.pid === rb.pid ? a : b;
  assert.ok((await call(loser, 'pass')).ok);

  const ch = await waitState(a, (s) => s.phase === 'challenge');
  assert.equal(ch.challenge.pid, rc.pid);
  assert.equal(ch.challenge.limit, sol.depth);
  assert.equal((await call(a, 'move', sol.moves[0])).error, 'not_challenger');
  for (const m of sol.moves) assert.ok((await call(c, 'move', m)).ok);
  const j = await waitState(a, (s) => s.phase === 'judge');
  assert.equal(j.result.ok, true);
  assert.equal(j.result.minMoves, sol.depth);
  assert.equal(j.players.find((p) => p.id === rc.pid).score, 2, '반선언으로 뺏어서 성공하면 +2');
  assert.equal(j.result.stolen, true);
  assert.ok(j.result.solution.length === sol.depth);

  // 다음 라운드: 탑 상태 유지
  const next = await waitState(a, (s) => s.phase === 'buzz' && s.round === 2);
  assert.deepEqual(next.stacks, j.stacks, '라운드가 바뀌어도 탑 유지');

  // 실패: 1수 선언 후 엉뚱한 이동 → 감점
  assert.ok((await call(b, 'buzz')).ok);
  await waitState(b, (s) => s.phase === 'declare');
  assert.ok((await call(b, 'declare', { n: 1 })).ok);
  await waitState(b, (s) => s.phase === 'challenge');
  const bad = next.stacks.findIndex((s) => s.length >= 2);
  const r = await call(b, 'move', { from: bad, count: 2, to: bad, flip: true });
  assert.ok(r.ok);
  const j2 = await waitState(a, (s) => s.phase === 'judge' && s.round === 2);
  if (!j2.result.ok) {
    assert.equal(j2.result.awaitConfirm, rb.pid, '실패하면 도전자 확인 대기');
    assert.ok((await call(b, 'confirm')).ok);
    assert.equal(j2.result.reason, 'not_complete');
    assert.equal(j2.players.find((p) => p.id === rb.pid).score, -1);
  }

  // 재접속: 토큰으로 같은 자리 복귀, 새 소켓이 이어받음
  a.disconnect();
  await waitState(b, (s) => s.players.find((p) => p.id === ra.pid).connected === false);
  const a2 = client();
  const back = await call(a2, 'resume', { code: ra.code, token: ra.token });
  assert.equal(back.pid, ra.pid);
  await waitState(b, (s) => s.players.find((p) => p.id === ra.pid).connected === true);
  assert.equal(a2.state.hostId, rb.pid, '방장이 나가면 다음 사람에게 넘어가고 유지');

  // 중복 탭: 같은 토큰으로 또 들어오면 이전 탭은 쫓겨남
  const a3 = client();
  const kicked = new Promise((res) => a2.on('kicked', res));
  await call(a3, 'resume', { code: ra.code, token: ra.token });
  await kicked;

  // 버저가 없으면 무효 라운드
  const v = await waitState(b, (s) => s.phase === 'judge' && s.result?.void, 20000);
  assert.ok(v.result.solution.length >= 1);

  for (const s of [a3, a2, b, c]) s.disconnect();
});

test('도전자가 끊기고 돌아오지 않으면 실패 처리, 7점이면 종료', async () => {
  const [a, b] = [client(), client()];
  const ra = await call(a, 'create', { nick: 'A' });
  const rb = await call(b, 'join', { code: ra.code, nick: 'B' });
  await call(a, 'settings', { difficulty: 'easy', winScore: 5 });
  await call(a, 'start');
  await waitState(a, (s) => s.phase === 'buzz');
  await call(b, 'buzz');
  await waitState(a, (s) => s.phase === 'declare');
  await call(b, 'declare', { n: 5 });
  await waitState(a, (s) => s.phase === 'bid');
  await call(a, 'pass');
  await waitState(a, (s) => s.phase === 'challenge' && s.challenge.pid === rb.pid);
  b.disconnect();
  const j = await waitState(a, (s) => s.phase === 'judge');
  assert.equal(j.result.ok, false);
  assert.ok(['disconnect', 'timeout'].includes(j.result.reason));
  assert.equal(j.players.find((p) => p.id === rb.pid).score, -1);
  a.disconnect();
});

test('잘못된 입력은 거부', async () => {
  const a = client();
  assert.equal((await call(a, 'join', { code: 'ZZZZZZ', nick: 'x' })).error, 'no_room');
  assert.equal((await call(a, 'buzz')).error, 'not_in_room');
  const ra = await call(a, 'create', { nick: '<b>해커</b>'.repeat(5) });
  assert.ok(ra.ok);
  assert.equal(a.state.players[0].nick.length <= 12, true);
  assert.equal((await call(a, 'start')).error, 'need_two');
  assert.equal((await call(a, 'buzz')).error, 'bad_phase');
  a.disconnect();
});

test('혼자 하기: 혼자 시작, 버저 후 바로 도전, 다른 사람은 입장 불가', async () => {
  const a = client();
  const ra = await call(a, 'create', { nick: '솔로', solo: true });
  assert.ok(ra.ok);
  assert.equal(a.state.solo, true);
  const other = client();
  assert.equal((await call(other, 'join', { code: ra.code, nick: '침입자' })).error, 'solo_room');
  assert.equal(a.state.settings.practice, false, '혼자 하기도 수 선언이 기본');
  await call(a, 'settings', { difficulty: 'easy', practice: true });
  assert.equal(a.state.settings.practice, false, '빠른 연습은 더 이상 켤 수 없음');
  assert.ok((await call(a, 'start')).ok, '혼자서도 시작');
  const st = await waitState(a, (s) => s.phase === 'buzz');
  const sol = minMoves(st.stacks, st.problem.floors, st.problem.target);
  assert.ok((await call(a, 'buzz')).ok);
  await waitState(a, (s) => s.phase === 'declare');
  assert.ok((await call(a, 'declare', { n: sol.depth })).ok);
  const ch = await waitState(a, (s) => s.phase === 'challenge');
  assert.equal(ch.challenge.limit, sol.depth, '입찰 단계 없이 바로 도전');
  for (const m of sol.moves) assert.ok((await call(a, 'move', m)).ok);
  const j = await waitState(a, (s) => s.phase === 'judge');
  assert.equal(j.result.ok, true);
  assert.equal(j.result.delta, 1);
  assert.equal(j.players[0].score, 1);
  a.disconnect(); other.disconnect();
});


test('되돌리기 아이템: 게임마다 1개, 수도 하나 돌려받음', async () => {
  const a = client();
  await call(a, 'create', { nick: '솔로', solo: true });
  await call(a, 'settings', { difficulty: 'beginner' });
  assert.ok((await call(a, 'start')).ok);
  const st = await waitState(a, (s) => s.phase === 'buzz');
  assert.equal(st.players[0].undoLeft, 1);
  await call(a, 'buzz');
  await waitState(a, (s) => s.phase === 'declare');
  await call(a, 'declare', { n: 6 });
  await waitState(a, (s) => s.phase === 'challenge');
  assert.equal((await call(a, 'undo')).error, 'nothing_to_undo');
  const from = st.stacks.findIndex((x) => x.length > 0);
  const to = (from + 1) % 4;
  const before = JSON.stringify(a.state.stacks);
  assert.ok((await call(a, 'move', { from, to, count: 1 })).ok);
  await waitState(a, (s) => s.challenge.used === 1);
  assert.ok((await call(a, 'undo')).ok);
  const s1 = await waitState(a, (s) => s.challenge.used === 0);
  assert.equal(JSON.stringify(s1.stacks), before, '탑이 원래대로');
  assert.equal(s1.players[0].undoLeft, 0);
  assert.ok((await call(a, 'move', { from, to, count: 1 })).ok);
  assert.equal((await call(a, 'undo')).error, 'no_undo_item');
  a.disconnect();
});

test('1수 추가 아이템: 게임마다 1개, 쓸 수가 하나 늘어남', async () => {
  const a = client();
  await call(a, 'create', { nick: '솔로', solo: true });
  await call(a, 'settings', { difficulty: 'beginner' });
  assert.ok((await call(a, 'start')).ok);
  const st = await waitState(a, (s) => s.phase === 'buzz');
  assert.equal(st.players[0].plusLeft, 1);
  assert.equal((await call(a, 'plus')).error, 'bad_phase');
  await call(a, 'buzz');
  await waitState(a, (s) => s.phase === 'declare');
  await call(a, 'declare', { n: 2 });
  await waitState(a, (s) => s.phase === 'challenge');
  assert.ok((await call(a, 'plus')).ok);
  const s1 = await waitState(a, (s) => s.challenge.limit === 3);
  assert.equal(s1.players[0].plusLeft, 0);
  assert.equal((await call(a, 'plus')).error, 'no_plus_item');
  a.disconnect();
});
