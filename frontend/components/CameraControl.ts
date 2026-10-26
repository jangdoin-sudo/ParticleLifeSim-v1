import type { MutableRefObject } from 'react';

export function createCameraControl(opts: {
  dimensionsRef: MutableRefObject<{ width: number; height: number }>;
  viewStateRef: MutableRefObject<{ x: number; y: number; zoom: number }>;
  setViewState: (s: { x: number; y: number; zoom: number }) => void;
  isCameraModeRef: MutableRefObject<boolean>;
}) {
  const { dimensionsRef, viewStateRef, setViewState, isCameraModeRef } = opts;

  // FRAME_* are the camera frame size in screen pixels when camera mode is active
  const FRAME_WIDTH = 360;
  const FRAME_HEIGHT = 202; // match a wide aspect to better fit common screens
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
    // Do not force zoom when camera mode is active; allow user zooming to function normally.
    const zoom = Math.max(MIN_VIEW_ZOOM, Math.min(MAX_VIEW_ZOOM, typeof next.zoom === 'number' ? next.zoom : viewStateRef.current.zoom));
    const frameWorldWidth = canvasWidth / zoom;
    const frameWorldHeight = canvasHeight / zoom;

    let minX = 0;
    let minY = 0;
    let maxX = Math.max(0, FIELD_WIDTH - frameWorldWidth);
    let maxY = Math.max(0, FIELD_HEIGHT - frameWorldHeight);

    if (isCameraModeRef.current) {
      // When camera mode is enabled, prefer to keep the view centered on cameraFrameRef.current
      const center = cameraFrameRef.current;
      const desiredX = center.x - frameWorldWidth / 2;
      const desiredY = center.y - frameWorldHeight / 2;
      minX = 0;
      minY = 0;
      maxX = Math.max(0, FIELD_WIDTH - frameWorldWidth);
      maxY = Math.max(0, FIELD_HEIGHT - frameWorldHeight);

      // use desired as next.x/y candidate only when caller didn't provide explicit x/y
      next.x = typeof next.x === 'number' ? next.x : desiredX;
      next.y = typeof next.y === 'number' ? next.y : desiredY;
    }

    return {
      x: Math.max(minX, Math.min(maxX, next.x)),
      y: Math.max(minY, Math.min(maxY, next.y)),
      zoom,
    };
  }

  function setCameraCenter(worldX: number, worldY: number) {
    cameraFrameRef.current.x = worldX;
    cameraFrameRef.current.y = worldY;
    const canvasWidth = dimensionsRef.current.width || window.innerWidth;
    const canvasHeight = dimensionsRef.current.height || window.innerHeight;
    // Preserve current zoom when centering; only clamp within allowed range
    const currentZoom = viewStateRef.current.zoom || 1;
    const z = Math.max(MIN_VIEW_ZOOM, Math.min(MAX_VIEW_ZOOM, currentZoom));
    const next = {
      x: worldX - (canvasWidth / (2 * z)),
      y: worldY - (canvasHeight / (2 * z)),
      zoom: z,
    };
    const clamped = clampViewState(next);
    viewStateRef.current = clamped;
    setViewState(clamped);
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
    setCameraCenter,
  };
}

export type CameraControl = ReturnType<typeof createCameraControl>;
