import type { MutableRefObject } from 'react';

export function createCameraControl(opts: {
  dimensionsRef: MutableRefObject<{ width: number; height: number }>;
  viewStateRef: MutableRefObject<{ x: number; y: number; zoom: number }>;
  setViewState: (s: { x: number; y: number; zoom: number }) => void;
  isCameraModeRef: MutableRefObject<boolean>;
}) {
  const { dimensionsRef, viewStateRef, setViewState, isCameraModeRef } = opts;

  const FRAME_WIDTH = 150;
  const FRAME_HEIGHT = 266;
  const EDGE_GLOW_DURATION = 350; // ms

  const cameraFrameRef = { current: { x: 500, y: 500 } } as { current: { x: number; y: number } };
  const edgeGlowUntilRef = { current: 0 } as { current: number };

  const FIELD_WIDTH = 1920;
  const FIELD_HEIGHT = 1080;
  const MIN_VIEW_ZOOM = 0.5;
  const MAX_VIEW_ZOOM = 3;

  function getCameraFocusPoint() {
    const { width, height } = dimensionsRef.current;
    const viewportWidth = width || window.innerWidth;
    const viewportHeight = height || window.innerHeight;
    return {
      x: viewStateRef.current.x + viewportWidth / (2 * viewStateRef.current.zoom),
      y: viewStateRef.current.y + viewportHeight / (2 * viewStateRef.current.zoom),
    };
  }

  function clampViewState(next: { x: number; y: number; zoom: number }) {
    const canvasWidth = dimensionsRef.current.width || window.innerWidth;
    const canvasHeight = dimensionsRef.current.height || window.innerHeight;
    const zoom = Math.max(MIN_VIEW_ZOOM, Math.min(MAX_VIEW_ZOOM, next.zoom));
    const frameWorldWidth = canvasWidth / zoom;
    const frameWorldHeight = canvasHeight / zoom;

    let minX = 0;
    let minY = 0;
    let maxX = Math.max(0, FIELD_WIDTH - frameWorldWidth);
    let maxY = Math.max(0, FIELD_HEIGHT - frameWorldHeight);

    if (isCameraModeRef.current) {
      const minFocusX = FRAME_WIDTH / 2;
      const maxFocusX = FIELD_WIDTH - FRAME_WIDTH / 2;
      const minFocusY = FRAME_HEIGHT / 2;
      const maxFocusY = FIELD_HEIGHT - FRAME_HEIGHT / 2;

      minX = minFocusX - frameWorldWidth / 2;
      maxX = maxFocusX - frameWorldWidth / 2;
      minY = minFocusY - frameWorldHeight / 2;
      maxY = maxFocusY - frameWorldHeight / 2;

      if (minX > maxX) {
        const midX = (minX + maxX) / 2;
        minX = midX;
        maxX = midX;
      }
      if (minY > maxY) {
        const midY = (minY + maxY) / 2;
        minY = midY;
        maxY = midY;
      }
    }

    return {
      x: Math.max(minX, Math.min(maxX, next.x)),
      y: Math.max(minY, Math.min(maxY, next.y)),
      zoom,
    };
  }

  function applyViewState(updater: { x: number; y: number; zoom: number } | ((prev: { x: number; y: number; zoom: number }) => { x: number; y: number; zoom: number })) {
    const base = viewStateRef.current;
    const raw = typeof updater === 'function' ? (updater as any)(base) : updater;
    const clamped = clampViewState(raw);
    viewStateRef.current = clamped;
    setViewState(clamped);
  }

  function screenToWorld(sx: number, sy: number) {
    const { x, y, zoom } = viewStateRef.current;
    return { x: x + sx / zoom, y: y + sy / zoom };
  }

  function zoomAtScreenPoint(nextZoom: number, screenX: number, screenY: number) {
    const canvasHeight = dimensionsRef.current.height || window.innerHeight;
    const dynamicMinZoom = Math.max(MIN_VIEW_ZOOM, canvasHeight / FIELD_HEIGHT);
    const clampedNext = Math.max(dynamicMinZoom, Math.min(MAX_VIEW_ZOOM, nextZoom));

    if (nextZoom < dynamicMinZoom) {
      edgeGlowUntilRef.current = performance.now() + EDGE_GLOW_DURATION;
      const bounceZoom = Math.max(MIN_VIEW_ZOOM, dynamicMinZoom * 0.96);
      applyViewState((prev) => {
        const worldX = prev.x + screenX / prev.zoom;
        const worldY = prev.y + screenY / prev.zoom;
        return { x: worldX - screenX / bounceZoom, y: worldY - screenY / bounceZoom, zoom: bounceZoom };
      });

      setTimeout(() => {
        applyViewState((prev) => {
          const worldX = prev.x + screenX / prev.zoom;
          const worldY = prev.y + screenY / prev.zoom;
          return { x: worldX - screenX / dynamicMinZoom, y: worldY - screenY / dynamicMinZoom, zoom: dynamicMinZoom };
        });
      }, 120);
      return;
    }

    applyViewState((prev) => {
      const worldX = prev.x + screenX / prev.zoom;
      const worldY = prev.y + screenY / prev.zoom;
      return { x: worldX - screenX / clampedNext, y: worldY - screenY / clampedNext, zoom: clampedNext };
    });
  }

  return {
    FRAME_WIDTH,
    FRAME_HEIGHT,
    EDGE_GLOW_DURATION,
    cameraFrameRef,
    edgeGlowUntilRef,
    getCameraFocusPoint,
    clampViewState,
    applyViewState,
    screenToWorld,
    zoomAtScreenPoint,
  };
}

export type CameraControl = ReturnType<typeof createCameraControl>;
