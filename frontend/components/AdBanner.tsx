import React, { useState, useEffect, useRef } from 'react';
import { Advertisement } from '../types';
import { ENABLE_ADS } from '../constants';

interface AdBannerProps {
  ads: Advertisement[];
  trigger: number;
}

export const AdBanner: React.FC<AdBannerProps> = ({ ads, trigger }) => {
  // Respect global compile-time toggle
  if (!ENABLE_ADS) return null;
  const [activeAd, setActiveAd] = useState<Advertisement | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [adsEnabled, setAdsEnabled] = useState<boolean>(true);
  
  // 마지막으로 광고가 노출된 시간을 추적 (초기값 0)
  const lastShownTimeRef = useRef<number>(0);

  useEffect(() => {
    // load preference from localStorage on mount
    try {
      const raw = localStorage.getItem('adsEnabled');
      if (raw !== null) setAdsEnabled(raw === 'true');
    } catch (e) {
      // ignore
    }
    if (trigger === 0) return; // 초기 렌더링 시에는 노출하지 않음

    // respect user preference
    if (!adsEnabled) return;

    const now = Date.now();
    const COOLDOWN_MS = 10 * 60 * 1000; // 10분 (밀리초 단위)

    // 마지막 노출 시간으로부터 10분이 지나지 않았다면 무시
    if (now - lastShownTimeRef.current < COOLDOWN_MS) {
      return;
    }

    // 만료되지 않은 광고만 필터링
    const validAds = ads.filter(ad => new Date(ad.expiryDate) > new Date());
    
    if (validAds.length > 0) {
      // 유효한 광고 중 랜덤으로 하나 선택
      const randomAd = validAds[Math.floor(Math.random() * validAds.length)];
      setActiveAd(randomAd);
      setIsVisible(true);
      
      // 광고 노출 시간 업데이트
      lastShownTimeRef.current = now;
      
      // 8초 후 자동으로 광고 숨김
      const timer = setTimeout(() => setIsVisible(false), 8000);
      return () => clearTimeout(timer);
    }
  }, [trigger, ads]);

  // persist preference when changed
  useEffect(() => {
    try { localStorage.setItem('adsEnabled', adsEnabled ? 'true' : 'false'); } catch (e) {}
    if (!adsEnabled) {
      // hide any visible ad immediately when disabled
      setIsVisible(false);
      setActiveAd(null);
    }
  }, [adsEnabled]);

  // If ads disabled, show a small enable button instead of ads
  if (!adsEnabled) {
    return (
      <div className="absolute top-3 right-3 z-50 pointer-events-auto">
        <button
          onClick={() => setAdsEnabled(true)}
          className="px-2 py-1 rounded bg-slate-700 text-white text-xs shadow-lg"
          title="Enable ads"
        >
          Enable Ads
        </button>
      </div>
    );
  }

  if (!activeAd) return null;

  return (
    <div 
      className={`absolute top-0 left-1/2 -translate-x-1/2 z-30 transition-transform duration-700 ease-out ${
        isVisible ? 'translate-y-4' : '-translate-y-full'
      }`}
    >
      <div className="relative group shadow-2xl rounded-xl overflow-hidden border border-slate-700/50 bg-slate-800/80 backdrop-blur-sm p-1 pointer-events-auto">
        {/* Close button */}
        <button
          onClick={() => setIsVisible(false)}
          className="absolute top-1 right-1 w-6 h-6 bg-black/60 hover:bg-black/90 text-white rounded-full flex items-center justify-center z-10 opacity-0 group-hover:opacity-100 transition-opacity"
          title="Close ad"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3 h-3">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
        
        {/* Ad image (supports GIF) */}
        <a href={activeAd.linkUrl} target="_blank" rel="noreferrer" className="block">
          <img 
            src={activeAd.imageUrl} 
            alt={activeAd.altText} 
            className="w-80 h-20 object-cover rounded-lg" 
          />
        </a>
        
        {/* AD 라벨 */}
        <div className="absolute bottom-1 right-2 text-[9px] font-bold text-white/60 bg-black/40 px-1.5 py-0.5 rounded pointer-events-none">
          AD
        </div>

        {/* Disable ads */}
        <div className="absolute bottom-1 left-2 pointer-events-auto">
          <button
            onClick={() => setAdsEnabled(false)}
            className="text-[10px] px-2 py-0.5 rounded bg-black/40 text-white/70 hover:bg-black/60"
            title="Disable ads"
          >
            Disable Ads
          </button>
        </div>
      </div>
    </div>
  );
};
