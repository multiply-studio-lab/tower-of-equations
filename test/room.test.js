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
  assert.equal(r.doBuzz(a, 13), 'bad_number');
  assert.equal(r.doBuzz(a, 5), null);
  assert.equal(r.doBuzz(b, 4), 'bad_phase', '버저는 한 명만');
  assert.equal(r.doBid(a, 3), 'already_bid', '선언자는 재입찰 불가');
  assert.equal(r.doBid(b, 5), 'not_lower');
  assert.equal(r.doBid(b, 4), null);
  assert.equal(r.doBid(b, 3), 'already_bid');
  assert.equal(r.doBid(c, 4), 'not_lower');
  assert.equal(r.doBid(c, 'pass'), null);
  assert.equal(r.bidsClosing, true, '전원 응답하면 곧 도전으로');
  r.dispose();
});
