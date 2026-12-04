// 출제 계산(수 초)은 워커 스레드에서 돌린다. 메인 스레드가 막히면 모든 방의 타이머와 메시지가 멈추기 때문.
import { Worker } from 'node:worker_threads';
import os from 'node:os';

const MAX = Math.max(1, Math.min(4, os.cpus().length));
let running = 0;
const queue = [];

const WORKER_SRC = new URL('./solverWorker.js', import.meta.url);

function runNext() {
  if (running >= MAX || !queue.length) return;
  const job = queue.shift();
  running++;
  const w = new Worker(WORKER_SRC, { workerData: job.input });
  let done = false;
  const finish = (err, res) => {
    if (done) return;
    done = true;
    running--;
    w.terminate().catch(() => {});
    err ? job.reject(err) : job.resolve(res);
    runNext();
  };
  w.once('message', (m) => finish(null, m));
  w.once('error', (e) => finish(e));
  w.once('exit', (code) => finish(code === 0 ? null : new Error('solver exit ' + code), null));
}

/** @returns {Promise<{target,floors,minMoves,solution,difficulty,ms}|null>} */
export function solveInWorker(stacks, difficulty) {
  return new Promise((resolve, reject) => {
    queue.push({ input: { stacks, difficulty }, resolve, reject });
    runNext();
  });
}

/** 연습 힌트: 지금 모습에서 3수 안의 해답 (없으면 null) */
export function hintInWorker(stacks, floors, target) {
  return new Promise((resolve, reject) => {
    queue.push({ input: { kind: 'hint', stacks, floors, target }, resolve, reject });
    runNext();
  });
}
