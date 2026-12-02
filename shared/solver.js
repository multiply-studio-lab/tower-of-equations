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

/** 자리 하나의 접미사(위에서 k개를 걷어낸 나머지)별 요약. */
function summarize(stack) {
  const L = stack.length;
  const tower = new Array(L + 1); // tower[k] = s[k..]를 탑으로 읽은 값 (유효하지 않으면 null)
  const ops = new Array(L + 1);   // ops[k] = s[k..]가 전부 기호일 때 아래에 깔리는 효과
  for (let k = 0; k <= L; k++) {
    const suf = stack.slice(k);
    const t = evalTower(suf);
    tower[k] = t.valid ? t.value : null;
    let allOps = true;
    for (const id of suf) if (isNum(id)) { allOps = false; break; }
    if (!allOps) { ops[k] = null; continue; }
    // 앞쪽의 연속된 × 곱(m), 첫 ±부터 끝까지의 값(c)
    let i = 0, m = 1;
    while (i < suf.length && kindOf(suf[i]) === KIND.TIMES) { m *= valueOf(suf[i]); i++; }
    let hasPM = i < suf.length, c = 0;
    if (hasPM) {
      let sum = 0, term = (kindOf(suf[i]) === KIND.PLUS ? 1 : -1) * valueOf(suf[i]);
      for (let j = i + 1; j < suf.length; j++) {
        const p = valueOf(suf[j]);
        const kd = kindOf(suf[j]);
        if (kd === KIND.TIMES) term *= p;
        else { sum += term; term = kd === KIND.PLUS ? p : -p; }
      }
      c = sum + term;
    }
    ops[k] = { m, hasPM, c };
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
  const record = (idx, depth) => {
    for (const s of nodes[idx].stacks) {
      const r = evalTower(s);
      if (!r.valid) continue;
      const k = `${s.length}:${r.value}`;
      if (!table.has(k)) table.set(k, { depth, node: idx });
    }
  };
  record(0, 0);
  let frontier = [0];
  for (let d = 1; d <= storedDepth; d++) {
    const next = [];
    for (const idx of frontier) {
      const st = nodes[idx].stacks;
      for (const mv of allMoves(st)) {
        const child = applyMove(st, mv);
        const k = keyOf(child);
        if (seen.has(k)) continue;
        seen.add(k);
        nodes.push({ stacks: child, parent: idx, move: mv });
        const ci = nodes.length - 1;
        record(ci, d);
        next.push(ci);
      }
    }
    frontier = next;
  }
  if (scan) scanOne(nodes, frontier, table, storedDepth + 1);
  return { table, nodes, ms: Date.now() - t0 };
}

/** 저장 없이 한 수 더 둘러보며, 바뀐 두 자리만 계산해 표에 없는 값을 채운다. */
function scanOne(nodes, frontier, table, depth) {
  const put = (floors, value, idx, mv) => {
    const k = `${floors}:${value}`;
    if (!table.has(k)) table.set(k, { depth, node: idx, move: mv });
  };
  for (const idx of frontier) {
    const st = nodes[idx].stacks;
    const sum = st.map(summarize);
    for (let from = 0; from < 4; from++) {
      const s = st[from];
      const L = s.length;
      for (let count = 1; count <= L; count++) {
        for (const flip of [false, true]) {
          // 옮겨지는 묶음을 새 자리의 위쪽으로 읽는다
          const head = flip ? s[count - 1] : s[0];
          let segValid = isNum(head);
          let acc = null;
          if (segValid) {
            acc = { sum: 0, term: valueOf(head) };
            for (let x = 1; x < count; x++) {
              const id = flip ? s[count - 1 - x] : s[x];
              if (isNum(id)) { segValid = false; break; }
              const p = valueOf(id);
              const kd = kindOf(id);
              if (kd === KIND.TIMES) acc.term *= p;
              else { acc.sum += acc.term; acc.term = kd === KIND.PLUS ? p : -p; }
            }
          }
          for (let to = 0; to < 4; to++) {
            if (from === to && (!flip || count < 2)) continue;
            const mv = { from, count, to, flip };
            if (from === to) {
              const base = sum[from].ops[count];
              if (segValid && base) put(L, acc.sum + acc.term * base.m + (base.hasPM ? base.c : 0), idx, mv);
            } else {
              const base = sum[to].ops[0];
              if (segValid && base) {
                put(count + sum[to].len, acc.sum + acc.term * base.m + (base.hasPM ? base.c : 0), idx, mv);
              }
              if (count < L && sum[from].tower[count] !== null) put(L - count, sum[from].tower[count], idx, mv);
            }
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
      const c = cands[Math.floor(rng() * cands.length)];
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
      const moves = [...allMoves(st)];
      const mv = moves[Math.floor(rng() * moves.length)];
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
  const c = list[Math.floor(rng() * list.length)];
  return {
    target: c.v, floors: c.f, minMoves: c.path.length, exact: c.path.length === minLen,
    solution: c.path, difficulty: 'hard', ms: Date.now() - t0,
  };
}
