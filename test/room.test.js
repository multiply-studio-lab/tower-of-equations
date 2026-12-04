import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';

const io = { to: () => ({ emit() {}, volatile: { emit() {} } }), sockets: { sockets: new Map() } };
function room(scores) {
  const r = new Room('TEST01', io);
  for (const [nick, score, fails] of scores) {
    const p = r.addPlayer(nick);
    Object.assign(p, { score, fails, connected: true });
  }
  return r;
}
const nick = (r, ids) => ids.map((id) => r.players.get(id).nick).sort();

test('종료: 순위와 탈락 (최저점 → 실패 많은 쪽 → 공동 탈락)', () => {
  let r = room([['A', 7, 1], ['B', 2, 3], ['C', 2, 1]]);
  r.endGame('win_score');
  assert.deepEqual(r.final.ranking.map((x) => r.players.get(x.id).nick), ['A', 'C', 'B']);
  assert.deepEqual(nick(r, r.final.eliminated), ['B']);

  r = room([['A', 7, 0], ['B', -1, 2], ['C', -1, 2]]);
  r.endGame('win_score');
  assert.deepEqual(nick(r, r.final.eliminated), ['B', 'C'], '완전 동점이면 공동 탈락');
  r.dispose();
});

test('입찰: 엄격히 더 적어야 하고 1인 1회', () => {
  const r = room([['A', 0, 0], ['B', 0, 0], ['C', 0, 0]]);
  const [a, b, c] = r.order;
  r.phase = 'buzz';
  r.problem = { target: 1, floors: 3, minMoves: 1, solution: [] };
  assert.equal(r.doBuzz(a), null);
  assert.equal(r.doDeclare(b, 5), 'not_buzzer', '버저 누른 사람만 선언');
  assert.equal(r.doDeclare(a, 13), 'bad_number');
  assert.equal(r.doDeclare(a, 5), null);
  assert.equal(r.doBuzz(b), 'bad_phase', '버저는 한 명만');
  assert.equal(r.doBid(a, 3), 'already_bid', '선언자는 재입찰 불가');
  assert.equal(r.doBid(b, 5), 'not_lower');
  assert.equal(r.doBid(b, 4), null);
  assert.equal(r.doBid(b, 3), 'already_bid');
  assert.equal(r.doBid(c, 4), 'not_lower');
  assert.equal(r.doBid(c, 'pass'), null);
  assert.equal(r.bidsClosing, true, '전원 응답하면 곧 도전으로');
  r.dispose();
});

function challengeRoom() {
  const r = room([['A', 0, 0], ['B', 0, 0]]);
  const [a, b] = r.order;
  r.stacks = [[1, 8, 6], [14, 5, 2, 4], [11, 12, 15, 10, 0, 9, 3], [13, 7]]; // Round 7
  r.roundStart = r.stacks.map((x) => x.slice());
  r.problem = { target: 4, floors: 3, minMoves: 3, solution: [] };
  return { r, a, b };
}
const SOL = [
  { from: 0, count: 2, to: 1, flip: false },
  { from: 2, count: 4, to: 1, flip: false },
  { from: 2, count: 2, to: 0, flip: false },
];

test('점수: 첫 선언자 ±1, 반선언으로 뺏은 사람 ±2', () => {
  let { r, a, b } = challengeRoom();
  r.phase = 'buzz';
  (r.doBuzz(a), r.doDeclare(a, 4)); r.doBid(b, 3); r.startChallenge();
  for (const m of SOL) assert.equal(r.doMove(b, m), null);
  assert.equal(r.result.ok, true);
  assert.equal(r.players.get(b).score, 2);
  r.dispose();

  ({ r, a, b } = challengeRoom());
  r.phase = 'buzz';
  (r.doBuzz(a), r.doDeclare(a, 4)); r.doBid(b, 2); r.startChallenge();
  r.doMove(b, SOL[0]); r.doMove(b, SOL[1]);
  assert.equal(r.result.ok, false);
  assert.equal(r.players.get(b).score, -2, '반선언 실패 −2');
  r.dispose();

  ({ r, a, b } = challengeRoom());
  r.phase = 'buzz';
  (r.doBuzz(a), r.doDeclare(a, 3)); r.doBid(b, 'pass'); r.startChallenge();
  for (const m of SOL) r.doMove(a, m);
  assert.equal(r.players.get(a).score, 1, '첫 선언자 그대로 성공 +1');
  r.dispose();
});

test('선언한 수 안에 완성하면 그 순간 성공', () => {
  const { r, a, b } = challengeRoom();
  r.phase = 'buzz';
  (r.doBuzz(a), r.doDeclare(a, 5)); r.doBid(b, 'pass'); r.startChallenge();
  r.doMove(a, SOL[0]); r.doMove(a, SOL[1]);
  assert.equal(r.phase, 'challenge');
  r.doMove(a, SOL[2]);
  assert.equal(r.phase, 'judge', '3수째 완성 → 바로 판정');
  assert.equal(r.result.ok, true);
  assert.equal(r.result.used, 3);
  r.dispose();
});

test('되돌리기: 대결은 방금 둔 수 한 번만, 연습은 언제든', () => {
  let { r, a, b } = challengeRoom();
  r.phase = 'buzz';
  (r.doBuzz(a), r.doDeclare(a, 3)); r.doBid(b, 'pass'); r.startChallenge();
  const before = JSON.stringify(r.stacks);
  r.doMove(a, SOL[0]);
  assert.equal(r.undo(b), 'bad_phase', '도전자만');
  assert.equal(r.undo(a), null);
  assert.equal(JSON.stringify(r.stacks), before);
  assert.equal(r.challenge.used, 0);
  assert.equal(r.undo(a), 'nothing_to_undo');
  r.doMove(a, SOL[0]);
  r.challenge.lastMoveAt -= 10_000;
  assert.equal(r.undo(a), 'undo_expired', '시간 지나면 못 되돌림');
  r.dispose();

  ({ r, a } = challengeRoom());
  r.solo = true; r.settings.practice = true;
  r.startPractice();
  assert.equal(r.phase, 'challenge');
  assert.equal(r.challenge.limit, null);
  r.doMove(a, SOL[0]); r.doMove(a, SOL[1]);
  r.challenge.lastMoveAt -= 10_000;
  assert.equal(r.undo(a), null); assert.equal(r.undo(a), null);
  assert.equal(r.challenge.used, 0);
  for (const m of SOL) r.doMove(a, m);
  assert.equal(r.result.ok, true);
  assert.equal(r.result.awaitConfirm, a, '연습은 성공해도 [다음 문제]를 기다림');
  assert.equal(r.players.get(a).score, 1);
  r.dispose();
});

test('7점 도달해도 최하위가 동률이면 계속, 풀리면 종료', () => {
  const r = room([['A', 7, 0], ['B', 1, 0], ['C', 1, 0]]);
  assert.equal(r.endCheck(), 'tie');
  r.players.get(r.order[2]).score = 0;
  assert.equal(r.endCheck(), 'end');
  r.players.get(r.order[0]).score = 6;
  assert.equal(r.endCheck(), null);
  r.dispose();
});

test('버저 후 2분 안에 수를 못 정하면 −1', () => {
  const { r, a } = challengeRoom();
  r.phase = 'buzz';
  assert.equal(r.doBuzz(a), null);
  assert.equal(r.phase, 'declare');
  r.declareTimeout();
  assert.equal(r.phase, 'judge');
  assert.equal(r.result.ok, false);
  assert.equal(r.result.reason, 'no_declare');
  assert.equal(r.players.get(a).score, -1);
  r.dispose();
});

test('실패하면 도전자가 [확인]을 눌러야 다음 판, 성공은 자동', () => {
  let { r, a, b } = challengeRoom();
  r.phase = 'buzz';
  r.doBuzz(a); r.doDeclare(a, 2); r.doBid(b, 'pass'); r.startChallenge();
  r.doMove(a, SOL[0]); r.doMove(a, SOL[1]); // 2수 썼지만 미완성 → 실패
  assert.equal(r.result.ok, false);
  assert.equal(r.result.awaitConfirm, a);
  assert.equal(r.deadlineAt, null, '시간 제한 없이 기다림');
  assert.equal(r.confirm(b), 'not_challenger', '도전자만 확인');
  assert.equal(r.phase, 'judge');
  assert.equal(r.confirm(a), null);
  assert.equal(r.phase, 'prepare', '확인 → 다음 문제 준비');
  r.dispose();

  ({ r, a, b } = challengeRoom());
  r.phase = 'buzz';
  r.doBuzz(a); r.doDeclare(a, 3); r.doBid(b, 'pass'); r.startChallenge();
  for (const m of SOL) r.doMove(a, m);
  assert.equal(r.result.ok, true);
  assert.equal(r.result.awaitConfirm, undefined, '성공은 기다리지 않음');
  assert.ok(r.deadlineAt);
  r.dispose();
});

test('실패 해설: 도전자 연결이 끊겨도 자동으로 넘어가지 않음, 다른 사람이 넘길 수 있음', async () => {
  const { r, a, b } = challengeRoom();
  r.phase = 'buzz';
  r.doBuzz(a); r.doDeclare(a, 2); r.doBid(b, 'pass'); r.startChallenge();
  r.doMove(a, SOL[0]); r.doMove(a, SOL[1]);
  assert.deepEqual(r.result.roundStart, [[1, 8, 6], [14, 5, 2, 4], [11, 12, 15, 10, 0, 9, 3], [13, 7]], '해설용 시작 탑');
  assert.equal(r.result.moves.length, 0, 'solution 비어 있는 테스트 문제');
  r.detach(r.players.get(a));
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(r.phase, 'judge', '끊겨도 기다림');
  assert.equal(r.confirm(b), null, '도전자가 없으면 다른 사람이 넘김');
  assert.equal(r.phase, 'prepare');
  r.dispose();
});
