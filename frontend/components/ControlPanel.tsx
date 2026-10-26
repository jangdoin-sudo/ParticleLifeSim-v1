import React, { useState, useRef, useEffect } from 'react';
import { SimulationConfig } from '../types';
import { COLORS } from '../constants';

interface ControlPanelProps {
  config: SimulationConfig;
  onConfigChange: (newConfig: Partial<SimulationConfig>) => void;
  onReset: () => void;
  simulationSpeed: number;
  onSimulationSpeedChange: (speed: number) => void;
  isGalleryOpen?: boolean;
  isOpen?: boolean;
  isIntegrated?: boolean;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  config,
  onConfigChange,
  onReset,
  simulationSpeed,
  onSimulationSpeedChange,
  isGalleryOpen,
  isOpen,
  isIntegrated,
}) => {
  const [isOpenLocal, setIsOpenLocal] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 기본 파일명 생성 함수 (앱명_셋팅_YYYYMMDD)
  const getDefaultFilename = () => {
    const date = new Date();
    const dateString = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
    return `ParticleLife_Setting_${dateString}`;
  };

  const [filename, setFilename] = useState<string>(getDefaultFilename());
  const totalInitialCount = (config.initialCounts || []).reduce((acc, count) => acc + count, 0);
  const panelOpen = isIntegrated ? Boolean(isOpen) : isOpenLocal;

  // 갤러리가 열려있을 때 패널의 최대 높이를 줄여서 위로 올라가는 효과(스크롤 생성)를 줌
  const maxHeightClass = isGalleryOpen ? 'max-h-[calc(100vh-340px)]' : 'max-h-[95vh]';

  const handleSave = () => {
    try {
      const configString = JSON.stringify(config, null, 2);
      const blob = new Blob([configString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      // 파일명에 .json 확장자가 없으면 추가
      const finalFilename = filename.trim().endsWith('.json') 
        ? filename.trim() 
        : `${filename.trim() || getDefaultFilename()}.json`;
        
      a.download = finalFilename;
      document.body.appendChild(a);
      a.click();
      
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert('Failed to save settings.');
    }
  };

  const handleLoadClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const parsedConfig = JSON.parse(content);
        
        // 간단한 유효성 검사 + 구버전 호환 (particleCount -> initialCounts)
        if (parsedConfig) {
          if (!Array.isArray(parsedConfig.initialCounts) && typeof parsedConfig.particleCount === 'number') {
            const base = Math.floor(parsedConfig.particleCount / COLORS.length);
            const rest = parsedConfig.particleCount % COLORS.length;
            parsedConfig.initialCounts = COLORS.map((_, index) => base + (index < rest ? 1 : 0));
          }

          if (!Array.isArray(parsedConfig.initialCounts)) {
            throw new Error('Invalid config format');
          }

          const normalizedCounts = COLORS.map((_, index) => {
            const raw = Number(parsedConfig.initialCounts[index] ?? 0);
            return Math.max(0, Math.min(500, Number.isFinite(raw) ? Math.round(raw) : 0));
          });

          onConfigChange({ ...parsedConfig, initialCounts: normalizedCounts });
          // 불러온 파일명으로 텍스트 박스 업데이트 (.json 확장자 제거)
          setFilename(file.name.replace(/\.json$/i, ''));
          alert('Ecosystem settings loaded successfully.');
        } else {
          throw new Error('Invalid config format');
        }
      } catch (err) {
        console.error(err);
        alert('Invalid settings file. Please select a valid JSON file.');
      }
    };
    reader.readAsText(file);

    // 같은 파일을 다시 선택할 수 있도록 input 초기화
    event.target.value = '';
  };

  return (
    <div 
      className={`${isIntegrated ? 'absolute right-[88px] top-1/2 -translate-y-1/2 z-40' : 'absolute left-2 md:left-4 top-1/2 -translate-y-1/2 z-20'} transition-all duration-500 ease-in-out flex origin-left ${isIntegrated ? '' : 'scale-[0.7] md:scale-100'} ${
        panelOpen ? 'opacity-100 translate-x-0 pointer-events-auto' : isIntegrated ? 'opacity-0 translate-x-8 pointer-events-none' : '-translate-x-[calc(100%+1rem)]'
      }`}
    >
      <div className={`p-5 rounded-2xl shadow-xl ${isIntegrated ? 'w-[252px] max-w-[252px]' : 'w-[288px]'} border border-slate-700 bg-slate-800/90 backdrop-blur-md overflow-y-auto custom-scrollbar relative transition-all duration-500 ease-in-out ${maxHeightClass}`}>
        <h1 className="text-xl font-bold mb-4 bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
          Particle Life Ecosystem
        </h1>

        <div className="space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-300 mb-3">Simulation Speed</h2>
            <label className="text-xs text-slate-400 mb-1 flex justify-between">
              <span>Overall speed</span>
              <span>{simulationSpeed.toFixed(1)}x</span>
            </label>
            <input
              type="range"
              min="0.1"
              max="2"
              step="0.1"
              value={simulationSpeed}
              onChange={(event) => onSimulationSpeedChange(Number(event.target.value))}
              className="w-full accent-cyan-500"
              aria-label="Simulation speed"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>0.1x</span>
              <span>2.0x</span>
            </div>
          </div>

          {/* Basic Physics */}
          <div>
            <h2 className="text-sm font-semibold text-slate-300 mb-3">Physics</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1 flex justify-between">
                  <span>Total initial particles</span>
                  <span>{totalInitialCount}</span>
                </label>
                <div className="space-y-2">
                  {COLORS.map((color, index) => {
                    const value = config.initialCounts?.[index] ?? 0;
                    return (
                      <div key={`init-color-${index}`}>
                        <label className="text-[11px] text-slate-400 mb-1 flex justify-between">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                            Color {index + 1}
                          </span>
                          <span>{value}</span>
                        </label>
                        <input
                          type="range"
                          min="0"
                          max="500"
                          step="1"
                          value={value}
                          onChange={(e) => {
                            const next = [...(config.initialCounts || COLORS.map(() => 0))];
                            next[index] = parseInt(e.target.value, 10);
                            onConfigChange({ initialCounts: next });
                          }}
                          className="w-full"
                          style={{ accentColor: color }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1 flex justify-between">
                  <span>Interaction friction</span>
                  <span>{config.friction}</span>
                </label>
                <input
                  type="range"
                  min="1"
                  max="100"
                  value={config.friction}
                  onChange={(e) =>
                    onConfigChange({ friction: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-purple-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1 flex justify-between">
                  <span>Particle speed limit</span>
                  <span>{config.maxSpeed === 0 ? 'Unlimited' : config.maxSpeed}</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={config.maxSpeed}
                  onChange={(e) =>
                    onConfigChange({ maxSpeed: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Bonding System */}
          <div className="pt-3 border-t border-slate-700">
            <h2 className="text-sm font-semibold text-slate-300 mb-3">Bonding</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1 flex justify-between">
                  <span>Bonding threshold</span>
                  <span>{config.clusterThreshold}</span>
                </label>
                <input
                  type="range"
                  min="2"
                  max="15"
                  value={config.clusterThreshold}
                  onChange={(e) =>
                    onConfigChange({ clusterThreshold: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-green-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1 flex justify-between">
                  <span>Maximum bonded particles</span>
                  <span>{config.maxBondSize}</span>
                </label>
                <input
                  type="range"
                  min="100"
                  max="500"
                  step="10"
                  value={config.maxBondSize}
                  onChange={(e) =>
                    onConfigChange({ maxBondSize: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-green-600"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1 flex justify-between">
                  <span>Resistance to external forces</span>
                  <span>{config.shieldStrength}%</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={config.shieldStrength}
                  onChange={(e) =>
                    onConfigChange({ shieldStrength: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-green-400"
                />
              </div>
            </div>
          </div>

          {/* Ecosystem System */}
          <div className="pt-3 border-t border-slate-700">
            <h2 className="text-sm font-semibold text-slate-300 mb-3">Ecosystem</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1 flex justify-between">
                  <span>Food spawn rate</span>
                  <span>{(config.foodSpawnRate).toFixed(1)}</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="0.5"
                  value={config.foodSpawnRate}
                  onChange={(e) =>
                    onConfigChange({ foodSpawnRate: parseFloat(e.target.value) })
                  }
                  className="w-full accent-yellow-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1 flex justify-between">
                  <span>Energy decay</span>
                  <span>{config.energyDecay.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={config.energyDecay}
                  onChange={(e) =>
                    onConfigChange({ energyDecay: parseFloat(e.target.value) })
                  }
                  className="w-full accent-red-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1 flex justify-between">
                  <span>Reproduction chance</span>
                  <span>{(config.reproductionChance * 100).toFixed(1)}%</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="0.05"
                  step="0.001"
                  value={config.reproductionChance}
                  onChange={(e) =>
                    onConfigChange({ reproductionChance: parseFloat(e.target.value) })
                  }
                  className="w-full accent-pink-500"
                />
              </div>
            </div>
          </div>

          {/* Save & Load Section */}
          <div className="pt-3 border-t border-slate-700 space-y-2">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Filename</label>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="w-full bg-slate-900/50 text-slate-200 text-xs px-3 py-2 rounded-lg border border-slate-600 focus:outline-none focus:border-blue-500 transition-colors"
                placeholder="Enter a filename"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                className="w-1/2 py-2 bg-slate-700 hover:bg-slate-600 active:bg-slate-500 rounded-lg font-medium transition-all text-xs shadow-lg text-slate-200"
              >
                Save Settings
              </button>
              <button
                onClick={handleLoadClick}
                className="w-1/2 py-2 bg-slate-700 hover:bg-slate-600 active:bg-slate-500 rounded-lg font-medium transition-all text-xs shadow-lg text-slate-200"
              >
                Load Settings
              </button>
              {/* 숨겨진 파일 입력 필드 */}
              <input
                type="file"
                accept=".json"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          <button
            onClick={onReset}
            className="w-full py-2 mt-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 rounded-lg font-medium transition-all text-sm shadow-lg shadow-blue-900/20"
          >
            Reset Ecosystem
          </button>
        </div>

        <div className="mt-5 text-[10px] text-slate-400 leading-relaxed space-y-1">
          <p>• <strong>Overview zoom:</strong> The view automatically zooms out as the population grows.</p>
          <p>• <strong>Food (yellow dots):</strong> Food spawns naturally, along movement trails, or when an organism is destroyed.</p>
          <p>• <strong>Energy:</strong> Bonds require energy. When energy runs out, bonds may break or organisms may be destroyed.</p>
          <p>• <strong>Reproduction:</strong> Stable bonded organisms with sufficient energy split and multiply.</p>
        </div>
      </div>

      {!isIntegrated && (
        <button
          onClick={() => setIsOpenLocal(!isOpenLocal)}
          className="absolute -right-10 top-4 bg-slate-800/90 border border-l-0 border-slate-700 text-slate-300 p-2 rounded-r-lg shadow-xl hover:bg-slate-700 transition-colors backdrop-blur-md"
          title={isOpenLocal ? "Hide panel" : "Show panel"}
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={`w-5 h-5 transition-transform duration-300 ${isOpenLocal ? 'rotate-180' : ''}`}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </button>
      )}
    </div>
  );
};
