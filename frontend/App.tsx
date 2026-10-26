import React, { useState, useCallback, useEffect, useRef } from 'react';
import { ControlPanel } from './components/ControlPanel';
import { SimulationCanvas } from './components/SimulationCanvas';
import { Toolbar } from './components/Toolbar';
import { Gallery } from './components/Gallery';
import { BgmPlayer } from './components/BgmPlayer';
import { OpeningScreen } from './components/OpeningScreen';
import { AdBanner } from './components/AdBanner';
import { Container } from './components/Container';
import { DEFAULT_CONFIG, SIMULATION_ADS, ENABLE_ADS } from './constants';
import { ContainerItem, Particle, SimulationConfig, ToolType, Snapshot } from './types';

const CACHE_KEYS = {
  GENERAL: 'PL_CONTAINER_GENERAL',
  LOADED: 'PL_CONTAINER_LOADED',
};

const buildContainerPreviewDataUrl = (cluster: Particle[]) => {
  if (cluster.length === 0) return '';

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const p of cluster) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const pad = 10;
  const baseW = Math.max(56, maxX - minX + pad * 2);
  const baseH = Math.max(56, maxY - minY + pad * 2);
  const scale = Math.min(1, 72 / Math.max(baseW, baseH));
  const width = Math.max(56, Math.round(baseW * scale));
  const height = Math.max(56, Math.round(baseH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.fillRect(0, 0, width, height);

  for (const p of cluster) {
    const px = (p.x - minX + pad) * scale;
    const py = (p.y - minY + pad) * scale;
    const colorHue = (p.color * 67) % 360;
    ctx.fillStyle = `hsl(${colorHue}, 85%, 68%)`;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1.8, 2.6 * scale), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.8)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  return canvas.toDataURL('image/png');
};

const App: React.FC = () => {
  const [isStarted, setIsStarted] = useState(false);
  const [config, setConfig] = useState<SimulationConfig>(DEFAULT_CONFIG);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [activeTool, setActiveTool] = useState<ToolType>('none');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  
  // Gallery & BGM State
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [isBgmOpen, setIsBgmOpen] = useState(false);
  const [isContainerOpen, setIsContainerOpen] = useState(false);
  const [containerSlots, setContainerSlots] = useState<Array<ContainerItem | null>>(() => {
    try {
      const loaded = localStorage.getItem(CACHE_KEYS.LOADED);
      if (loaded) return JSON.parse(loaded);
      
      const general = localStorage.getItem(CACHE_KEYS.GENERAL);
      if (general) return JSON.parse(general);
    } catch (e) {
      console.warn('Failed to load container cache:', e);
    }
    return Array.from({ length: 15 }, () => null);
  });
  const containerSlotsRef = useRef<Array<ContainerItem | null>>(Array.from({ length: 15 }, () => null));
  const [containerFileName, setContainerFileName] = useState('');
  const [containerDropZone, setContainerDropZone] = useState<{ left: number; top: number; right: number; bottom: number } | null>(null);
  const [containerIconRect, setContainerIconRect] = useState<{ left: number; top: number; right: number; bottom: number } | null>(null);
  const [toolbarRect, setToolbarRect] = useState<{ left: number; top: number; right: number; bottom: number } | null>(null);
  const [isContainerIconHovered, setIsContainerIconHovered] = useState(false);
  const [isToolbarHovered, setIsToolbarHovered] = useState(false);
  const [injectedParticles, setInjectedParticles] = useState<Particle[]>([]);
  const [injectedParticlesVersion, setInjectedParticlesVersion] = useState(0);
  const [handDragOverlay, setHandDragOverlay] = useState<{ x: number; y: number; dataUrl: string; count: number } | null>(null);
  const [simulationSpeed, setSimulationSpeed] = useState(0.5);
  const [isPaused, setIsPaused] = useState(false);

  // Ad Trigger State
  const [adTrigger, setAdTrigger] = useState(0);
  const [captureTrigger, setCaptureTrigger] = useState(0);
  const galleryBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    containerSlotsRef.current = containerSlots;
    // 일반 상태 캐시 업데이트
    localStorage.setItem(CACHE_KEYS.GENERAL, JSON.stringify(containerSlots));
  }, [containerSlots]);

  const triggerAd = useCallback(() => {
    if (!ENABLE_ADS) return;
    setAdTrigger(prev => prev + 1);
  }, []);

  // 포커스를 잃었을 때 BGM 플레이어 숨기기
  useEffect(() => {
    const handleBlur = () => setIsBgmOpen(false);
    window.addEventListener('blur', handleBlur);
    return () => window.removeEventListener('blur', handleBlur);
  }, []);

  const handleConfigChange = useCallback((newConfig: Partial<SimulationConfig>) => {
    setConfig((prev) => ({ ...prev, ...newConfig }));
    setIsGalleryOpen(false);
    setIsBgmOpen(false);
  }, []);

  const handleReset = useCallback(() => {
    setResetTrigger((prev) => prev + 1);
    setIsGalleryOpen(false);
    setIsBgmOpen(false);
    triggerAd();
  }, [triggerAd]);

  const handleTogglePause = useCallback(() => {
    setIsPaused(prev => !prev);
  }, []);

  const handleSelectTool = useCallback((tool: ToolType) => {
    setActiveTool(tool);
    // 컨테이너는 유지하도록 수정
    setIsGalleryOpen(false);
    setIsBgmOpen(false);
    if (tool !== 'none') triggerAd();
  }, [triggerAd]);

  const handleCanvasInteract = useCallback(() => {
    if (isGalleryOpen) setIsGalleryOpen(false);
    if (isBgmOpen) setIsBgmOpen(false);
  }, [isGalleryOpen, isBgmOpen]);

  const handleCapture = useCallback((dataUrl: string) => {
    // animate screenshot into gallery button then add snapshot
    const playCaptureAnimation = (imgDataUrl: string) => {
      const img = document.createElement('img');
      img.src = imgDataUrl;
      img.style.position = 'fixed';
      img.style.left = '50%';
      img.style.top = '50%';
      img.style.transform = 'translate(-50%, -50%)';
      img.style.width = '640px';
      img.style.height = 'auto';
      img.style.zIndex = '9999';
      img.style.borderRadius = '12px';
      img.style.boxShadow = '0 10px 30px rgba(2,6,23,0.6)';
      document.body.appendChild(img);

      const targetRect = galleryBtnRef.current?.getBoundingClientRect() ?? { left: window.innerWidth - 80, top: window.innerHeight - 80, width: 48, height: 48 };
      const imgRect = img.getBoundingClientRect();
      const dx = (targetRect.left + targetRect.width / 2) - (imgRect.left + imgRect.width / 2);
      const dy = (targetRect.top + targetRect.height / 2) - (imgRect.top + imgRect.height / 2);
      const scale = Math.max(0.08, Math.min(0.18, (targetRect.width / imgRect.width)));

      const anim = img.animate([
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${scale})`, opacity: 0.6 }
      ], { duration: 750, easing: 'cubic-bezier(0.22,1,0.36,1)' });

      anim.onfinish = () => {
        document.body.removeChild(img);
        const newSnapshot: Snapshot = { id: `snap-${Date.now()}`, dataUrl: imgDataUrl, timestamp: Date.now() };
        setSnapshots((prev) => [newSnapshot, ...prev]);
        setIsBgmOpen(false);
        triggerAd();
      };
    };

    playCaptureAnimation(dataUrl);
  }, [triggerAd]);

  const handleToggleGallery = useCallback(() => {
    setIsGalleryOpen(prev => {
      if (!prev) {
        triggerAd();
        setIsBgmOpen(false);
        setIsSettingsOpen(false);
      }
      return !prev;
    });
  }, [triggerAd]);

  const handleToggleSettings = useCallback(() => {
    setIsSettingsOpen((prev) => {
      const willOpen = !prev;
      if (willOpen) {
        setIsGalleryOpen(false);
        setIsBgmOpen(false);
        setIsContainerOpen(false);
      }
      return willOpen;
    });
  }, []);

  const handleToggleBgm = useCallback(() => {
    setIsBgmOpen(prev => {
      if (!prev) {
        setIsGalleryOpen(false);
        setIsContainerOpen(false);
        setIsSettingsOpen(false);
      }
      return !prev;
    });
  }, []);

  const handleStoreHandCluster = useCallback((cluster: Particle[]) => {
    if (cluster.length === 0) return false;

    const firstEmpty = containerSlotsRef.current.findIndex((slot) => slot === null);
    if (firstEmpty !== -1) {
      setContainerSlots((prev) => {
        const next = [...prev];
        next[firstEmpty] = {
          id: `container-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: `Cluster ${cluster.length}`,
          particles: cluster.map((particle) => ({ ...particle, dead: false })),
          previewDataUrl: buildContainerPreviewDataUrl(cluster),
          createdAt: Date.now(),
        };
        return next;
      });

      setIsContainerOpen(true);
      setIsGalleryOpen(false);
      setIsBgmOpen(false);
      triggerAd();
      return true;
    }

    alert('The container is full. Please free up a slot.');
    return false;
  }, [triggerAd]);

  const handleMoveContainerSlot = useCallback((fromIndex: number, toIndex: number) => {
    setContainerSlots((prev) => {
      if (!prev[fromIndex]) return prev;
      const next = [...prev];
      const temp = next[toIndex];
      next[toIndex] = next[fromIndex];
      next[fromIndex] = temp;
      return next;
    });
  }, []);

  const handleDeleteContainerSlot = useCallback((index: number) => {
    setContainerSlots((prev) => {
      const next = prev.filter((_, i) => i !== index);
      // 길이를 15로 유지하기 위해 끝에 null 추가
      return [...next, null];
    });
  }, []);

  const handleReleaseContainerSlot = useCallback((index: number) => {
    const item = containerSlotsRef.current[index];
    if (!item) return;

    setInjectedParticles(item.particles.map((particle) => ({ ...particle, dead: false })));
    setInjectedParticlesVersion((version) => version + 1);
  }, []);

  const handleLoadContainerSlots = useCallback((slots: Array<ContainerItem | null>, fileName: string) => {
    localStorage.removeItem(CACHE_KEYS.LOADED);
    localStorage.setItem(CACHE_KEYS.LOADED, JSON.stringify(slots));
    setContainerSlots(slots);
    setContainerFileName(fileName);
    setIsContainerOpen(true);
  }, []);

  const handleSaveContainer = useCallback(() => {
    localStorage.setItem(CACHE_KEYS.LOADED, JSON.stringify(containerSlotsRef.current));
  }, []);

  const handleToggleContainer = useCallback(() => {
    setIsContainerOpen((prev) => {
      const willOpen = !prev;
      if (willOpen) {
        setActiveTool('hand');
        setIsGalleryOpen(false);
        setIsBgmOpen(false);
        setIsSettingsOpen(false);
        triggerAd();
      }
      return willOpen;
    });
  }, [triggerAd]);

  const handleDownloadSnapshot = useCallback((snapshot: Snapshot) => {
    const link = document.createElement('a');
    link.download = `particle-life-${snapshot.timestamp}.png`;
    link.href = snapshot.dataUrl;
    link.click();
  }, []);

  const handleDeleteSnapshot = useCallback((id: string) => {
    setSnapshots((prev) => prev.filter((snap) => snap.id !== id));
  }, []);

  const handleStart = useCallback(() => {
    setIsStarted(true);
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch (e) {
      console.warn('Failed to request fullscreen on start:', e);
    }
  }, []);

  if (!isStarted) {
    return <OpeningScreen onStart={handleStart} />;
  }

  // 레코딩 모드이거나 사진찍기(camera) 모드일 때 모든 UI 요소를 숨김
  const isRecording = activeTool === 'recording';
  const isCameraActive = activeTool === 'camera';
  const shouldHideUI = isRecording || isCameraActive;
  const uiVisibilityClass = `transition-opacity duration-500 ${shouldHideUI ? 'opacity-0 pointer-events-none' : 'opacity-100'}`;

  return (
    <div className="relative w-full h-screen overflow-hidden bg-slate-900">
      <SimulationCanvas 
        config={config} 
        resetTrigger={resetTrigger} 
        activeTool={activeTool}
        isUiHidden={shouldHideUI}
        onToolComplete={() => setActiveTool('none')}
        onCapture={handleCapture}
        captureTrigger={captureTrigger}
        onInteract={handleCanvasInteract}
        containerDropZone={containerDropZone}
        containerIconRect={containerIconRect}
        onStoreHandCluster={handleStoreHandCluster}
        onPointerHoverTarget={(target) => {
          setIsContainerIconHovered(target === 'icon');
          setIsToolbarHovered(target === 'toolbar');
        }}
        injectedParticles={injectedParticles}
        injectedParticlesVersion={injectedParticlesVersion}
        onHandDragOverlayChange={setHandDragOverlay}
        simulationSpeed={simulationSpeed}
        isPaused={isPaused || isGalleryOpen}
      />

      {shouldHideUI && isRecording && (
        <div className="fixed right-0 top-1/2 -translate-y-1/2 z-[60]">
          <button
            onClick={() => setActiveTool('none')}
            className="ml-2 px-2 py-8 rounded-l-lg bg-slate-800/80 border border-slate-700 text-slate-200 hover:bg-slate-700/90 shadow-lg"
            title="Show UI"
          >
            <div className="flex items-center rotate-90 origin-right translate-x-6 -translate-y-2 text-xs font-semibold">UI</div>
          </button>
        </div>
      )}

      {isCameraActive && (
        <div className="fixed inset-x-0 bottom-0 z-[70] flex justify-center pb-[max(16px,env(safe-area-inset-bottom))] pointer-events-none">
          <div className="flex items-center gap-6 rounded-full border border-white/15 bg-black/65 px-6 py-3 shadow-2xl backdrop-blur-md pointer-events-auto">
            <button
              ref={galleryBtnRef}
              onClick={handleToggleGallery}
              className={`flex h-14 w-14 items-center justify-center rounded-full border transition-colors ${
                isGalleryOpen
                  ? 'border-cyan-300 bg-cyan-500/80 text-white'
                  : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
              }`}
              title="Gallery"
              aria-label="Gallery"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
                <rect x="3.5" y="5" width="17" height="14" rx="2.2" />
                <circle cx="8.5" cy="10" r="1.2" fill="currentColor" stroke="none" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M5.5 16l4.5-4.5 3.2 3.2 2.6-2.6 2.7 3.9" />
              </svg>
            </button>
            <button
              onClick={() => setCaptureTrigger((t) => t + 1)}
              className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-white/15 text-white shadow-lg transition-transform active:scale-95"
              title="Take photo"
              aria-label="Take photo"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-7 h-7">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 8.25A2.25 2.25 0 016 6h1.5l1.25-1.75h6.5L16.5 6H18a2.25 2.25 0 012.25 2.25v9A2.25 2.25 0 0118 19.5H6a2.25 2.25 0 01-2.25-2.25v-9z" />
                <circle cx="12" cy="12.75" r="3.25" />
              </svg>
            </button>
            <button
              onClick={() => {
                setIsGalleryOpen(false);
                setActiveTool('none');
              }}
              className="flex h-14 w-14 items-center justify-center rounded-full border border-red-300/50 bg-red-600 text-white shadow-lg transition-colors hover:bg-red-500 active:scale-95"
              title="Close camera"
              aria-label="Close camera"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-6 h-6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M6 18L18 6" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {handDragOverlay && activeTool === 'hand' && (
        <div
          className="fixed z-[60] pointer-events-none"
          style={{ left: handDragOverlay.x + 14, top: handDragOverlay.y + 14 }}
        >
          <div className="rounded-lg border border-slate-300/70 bg-slate-900/60 backdrop-blur-sm px-1.5 py-1 shadow-2xl">
            <img
              src={handDragOverlay.dataUrl}
              alt="dragging cluster"
              className="max-w-[140px] max-h-[140px] object-contain"
            />
            <div className="mt-1 text-[10px] text-slate-100 text-center">{handDragOverlay.count} particles</div>
          </div>
        </div>
      )}
      
      {ENABLE_ADS && (
        <div className={uiVisibilityClass}>
          <AdBanner ads={SIMULATION_ADS} trigger={adTrigger} />
        </div>
      )}

      <div className={uiVisibilityClass}>
        <ControlPanel
          config={config}
          onConfigChange={handleConfigChange}
          onReset={handleReset}
          simulationSpeed={simulationSpeed}
          onSimulationSpeedChange={setSimulationSpeed}
          isGalleryOpen={isGalleryOpen}
          isOpen={isSettingsOpen}
          isIntegrated
        />
      </div>
      
      <div className={uiVisibilityClass}>
        <Toolbar 
          activeTool={activeTool} 
          onSelectTool={handleSelectTool} 
          isSettingsOpen={isSettingsOpen}
          onToggleSettings={handleToggleSettings}
          isGalleryOpen={isGalleryOpen}
          onToggleGallery={handleToggleGallery}
          isBgmOpen={isBgmOpen}
          onToggleBgm={handleToggleBgm}
          isContainerOpen={isContainerOpen}
          onToggleContainer={handleToggleContainer}
          onReset={handleReset}
          isPaused={isPaused}
          onTogglePause={handleTogglePause}
          onContainerIconRectChange={setContainerIconRect}
          onToolbarRectChange={setToolbarRect}
          isContainerIconHovered={isContainerIconHovered}
        />
      </div>
      
      <Gallery
        snapshots={snapshots}
        isOpen={isGalleryOpen}
        onClose={() => setIsGalleryOpen(false)}
        onDownload={handleDownloadSnapshot}
        onDelete={handleDeleteSnapshot}
      />
      
      <div className={uiVisibilityClass}>
        <BgmPlayer isOpen={isBgmOpen} autoPlayInit={true} isSimulationPaused={isPaused} />
      </div>

      <div className={uiVisibilityClass}>
        <Container
          slots={containerSlots}
          isOpen={isContainerOpen}
          onToggle={handleToggleContainer}
          onMoveSlot={handleMoveContainerSlot}
          onDeleteSlot={handleDeleteContainerSlot}
          onReleaseSlot={handleReleaseContainerSlot}
          onLoadSlots={handleLoadContainerSlots}
          onSave={handleSaveContainer}
          loadedFileName={containerFileName}
          onDropZoneChange={setContainerDropZone}
        />
      </div>
    </div>
  );
};

export default App;
