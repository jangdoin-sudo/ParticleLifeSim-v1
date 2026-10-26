import React, { useEffect, useState } from 'react';
import { Snapshot } from '../types';

interface GalleryProps {
  snapshots: Snapshot[];
  isOpen: boolean;
  onClose: () => void;
  onDownload: (snapshot: Snapshot) => void;
  onDelete: (id: string) => void;
}

export const Gallery: React.FC<GalleryProps> = ({ snapshots, isOpen, onClose, onDownload, onDelete }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const viewerIndex = snapshots.findIndex((snapshot) => snapshot.id === viewerId);
  const viewerSnapshot = viewerIndex >= 0 ? snapshots[viewerIndex] : null;

  useEffect(() => {
    if (!isOpen) setViewerId(null);
  }, [isOpen]);

  useEffect(() => {
    if (viewerId && !viewerSnapshot) setViewerId(null);
  }, [viewerId, viewerSnapshot]);

  useEffect(() => {
    if (!isOpen || !viewerSnapshot) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setViewerId(null);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const nextIndex = (viewerIndex + direction + snapshots.length) % snapshots.length;
        setViewerId(snapshots[nextIndex].id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, snapshots, viewerIndex, viewerSnapshot]);

  const showAdjacentSnapshot = (direction: -1 | 1) => {
    if (snapshots.length < 2 || viewerIndex < 0) return;
    const nextIndex = (viewerIndex + direction + snapshots.length) % snapshots.length;
    setViewerId(snapshots[nextIndex].id);
  };

  const deleteViewerSnapshot = () => {
    if (!viewerSnapshot) return;
    const nextSnapshots = snapshots.filter((snapshot) => snapshot.id !== viewerSnapshot.id);
    onDelete(viewerSnapshot.id);
    setSelectedId(null);
    if (nextSnapshots.length === 0) {
      setViewerId(null);
      return;
    }
    setViewerId(nextSnapshots[Math.min(viewerIndex, nextSnapshots.length - 1)].id);
  };

  const panelClassName = `fixed inset-0 z-[65] flex items-center justify-center px-4 py-4 transition-all duration-500 ease-out ${
    isOpen ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-full pointer-events-none'
  }`;

  return (
    <div className={panelClassName}>
      <div className="flex h-[min(800px,calc(100dvh-32px))] w-[calc(100vw-32px)] max-w-[1280px] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-800/95 shadow-2xl backdrop-blur-xl">
      <div className="h-14 shrink-0 border-b border-slate-700 px-5 md:px-7 flex items-center justify-between text-slate-200 text-sm font-semibold">
        <span>{viewerSnapshot ? `Photo ${viewerIndex + 1} / ${snapshots.length}` : `Gallery (${snapshots.length})`}</span>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          title="Close gallery"
          aria-label="Close gallery"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <p className="shrink-0 border-b border-slate-700/70 bg-slate-900/40 px-5 py-2 text-xs text-slate-400 md:px-7">
        Photos are stored only for this session and will be cleared when you refresh or reopen the app.
      </p>

      {/* Gallery Content */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4 md:p-6 custom-scrollbar">
        {viewerSnapshot ? (
          <div className="flex h-full min-h-0 flex-col">
            <div className="relative flex min-h-0 flex-1 items-center justify-center">
              <img
                src={viewerSnapshot.dataUrl}
                alt={`Photo ${viewerIndex + 1}`}
                className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
              />
              {snapshots.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => showAdjacentSnapshot(-1)}
                    className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/70 text-white shadow-lg transition-colors hover:bg-slate-700"
                    title="Previous photo"
                    aria-label="Previous photo"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => showAdjacentSnapshot(1)}
                    className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/70 text-white shadow-lg transition-colors hover:bg-slate-700"
                    title="Next photo"
                    aria-label="Next photo"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                </>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={() => setViewerId(null)}
                className="rounded-full border border-slate-600 bg-slate-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-600"
              >
                Back to gallery
              </button>
              <button
                type="button"
                onClick={() => onDownload(viewerSnapshot)}
                className="rounded-full bg-blue-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
              >
                Download
              </button>
              <button
                type="button"
                onClick={deleteViewerSnapshot}
                className="rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500"
              >
                Delete
              </button>
            </div>
          </div>
        ) : snapshots.length === 0 ? (
          <div className="text-slate-500 w-full h-full text-center flex flex-col items-center justify-center gap-3">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-12 h-12 opacity-50">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
            </svg>
            <span>No photos yet. Use the camera tool to capture your ecosystem.</span>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5 md:gap-4">
            {snapshots.map((snap) => {
              const isSelected = selectedId === snap.id;

              return (
                <div
                  key={snap.id}
                  className={`relative group cursor-pointer rounded-xl transition-all duration-300 ${
                    isSelected ? 'scale-[1.02] ring-4 ring-blue-500' : 'hover:scale-[1.02]'
                  }`}
                  onClick={() => {
                    if (isSelected) {
                      setViewerId(snap.id);
                    } else {
                      setSelectedId(snap.id);
                    }
                  }}
                >
                  <img
                    src={snap.dataUrl}
                    alt="Snapshot"
                    className="w-full aspect-square object-cover rounded-xl shadow-lg border-2 border-slate-600"
                  />

                  {/* Delete Button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(snap.id);
                      if (isSelected) setSelectedId(null);
                    }}
                    className={`absolute top-2 right-2 bg-red-500/80 hover:bg-red-600 text-white p-1.5 rounded-full transition-opacity z-20 ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                    title="Delete"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>

                  {/* Overlay & Download Button (Visible only when selected) */}
                  <div
                    className={`absolute inset-0 bg-black/60 transition-opacity duration-300 rounded-xl flex flex-col items-center justify-center z-10 ${
                      isSelected ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDownload(snap);
                        setSelectedId(null);
                      }}
                      className="text-white font-medium bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded-full text-xs shadow-lg flex items-center gap-1.5 transition-transform hover:scale-105 active:scale-95"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                      </svg>
                      Download
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>
    </div>
  );
};
