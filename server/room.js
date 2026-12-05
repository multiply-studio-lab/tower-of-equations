// 방 하나의 게임 상태와 규칙 진행 (서버 권한). 클라이언트는 의도만 보내고, 모든 판정은 여기서 한다.
import crypto from 'node:crypto';
import {
  validateMove, applyMove, findComplete, evalTower, randomStart, describeMove, DIFFICULTY,
} from '../shared/game.js';
import { solveInWorker } from './solverPool.js';

const SCALE = Number(process.env.TIME_SCALE || 1); // 테스트에서 시간을 줄이는 배율
const T = {
  reveal: 3000,
  buzz: 5 * 60_000,
  declare: 2 * 60_000,
  bid: 2 * 60_000,
  bidAllDone: 3000,
  challenge: 2 * 60_000,
  judge: 9000,
  voidRound: 4000,
  graceChallenger: 20_000,
  graceOther: 60_000,
  confirmMax: 10 * 60_000, // 실패 해설 확인을 아무도 안 누를 때 최대 대기
  lobbyDrop: 60_000,
};
const ms = (k) => Math.max(50, Math.round(T[k] * SCALE));

export const MAX_PLAYERS = 6;
export const MAX_DECLARE = 12;

export const PHASE = {
  LOBBY: 'lobby', PREPARE: 'prepare', REVEAL: 'reveal', BUZZ: 'buzz', BID: 'bid',
  DECLARE: 'declare', CHALLENGE: 'challenge', JUDGE: 'judge', END: 'end',
};

const clampNick = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 12) || '플레이어';

export class Room {
  constructor(code, io, { solo = false } = {}) {
    this.code = code;
    this.solo = solo; // 혼자 하기: 다른 사람은 들어올 수 없고, 버저 후 입찰 없이 바로 도전
    this.io = io;
    this.players = new Map(); // id → player
    this.order = [];          // 입장 순서 (플레이어 번호)
    this.hostId = null;
    this.settings = { difficulty: 'normal', winScore: 7, roundCap: solo ? 0 : 20, showValue: solo, practice: false }; // 혼자 하기도 도전 → 수 선언 → 풀기
    this.phase = PHASE.LOBBY;
    this.round = 0;
    this.stacks = null;
    this.roundStart = null;
    this.problem = null; // { target, floors, minMoves, solution, difficulty } — minMoves·solution은 판정 전 비공개
    this.buzz = null;    // { pid, n }
    this.bids = {};      // pid → n | 'pass'
    this.lowest = null;  // { pid, n }
    this.challenge = null; // { pid, limit, used, log: [] }
    this.result = null;
    this.final = null;
    this.deadlineAt = null;
    this.timer = null;
    this.preview = null;
    this.lastPreviewAt = 0;
    this.seq = 0;
    this.prefetch = null; // { key, promise } 판정 화면 동안 미리 만드는 다음 문제
    this.emptySince = null;
  }

  // ---------- 사람 ----------

  addPlayer(nick) {
    const id = crypto.randomUUID().slice(0, 8);
    const token = crypto.randomBytes(16).toString('hex');
    const active = this.order.filter((pid) => !this.players.get(pid).spectator).length;
    const spectator = this.phase !== PHASE.LOBBY || active >= MAX_PLAYERS;
    const p = {
      id, token, nick: clampNick(nick), score: 0, fails: 0, wins: 0,
      connected: false, socketId: null, spectator, dropTimer: null, num: this.order.length + 1,
    };
    this.players.set(id, p);
    this.order.push(id);
    if (!this.hostId) this.hostId = id;
    if (this.phase === PHASE.LOBBY && !this.firstStacks) this.prepareFirst();
    return p;
  }

  attach(p, socket) {
    if (p.socketId && p.socketId !== socket.id) {
      // 중복 탭: 새 탭이 제어권을 가져가고, 이전 탭은 끊는다
      const old = this.io.sockets.sockets.get(p.socketId);
      if (old) { old.emit('kicked', { reason: 'other_tab' }); old.data.pid = null; old.leave(this.code); }
    }
    p.socketId = socket.id;
    p.connected = true;
    clearTimeout(p.dropTimer); p.dropTimer = null;
    socket.join(this.code);
    socket.data.room = this.code;
    socket.data.pid = p.id;
    this.emptySince = null;
    this.broadcast();
  }

  detach(p) {
    p.connected = false;
    p.socketId = null;
    clearTimeout(p.dropTimer);
    if (this.phase === PHASE.LOBBY || this.phase === PHASE.END) {
      p.dropTimer = setTimeout(() => this.removePlayer(p.id), ms('lobbyDrop'));
    } else if (this.phase === PHASE.JUDGE && this.result?.awaitConfirm === p.id) {
      // 해설 보다가 다른 앱에 다녀오느라 끊길 수 있으니 자동으로 넘기지 않는다 (돌아오면 계속 확인 대기)
    } else if (this.phase === PHASE.CHALLENGE && this.challenge?.pid === p.id) {
      // 도전자: 20초 유예, 도전 타이머는 계속 흐른다
      p.dropTimer = setTimeout(() => {
        if (!p.connected && this.phase === PHASE.CHALLENGE && this.challenge?.pid === p.id) this.judge(false, 'disconnect');
      }, ms('graceChallenger'));
    } else {
      if (this.phase === PHASE.BID && this.bids[p.id] === undefined) this.bids[p.id] = 'pass';
      this.checkBidsDone();
      p.dropTimer = setTimeout(() => { if (!p.connected && this.phase === PHASE.LOBBY) this.removePlayer(p.id); }, ms('graceOther'));
    }
    if (this.hostId === p.id) this.reassignHost();
    if (![...this.players.values()].some((x) => x.connected)) this.emptySince = Date.now();
    this.broadcast();
  }

  removePlayer(pid) {
    const p = this.players.get(pid);
    if (!p || p.connected) return;
    this.players.delete(pid);
    this.order = this.order.filter((x) => x !== pid);
    if (this.hostId === pid) this.reassignHost();
    this.broadcast();
  }

  reassignHost() {
    const next = this.order.map((id) => this.players.get(id)).find((x) => x.connected);
    if (next) this.hostId = next.id;
  }

  activePlayers() {
    return this.order.map((id) => this.players.get(id)).filter((p) => !p.spectator);
  }

  // ---------- 설정과 시작 ----------

  updateSettings(pid, s) {
    if (pid !== this.hostId) return 'not_host';
    if (this.phase !== PHASE.LOBBY && this.phase !== PHASE.END) return 'bad_phase';
    if (s.difficulty in DIFFICULTY) this.settings.difficulty = s.difficulty;
    if ([5, 7, 10].includes(s.winScore)) this.settings.winScore = s.winScore;
    if ([0, 10, 20, 30].includes(s.roundCap)) this.settings.roundCap = s.roundCap;
    if (typeof s.showValue === 'boolean') this.settings.showValue = s.showValue;
    if (s.difficulty) this.prepareFirst();
    this.broadcast();
    return null;
  }

  /** 게임 종료 화면에서 누구든 '다시 하기' → 같은 설정으로 바로 새 게임 */
  rematch(pid) {
    const p = this.players.get(pid);
    if (this.phase !== PHASE.END) return 'bad_phase';
    if (!p) return 'not_in_room';
    return this.start(pid, true);
  }

  start(pid, anyone = false) {
    if (!anyone && pid !== this.hostId) return 'not_host';
    if (this.phase !== PHASE.LOBBY && this.phase !== PHASE.END) return 'bad_phase';
    // 관전자를 플레이어로 (최대 6명)
    let n = 0;
    for (const id of this.order) {
      const p = this.players.get(id);
      p.spectator = !(p.connected && n < MAX_PLAYERS);
      if (!p.spectator) n++;
      p.score = 0; p.fails = 0; p.wins = 0;
      p.undoLeft = 1; // 되돌리기 아이템: 게임마다 1개
      p.plusLeft = 1; // 1수 추가 아이템: 게임마다 1개
    }
    if (n < (this.solo ? 1 : 2)) return 'need_two';
    this.round = 0;
    this.final = null;
    // 대기실에서 미리 만들어 둔 첫 문제가 있으면 그 탑으로 시작 (대기 0초)
    this.stacks = this.firstStacks || randomStart(Math.random, this.settings.difficulty);
    this.recent = [];
    this.firstStacks = null;
    this.nextRound();
    return null;
  }

  setPhase(phase, dur) {
    clearTimeout(this.timer);
    this.timer = null;
    this.phase = phase;
    this.deadlineAt = dur ? Date.now() + dur : null;
    this.phaseDur = dur || null;
    this.preview = null;
  }

  after(dur, fn) {
    clearTimeout(this.timer);
    this.timer = setTimeout(fn, dur);
  }

  async nextRound() {
    const cap = this.settings.roundCap;
    if (cap && this.round >= cap) return this.endGame('round_cap');
    this.round++;
    this.buzz = null; this.bids = {}; this.lowest = null; this.challenge = null; this.result = null;
    this.problem = null;
    this.setPhase(PHASE.PREPARE);
    this.broadcast();
    const token = ++this.seq;
    let prob = null;
    try {
      prob = await this.solveNext();
      if (!prob) { this.stacks = randomStart(Math.random, this.settings.difficulty); prob = await solveInWorker(this.stacks, this.settings.difficulty, this.recent); }
    } catch (e) {
      console.error('solver failed', e);
    }
    if (token !== this.seq || this.phase !== PHASE.PREPARE) return; // 그 사이 방이 바뀜
    if (!prob) { this.stacks = randomStart(Math.random, this.settings.difficulty); return this.nextRound(); }
    this.problem = prob;
    // 한 게임 안에서 이미 낸 문제는 다시 내지 않기 (낼 문제가 없을 때만 예외)
    this.recent = [...(this.recent || []), `${prob.floors}:${prob.target}`].slice(-50);
    this.roundStart = this.stacks.map((s) => s.slice());
    this.setPhase(PHASE.REVEAL, ms('reveal'));
    this.broadcast();
    this.after(ms('reveal'), () => {
      if (this.isPractice()) return this.startPractice();
      this.setPhase(PHASE.BUZZ, ms('buzz'));
      this.broadcast();
      this.after(ms('buzz'), () => this.voidRound());
    });
  }

  /** 대기실에 있는 동안 첫 문제를 미리 만든다 (난이도가 바뀌면 다시) */
  prepareFirst() {
    this.firstStacks = randomStart(Math.random, this.settings.difficulty);
    const keep = this.stacks;
    this.stacks = this.firstStacks;
    this.startPrefetch();
    this.stacks = keep;
  }

  /** 판정 화면이 떠 있는 동안 탑은 더 바뀌지 않으니, 다음 문제를 미리 만들기 시작한다 (느린 서버에서 대기 시간 숨기기) */
  startPrefetch() {
    const key = JSON.stringify([this.stacks, this.settings.difficulty, this.recent || []]);
    const promise = solveInWorker(this.stacks, this.settings.difficulty, this.recent || []).catch(() => null);
    this.prefetch = { key, promise };
  }

  solveNext() {
    const key = JSON.stringify([this.stacks, this.settings.difficulty, this.recent || []]);
    const pf = this.prefetch;
    this.prefetch = null;
    if (pf && pf.key === key) return pf.promise;
    return solveInWorker(this.stacks, this.settings.difficulty, this.recent || []);
  }

  voidRound() {
    this.result = {
      void: true, minMoves: this.problem.minMoves, exact: this.problem.exact !== false, solution: this.describeSolution(),
      roundStart: this.roundStart, moves: this.problem.solution, target: this.problem.target, floors: this.problem.floors,
    };
    this.afterJudge = () => this.nextRound();
    this.setPhase(PHASE.JUDGE, ms('voidRound'));
    this.startPrefetch();
    this.broadcast();
    this.after(ms('voidRound'), () => this.proceed());
  }

  // ---------- 버저와 입찰 ----------

  canPlay(pid) {
    const p = this.players.get(pid);
    return p && !p.spectator;
  }

  // 버저: 누르는 순간 5분이 끝나고, 누른 사람은 2분 안에 몇 수로 할지 정한다 (못 정하면 −1)
  isPractice() { return this.solo && this.settings.practice; }

  /** 빠른 연습: 버저·선언 없이 바로 풀기 (수 제한·시간 제한 없음) */
  startPractice() {
    const p = this.activePlayers()[0];
    if (!p) return;
    this.challenge = { pid: p.id, limit: null, used: 0, log: [], hist: [], practice: true };
    this.setPhase(PHASE.CHALLENGE);
    this.broadcast();
  }

  doBuzz(pid) {
    if (this.phase !== PHASE.BUZZ) return 'bad_phase';
    if (!this.canPlay(pid)) return 'spectator';
    this.buzz = { pid, n: null, at: Date.now() };
    this.io.to(this.code).emit('fx', { type: 'buzz', pid });
    this.setPhase(PHASE.DECLARE, ms('declare'));
    this.broadcast();
    this.after(ms('declare'), () => this.declareTimeout());
    return null;
  }

  doDeclare(pid, n) {
    if (this.phase !== PHASE.DECLARE) return 'bad_phase';
    if (this.buzz?.pid !== pid) return 'not_buzzer';
    if (!Number.isInteger(n) || n < 1 || n > MAX_DECLARE) return 'bad_number';
    this.buzz.n = n;
    this.bids = { [pid]: n };
    this.lowest = { pid, n };
    for (const p of this.activePlayers()) if (!p.connected && p.id !== pid) this.bids[p.id] = 'pass';
    this.io.to(this.code).emit('fx', { type: 'declare', pid, n });
    if (n === 1 || this.activePlayers().length === 1) { this.broadcast(); return this.startChallenge(); }
    this.setPhase(PHASE.BID, ms('bid'));
    this.broadcast();
    this.after(ms('bid'), () => this.startChallenge());
    this.checkBidsDone();
    return null;
  }

  declareTimeout() {
    if (this.phase !== PHASE.DECLARE) return;
    // 버저를 누르고 2분 안에 수를 정하지 못함 → 첫 선언자 실패(−1)
    this.challenge = { pid: this.buzz.pid, limit: null, used: 0, log: [], hist: [] };
    this.judge(false, 'no_declare');
  }


  doBid(pid, n) {
    if (this.phase !== PHASE.BID) return 'bad_phase';
    if (!this.canPlay(pid)) return 'spectator';
    if (this.bids[pid] !== undefined) return 'already_bid';
    if (n === 'pass') {
      this.bids[pid] = 'pass';
    } else {
      if (!Number.isInteger(n) || n < 1) return 'bad_number';
      if (n >= this.lowest.n) return 'not_lower';
      this.bids[pid] = n;
      this.lowest = { pid, n };
      this.io.to(this.code).emit('fx', { type: 'bid', pid, n });
    }
    this.broadcast();
    this.checkBidsDone();
    return null;
  }

  checkBidsDone() {
    if (this.phase !== PHASE.BID || this.bidsClosing) return;
    const waiting = this.activePlayers().filter((p) => this.bids[p.id] === undefined);
    if (waiting.length === 0 || this.lowest.n === 1) {
      this.bidsClosing = true;
      this.deadlineAt = Math.min(this.deadlineAt, Date.now() + ms('bidAllDone'));
      this.broadcast();
      this.after(this.deadlineAt - Date.now(), () => this.startChallenge());
    }
  }

  startChallenge() {
    this.bidsClosing = false;
    const { pid, n } = this.lowest;
    this.challenge = { pid, limit: n, used: 0, log: [], hist: [] };
    this.setPhase(PHASE.CHALLENGE, ms('challenge'));
    const p = this.players.get(pid);
    if (p && !p.connected) {
      clearTimeout(p.dropTimer);
      p.dropTimer = setTimeout(() => {
        if (!p.connected && this.phase === PHASE.CHALLENGE && this.challenge?.pid === pid) this.judge(false, 'disconnect');
      }, ms('graceChallenger'));
    }
    this.broadcast();
    this.after(ms('challenge'), () => this.judge(false, 'timeout'));
  }

  // ---------- 도전 ----------

  doMove(pid, move) {
    if (this.phase !== PHASE.CHALLENGE) return 'bad_phase';
    if (this.challenge.pid !== pid) return 'not_challenger';
    if (this.challenge.limit != null && this.challenge.used >= this.challenge.limit) return 'no_moves_left';
    const mv = move && {
      from: move.from, to: move.to, count: move.count, flip: !!move.flip,
    };
    const err = validateMove(this.stacks, mv);
    if (err) return err;
    const text = describeMove(this.stacks, mv);
    this.challenge.hist.push(this.stacks);
    this.stacks = applyMove(this.stacks, mv);
    this.challenge.used++;
    this.challenge.log.push({ move: mv, text });
    this.preview = null;
    this.io.to(this.code).emit('fx', { type: 'move', move: mv, text });
    // 대결: 선언한 수를 정확히 다 썼을 때만 판정 (더 일찍 완성돼도 남은 수를 채워야 함)
    // 연습: 수 제한이 없으니 완성되는 순간 성공
    const done = findComplete(this.stacks, this.problem.floors, this.problem.target);
    if (this.challenge.limit == null) { if (done !== -1) { this.judge(true, 'complete', done); return null; } }
    else if (this.challenge.used >= this.challenge.limit) {
      this.judge(done !== -1, done !== -1 ? 'complete' : 'not_complete', done); return null;
    }
    this.broadcast();
    return null;
  }

  /** 되돌리기 아이템 (게임마다 1개): 방금 둔 수를 무르고 쓴 수도 하나 돌려받음 */
  undo(pid) {
    const c = this.challenge;
    const p = this.players.get(pid);
    if (this.phase !== PHASE.CHALLENGE || c?.pid !== pid || !p) return 'bad_phase';
    if (!c.hist.length) return 'nothing_to_undo';
    if (!(p.undoLeft > 0)) return 'no_undo_item';
    this.stacks = c.hist.pop();
    c.used--;
    c.log.pop();
    p.undoLeft--;
    this.preview = null;
    this.io.to(this.code).emit('fx', { type: 'undo' });
    this.broadcast();
    return null;
  }

  /** 1수 추가 아이템 (게임마다 1개): 이번 도전에서 쓸 수를 하나 늘림 (늘어난 수를 정확히 써야 성공) */
  plusOne(pid) {
    const c = this.challenge;
    const p = this.players.get(pid);
    if (this.phase !== PHASE.CHALLENGE || c?.pid !== pid || !p || c.limit == null) return 'bad_phase';
    if (!(p.plusLeft > 0)) return 'no_plus_item';
    c.limit++;
    p.plusLeft--;
    this.io.to(this.code).emit('fx', { type: 'plus' });
    this.broadcast();
    return null;
  }

  /** 연습: 처음 모습으로 */
  restart(pid) {
    const c = this.challenge;
    if (this.phase !== PHASE.CHALLENGE || c?.pid !== pid || !c.practice) return 'bad_phase';
    this.stacks = this.roundStart.map((x) => x.slice());
    c.hist = []; c.log = []; c.used = 0;
    this.broadcast();
    return null;
  }

  doPreview(pid, pv) {
    if (this.phase !== PHASE.CHALLENGE || this.challenge.pid !== pid) return;
    const now = Date.now();
    if (now - this.lastPreviewAt < 100) return; // 초당 10회 제한
    this.lastPreviewAt = now;
    if (pv === null) this.preview = null;
    else if (pv && [0, 1, 2, 3].includes(pv.from) && Number.isInteger(pv.count) && pv.count >= 1
      && pv.count <= this.stacks[pv.from].length) {
      this.preview = {
        from: pv.from, count: pv.count, flip: !!pv.flip,
        to: [0, 1, 2, 3].includes(pv.to) ? pv.to : null,
      };
    } else return;
    this.io.to(this.code).volatile.emit('preview', this.preview);
  }

  giveUp(pid) {
    if (this.phase !== PHASE.CHALLENGE || this.challenge.pid !== pid) return 'bad_phase';
    this.judge(false, 'give_up');
    return null;
  }

  describeSolution() {
    let st = this.roundStart;
    return this.problem.solution.map((m) => {
      const t = describeMove(st, m);
      st = applyMove(st, m);
      return t;
    });
  }

  judge(ok, reason, slot = -1) {
    if (this.phase !== PHASE.CHALLENGE && this.phase !== PHASE.DECLARE) return;
    // 시간 초과인데 탑은 완성돼 있으면: 선언한 수를 다 안 써서 실패한 것 (헷갈리지 않게 따로 알림)
    if (!ok && reason === 'timeout' && this.phase === PHASE.CHALLENGE && this.challenge.limit != null
      && this.challenge.used < this.challenge.limit
      && findComplete(this.stacks, this.problem.floors, this.problem.target) !== -1) reason = 'complete_early';
    const c = this.challenge;
    const p = this.players.get(c.pid);
    // 첫 선언자(버저)가 그대로 도전하면 ±1, 2분 동안 더 낮은 횟수로 도전권을 뺏었으면 ±2
    const stolen = this.buzz && this.buzz.pid !== c.pid;
    const points = c.practice ? (ok ? 1 : 0) : stolen ? 2 : 1;
    if (p) {
      if (ok) { p.score += points; p.wins += 1; } else { p.score -= points; p.fails += 1; }
    }
    const tower = slot >= 0 ? this.stacks[slot] : null;
    this.result = {
      ok, reason, pid: c.pid, declared: c.limit, used: c.used, slot, stolen, delta: ok ? points : -points,
      practice: !!c.practice,
      value: tower ? evalTower(tower).value : null,
      minMoves: this.problem.minMoves,
      exact: this.problem.exact !== false,
      roundStart: this.roundStart, moves: this.problem.solution, target: this.problem.target, floors: this.problem.floors,
      solution: this.describeSolution(),
    };
    const end = this.endCheck();
    this.result.tieContinue = end === 'tie';
    this.afterJudge = () => (end === 'end' ? this.endGame('win_score') : this.nextRound());
    // 실패하면 도전자가 해설을 보고 [확인]을 눌러야 다음 판으로
    const wait = (!ok || c.practice) && !!p; // 끊겨 있어도 기다림. 연습은 성공해도 [다음 문제]를 눌러야 넘어감
    if (wait) this.result.awaitConfirm = c.pid;
    this.setPhase(PHASE.JUDGE, wait ? null : ms('judge'));
    if (end !== 'end') this.startPrefetch();
    this.broadcast();
    this.after(wait ? ms('confirmMax') : ms('judge'), () => this.proceed());
  }

  proceed() {
    if (this.phase !== PHASE.JUDGE || !this.afterJudge) return;
    const next = this.afterJudge;
    this.afterJudge = null;
    next();
  }

  confirm(pid) {
    if (this.phase !== PHASE.JUDGE || !this.result?.awaitConfirm) return 'bad_phase';
    if (this.result.awaitConfirm !== pid) {
      const ch = this.players.get(this.result.awaitConfirm);
      if (ch && ch.connected) return 'not_challenger'; // 도전자가 접속해 있으면 도전자만 넘길 수 있다
    }
    this.proceed();
    return null;
  }

  /** 'end' | 'tie'(목표 점수 도달했지만 최하위 동률 → 계속) | null */
  endCheck() {
    if (this.isPractice()) return null;
    const ps = this.activePlayers();
    if (!ps.some((x) => x.score >= this.settings.winScore)) return null;
    if (ps.length < 2) return 'end';
    const min = Math.min(...ps.map((x) => x.score));
    return ps.filter((x) => x.score === min).length > 1 ? 'tie' : 'end';
  }

  endGame(reason) {
    const ps = this.activePlayers();
    const ranking = ps.slice().sort((a, b) => b.score - a.score || a.fails - b.fails || b.wins - a.wins)
      .map((p) => ({ id: p.id, score: p.score, fails: p.fails }));
    // 탈락: 최저점 한 명 (7점 도달로 끝날 때는 endCheck가 동률이 아님을 보장).
    // 라운드 상한으로 끝날 때만 동률이 남을 수 있어서: 실패가 더 많은 사람 → 그래도 같으면 공동 탈락
    const minScore = Math.min(...ps.map((p) => p.score));
    let low = ps.filter((p) => p.score === minScore);
    const maxFails = Math.max(...low.map((p) => p.fails));
    low = low.filter((p) => p.fails === maxFails);
    this.final = { reason, ranking, eliminated: ps.length > 1 ? low.map((p) => p.id) : [], reward: { pieces: 3 } };
    this.setPhase(PHASE.END);
    this.prepareFirst(); // '다시 하기'를 누르면 바로 시작되게
    this.broadcast();
  }

  backToLobby(pid) {
    if (pid !== this.hostId) return 'not_host';
    if (this.phase !== PHASE.END) return 'bad_phase';
    this.setPhase(PHASE.LOBBY);
    this.stacks = null;
    this.problem = null;
    this.final = null;
    for (const p of this.players.values()) p.spectator = false;
    this.prepareFirst();
    this.broadcast();
    return null;
  }

  // ---------- 공개 상태 ----------

  publicState() {
    const revealSolution = this.phase === PHASE.JUDGE || this.phase === PHASE.END;
    return {
      code: this.code,
      solo: this.solo,
      phase: this.phase,
      round: this.round,
      hostId: this.hostId,
      settings: this.settings,
      serverNow: Date.now(),
      deadlineAt: this.deadlineAt,
      phaseDur: this.phaseDur,
      players: this.order.map((id) => {
        const p = this.players.get(id);
        return {
          id: p.id, num: p.num, nick: p.nick, score: p.score, fails: p.fails,
          connected: p.connected, spectator: p.spectator, undoLeft: p.undoLeft ?? 1, plusLeft: p.plusLeft ?? 1,
        };
      }),
      stacks: this.stacks,
      problem: this.problem && this.phase !== PHASE.PREPARE
        ? { target: this.problem.target, floors: this.problem.floors, difficulty: this.problem.difficulty }
        : null,
      buzz: this.buzz && { pid: this.buzz.pid, n: this.buzz.n },
      bids: this.phase === PHASE.BID || this.phase === PHASE.CHALLENGE ? this.bids : {},
      lowest: this.lowest,
      bidsClosing: !!this.bidsClosing,
      challenge: this.challenge && {
        pid: this.challenge.pid, limit: this.challenge.limit, used: this.challenge.used, log: this.challenge.log,
        practice: !!this.challenge.practice,
      },
      practice: this.isPractice(),
      preview: this.preview,
      result: revealSolution ? this.result : null,
      final: this.final,
    };
  }

  broadcast() {
    this.io.to(this.code).emit('state', this.publicState());
  }

  dispose() {
    clearTimeout(this.timer);
    for (const p of this.players.values()) clearTimeout(p.dropTimer);
    this.seq++;
  }
}
