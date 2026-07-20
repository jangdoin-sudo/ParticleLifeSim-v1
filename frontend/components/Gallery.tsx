import React, { useState } from 'react';
import { Snapshot } from '../types';

interface GalleryProps {
  snapshots: Snapshot[];
  isOpen: boolean;
  onDownload: (snapshot: Snapshot) => void;
  onDelete: (id: string) => void;
}

export const Gallery: React.FC<GalleryProps> = ({ snapshots, isOpen, onDownload, onDelete }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const panelClassName = `absolute top-1/2 -translate-y-1/2 right-[72px] md:right-[100px] z-40 w-[min(315px,calc(100vw-80px))] transition-all duration-500 ease-in-out ${
    isOpen ? 'opacity-100 translate-x-0 pointer-events-auto' : 'opacity-0 translate-x-10 pointer-events-none'
  }`;

  return (
    <div className={panelClassName}>
      <div className="max-h-[85vh] bg-slate-800/95 backdrop-blur-xl border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
      <div className="h-12 px-4 md:px-6 border-b border-slate-700 flex items-center text-slate-200 text-sm font-semibold shrink-0">
        갤러리 ({snapshots.length})
      </div>

      {/* Gallery Content */}
      <div className="p-4 md:p-5 overflow-y-auto custom-scrollbar flex-1">
        {snapshots.length === 0 ? (
          <div className="text-slate-500 w-full h-full text-center flex flex-col items-center justify-center gap-3">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-12 h-12 opacity-50">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
            </svg>
            <span>찍은 사진이 없습니다. 카메라 툴을 이용해 생태계를 기록해보세요.</span>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 md:gap-4">
            {snapshots.map((snap) => {
              const isSelected = selectedId === snap.id;

              return (
                <div
                  key={snap.id}
                  className={`relative group cursor-pointer rounded-xl transition-all duration-300 ${
                    isSelected ? 'scale-[1.02] ring-4 ring-blue-500' : 'hover:scale-[1.02]'
                  }`}
                  onClick={() => setSelectedId(isSelected ? null : snap.id)}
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
                    title="삭제"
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
                      다운로드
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
