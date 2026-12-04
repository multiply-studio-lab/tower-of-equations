import React, { useEffect, useRef, useState, useCallback } from 'react';
import { socket, call, session, savedNick, errText } from './net.js';
import Landing from './Landing.jsx';
import Lobby from './Lobby.jsx';
import Game from './Game.jsx';
import Boot from './Boot.jsx';

export default function App() {
  const [state, setState] = useState(null);
  const [me, setMe] = useState(null);
  const [connected, setConnected] = useState(socket.connected);
  const [everConnected, setEverConnected] = useState(socket.connected);
  const [toast, setToast] = useState(null);
  const [fx, setFx] = useState(null);
  const [preview, setPreview] = useState(null);
  const offset = useRef(0);
  const toastTimer = useRef(null);

  const showToast = useCallback((text, kind = 'error') => {
    clearTimeout(toastTimer.current);
    setToast({ text, kind });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const enter = useCallback((r) => {
    if (r.error) { showToast(errText(r.error)); return false; }
    setMe(r.pid);
    session.set({ code: r.code, token: r.token });
    const url = new URL(location.href);
    url.searchParams.set('room', r.code);
    history.replaceState(null, '', url);
    return true;
  }, [showToast]);

  useEffect(() => {
    const onConnect = async () => {
      setConnected(true);
      setEverConnected(true);
      const s = session.get();
      if (s) {
        const r = await call('resume', s);
        if (r.error) { session.clear(); setMe(null); setState(null); } else setMe(r.pid);
      }
    };
    const onDisconnect = () => setConnected(false);
    const onState = (st) => {
      offset.current = st.serverNow - Date.now();
      window.__towerState = st;
      setState(st);
      setPreview(st.preview);
    };
    const onFx = (f) => setFx({ ...f, key: Date.now() + Math.random() });
    const onPreview = (p) => setPreview(p);
    const onKicked = () => {
      setMe(null); setState(null);
      showToast('다른 탭에서 이 자리로 들어왔어요. 이 탭은 연결을 끊었어요.', 'info');
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('state', onState);
    socket.on('fx', onFx);
    socket.on('preview', onPreview);
    socket.on('kicked', onKicked);
    if (socket.connected) onConnect();
    return () => {
      socket.off('connect', onConnect); socket.off('disconnect', onDisconnect); socket.off('state', onState);
      socket.off('fx', onFx); socket.off('preview', onPreview); socket.off('kicked', onKicked);
    };
  }, [showToast]);

  const leave = async () => {
    await call('leave');
    session.clear();
    setMe(null); setState(null);
    const url = new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(null, '', url);
  };

  const now = () => Date.now() + offset.current;
  const inRoom = me && state;

  if (!everConnected) return <div className="app"><Boot /></div>;

  return (
    <div className="app">
      {!connected && <div className="netbar" role="status">서버에 다시 연결하는 중…</div>}
      {!inRoom && <Landing onEnter={enter} initialNick={savedNick.get()} onError={showToast} />}
      {inRoom && (state.phase === 'lobby'
        ? <Lobby state={state} me={me} onLeave={leave} toast={showToast} />
        : <Game state={state} me={me} now={now} fx={fx} preview={preview} toast={showToast} onLeave={leave} />)}
      {toast && <div className={`toast ${toast.kind}`} role="alert">{toast.text}</div>}
      {inRoom && state.phase !== 'lobby' && (
        <div className="rotate-hint" role="alert">
          <span className="rotate-icon" aria-hidden="true">📱</span>
          <b>폰을 세로로 돌려 주세요</b>
          <small>탑이 높게 쌓이는 게임이라 세로 화면에서 잘 보여요</small>
        </div>
      )}
    </div>
  );
}
