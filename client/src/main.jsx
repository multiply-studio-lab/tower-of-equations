// 실제로 보이는 화면 높이 (주소창·툴바 제외). 100dvh를 모르는 옛 브라우저나 툴바가 오락가락하는 폰에서도 맞게
function setAppH() {
  const h = window.visualViewport?.height || window.innerHeight;
  document.documentElement.style.setProperty('--app-h', `${Math.round(h)}px`);
}
setAppH();
window.addEventListener('resize', setAppH);
window.addEventListener('orientationchange', () => setTimeout(setAppH, 200));
window.visualViewport?.addEventListener('resize', setAppH);

import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import '@fontsource/jua/400.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './styles.css';

// Netlify처럼 오른쪽 아래에 로고가 떠 있는 호스팅이면 그 자리를 비운다 (빌드 시 VITE_BADGE_SAFE=1)
if (import.meta.env.VITE_BADGE_SAFE === '1') document.documentElement.classList.add('badge-safe');

createRoot(document.getElementById('root')).render(<App />);
