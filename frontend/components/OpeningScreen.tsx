import React from 'react';
import { FishBackground } from './FishBackground';
import { initFirebaseFromUrl, incrementVisitRemote, subscribeVisits, callIncrementFunction } from '../firebaseClient';

interface OpeningScreenProps {
  onStart: () => void;
}

export const OpeningScreen: React.FC<OpeningScreenProps> = ({ onStart }) => {
  const [totalVisits, setTotalVisits] = React.useState<number>(0);
  const [todayVisits, setTodayVisits] = React.useState<number>(0);

  React.useEffect(() => {
    let unsub: any = null;
    let cancelled = false;

    (async () => {
      try {
        const cfg = await initFirebaseFromUrl('/firebase-config.json');
        if (cfg && cfg.cloudFunctionUrl) {
          const data = await callIncrementFunction(cfg.cloudFunctionUrl);
          if (cancelled) return;
          setTotalVisits(data.total || 0);
          setTodayVisits(data.today || 0);
          unsub = subscribeVisits((v) => {
            if (cancelled || !v) return;
            setTotalVisits(v.total || 0);
            setTodayVisits(v.today || 0);
          });
          return;
        }

        // No cloud function configured — try direct transaction in Realtime DB
        try {
          const data = await incrementVisitRemote();
          if (cancelled) return;
          setTotalVisits(data.total || 0);
          setTodayVisits(data.today || 0);
          unsub = subscribeVisits((v) => {
            if (cancelled || !v) return;
            setTotalVisits(v.total || 0);
            setTodayVisits(v.today || 0);
          });
          return;
        } catch (err) {
          console.warn('Realtime DB increment failed, falling back to localStorage:', err);
        }
      } catch (e) {
        console.warn('Firebase init failed, falling back to localStorage:', e);
      }

      // Fallback: localStorage-based counters
      try {
        const KEY_TOTAL = 'PL_TOTAL_VISITS';
        const KEY_TODAY = 'PL_VISITS_TODAY';
        const KEY_DATE = 'PL_VISITS_DATE';

        const now = new Date();
        const todayKey = now.toISOString().slice(0, 10); // YYYY-MM-DD

        const rawTotal = Number(localStorage.getItem(KEY_TOTAL) || 0);
        const storedDate = localStorage.getItem(KEY_DATE);
        let rawToday = Number(localStorage.getItem(KEY_TODAY) || 0);

        if (storedDate !== todayKey) {
          rawToday = 1;
          localStorage.setItem(KEY_TODAY, String(rawToday));
          localStorage.setItem(KEY_DATE, todayKey);
        } else {
          rawToday = rawToday + 1;
          localStorage.setItem(KEY_TODAY, String(rawToday));
        }

        const newTotal = rawTotal + 1;
        localStorage.setItem(KEY_TOTAL, String(newTotal));

        if (!cancelled) {
          setTotalVisits(newTotal);
          setTodayVisits(rawToday);
        }
      } catch (err) {
        console.warn('Visit counter failed:', err);
      }
    })();

    return () => {
      cancelled = true;
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden flex flex-col items-center justify-center">
      {/* Background Animation */}
      <div className="absolute inset-0 z-0">
        <FishBackground />
      </div>

      {/* Total Visits (top-left) */}
      <div className="absolute top-4 left-4 z-20 pointer-events-none">
        <div className="flex items-center gap-3 bg-black/40 backdrop-blur-sm border border-white/10 rounded-full px-4 py-2 text-sm text-slate-100">
          <span className="text-xs text-slate-300 tracking-widest">Total</span>
          <span className="font-mono text-lg text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 drop-shadow-[0_0_12px_rgba(168,85,247,0.5)]">{String(totalVisits).padStart(5, '0')}</span>
        </div>
      </div>

      {/* Content Overlay */}
      <div className="relative z-10 flex flex-col items-center justify-center pointer-events-none">
        <div className="text-center mb-16 animate-in fade-in slide-in-from-bottom-8 duration-1000">
          <h1 className="text-6xl md:text-8xl font-extrabold tracking-tighter mb-4 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">
            Particle Life
          </h1>
          <p className="text-xl md:text-2xl text-slate-300 font-light tracking-widest">
            SIMULATOR <span className="text-sm text-slate-500 ml-2">v1.4.5</span>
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
