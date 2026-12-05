import { io } from 'socket.io-client';

// 화면과 서버를 따로 올릴 때(Netlify + Render) 빌드 시 VITE_SERVER_URL로 서버 주소를 넣는다. 비어 있으면 같은 주소.
export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || '').replace(/\/$/, '');
export const socket = io(SERVER_URL || undefined, { transports: ['websocket', 'polling'], reconnectionDelayMax: 3000 });

/** 잠든 서버(무료 호스팅)를 깨우는 요청. 결과는 신경 쓰지 않는다. */
export function wakeServer() {
  return fetch(`${SERVER_URL}/healthz`, { cache: 'no-store' }).catch(() => {});
}

/** 서버에 요청하고 응답을 기다린다. 응답이 없으면 {error:'timeout'} */
export function call(ev, data) {
  return new Promise((res) => {
    socket.timeout(8000).emit(ev, data, (err, r) => res(err ? { error: 'timeout' } : r || { ok: true }));
  });
}

const KEY = 'tower.session';
export const session = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } },
  clear() { try { localStorage.removeItem(KEY); } catch { /* noop */ } },
};
export const savedNick = {
  get() { try { return localStorage.getItem('tower.nick') || ''; } catch { return ''; } },
  set(v) { try { localStorage.setItem('tower.nick', v); } catch { /* noop */ } },
};

export const ERRORS = {
  no_room: '방을 찾을 수 없어요. 코드를 확인해 주세요.',
  solo_room: '혼자 하기 중인 방이라 들어갈 수 없어요.',
  no_player: '이전 자리 정보가 만료됐어요.',
  not_host: '방장만 할 수 있어요.',
  nothing_to_undo: '되돌릴 수가 없어요.',
  no_undo_item: '되돌리기 아이템을 이미 썼어요.',
  no_plus_item: '1수 추가 아이템을 이미 썼어요.',
  need_two: '2명 이상 있어야 시작할 수 있어요.',
  bad_phase: '지금은 할 수 없어요.',
  spectator: '관전 중에는 참여할 수 없어요.',
  bad_number: '횟수를 다시 확인해 주세요.',
  not_lower: '현재 최저보다 적은 횟수만 낼 수 있어요.',
  already_bid: '이미 입찰했어요.',
  not_challenger: '도전자만 옮길 수 있어요.',
  no_moves_left: '이동 횟수를 다 썼어요.',
  bad_inplace: '제자리 뒤집기는 2개 이상일 때만 돼요.',
  bad_count: '옮길 개수가 올바르지 않아요.',
  rate_limited: '너무 빨라요. 잠시 후 다시.',
  timeout: '서버 응답이 없어요. 연결을 확인해 주세요.',
  not_in_room: '방에 들어가 있지 않아요.',
};
export const errText = (code) => ERRORS[code] || `오류: ${code}`;
