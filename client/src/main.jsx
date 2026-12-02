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
