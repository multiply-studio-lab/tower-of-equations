// 수식의 탑 — 서버와 클라이언트가 같이 쓰는 게임 규칙
// 블록 16개 고정 (Round 7 화면 기준): 숫자 2·3·5·7, +2·+3·+5·+7, −2·−3·−5·−7, ×2·×3·×5·×7
// 블록 id 0~15: 종류 = id >> 2 (0 숫자, 1 더하기, 2 빼기, 3 곱하기), 값 = PRIMES[id & 3]
// 자리(stack)는 블록 id 배열이고 index 0이 맨 위다.

export const PRIMES = [2, 3, 5, 7];
export const KIND = { NUM: 0, PLUS: 1, MINUS: 2, TIMES: 3 };
export const BLOCK_COUNT = 16;
export const SLOT_COUNT = 4;

export const kindOf = (id) => id >> 2;
export const valueOf = (id) => PRIMES[id & 3];
export const isNum = (id) => id >> 2 === KIND.NUM;

const SYM = ['', '+', '−', '×'];
export function blockLabel(id) {
  return SYM[kindOf(id)] + valueOf(id);
}
/** 탑을 일반 수식으로: [5, ×2, +3] → "5 × 2 + 3" (곱하기 먼저 계산하는 게 그대로 보인다) */
export function formula(stack) {
  return stack.map((id, i) => (i === 0 || isNum(id) ? String(valueOf(id)) : `${SYM[kindOf(id)]} ${valueOf(id)}`)).join(' ');
}
/** 완성 조건을 왜 못 맞췄는지 */
export function towerProblem(stack, floors, target) {
  if (stack.length !== floors) return `${stack.length}층이라 높이가 달라요`;
  if (!isNum(stack[0])) return '맨 위가 숫자 블록이 아니에요';
  if (stack.slice(1).some(isNum)) return '숫자 블록이 2개 이상이에요';
  const v = evalTower(stack).value;
  return v === target ? null : `값이 ${v}라 ${target}이 아니에요`;
}
const SPOKEN = ['', '더하기 ', '빼기 ', '곱하기 '];
export function blockSpoken(id) {
  return SPOKEN[kindOf(id)] + valueOf(id);
}

/** 연산 하나를 (sum, term) 누적 상태에 적용한다. ×는 먼저, +와 −는 나중에 계산된다. */
function step(acc, id) {
  const p = valueOf(id);
  switch (kindOf(id)) {
    case KIND.TIMES: acc.term *= p; break;
    case KIND.PLUS: acc.sum += acc.term; acc.term = p; break;
    case KIND.MINUS: acc.sum += acc.term; acc.term = -p; break;
    default: throw new Error('숫자 블록은 연산이 아님');
  }
}

/**
 * 한 자리를 탑(수식)으로 읽는다. 맨 위가 숫자이고 나머지가 모두 기호여야 유효하다.
 * @returns {{valid: boolean, value: number|null}}
 */
export function evalTower(stack) {
  if (!stack.length || !isNum(stack[0])) return { valid: false, value: null };
  const acc = { sum: 0, term: valueOf(stack[0]) };
  for (let i = 1; i < stack.length; i++) {
    if (isNum(stack[i])) return { valid: false, value: null };
    step(acc, stack[i]);
  }
  return { valid: true, value: acc.sum + acc.term };
}

/** 위에서부터 계산 과정을 단계별로 돌려준다 (판정 연출용). */
export function evalSteps(stack) {
  const out = [];
  if (!stack.length || !isNum(stack[0])) return out;
  const acc = { sum: 0, term: valueOf(stack[0]) };
  out.push({ id: stack[0], value: acc.sum + acc.term });
  for (let i = 1; i < stack.length; i++) {
    if (isNum(stack[i])) break;
    step(acc, stack[i]);
    out.push({ id: stack[i], value: acc.sum + acc.term });
  }
  return out;
}

/** 완성된 자리 번호(0~3)를 돌려준다. 없으면 -1. */
export function findComplete(stacks, floors, target) {
  for (let i = 0; i < stacks.length; i++) {
    if (stacks[i].length !== floors) continue;
    const r = evalTower(stacks[i]);
    if (r.valid && r.value === target) return i;
  }
  return -1;
}

/**
 * 이동 검증. move = {from, count, to, flip}
 * - from/to: 0~3, count: 1 ~ from 자리 높이
 * - 같은 자리면 flip=true이고 count ≥ 2여야 한다 (제자리 뒤집기)
 * @returns {string|null} 오류 코드, 정상이면 null
 */
export function validateMove(stacks, move) {
  if (!move || typeof move !== 'object') return 'bad_move';
  const { from, to, count, flip } = move;
  if (![0, 1, 2, 3].includes(from) || ![0, 1, 2, 3].includes(to)) return 'bad_slot';
  if (!Number.isInteger(count) || count < 1 || count > stacks[from].length) return 'bad_count';
  if (typeof flip !== 'boolean') return 'bad_flip';
  if (from === to && (!flip || count < 2)) return 'bad_inplace';
  return null;
}

/** 이동을 적용한 새 자리 배열을 돌려준다 (원본은 그대로). 검증은 validateMove로 먼저 한다. */
export function applyMove(stacks, move) {
  const { from, to, count, flip } = move;
  const next = stacks.map((s) => s.slice());
  const seg = next[from].splice(0, count);
  if (flip) seg.reverse();
  next[to] = seg.concat(next[to]);
  return next;
}

export function describeMove(stacks, move) {
  const seg = stacks[move.from].slice(0, move.count).map(blockLabel).join(' ');
  if (move.from === move.to) return `${move.from + 1}번 탑 맨 위 ${move.count}개(${seg}) 제자리 뒤집기`;
  return `${move.from + 1}번 탑 맨 위 ${move.count}개(${seg}) → ${move.to + 1}번 탑${move.flip ? ' (뒤집어서)' : ''}`;
}

// ---------- 무작위 ----------

export function makeRng(seed) {
  // mulberry32: 시드를 주면 재현 가능한 난수
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 16블록을 섞어 각 자리에 1~7개씩 무작위로 나눠 쌓는다. */
/** 7이 들어간 블록 (어린이 난이도에서 뺌) */
export const has7 = (id) => (id & 3) === 3;
/** @param {Function} rng @param {string} [difficulty] 어린이면 7 블록 없이 */
export function randomStart(rng = Math.random, difficulty) {
  const no7 = !!DIFFICULTY[difficulty]?.no7;
  const ids = Array.from({ length: BLOCK_COUNT }, (_, i) => i).filter((id) => !no7 || !has7(id));
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  let h;
  do {
    h = [0, 0, 0, 0].map(() => 1 + Math.floor(rng() * 7));
  } while (h[0] + h[1] + h[2] + h[3] !== ids.length);
  const stacks = [];
  let p = 0;
  for (const n of h) { stacks.push(ids.slice(p, p + n)); p += n; }
  return stacks;
}

// ---------- 난이도 ----------

export const DIFFICULTY = {
  // 어린이: 초급과 같고, 7이 들어간 블록(7·+7·−7·×7)을 빼고 12개로
  kids: { label: '어린이', floors: [2, 3], moves: [1, 3], maxTarget: 20, no7: true },
  // 초급: 2~3층 낮은 탑, 타깃 넘버 20 이하, 1~3수 (문제가 되풀이되지 않게 수는 넉넉히)
  beginner: { label: '초급', floors: [2, 3], moves: [1, 3], maxTarget: 20 },
  easy: { label: '쉬움', floors: [3, 4, 5], moves: [1, 2] },
  normal: { label: '보통', floors: [3, 4, 5, 6], moves: [3, 4] },
  // 어려움: 3수 이하로는 절대 안 풀리고(정확히 확인), 6~7수짜리 해답이 있는 문제
  hard: { label: '어려움', floors: [4, 5, 6, 7, 8], moves: [5, 7] },
};
export const TARGET_MIN = 1;
export const TARGET_MAX = 99;
