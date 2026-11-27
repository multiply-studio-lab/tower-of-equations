import { parentPort, workerData } from 'node:worker_threads';
import { makeProblem } from '../shared/solver.js';

const { stacks, difficulty } = workerData;
parentPort.postMessage(makeProblem(stacks, difficulty));
