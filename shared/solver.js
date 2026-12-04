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

const ORDER = ['hard', 'normal', 'easy'];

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
 * @returns {{target:number, floors:number, minMoves:number, solution:object[], difficulty:string, ms:number}|null}
 */
export function makeProblem(start, difficulty = 'normal', rng = Math.random) {
  if (difficulty === 'hard') {
    // 후보가 드문 배치가 있어서, 못 찾으면 더 많이 둘러보고 타깃 범위를 넓혀 한 번 더
    const h = makeHard(start, rng) || makeHard(start, rng, { walks: 30000, targetMax: 199 });
    if (h) return h;
    difficulty = 'normal';
  }
  // 필요한 최대 수 - 1 깊이까지만 저장하고 마지막 1수는 스캔 (쉬움은 훨씬 빠름)
  const maxMoves = DIFFICULTY[difficulty].moves[1];
  const { table, nodes, ms } = analyze(start, Math.max(1, maxMoves - 1), true);
  const tries = ORDER.slice(ORDER.indexOf(difficulty));
  for (const dk of tries) {
    const cfg = DIFFICULTY[dk];
    const cands = [];
    for (const [k, e] of table) {
      const [f, v] = k.split(':').map(Number);
      if (!cfg.floors.includes(f)) continue;
      if (v < TARGET_MIN || v > TARGET_MAX) continue;
      if (e.depth < cfg.moves[0] || e.depth > cfg.moves[1]) continue;
      cands.push({ f, v, e });
    }
    if (cands.length) {
      const c = pickByFloor(cands, rng);
      return { target: c.v, floors: c.f, minMoves: c.e.depth, exact: true, solution: pathTo(nodes, c.e), difficulty: dk, ms };
    }
  }
  return null;
}

/**
 * 어려움 문제. 16블록에서 최소 6~7수를 정확히 증명하려면 라운드마다 1분 넘게 걸려서,
 * (1) 4수 이하로 만들 수 있는 (층수, 값)을 정확히 전부 구하고(깊이 3 저장 + 1수 스캔, 수 초)
 * (2) 현재 탑에서 무작위로 5~7수를 둬 보며 나온 완성 탑 중 (1)에 없는 것을 고른다.
 * → 4수 이하로는 절대 안 풀리고, 5~7수 해답은 반드시 있다. 해답 길이가 5면 그게 정확한 최소다.
 */
export function makeHard(start, rng = Math.random, { walks = 20000, minLen = 5, maxLen = 7, targetMax = TARGET_MAX } = {}) {
  const t0 = Date.now();
  const cfg = DIFFICULTY.hard;
  const { table } = analyze(start, 3, true);
  const cands = new Map(); // key → {f, v, path}
  for (let w = 0; w < walks; w++) {
    let st = start;
    const path = [];
    const len = minLen + Math.floor(rng() * (maxLen - minLen + 1));
    for (let i = 0; i < len; i++) {
      const mv = randomMove(st, rng);
      st = applyMove(st, mv);
      path.push(mv);
      if (path.length < minLen) continue;
      for (const s of st) {
        if (!cfg.floors.includes(s.length)) continue;
        const r = evalTower(s);
        if (!r.valid || r.value < TARGET_MIN || r.value > targetMax) continue;
        const k = `${s.length}:${r.value}`;
        if (table.has(k)) continue; // 4수 이하로 풀림 → 어려움 아님
        const prev = cands.get(k);
        if (!prev || path.length < prev.path.length) cands.set(k, { f: s.length, v: r.value, path: path.slice() });
      }
    }
  }
  if (!cands.size) return null;
  // 찾은 가장 짧은 해가 6~7수인 것을 먼저 고른다 (실제 최소도 6~7수일 가능성이 큼)
  const all = [...cands.values()];
  const long = all.filter((x) => x.path.length >= 6);
  const list = long.length ? long : all;
  const c = pickByFloor(list, rng);
  return {
    target: c.v, floors: c.f, minMoves: c.path.length, exact: c.path.length === minLen,
    solution: c.path, difficulty: 'hard', ms: Date.now() - t0,
  };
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
