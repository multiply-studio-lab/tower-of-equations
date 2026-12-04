import { parentPort, workerData } from 'node:worker_threads';
import { makeProblem, analyze, pathTo } from '../shared/solver.js';

const d = workerData;
if (d.kind === 'hint') {
  // 지금 모습에서 3수 안에 목표 탑을 만드는 길 (없으면 null)
  const { table, nodes } = analyze(d.stacks, 2, true);
  const e = table.get(`${d.floors}:${d.target}`);
  parentPort.postMessage(e ? pathTo(nodes, e) : null);
} else {
  parentPort.postMessage(makeProblem(d.stacks, d.difficulty));
}
