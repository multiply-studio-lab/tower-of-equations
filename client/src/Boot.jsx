import React, { useEffect, useState } from 'react';
import { Block } from './Block.jsx';
import { wakeServer } from './net.js';

// 서버에 처음 연결될 때까지 보여 주는 화면. 무료 호스팅 서버는 잠들어 있으면 깨어나는 데 30초~1분 걸린다.
const TOWER = [13, 6, 8, 1]; // 아래부터 ×3, +5, −2, 3
const GIVE_UP_MS = 90_000;

export default function Boot() {
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    wakeServer();
    const tick = setInterval(() => setNow(Date.now()), 250);
    const poke = setInterval(wakeServer, 5000);
    return () => { clearInterval(tick); clearInterval(poke); };
  }, []);
  const ms = now - t0;
  const sec = Math.floor(ms / 1000);
  const waking = ms > 3500;
  const stuck = ms > GIVE_UP_MS;
  const pct = Math.min(95, (ms / 60_000) * 100);

  return (
    <main className="boot" aria-busy={!stuck}>
      <div className="boot-tower" aria-hidden="true">
        {TOWER.map((id, i) => <Block key={id} id={id} style={{ animationDelay: `${i * 0.35}s` }} />)}
      </div>
      <h1>수식의 탑</h1>
      {!stuck ? (
        <>
          <p className="boot-msg" role="status">{waking ? '서버를 깨우는 중이에요' : '서버에 연결하는 중…'}</p>
          {waking && (
            <>
              <div className="boot-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
                <i style={{ width: `${pct}%` }} />
              </div>
              <p className="boot-sub">한동안 아무도 접속하지 않으면 서버가 잠들어요. 보통 30초~1분이면 깨어납니다. · {sec}초</p>
            </>
          )}
        </>
      ) : (
        <>
          <p className="boot-msg" role="alert">서버가 응답하지 않아요</p>
          <p className="boot-sub">인터넷 연결을 확인하고 다시 시도해 주세요.</p>
          <button className="btn primary" onClick={() => location.reload()}>다시 시도</button>
        </>
      )}
    </main>
  );
}
