import React from 'react';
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
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
        </svg>
      ),
    },
    {
      id: 'bomb',
      label: 'Eraser',
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.5 5.5l4 4a1.5 1.5 0 010 2.121l-6.88 6.88a2 2 0 01-1.414.586H6.5a1 1 0 01-.707-1.707l6.586-6.586" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M11.5 8.5l4 4" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.5 20.5h9" />
        </svg>
      ),
    },
    {
      id: 'hand',
      label: 'Capture',
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 18a3.75 3.75 0 00.495-7.467 5.99 5.99 0 00-1.925 3.546 5.974 5.974 0 01-1.568-4.567A3.75 3.75 0 0012 18z" />
        </svg>
      ),
    },
    {
      id: 'recording',
      label: 'Recording (hide UI)',
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 8l6 8 6-8" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 5h14" />
        </svg>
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
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347c-.75.412-1.667-.13-1.667-.986V5.653z" />
          </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25v13.5m-7.5-13.5v13.5" />
          </svg>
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
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 3H5a2 2 0 00-2 2v3M16 3h3a2 2 0 012 2v3M8 21H5a2 2 0 01-2-2v-3M16 21h3a2 2 0 002-2v-3" />
        </svg>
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
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M11.983 5.25c.653 0 1.287.08 1.894.232l.3 1.224a6.756 6.756 0 011.536.888l1.158-.49a7.017 7.017 0 011.341 1.34l-.49 1.159c.36.475.66.996.888 1.535l1.224.3c.152.607.232 1.241.232 1.894 0 .653-.08 1.287-.232 1.894l-1.224.3a6.77 6.77 0 01-.889 1.536l.491 1.158a7.017 7.017 0 01-1.34 1.341l-1.159-.49a6.756 6.756 0 01-1.535.888l-.3 1.224a7.73 7.73 0 01-3.788 0l-.3-1.224a6.756 6.756 0 01-1.536-.889l-1.158.491a7.017 7.017 0 01-1.341-1.34l.49-1.159a6.756 6.756 0 01-.888-1.535l-1.224-.3a7.73 7.73 0 010-3.788l1.224-.3c.228-.54.528-1.06.889-1.536l-.491-1.158a7.017 7.017 0 011.34-1.341l1.159.49a6.756 6.756 0 011.535-.888l.3-1.224a7.73 7.73 0 011.894-.232z" />
          <circle cx="12" cy="12" r="2.75" />
        </svg>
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
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
            <rect x="3.5" y="5" width="17" height="14" rx="2.2" />
            <circle cx="8.5" cy="10" r="1.2" fill="currentColor" stroke="none" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M5.5 16l4.5-4.5 3.2 3.2 2.6-2.6 2.7 3.9" />
          </svg>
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
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M10 6v10" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M10 8l8-2v9" />
          <circle cx="7" cy="17" r="2" fill="currentColor" stroke="none" />
          <circle cx="18" cy="15" r="2" fill="currentColor" stroke="none" />
        </svg>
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
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
          <rect x="4" y="4" width="7" height="7" rx="1.2" />
          <rect x="13" y="4" width="7" height="7" rx="1.2" />
          <rect x="4" y="13" width="7" height="7" rx="1.2" />
          <rect x="13" y="13" width="7" height="7" rx="1.2" />
        </svg>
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
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
        </svg>
        <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-2 py-1 bg-slate-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          Reset World
        </span>
      </button>
    </div>
  );
};
