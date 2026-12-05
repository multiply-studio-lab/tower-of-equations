import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evalTower, validateMove, applyMove, findComplete, randomStart, has7, makeRng, blockLabel, BLOCK_COUNT,
} from '../shared/game.js';
import { analyze, minMoves, makeProblem, pathTo } from '../shared/solver.js';

// id 표: 숫자 0:2 1:3 2:5 3:7 / + 4..7 / − 8..11 / × 12..15
const B = (label) => {
  for (let i = 0; i < 16; i++) if (blockLabel(i) === label.replace('-', '−').replace('x', '×')) return i;
  throw new Error('no block ' + label);
};
const S = (...labels) => labels.map(B);

// Round 7 방송 화면 (index 0 = 맨 위)
const ROUND7 = [
  S('3', '-2', '+5'),
  S('x5', '+3', '5', '+2'),
  S('-7', 'x2', 'x7', '-5', '2', '-3', '7'),
  S('x3', '+7'),
];

test('블록은 16개, 라벨이 화면과 같다', () => {
  const labels = Array.from({ length: BLOCK_COUNT }, (_, i) => blockLabel(i));
  assert.deepEqual(labels, ['2', '3', '5', '7', '+2', '+3', '+5', '+7', '−2', '−3', '−5', '−7', '×2', '×3', '×5', '×7']);
});

test('수식 평가: 위에서 아래로, ×를 먼저', () => {
  assert.deepEqual(evalTower(S('5', '+3', 'x2')), { valid: true, value: 11 });
  assert.deepEqual(evalTower(S('5', 'x2', '+3')), { valid: true, value: 13 });
  assert.deepEqual(evalTower(S('2', '-7', 'x3')), { valid: true, value: -19 });
  assert.deepEqual(evalTower(S('2', '-3', '+5')), { valid: true, value: 4 });
  assert.deepEqual(evalTower(S('3', 'x7', 'x5', '-2', 'x3', '+7')), { valid: true, value: 3 * 7 * 5 - 2 * 3 + 7 });
  assert.equal(evalTower(S('+2', '3')).valid, false, '맨 위가 기호');
  assert.equal(evalTower(S('3', '2')).valid, false, '중간에 숫자');
  assert.equal(evalTower([]).valid, false);
});

test('이동 검증과 적용', () => {
  const s = ROUND7;
  assert.equal(validateMove(s, { from: 0, count: 0, to: 1, flip: false }), 'bad_count');
  assert.equal(validateMove(s, { from: 0, count: 4, to: 1, flip: false }), 'bad_count');
  assert.equal(validateMove(s, { from: 0, count: 1, to: 0, flip: true }), 'bad_inplace', '1개 제자리 뒤집기 불가');
  assert.equal(validateMove(s, { from: 0, count: 2, to: 0, flip: false }), 'bad_inplace');
  assert.equal(validateMove(s, { from: 0, count: 2, to: 0, flip: true }), null);
  assert.equal(validateMove(s, { from: 5, count: 1, to: 0, flip: false }), 'bad_slot');

  const a = applyMove(s, { from: 0, count: 2, to: 3, flip: false });
  assert.deepEqual(a[0], S('+5'));
  assert.deepEqual(a[3], S('3', '-2', 'x3', '+7'));
  const b = applyMove(s, { from: 0, count: 2, to: 3, flip: true });
  assert.deepEqual(b[3], S('-2', '3', 'x3', '+7'), '뒤집으면 순서 반대');
  const c = applyMove(s, { from: 2, count: 7, to: 2, flip: true });
  assert.deepEqual(c[2], s[2].slice().reverse());
  assert.deepEqual(s[0], S('3', '-2', '+5'), '원본 불변');
});

test('Round 7: 타깃 4 · 3층의 최소 이동은 3수', () => {
  const r = minMoves(ROUND7, 3, 4);
  assert.equal(r.depth, 3);
  let st = ROUND7;
  for (const m of r.moves) { assert.equal(validateMove(st, m), null); st = applyMove(st, m); }
  assert.notEqual(findComplete(st, 3, 4), -1);
});

test('마지막 1수 스캔 결과 = 그 깊이까지 직접 저장한 BFS 결과', () => {
  const rng = makeRng(7);
  for (let t = 0; t < 4; t++) {
    const st = randomStart(rng);
    const a = analyze(st, 2, true).table;  // 깊이 2 저장 + 3번째 수 스캔
    const b = analyze(st, 3, false).table; // 깊이 3까지 저장
    assert.equal(a.size, b.size);
    for (const [k, e] of b) assert.equal(a.get(k)?.depth, e.depth, k);
  }
});

test('출제: 해답 경로를 실제로 따라가면 완성되고, 더 짧은 해는 없다', () => {
  const rng = makeRng(42);
  for (const diff of ['kids', 'beginner', 'easy', 'normal', 'hard']) {
    const st = randomStart(rng);
    const p = makeProblem(st, diff, rng);
    assert.ok(p, diff);
    assert.equal(p.solution.length, p.minMoves);
    let cur = st;
    for (const m of p.solution) { assert.equal(validateMove(cur, m), null); cur = applyMove(cur, m); }
    assert.notEqual(findComplete(cur, p.floors, p.target), -1);
    assert.equal(findComplete(st, p.floors, p.target), -1, '시작부터 완성된 문제는 내지 않음');
    console.log(`  ${diff}: 타깃 ${p.target}, ${p.floors}층, 최소 ${p.minMoves}수 (${p.difficulty}, ${p.ms}ms)`);
  }
});

test('무작위 시작: 16개 전부, 각 자리 1~7개', () => {
  const rng = makeRng(1);
  for (let t = 0; t < 200; t++) {
    const st = randomStart(rng);
    assert.equal(st.length, 4);
    assert.deepEqual(st.flat().sort((x, y) => x - y), Array.from({ length: 16 }, (_, i) => i));
    for (const s of st) assert.ok(s.length >= 1 && s.length <= 7);
  }
});

test('어려움: 3수 이하로는 안 풀리고, 5~7수 해답은 실제로 완성된다', () => {
  const rng = makeRng(2026);
  for (let t = 0; t < 3; t++) {
    const st = randomStart(rng);
    const p = makeProblem(st, 'hard', rng);
    assert.equal(p.difficulty, 'hard');
    assert.ok(p.solution.length >= 5 && p.solution.length <= 7, `해답 길이 ${p.solution.length}`);
    assert.equal(analyze(st, 2, true).table.has(`${p.floors}:${p.target}`), false, '3수 이하로 풀리면 안 됨');
    let cur = st;
    for (const m of p.solution) { assert.equal(validateMove(cur, m), null); cur = applyMove(cur, m); }
    assert.notEqual(findComplete(cur, p.floors, p.target), -1);
    console.log(`  hard: 타깃 ${p.target}, ${p.floors}층, 해답 ${p.solution.length}수${p.exact ? '(정확한 최소)' : ''} (${p.ms}ms)`);
  }
});

test('어린이: 2~3층, 타깃 20 이하, 대부분 1수', () => {
  const rng = makeRng(7);
  let one = 0, n = 0;
  for (let t = 0; t < 100; t++) {
    const p = makeProblem(randomStart(rng), 'kids', rng);
    assert.ok(p);
    if (p.difficulty !== 'kids') continue;
    n++;
    assert.ok([2, 3].includes(p.floors), `층수 ${p.floors}`);
    assert.ok(p.target >= 1 && p.target <= 20, `타깃 ${p.target}`);
    assert.ok(p.minMoves <= 2);
    if (p.minMoves === 1) one++;
  }
  assert.ok(n >= 95, `어린이 문제 ${n}/100`);
  assert.ok(one / n > 0.6, `1수 비율 ${one}/${n}`);
});

test('어린이: 7이 들어간 블록 없이 12개, 초급: 16개', () => {
  const rng = makeRng(3);
  for (let t = 0; t < 50; t++) {
    const k = randomStart(rng, 'kids').flat();
    assert.equal(k.length, 12);
    assert.ok(!k.some(has7), '7 블록이 있음');
    const p = makeProblem(randomStart(rng, 'kids'), 'kids', rng);
    assert.ok(p && p.solution.length >= 1);
    assert.equal(randomStart(rng, 'beginner').flat().length, 16);
  }
});

test('최근 문제는 다시 내지 않음', () => {
  const rng = makeRng(11);
  const st = randomStart(rng, 'beginner');
  const a = makeProblem(st, 'beginner', rng);
  for (let t = 0; t < 20; t++) {
    const b = makeProblem(st, 'beginner', rng, [`${a.floors}:${a.target}`]);
    assert.notEqual(`${b.floors}:${b.target}`, `${a.floors}:${a.target}`);
  }
});
