import React from 'react';
import { UiIcons } from './UiIcons';
import { ToolType } from '../types';

interface ToolbarProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  isSettingsOpen?: boolean;
  onToggleSettings?: () => void;
  isGalleryOpen?: boolean;
  onToggleGallery?: () => void;
  isBgmOpen?: boolean;
  onToggleBgm?: () => void;
  isContainerOpen?: boolean;
  onToggleContainer?: () => void;
  onReset?: () => void;
  isPaused?: boolean;
  onTogglePause?: () => void;
  onContainerIconRectChange?: (rect: { left: number; top: number; right: number; bottom: number } | null) => void;
  onToolbarRectChange?: (rect: { left: number; top: number; right: number; bottom: number } | null) => void;
  isContainerIconHovered?: boolean;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTool,
  onSelectTool,
  isSettingsOpen,
  onToggleSettings,
  isGalleryOpen,
  onToggleGallery,
  isBgmOpen,
  onToggleBgm,
  isContainerOpen,
  onToggleContainer,
  onReset,
  isPaused,
  onTogglePause,
  onContainerIconRectChange,
  onToolbarRectChange,
  isContainerIconHovered,
}) => {
  const [isFullscreen, setIsFullscreen] = React.useState<boolean>(Boolean(document.fullscreenElement));
  const containerButtonRef = React.useRef<HTMLButtonElement>(null);
  const toolbarRootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleChange);
    return () => document.removeEventListener('fullscreenchange', handleChange);
  }, []);

  React.useEffect(() => {
    const reportRects = () => {
      if (onContainerIconRectChange) {
        if (containerButtonRef.current) {
          const rect = containerButtonRef.current.getBoundingClientRect();
          onContainerIconRectChange({
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
          });
        } else {
          onContainerIconRectChange(null);
        }
      }

      if (onToolbarRectChange) {
        if (toolbarRootRef.current) {
          const rect = toolbarRootRef.current.getBoundingClientRect();
          onToolbarRectChange({
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
          });
        } else {
          onToolbarRectChange(null);
        }
      }
    };

    reportRects();
    window.addEventListener('resize', reportRects);
    window.addEventListener('scroll', reportRects, true);
    return () => {
      window.removeEventListener('resize', reportRects);
      window.removeEventListener('scroll', reportRects, true);
    };
  }, [onContainerIconRectChange, onToolbarRectChange, isSettingsOpen, isGalleryOpen, isBgmOpen, isContainerOpen]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.warn('Fullscreen toggle failed:', error);
    }
  };

  const tools: { id: ToolType; label: string; icon: React.ReactNode }[] = [
    {
      id: 'camera',
      label: 'Camera',
      icon: (
        <UiIcons.Camera className="w-6 h-6" />
      ),
    },
    {
      id: 'bomb',
      label: 'Eraser',
      icon: (
        <UiIcons.Eraser className="w-6 h-6" />
      ),
    },
    {
      id: 'hand',
      label: 'Capture',
      icon: (
        <UiIcons.Capture className="w-6 h-6" />
      ),
    },
    {
      id: 'recording',
      label: 'Recording (hide UI)',
      icon: (
        <UiIcons.HideUi className="w-6 h-6" />
      ),
    },
  ];

  return (
    <div 
      ref={toolbarRootRef}
      className="absolute right-2 md:right-4 z-50 flex flex-col gap-3 bg-gradient-to-b from-sky-200/18 to-cyan-100/6 backdrop-blur-xl p-3 rounded-2xl border border-white/20 shadow-[0_14px_36px_rgba(8,47,73,0.45)] transition-all duration-500 ease-in-out top-1/2 -translate-y-1/2 scale-[0.81] origin-right"
    >
      <button
        onClick={onTogglePause}
        className={`p-3 rounded-xl transition-all duration-200 group relative ${
          isPaused
            ? 'bg-gradient-to-b from-amber-400 to-orange-600 text-white shadow-lg shadow-amber-900/50 border border-amber-200/50'
            : 'bg-white/10 text-slate-200 border border-white/15 hover:bg-white/20 hover:text-white'
        }`}
        title={isPaused ? 'Resume' : 'Pause'}
      >
        {isPaused ? (
          <UiIcons.Resume className="w-6 h-6" />
        ) : (
          <UiIcons.Pause className="w-6 h-6" />
        )}
        <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-2 py-1 bg-slate-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          {isPaused ? 'Resume' : 'Pause'}
        </span>
      </button>

      <div className="w-full h-px bg-white/20 my-1"></div>

      {tools.map((tool) => (
        <button
          key={tool.id}
          onClick={() => onSelectTool(activeTool === tool.id ? 'none' : tool.id)}
          className={`p-3 rounded-xl transition-all duration-200 group relative ${
            activeTool === tool.id
              ? 'bg-gradient-to-b from-cyan-400 to-sky-600 text-white shadow-lg shadow-cyan-900/50 border border-cyan-200/50'
              : 'bg-white/10 text-slate-200 border border-white/15 hover:bg-white/20 hover:text-white'
          }`}
          title={tool.label}
        >
          {tool.icon}
          
          {/* Tooltip */}
          <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-2 py-1 bg-slate-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            {tool.label}
          </span>
        </button>
      ))}

      <button
        onClick={toggleFullscreen}
        className={`p-3 rounded-xl transition-all duration-200 group relative ${
          isFullscreen
            ? 'bg-gradient-to-b from-cyan-400 to-sky-600 text-white shadow-lg shadow-cyan-900/50 border border-cyan-200/50'
            : 'bg-white/10 text-slate-200 border border-white/15 hover:bg-white/20 hover:text-white'
        }`}
        title="Fullscreen"
      >
        <UiIcons.Fullscreen className="w-6 h-6" />
        <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-2 py-1 bg-slate-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          Fullscreen
        </span>
      </button>

      {/* Divider */}
      <div className="w-full h-px bg-white/20 my-1"></div>

      {/* Settings Toggle Button */}
      <button
        onClick={onToggleSettings}
        className={`p-3 rounded-xl transition-all duration-200 group relative ${
          isSettingsOpen
            ? 'bg-gradient-to-b from-cyan-400 to-sky-600 text-white shadow-lg shadow-cyan-900/50 border border-cyan-200/50'
            : 'bg-white/10 text-slate-200 border border-white/15 hover:bg-white/20 hover:text-white'
        }`}
        title="Settings"
      >
        <UiIcons.Settings className="w-6 h-6" />
        <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-2 py-1 bg-slate-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          Settings
        </span>
      </button>

      {/* 갤러리 메뉴 비활성화
      {onToggleGallery && (
        <button
          onClick={onToggleGallery}
          className={`p-3 rounded-xl transition-all duration-200 group relative ${
            isGalleryOpen
              ? 'bg-gradient-to-b from-cyan-400 to-sky-600 text-white shadow-lg shadow-cyan-900/50 border border-cyan-200/50'
              : 'bg-white/10 text-slate-200 border border-white/15 hover:bg-white/20 hover:text-white'
          }`}
          title="Gallery"
        >
          <UiIcons.Gallery className="w-6 h-6" />
          <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-2 py-1 bg-slate-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            Gallery
          </span>
        </button>
      )}
      */}

      {/* BGM Toggle Button */}
      <button
        onClick={onToggleBgm}
        className={`p-3 rounded-xl transition-all duration-200 group relative ${
          isBgmOpen
            ? 'bg-gradient-to-b from-cyan-400 to-sky-600 text-white shadow-lg shadow-cyan-900/50 border border-cyan-200/50'
            : 'bg-white/10 text-slate-200 border border-white/15 hover:bg-white/20 hover:text-white'
        }`}
        title="BGM Player"
      >
        <UiIcons.Music className="w-6 h-6" />
        <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-2 py-1 bg-slate-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          BGM Player
        </span>
      </button>

      {/* Container Toggle Button */}
      <button
        ref={containerButtonRef}
        onClick={onToggleContainer}
        className={`p-3 rounded-xl transition-all duration-200 group relative ${
          (isContainerOpen || isContainerIconHovered)
            ? 'bg-gradient-to-b from-cyan-400 to-sky-600 text-white shadow-lg shadow-cyan-900/50 border border-cyan-200/50 scale-105'
            : 'bg-white/10 text-slate-200 border border-white/15 hover:bg-white/20 hover:text-white'
        }`}
        title="Container"
      >
        <UiIcons.Container className="w-6 h-6" />
        <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-2 py-1 bg-slate-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          Container
        </span>
      </button>

      {/* Divider */}
      <div className="w-full h-px bg-white/20 my-1"></div>

      {/* World Reset Button */}
      <button
        onClick={onReset}
        className="p-3 rounded-xl transition-all duration-200 group relative bg-blue-600/30 text-blue-300 border border-blue-500/30 hover:bg-blue-600 hover:text-white hover:border-blue-400 shadow-lg active:scale-95"
        title="Reset"
      >
        <UiIcons.Reset className="w-6 h-6" />
        <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-2 py-1 bg-slate-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          Reset World
        </span>
      </button>
    </div>
  );
};
