import { parentPort, workerData } from 'node:worker_threads';
import { makeProblem } from '../shared/solver.js';

parentPort.postMessage(makeProblem(workerData.stacks, workerData.difficulty, Math.random, workerData.avoid || []));
