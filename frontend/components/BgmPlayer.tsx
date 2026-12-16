import React, { useState, useRef, useEffect } from 'react';
import { UiIcons } from './UiIcons';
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
            <UiIcons.MusicHeader className="w-4 h-4 text-blue-400" />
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
              <UiIcons.PreviousTrack className="w-5 h-5" />
            </button>
            
            <button onClick={togglePlay} className="p-3 bg-blue-600 text-white rounded-full hover:bg-blue-500 transition-colors shadow-md shadow-blue-900/50 flex items-center justify-center">
              {isLoading ? (
                <UiIcons.Loading className="animate-spin h-5 w-5 text-white" />
              ) : isPlaying ? (
                <UiIcons.PauseTrack className="w-5 h-5" />
              ) : (
                <UiIcons.PlayTrack className="w-5 h-5 ml-0.5" />
              )}
            </button>

            <button onClick={playNext} className="p-2 text-slate-400 hover:text-white transition-colors rounded-full hover:bg-slate-700">
              <UiIcons.NextTrack className="w-5 h-5" />
            </button>
          </div>
          
          <div className="flex items-center justify-between pt-2 border-t border-slate-700/50">
            <div className="flex items-center gap-2 w-1/2">
              <UiIcons.Volume className="w-4 h-4 text-slate-400" />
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
                  <UiIcons.RemoveTrack className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
