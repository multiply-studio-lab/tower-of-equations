// 출제용 탐색기: 현재 탑에서 BFS로 "목표 층수·값 → 최소 이동 수와 해" 표를 만든다.
// 16블록은 깊이마다 경우의 수가 약 30배씩 늘어나서, 깊이 3까지 상태를 저장하고
// 마지막 1수(깊이 4)는 저장 없이 바뀐 두 자리만 계산해 훑는다. → 최소 4수까지 정확.
import {
  KIND, kindOf, valueOf, isNum, evalTower, applyMove, DIFFICULTY, TARGET_MIN, TARGET_MAX,
} from './game.js';

const keyOf = (stacks) => stacks.map((s) => s.join(',')).join('|');

function* allMoves(stacks) {
  for (let from = 0; from < 4; from++) {
    const len = stacks[from].length;
    for (let count = 1; count <= len; count++) {
      for (let to = 0; to < 4; to++) {
        for (const flip of [false, true]) {
          if (from === to && (!flip || count < 2)) continue;
          yield { from, count, to, flip };
        }
      }
    }
  }
}

// ---- 기호 목록 요약 (O(1)로 앞에 하나씩 붙여 가며 계산) ----
// 기호만 있는 목록 L을 (sum, term) 상태에 적용한 결과를 요약한다:
//   m = 앞쪽 연속 × 곱, hasPM = ± 포함 여부, inner = 첫 ± 이후 끝난 항들의 합, last = 마지막 항
// 숫자 n 다음에 L이 오면 값 = hasPM ? n*m + inner + last : n*m
const EMPTY = { all: true, m: 1, hasPM: false, inner: 0, last: 0 };
const NOT_OPS = { all: false };
function prepend(id, L) {
  if (!L.all || isNum(id)) return NOT_OPS;
  const p = valueOf(id);
  const kd = kindOf(id);
  if (kd === KIND.TIMES) return { all: true, m: p * L.m, hasPM: L.hasPM, inner: L.inner, last: L.last };
  const t = (kd === KIND.PLUS ? p : -p) * L.m;
  return L.hasPM
    ? { all: true, m: 1, hasPM: true, inner: t + L.inner, last: L.last }
    : { all: true, m: 1, hasPM: true, inner: 0, last: t };
}
const towerValue = (n, L) => (L.hasPM ? n * L.m + L.inner + L.last : n * L.m);
// (sum, term) 상태 뒤에 기호 목록 L을 붙였을 때의 최종 값
const finish = (sum, term, L) => sum + term * L.m + (L.hasPM ? L.inner + L.last : 0);

/** 자리 하나의 접미사(위에서 k개를 걷어낸 나머지)별 요약. 뒤에서부터 O(L). */
function summarize(stack) {
  const L = stack.length;
  const ops = new Array(L + 1);   // ops[k] = s[k..]의 기호 목록 요약 (숫자가 섞이면 all=false)
  const tower = new Array(L + 1); // tower[k] = s[k..]를 탑으로 읽은 값 (유효하지 않으면 null)
  ops[L] = EMPTY;
  tower[L] = null;
  for (let k = L - 1; k >= 0; k--) {
    ops[k] = prepend(stack[k], ops[k + 1]);
    tower[k] = isNum(stack[k]) && ops[k + 1].all ? towerValue(valueOf(stack[k]), ops[k + 1]) : null;
  }
  return { tower, ops, len: L };
}

/**
 * @param {number[][]} start 현재 자리 상태
 * @returns {{table: Map<string,{depth:number,node:number,move?:object}>, nodes: object[], ms: number}}
 */
export function analyze(start, storedDepth = 3, scan = true) {
  const t0 = Date.now();
  const nodes = [{ stacks: start, parent: -1, move: null }];
  const seen = new Set([keyOf(start)]);
  const table = new Map();
  const recordStack = (s, idx, depth) => {
    const r = evalTower(s);
    if (!r.valid) return;
    const k = `${s.length}:${r.value}`;
    if (!table.has(k)) table.set(k, { depth, node: idx });
  };
  for (const s of start) recordStack(s, 0, 0);
  let frontier = [0];
  for (let d = 1; d <= storedDepth; d++) {
    const next = [];
    for (const idx of frontier) {
      const st = nodes[idx].stacks;
      // 자식 상태를 실제로 만들기 전에 문자열 키부터 조립해서, 이미 본 상태면 복사하지 않는다
      const whole = st.map((x) => x.join(','));
      for (let from = 0; from < 4; from++) {
        const s = st[from];
        const L = s.length;
        let fwd = '', rev = '';
        for (let count = 1; count <= L; count++) {
          fwd = count === 1 ? String(s[0]) : `${fwd},${s[count - 1]}`;
          rev = count === 1 ? String(s[0]) : `${s[count - 1]},${rev}`;
          const restStr = s.slice(count).join(',');
          for (let to = 0; to < 4; to++) {
            for (let f = 0; f < 2; f++) {
              const flip = f === 1;
              if (from === to && (!flip || count < 2)) continue;
              const seg = flip ? rev : fwd;
              const parts = whole.slice();
              if (from === to) parts[from] = restStr ? `${seg},${restStr}` : seg;
              else {
                parts[from] = restStr;
                parts[to] = whole[to] ? `${seg},${whole[to]}` : seg;
              }
              const k = parts.join('|');
              if (seen.has(k)) continue;
              seen.add(k);
              const mv = { from, count, to, flip };
              const child = applyMove(st, mv);
              nodes.push({ stacks: child, parent: idx, move: mv });
              const ci = nodes.length - 1;
              recordStack(child[to], ci, d);
              if (from !== to) recordStack(child[from], ci, d);
              next.push(ci);
            }
          }
        }
      }
    }
    frontier = next;
  }
  if (scan) scanOne(nodes, frontier, table, storedDepth + 1);
  return { table, nodes, ms: Date.now() - t0 };
}

/** 저장 없이 한 수 더 둘러보며, 바뀐 두 자리만 계산해 표에 없는 값을 채운다. 묶음 크기를 늘려 가며 O(1)씩 갱신. */
function scanOne(nodes, frontier, table, depth) {
  const put = (floors, value, idx, from, count, to, flip) => {
    const k = `${floors}:${value}`;
    if (!table.has(k)) table.set(k, { depth, node: idx, move: { from, count, to, flip } });
  };
  for (const idx of frontier) {
    const st = nodes[idx].stacks;
    const sum = st.map(summarize);
    for (let from = 0; from < 4; from++) {
      const s = st[from];
      const L = s.length;
      // 뒤집지 않음: 위에서부터 count개 = s[0..count-1], 맨 위 s[0]이 숫자여야 함
      let fwdOk = isNum(s[0]);
      let fsum = 0, fterm = fwdOk ? valueOf(s[0]) : 0;
      // 뒤집음: 새 맨 위 = s[count-1](숫자), 그 아래 기호 s[count-2..0]
      let rev = EMPTY; // s[count-2], ..., s[0]의 요약
      for (let count = 1; count <= L; count++) {
        if (count >= 2) {
          const id = s[count - 1];
          if (fwdOk) {
            if (isNum(id)) fwdOk = false;
            else {
              const p = valueOf(id), kd = kindOf(id);
              if (kd === KIND.TIMES) fterm *= p;
              else { fsum += fterm; fterm = kd === KIND.PLUS ? p : -p; }
            }
          }
          rev = prepend(s[count - 2], rev);
        }
        const head = s[count - 1];
        const revOk = isNum(head) && rev.all;
        // 뒤집은 묶음의 (sum, term) 상태
        let rsum = 0, rterm = 0;
        if (revOk) {
          const n = valueOf(head);
          if (rev.hasPM) { rsum = n * rev.m + rev.inner; rterm = rev.last; } else { rterm = n * rev.m; }
        }
        const rest = count < L ? sum[from].tower[count] : null;
        for (let to = 0; to < 4; to++) {
          if (to === from) {
            // 제자리 뒤집기 (2개 이상)
            if (count >= 2 && revOk) {
              const base = sum[from].ops[count];
              if (base.all) put(L, finish(rsum, rterm, base), idx, from, count, to, true);
            }
            continue;
          }
          const base = sum[to].ops[0];
          const h = count + sum[to].len;
          if (base.all) {
            if (fwdOk) put(h, finish(fsum, fterm, base), idx, from, count, to, false);
            if (revOk) put(h, finish(rsum, rterm, base), idx, from, count, to, true);
          }
          if (rest !== null) {
            put(L - count, rest, idx, from, count, to, false);
            put(L - count, rest, idx, from, count, to, true);
          }
        }
      }
    }
  }
}

export function pathTo(nodes, entry) {
  const moves = [];
  if (entry.move) moves.push(entry.move);
  let i = entry.node;
  while (nodes[i].parent !== -1) { moves.push(nodes[i].move); i = nodes[i].parent; }
  return moves.reverse();
}

/** 최소 이동 수만 알고 싶을 때 (테스트용). 없으면 null */
export function minMoves(start, floors, target) {
  const { table, nodes } = analyze(start);
  const e = table.get(`${floors}:${target}`);
  return e ? { depth: e.depth, moves: pathTo(nodes, e) } : null;
}

const ORDER = ['hard', 'normal', 'easy', 'beginner', 'kids'];

/** 층수를 먼저 고르게(후보가 있는 층수 중 균등) 뽑고, 그 층수 안에서 후보를 뽑는다 → 낮은 층만 몰리지 않게 */
function pickByFloor(cands, rng) {
  const by = new Map();
  for (const c of cands) (by.get(c.f) || by.set(c.f, []).get(c.f)).push(c);
  const floors = [...by.keys()];
  const list = by.get(floors[Math.floor(rng() * floors.length)]);
  return list[Math.floor(rng() * list.length)];
}

/**
 * 난이도에 맞는 문제를 고른다. 맞는 게 없으면 한 단계씩 낮춘다.
 * 빠르게: 2수까지 상태를 저장하고 마지막 1수는 훑어서(약 0.1초) "3수 이하로 만들 수 있는 (층수, 값)"과 그 정확한 최소 수를 구한다.
 * - 1~3수 문제: 이 표에서 바로 고른다 (최소 수 정확)
 * - 4수 이상 문제: 무작위로 4~7수를 둬 보며 나온 완성 탑 중 표에 없는 것(= 3수 이하로는 절대 안 됨)을 고른다.
 *   4수로 찾았으면 최소가 정확히 4수다.
 * @returns {{target:number, floors:number, minMoves:number, exact:boolean, solution:object[], difficulty:string, ms:number}|null}
 */
/** @param {string[]} [avoid] 최근에 낸 문제 키 `${floors}:${target}` — 되도록 다시 내지 않음 */
export function makeProblem(start, difficulty = 'normal', rng = Math.random, avoid = []) {
  const t0 = Date.now();
  const maxMoves = DIFFICULTY[difficulty].moves[1];
  const { table, nodes } = analyze(start, Math.min(2, Math.max(1, maxMoves - 1)), true);
  const exactUpTo = Math.min(3, maxMoves); // 표가 정확한 범위
  // 어린이에 맞는 문제가 없으면 쉬움으로
  const tries = difficulty === 'kids' ? ['kids', 'beginner', 'easy'] : difficulty === 'beginner' ? ['beginner', 'easy']
    : ORDER.slice(ORDER.indexOf(difficulty), ORDER.indexOf('easy') + 1);
  const recent = new Set(avoid);
  for (const dk of tries) {
    const cfg = DIFFICULTY[dk];
    let cands = [];
    if (cfg.moves[0] <= exactUpTo) {
      for (const [k, e] of table) {
        const [f, v] = k.split(':').map(Number);
        if (!cfg.floors.includes(f) || v < TARGET_MIN || v > (cfg.maxTarget || TARGET_MAX)) continue;
        if (e.depth < cfg.moves[0] || e.depth > cfg.moves[1]) continue;
        cands.push({ f, v, path: pathTo(nodes, e), exact: true });
      }
    }
    if (cfg.moves[1] > 3 && exactUpTo >= 3) {
      const lo = Math.max(4, cfg.moves[0]);
      const found = walkBeyond(start, table, cfg.floors, lo, cfg.moves[1], rng, dk === 'hard' ? 12000 : 3000);
      for (const c of found) cands.push({ ...c, exact: c.path.length === 4 });
    }
    if (!cands.length) continue;
    // 최근에 낸 문제(같은 층수·타깃 넘버)는 빼기. 남는 게 없으면 그대로
    const fresh = cands.filter((x) => !recent.has(`${x.f}:${x.v}`));
    if (fresh.length) cands = fresh;
    // 어려움은 찾은 해가 긴 것(6~7수)을 먼저
    let list = cands;
    if (dk === 'hard') { const long = cands.filter((x) => x.path.length >= 6); if (long.length) list = long; }
    else {
      // 수 길이별로 고르게 (짧은 해가 훨씬 많아서 그냥 뽑으면 한쪽으로 몰림)
      const lens = [...new Set(cands.map((x) => x.path.length))];
      const L = (dk === 'kids' || dk === 'beginner') ? Math.min(...lens) : lens[Math.floor(rng() * lens.length)];
      list = cands.filter((x) => x.path.length === L);
    }
    const c = pickByFloor(list, rng);
    return { target: c.v, floors: c.f, minMoves: c.path.length, exact: c.exact, solution: c.path, difficulty: dk, ms: Date.now() - t0 };
  }
  return null;
}

/** 무작위로 lo~hi수를 둬 보며, 3수 이하 표에 없는 완성 탑을 모은다 (같은 문제면 더 짧은 해를 남김) */
function walkBeyond(start, table, floors, lo, hi, rng, walks) {
  const cands = new Map();
  for (let w = 0; w < walks; w++) {
    let st = start;
    const path = [];
    const len = lo + Math.floor(rng() * (hi - lo + 1));
    for (let i = 0; i < len; i++) {
      const mv = randomMove(st, rng);
      st = applyMove(st, mv);
      path.push(mv);
      if (path.length < lo) continue;
      for (const s of st) {
        if (!floors.includes(s.length)) continue;
        const r = evalTower(s);
        if (!r.valid || r.value < TARGET_MIN || r.value > TARGET_MAX) continue;
        const k = `${s.length}:${r.value}`;
        if (table.has(k)) continue;
        const prev = cands.get(k);
        if (!prev || path.length < prev.path.length) cands.set(k, { f: s.length, v: r.value, path: path.slice() });
      }
    }
  }
  return [...cands.values()];
}

/** 가능한 수 하나를 바로 뽑는다 (모든 수를 나열하지 않음) */
function randomMove(st, rng) {
  for (;;) {
    const from = Math.floor(rng() * 4);
    const L = st[from].length;
    if (!L) continue;
    const count = 1 + Math.floor(rng() * L);
    const to = Math.floor(rng() * 4);
    const flip = rng() < 0.5;
    if (from === to && (!flip || count < 2)) continue;
    return { from, count, to, flip };
  }
}
