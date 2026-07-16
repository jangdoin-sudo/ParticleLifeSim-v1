import React, { useState, useCallback, useEffect, useRef } from 'react';
import { ControlPanel } from './components/ControlPanel';
import { SimulationCanvas } from './components/SimulationCanvas';
import { Toolbar } from './components/Toolbar';
import { Gallery } from './components/Gallery';
import { BgmPlayer } from './components/BgmPlayer';
import { OpeningScreen } from './components/OpeningScreen';
import { AdBanner } from './components/AdBanner';
import { Container } from './components/Container';
import { DEFAULT_CONFIG, SIMULATION_ADS } from './constants';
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
  const [simulationSpeed, setSimulationSpeed] = useState(1);
  const [isPaused, setIsPaused] = useState(false);

  const speedOptions = [
    { label: 'SLOW', value: 0.1 },
    { label: 'NORMAL', value: 1 },
    { label: 'FAST', value: 1.1 }
  ];

  // Ad Trigger State
  const [adTrigger, setAdTrigger] = useState(0);

  useEffect(() => {
    containerSlotsRef.current = containerSlots;
    // 일반 상태 캐시 업데이트
    localStorage.setItem(CACHE_KEYS.GENERAL, JSON.stringify(containerSlots));
  }, [containerSlots]);

  const triggerAd = useCallback(() => {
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
    const newSnapshot: Snapshot = {
      id: `snap-${Date.now()}`,
      dataUrl,
      timestamp: Date.now(),
    };
    setSnapshots((prev) => [newSnapshot, ...prev]);
    setIsGalleryOpen(true);
    setIsBgmOpen(false);
    triggerAd();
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

    alert('컨테이너가 가득 찼습니다. 빈 칸을 확보해주세요.');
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
        onToolComplete={() => setActiveTool('none')}
        onCapture={handleCapture}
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
        isPaused={isPaused}
      />

      {/* 상단 속도 조절 슬라이더 비활성화
      <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-[60] ${uiVisibilityClass}`}>
        <div className="bg-slate-800/80 backdrop-blur-md border border-slate-700 rounded-full p-1.5 flex items-center shadow-2xl relative w-[280px]">
          <div 
            className="absolute h-[calc(100%-12px)] top-[6px] bg-blue-600 rounded-full transition-all duration-300 ease-out shadow-lg shadow-blue-900/40"
            style={{ 
              width: 'calc(33.33% - 8px)',
              left: `calc(${(speedOptions.findIndex(s => s.value === simulationSpeed)) * 33.33}% + 4px)`
            }}
          />
          
          {speedOptions.map((option) => (
            <button
              key={option.value}
              onClick={() => setSimulationSpeed(option.value)}
              className={`relative flex-1 py-1.5 text-[10px] font-bold transition-colors duration-300 z-10 ${
                simulationSpeed === option.value ? 'text-white' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      */}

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
      
      <div className={uiVisibilityClass}>
        <AdBanner ads={SIMULATION_ADS} trigger={adTrigger} />
      </div>

      <div className={uiVisibilityClass}>
        <ControlPanel
          config={config}
          onConfigChange={handleConfigChange}
          onReset={handleReset}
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
      
      {/* 갤러리 메뉴 비활성화
      <div className={uiVisibilityClass}>
        <Gallery 
          snapshots={snapshots}
          isOpen={isGalleryOpen}
          onDownload={handleDownloadSnapshot}
          onDelete={handleDeleteSnapshot}
        />
      </div>
      */}
      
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
