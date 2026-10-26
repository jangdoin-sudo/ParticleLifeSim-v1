import React, { useState, useRef, useEffect } from 'react';
import { AudioTrack } from '../types';
import { DEFAULT_PLAYLIST } from '../constants';

interface BgmPlayerProps {
  isOpen?: boolean;
  autoPlayInit?: boolean;
  isSimulationPaused?: boolean;
}

// IndexedDB Helper for Audio Caching
const DB_NAME = 'ParticleLifeAudioCache';
const STORE_NAME = 'audioFiles';

const isUsableAudioBlob = (blob: Blob): boolean => (
  blob.size > 0 &&
  (blob.type.startsWith('audio/') || blob.type === 'application/octet-stream')
);

const initDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const getCachedAudio = async (url: string): Promise<string | null> => {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(url);
      request.onsuccess = () => {
        if (request.result instanceof Blob && isUsableAudioBlob(request.result)) {
          const blob = request.result;
          resolve(URL.createObjectURL(blob));
        } else {
          if (request.result !== undefined) {
            store.delete(url);
          }
          resolve(null);
        }
      };
      request.onerror = () => reject(request.error);
    });
  } catch (e) {
    console.warn('IndexedDB read failed:', e);
    return null;
  }
};

const cacheAudio = async (url: string, blob: Blob): Promise<void> => {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(blob, url);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (e) {
    console.warn('IndexedDB write failed:', e);
  }
};

export const BgmPlayer: React.FC<BgmPlayerProps> = ({ isOpen, autoPlayInit, isSimulationPaused }) => {
  const [playlist, setPlaylist] = useState<AudioTrack[]>(DEFAULT_PLAYLIST);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.5);
  const [resolvedUrl, setResolvedUrl] = useState<string>('');
  const [wasPlayingBeforePause, setWasPlayingBeforePause] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentTrack = playlist[currentIndex];

  // 시뮬레이션 일시 정지 시 음악 제어 로직
  useEffect(() => {
    if (isSimulationPaused) {
      if (isPlaying) {
        setWasPlayingBeforePause(true);
        setIsPlaying(false);
      }
    } else {
      if (wasPlayingBeforePause) {
        setIsPlaying(true);
        setWasPlayingBeforePause(false);
      }
    }
  }, [isSimulationPaused, isPlaying, wasPlayingBeforePause]);

  // 초기 자동 재생
  useEffect(() => {
    if (autoPlayInit && playlist.length > 0) {
      setIsPlaying(true);
    }
  }, [autoPlayInit, playlist]);

  // 볼륨 조절
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  // 트랙 변경 시 캐시 확인 및 로드
  useEffect(() => {
    if (!currentTrack) return;

    let isCurrent = true;
    setIsLoading(true);

    const loadTrack = async () => {
      // 1. 로컬 IndexedDB 캐시 확인
      const cachedObjectURL = await getCachedAudio(currentTrack.url);
      
      if (!isCurrent) return;

      if (cachedObjectURL) {
        setResolvedUrl(cachedObjectURL);
        setIsLoading(false);
      } else {
        // 2. 캐시가 없으면 네트워크 요청 후 캐싱 진행
        try {
          const response = await fetch(currentTrack.url);
          if (!response.ok) {
            throw new Error(`Audio request failed with HTTP ${response.status}`);
          }
          const blob = await response.blob();
          if (!isUsableAudioBlob(blob)) {
            throw new Error(`Audio response has an invalid content type: ${blob.type || 'unknown'}`);
          }
          
          if (isCurrent) {
            await cacheAudio(currentTrack.url, blob);
            const objectURL = URL.createObjectURL(blob);
            setResolvedUrl(objectURL);
            setIsLoading(false);
          }
        } catch (e) {
          console.warn('Failed to fetch and cache audio, playing directly from URL:', e);
          if (isCurrent) {
            setResolvedUrl(currentTrack.url);
            setIsLoading(false);
          }
        }
      }
    };

    loadTrack();

    return () => {
      isCurrent = false;
    };
  }, [currentTrack]);

  // 오디오 소스 변경 시 로드 강제 실행
  useEffect(() => {
    if (audioRef.current && resolvedUrl) {
      audioRef.current.load();
    }
  }, [resolvedUrl]);

  // 재생/일시정지 상태 동기화
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !resolvedUrl) return;
    
    if (isPlaying) {
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((e) => {
          console.warn("Playback failed (autoplay blocked or audio loading):", e);
          setIsPlaying(false);
          setIsLoading(false);
        });
      }
    } else {
      audio.pause();
    }
  }, [isPlaying, resolvedUrl]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const newTracks: AudioTrack[] = Array.from(files).map((file) => ({
      id: Math.random().toString(36).substring(2, 9),
      name: file.name.replace(/\.[^/.]+$/, ""),
      url: URL.createObjectURL(file),
    }));

    setPlaylist((prev) => {
      const updated = [...prev, ...newTracks];
      if (prev.length === 0 && newTracks.length > 0) {
        setCurrentIndex(0);
        setIsPlaying(true);
      }
      return updated;
    });
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const togglePlay = () => {
    if (playlist.length === 0) return;
    setIsPlaying(!isPlaying);
  };

  const playNext = () => {
    if (playlist.length === 0) return;
    setCurrentIndex((prev) => (prev + 1) % playlist.length);
  };

  const playPrev = () => {
    if (playlist.length === 0) return;
    setCurrentIndex((prev) => (prev - 1 + playlist.length) % playlist.length);
  };

  const handleEnded = () => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => setIsPlaying(false));
    }
  };

  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  };

  const handleError = () => {
    console.warn(`Failed to load audio: ${resolvedUrl}. Please ensure the file exists and is publicly accessible.`);
    setIsPlaying(false);
    setIsLoading(false);
  };

  const removeTrack = (e: React.MouseEvent, indexToRemove: number) => {
    e.stopPropagation();
    setPlaylist((prev) => {
      const updated = prev.filter((_, i) => i !== indexToRemove);
      if (updated.length === 0) {
        setIsPlaying(false);
        setCurrentIndex(0);
      } else if (currentIndex === indexToRemove) {
        setCurrentIndex(indexToRemove >= updated.length ? 0 : indexToRemove);
      } else if (currentIndex > indexToRemove) {
        setCurrentIndex(currentIndex - 1);
      }
      return updated;
    });
  };

  return (
    <div 
      className={`absolute right-[88px] top-1/2 -translate-y-1/2 z-40 transition-all duration-500 ease-in-out ${
        isOpen ? 'opacity-100 translate-x-0 pointer-events-auto' : 'opacity-0 translate-x-8 pointer-events-none'
      }`}
    >
      <audio
        ref={audioRef}
        src={resolvedUrl || ''}
        preload="auto"
        onEnded={handleEnded}
        onPlay={() => { setIsPlaying(true); setIsLoading(false); }}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsLoading(true)}
        onPlaying={() => setIsLoading(false)}
        onError={handleError}
      />

      <div className="bg-slate-800/95 backdrop-blur-md border border-slate-700 rounded-2xl p-4 w-[216px] shadow-2xl flex flex-col gap-4">
        {/* Header */}
        <div className="flex justify-between items-center">
          <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-blue-400">
              <path fillRule="evenodd" d="M19.362 2.561a1.125 1.125 0 011.138 1.013v12.32A4.492 4.492 0 0115.75 21h-7.5a4.492 4.492 0 01-4.75-5.096V8.687c0-.616.48-1.124 1.09-1.15 3.136-.13 6.24-.54 9.273-1.213.453-.1.837-.42.986-.858.15-.44.04-.93-.28-1.26a1.125 1.125 0 011.293-1.645zM15.75 16.5a2.25 2.25 0 100 4.5 2.25 2.25 0 000-4.5zM8.25 16.5a2.25 2.25 0 100 4.5 2.25 2.25 0 000-4.5z" clipRule="evenodd" />
            </svg>
            BGM Player
          </h3>
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg transition-colors shadow-lg shadow-blue-900/20"
          >
            + Add Music
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
            accept="audio/*" 
            multiple 
            className="hidden" 
          />
        </div>

        {/* Now Playing & Controls */}
        <div className="bg-slate-900/50 rounded-xl p-3 flex flex-col gap-3 border border-slate-700/50">
          <div className="text-center">
            <div className="text-xs text-slate-400 mb-1">Now Playing</div>
            <div className="text-sm font-bold text-blue-400 truncate px-2">
              {playlist.length > 0 ? playlist[currentIndex].name : 'No music'}
            </div>
          </div>
          
          <div className="flex items-center justify-center gap-4">
            <button onClick={playPrev} className="p-2 text-slate-400 hover:text-white transition-colors rounded-full hover:bg-slate-700">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                <path d="M8.4 6.25a.75.75 0 011.2.55v2.438l4.55-3.033a.75.75 0 011.1.62v6.35a.75.75 0 01-1.1.62l-4.55-3.032V13.2a.75.75 0 01-1.2.55l-5.5-3.666a.75.75 0 010-1.248l5.5-3.666z" />
              </svg>
            </button>
            
            <button onClick={togglePlay} className="p-3 bg-blue-600 text-white rounded-full hover:bg-blue-500 transition-colors shadow-md shadow-blue-900/50 flex items-center justify-center">
              {isLoading ? (
                <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              ) : isPlaying ? (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                  <path d="M5.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75A.75.75 0 007.25 3h-1.5zM12.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75a.75.75 0 00-.75-.75h-1.5z" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5 ml-0.5">
                  <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                </svg>
              )}
            </button>

            <button onClick={playNext} className="p-2 text-slate-400 hover:text-white transition-colors rounded-full hover:bg-slate-700">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                <path d="M11.6 6.25a.75.75 0 00-1.2.55v2.438L5.85 6.205a.75.75 0 00-1.1.62v6.35a.75.75 0 001.1.62l4.55-3.032V13.2a.75.75 0 001.2.55l5.5-3.666a.75.75 0 000-1.248l-5.5-3.666z" />
              </svg>
            </button>
          </div>
          
          <div className="flex items-center justify-between pt-2 border-t border-slate-700/50">
            <div className="flex items-center gap-2 w-1/2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-slate-400">
                <path d="M10 3.75a.75.75 0 00-1.264-.546L4.703 7H3.167a.75.75 0 00-.7.7v4.6a.75.75 0 00.7.7h1.535l4.033 3.796A.75.75 0 0010 16.25V3.75zM13.657 5.657a.75.75 0 00-1.061 1.061 5.5 5.5 0 010 7.778.75.75 0 201.06-1.06 4 4 0 000-5.656z" />
              </svg>
              <input 
                type="range" 
                min="0" max="1" step="0.01" 
                value={volume} 
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className="w-full accent-blue-500 h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer"
              />
            </div>
            
            <button 
              onClick={stopPlayback}
              className="text-xs px-2 py-1 rounded bg-red-600 text-white hover:bg-red-500 transition-colors"
              title="Stop music"
            >
              Stop
            </button>
          </div>
        </div>

        {/* Playlist */}
        <div className="max-h-32 overflow-y-auto custom-scrollbar space-y-1 pr-1">
          {playlist.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">Add music to your playlist.</p>
          ) : (
            playlist.map((track, idx) => (
              <div 
                key={track.id}
                onClick={() => { setCurrentIndex(idx); setIsPlaying(true); }}
                className={`flex items-center justify-between p-2 rounded-lg cursor-pointer text-xs transition-colors group ${
                  idx === currentIndex ? 'bg-blue-900/40 text-blue-300 border border-blue-800/50' : 'text-slate-400 hover:bg-slate-700/50'
                }`}
              >
                <span className="truncate pr-2 flex-1">
                  {idx === currentIndex && isPlaying ? '▶ ' : ''}{track.name}
                </span>
                <button 
                  onClick={(e) => removeTrack(e, idx)}
                  className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-red-400 transition-opacity"
                  title="Remove track"
                  aria-label={`Remove ${track.name}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                    <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                  </svg>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
