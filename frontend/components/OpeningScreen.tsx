import React, { useEffect } from 'react';
import { FishBackground } from './FishBackground';

interface OpeningScreenProps {
  onStart: () => void;
}

export const OpeningScreen: React.FC<OpeningScreenProps> = ({ onStart }) => {
  // 방문자 카운트(Firebase) 관련 기능 제거됨

  useEffect(() => {
    const id = 'G-LB7N4FNE9B';
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.appendChild(script);
    (window as any).dataLayer = (window as any).dataLayer || [];
    function gtag(...args: any[]) { (window as any).dataLayer.push(args); }
    (window as any).gtag = gtag;
    (window as any).gtag('js', new Date());
    (window as any).gtag('config', id);
    return () => {
      try {
        document.head.removeChild(script);
      } catch (e) {
        // ignore
      }
    };
  }, []);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden flex flex-col items-center justify-center">
      {/* Background Animation */}
      <div className="absolute inset-0 z-0">
        <FishBackground />
      </div>

      {/* 방문자 카운트 UI 제거됨 */}

      {/* Content Overlay */}
      <div className="relative z-10 flex flex-col items-center justify-center pointer-events-none">
        <div className="text-center mb-16 animate-in fade-in slide-in-from-bottom-8 duration-1000">
          <h1 className="text-6xl md:text-8xl font-extrabold tracking-tighter mb-4 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">
            Particle Life
          </h1>
          <p className="text-xl md:text-2xl text-slate-300 font-light tracking-widest">
            SIMULATOR <span className="text-sm text-slate-500 ml-2">v1.4.6</span>
          </p>
        </div>

        <button
          onClick={onStart}
          className="pointer-events-auto group relative px-12 py-4 bg-transparent overflow-hidden rounded-full transition-all duration-300 hover:scale-105 active:scale-95"
        >
          <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-blue-600 to-purple-600 opacity-80 group-hover:opacity-100 transition-opacity"></div>
          <div className="absolute inset-0 w-full h-full rounded-full border-2 border-white/20 group-hover:border-white/50 transition-colors"></div>
          <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-purple-600 rounded-full blur opacity-30 group-hover:opacity-60 transition-opacity duration-500"></div>
          
          <span className="relative text-white font-bold text-2xl tracking-widest flex items-center gap-3">
            PLAY
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-6 h-6 group-hover:translate-x-1 transition-transform">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
            </svg>
          </span>
        </button>
      </div>

      {/* Footer Info */}
      <div className="absolute bottom-10 left-0 right-0 text-center z-10 pointer-events-none animate-in fade-in duration-1000 delay-500 pb-[env(safe-area-inset-bottom)]">
        <p className="text-slate-500 text-xs font-light tracking-wider">
          © 2026 Particle Life Simulator. All rights reserved.
        </p>
        <p className="text-slate-600 text-[10px] mt-1.5 tracking-widest">
          Contact: jangdoin@gmail.com
        </p>
      </div>
    </div>
  );
};
