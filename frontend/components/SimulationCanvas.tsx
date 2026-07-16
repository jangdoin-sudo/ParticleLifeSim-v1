import React, { useEffect, useRef, useCallback, useState } from 'react';
import { Particle, Food, SimulationConfig, ToolType } from '../types';
import { COLORS, AUDIO_PATHS } from '../constants';

interface SimulationCanvasProps {
  config: SimulationConfig;
  resetTrigger: number;
  activeTool: ToolType;
  onToolComplete: () => void;
  onCapture: (dataUrl: string) => void;
  onInteract?: () => void;
  containerDropZone?: { left: number; top: number; right: number; bottom: number } | null;
  containerIconRect?: { left: number; top: number; right: number; bottom: number } | null;
  toolbarRect?: { left: number; top: number; right: number; bottom: number } | null;
  onStoreHandCluster?: (cluster: Particle[]) => boolean;
  onPointerHoverTarget?: (target: 'icon' | 'panel' | 'toolbar' | null) => void;
  injectedParticles?: Particle[];
  injectedParticlesVersion?: number;
  onHandDragOverlayChange?: ((overlay: { x: number; y: number; dataUrl: string; count: number } | null) => void);
  simulationSpeed?: number;
  isPaused?: boolean;
}

const PI2 = Math.PI * 2;
const INJECTION_STABILIZE_MS = 260;
const FIELD_WIDTH = 1920;
const FIELD_HEIGHT = 1080;
const MIN_VIEW_ZOOM = 0.5;
const MAX_VIEW_ZOOM = 3;
const CAMERA_TICK_FACTOR = 0.0875;
const FOOD_DECAY_TO_BLACK_MS = 18000;
const SCREEN_ZOOM_LEVELS = [0.5, 1, 2, 3] as const;
const GROUP_ACTIVE_MIN_SIZE = 10;
const GROUP_MAX_SIZE = 100;
const GROUP_INTEGRITY_MAX = 100;
const GROUP_INTEGRITY_EXPLODE_THRESHOLD = 12;
const GROUP_ATTACK_RADIUS = 28;
// Minimap is intentionally disabled for now; set to true to re-enable without removing code.
const ENABLE_MINIMAP = false;
// Monitoring HUD text is intentionally disabled; set to true to re-enable without removing code.
const ENABLE_MONITORING_HUD = false;

const getColorHue = (colorIndex: number) => (colorIndex * 67) % 360;

// Warm (지렁이 몬스터) 타입 및 렌더러
type Warm = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  health: number; // 초기 10
  eaten: { x: number; y: number; color?: number }[];
  glows?: { color: number; progress: number; life?: number }[];
  path: { x: number; y: number }[];
  pulse?: number;
};

function drawWarm(ctx: CanvasRenderingContext2D, w: Warm) {
  if (!w.path || w.path.length < 2) return;
  const now = performance.now();
  const pulse = 0.7 + 0.3 * Math.sin((w.pulse || 0) + now * 0.004);
  // render entire warm with reduced overall opacity (10%)
  ctx.save();
  ctx.globalAlpha = 1.0;

  // body glow segments
  for (let i = w.path.length - 1; i >= 0; i--) {
    const p = w.path[i];
    const t = 1 - i / Math.max(1, w.path.length - 1);
    const r = (3 + 12 * t) * 0.5; // trail radius reduced to half
    ctx.beginPath();
    // reduce glow alpha so body shape is clearer
    // reduce glow alpha and blur for clearer silhouette
    ctx.fillStyle = `rgba(255,220,140,${0.035 * pulse + 0.005 * t})`;
    ctx.shadowBlur = 2 * t * pulse;
    ctx.shadowColor = 'rgba(255,200,120,0.35)';
    ctx.arc(p.x, p.y, r, 0, PI2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // draw moving glow pixels from eaten particles (head -> tail)
  if (w.glows && w.glows.length && w.path.length > 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let gi = 0; gi < w.glows.length; gi++) {
      const g = w.glows[gi];
      const t = Math.max(0, Math.min(1, g.progress));
      const len = w.path.length;
      const idxF = t * (len - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(i0 + 1, len - 1);
      const frac = idxF - i0;
      const p0 = w.path[i0];
      const p1 = w.path[i1];
      const gx = p0.x + (p1.x - p0.x) * frac;
      const gy = p0.y + (p1.y - p0.y) * frac;
      const color = COLORS[g.color] || '#ffffff';
      const alpha = 0.9 * (1 - t);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.shadowBlur = 8 * (1 - t);
      ctx.shadowColor = color;
      ctx.beginPath(); ctx.arc(gx, gy, 4, 0, PI2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
    ctx.globalAlpha = 1.0;
  }

  // head (membrane + two eyes)
  const head = w.path[0];
  const next = w.path[1] || head;
  const ang = Math.atan2(head.y - next.y, head.x - next.x);
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(ang);
  ctx.beginPath();
  // reduce head glow to make outline clearer
  ctx.fillStyle = `rgba(255,230,180,${0.6 * pulse})`;
  // smaller head for more "bug-like" silhouette
  ctx.ellipse(0, 0, 10, 7, 0, 0, PI2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // place eyes forward at ±45° relative to head forward direction
  const eyeAngle = Math.PI / 4; // 45 degrees
  const eyeDist = 9;
  const ex1 = Math.cos(eyeAngle) * eyeDist;
  const ey1 = -Math.sin(eyeAngle) * eyeDist;
  const ex2 = Math.cos(eyeAngle) * eyeDist;
  const ey2 = Math.sin(eyeAngle) * eyeDist;
  ctx.beginPath(); ctx.fillStyle = 'white'; ctx.arc(ex1, ey1, 3.2, 0, PI2); ctx.fill();
  ctx.beginPath(); ctx.fillStyle = 'white'; ctx.arc(ex2, ey2, 3.2, 0, PI2); ctx.fill();
  // pupils slightly offset forward to emphasize forward gaze
  ctx.beginPath(); ctx.fillStyle = 'black'; ctx.arc(ex1 + 1.6, ey1 + 0.6, 1.3, 0, PI2); ctx.fill();
  ctx.beginPath(); ctx.fillStyle = 'black'; ctx.arc(ex2 + 1.6, ey2 - 0.2, 1.3, 0, PI2); ctx.fill();
  ctx.restore();

  // health bar
  const bw = 34, bh = 5;
  ctx.beginPath(); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(head.x - bw/2 -1, head.y - 34 -1, bw+2, bh+2);
  ctx.beginPath(); ctx.fillStyle = `rgba(${220 - 16 * w.health}, ${40 + 18 * w.health}, 60, 1)`; ctx.fillRect(head.x - bw/2, head.y - 34, bw * Math.max(0, Math.min(1, w.health / 10)), bh);
  ctx.restore();
}

export const SimulationCanvas: React.FC<SimulationCanvasProps> = ({
  config,
  resetTrigger,
  activeTool,
  onToolComplete,
  onCapture,
  onInteract,
  containerDropZone,
  containerIconRect,
  toolbarRect,
  onStoreHandCluster,
  onPointerHoverTarget,
  injectedParticles,
  injectedParticlesVersion,
  onHandDragOverlayChange,
  simulationSpeed = 1,
  isPaused = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  const warmsRef = useRef<Warm[]>([]);
  const warmCandidateSinceRef = useRef<number | null>(null);
  
  // Mutable state for the simulation loop
  const particlesRef = useRef<Particle[]>([]);
  const foodRef = useRef<Food[]>([]);
  const rulesRef = useRef<number[][]>([]);
  const dimensionsRef = useRef({ width: 0, height: 0 });
  const scaleRef = useRef(1.0);
  const viewStateRef = useRef({ x: 0, y: 0, zoom: 1 });
  const [viewState, setViewState] = useState({ x: 0, y: 0, zoom: 1 });
  const frameDragRef = useRef<{ active: boolean; startX: number; startY: number; baseViewX: number; baseViewY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    baseViewX: 0,
    baseViewY: 0,
  });
  const keyStateRef = useRef({ up: false, down: false, left: false, right: false });
  const keyVelocityRef = useRef({ x: 0, y: 0 });
  const lastFrameTimeRef = useRef<number>(performance.now());
  const touchPointsRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; baseDistance: number; baseZoom: number }>({ active: false, baseDistance: 0, baseZoom: 1 });
  
  // Zero-Allocation Spatial Grid for Extreme Performance
  const gridHeadsRef = useRef<Int32Array>(new Int32Array(0));
  const particleNextRef = useRef<Int32Array>(new Int32Array(0));

  // Interaction state
  const mouseRef = useRef({ x: 0, y: 0, isDown: false });
  const grabbedParticlesRef = useRef<{p: Particle, offsetX: number, offsetY: number}[]>([]);
  const injectionProtectionUntilRef = useRef<WeakMap<Particle, number>>(new WeakMap());
  const handOverlayRef = useRef<{ dataUrl: string; count: number } | null>(null);
  const bombWavesRef = useRef<Array<{ x: number; y: number; startAt: number }>>([]);
  const [isCameraMode, setIsCameraMode] = useState(false);
  
  // Camera Frame State
  const cameraFrameRef = useRef({ x: 500, y: 500 });

  // Sync isPaused to ref for the physics loop
  const isPausedRef = useRef(isPaused);
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // FPS & Time tracking refs
  const startTimeRef = useRef<number>(Date.now());
  const lastFpsTimeRef = useRef<number>(performance.now());
  const framesRef = useRef<number>(0);
  const currentFpsRef = useRef<number>(0);
  // Edge glow when zoom limit hit
  const edgeGlowUntilRef = useRef<number>(0);
  const EDGE_GLOW_DURATION = 350; // ms

  const FRAME_WIDTH = 150;
  const FRAME_HEIGHT = 266;

  const getCameraFocusPoint = useCallback(() => {
    const { width, height } = dimensionsRef.current;
    const viewportWidth = width || window.innerWidth;
    const viewportHeight = height || window.innerHeight;
    return {
      x: viewStateRef.current.x + viewportWidth / (2 * viewStateRef.current.zoom),
      y: viewStateRef.current.y + viewportHeight / (2 * viewStateRef.current.zoom),
    };
  }, []);

  // Manual spawn helper for testing (spawns at camera center or given coords)
  const spawnWarm = useCallback((sx?: number, sy?: number) => {
    const center = sx !== undefined && sy !== undefined ? { x: sx, y: sy } : getCameraFocusPoint();
    const eatRadiusSq = 120 * 120;
    const eaten: {x:number;y:number;color?:number}[] = [];
    // remove nearby particles into eaten list
    const particles = particlesRef.current;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      const dx = p.x - center.x;
      const dy = p.y - center.y;
      if (dx*dx + dy*dy <= eatRadiusSq) {
          eaten.push({ x: p.x, y: p.y, color: p.color });
        particles.splice(i, 1);
      }
    }
    const path: {x:number;y:number}[] = [];
    for (let i = 0; i < 80; i++) path.push({ x: center.x - i*8, y: center.y + Math.sin(i*0.4)*6 });
    const warm: Warm = { id: Date.now(), x: center.x, y: center.y, vx:0, vy:0, health:10, eaten, path, pulse: 0, glows: [] };
    warmsRef.current.push(warm);
  }, [getCameraFocusPoint]);

  const clampViewState = useCallback((next: { x: number; y: number; zoom: number }) => {
    const canvasWidth = dimensionsRef.current.width || window.innerWidth;
    const canvasHeight = dimensionsRef.current.height || window.innerHeight;
    const zoom = Math.max(MIN_VIEW_ZOOM, Math.min(MAX_VIEW_ZOOM, next.zoom));
    const frameWorldWidth = canvasWidth / zoom;
    const frameWorldHeight = canvasHeight / zoom;

    let minX = 0;
    let minY = 0;
    let maxX = Math.max(0, FIELD_WIDTH - frameWorldWidth);
    let maxY = Math.max(0, FIELD_HEIGHT - frameWorldHeight);

    if (isCameraMode) {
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
  }, [isCameraMode]);

  const applyViewState = useCallback((updater: { x: number; y: number; zoom: number } | ((prev: { x: number; y: number; zoom: number }) => { x: number; y: number; zoom: number })) => {
    const base = viewStateRef.current;
    const raw = typeof updater === 'function' ? updater(base) : updater;
    const clamped = clampViewState(raw);
    viewStateRef.current = clamped;
    setViewState(clamped);
  }, [clampViewState]);

  const screenToWorld = useCallback((sx: number, sy: number) => {
    const { x, y, zoom } = viewStateRef.current;
    return {
      x: x + sx / zoom,
      y: y + sy / zoom,
    };
  }, []);

  const zoomAtScreenPoint = useCallback((nextZoom: number, screenX: number, screenY: number) => {
    const canvasHeight = dimensionsRef.current.height || window.innerHeight;
    const dynamicMinZoom = Math.max(MIN_VIEW_ZOOM, canvasHeight / FIELD_HEIGHT);
    const clampedNext = Math.max(dynamicMinZoom, Math.min(MAX_VIEW_ZOOM, nextZoom));

    // If user attempts to zoom out past dynamic minimum, do a slight bounce then clamp to min.
    if (nextZoom < dynamicMinZoom) {
      edgeGlowUntilRef.current = performance.now() + EDGE_GLOW_DURATION;
      const bounceZoom = Math.max(MIN_VIEW_ZOOM, dynamicMinZoom * 0.96);
      // Apply small overshoot first
      applyViewState((prev) => {
        const worldX = prev.x + screenX / prev.zoom;
        const worldY = prev.y + screenY / prev.zoom;
        return {
          x: worldX - screenX / bounceZoom,
          y: worldY - screenY / bounceZoom,
          zoom: bounceZoom,
        };
      });

      // Then settle to the strict minimum shortly after to create a subtle bounce effect
      setTimeout(() => {
        applyViewState((prev) => {
          const worldX = prev.x + screenX / prev.zoom;
          const worldY = prev.y + screenY / prev.zoom;
          return {
            x: worldX - screenX / dynamicMinZoom,
            y: worldY - screenY / dynamicMinZoom,
            zoom: dynamicMinZoom,
          };
        });
      }, 120);
      return;
    }

    applyViewState((prev) => {
      const worldX = prev.x + screenX / prev.zoom;
      const worldY = prev.y + screenY / prev.zoom;
      return {
        x: worldX - screenX / clampedNext,
        y: worldY - screenY / clampedNext,
        zoom: clampedNext,
      };
    });
  }, [applyViewState]);
  
  const configRef = useRef(config);
  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    setIsCameraMode(activeTool === 'camera');
  }, [activeTool]);

  useEffect(() => {
    if (!injectedParticlesVersion || !injectedParticles || injectedParticles.length === 0) return;

    const viewportWidth = dimensionsRef.current.width || window.innerWidth;
    const viewportHeight = dimensionsRef.current.height || window.innerHeight;
    const zoom = viewStateRef.current.zoom;
    const centerX = viewStateRef.current.x + viewportWidth / (2 * zoom);
    const centerY = viewStateRef.current.y + viewportHeight / (2 * zoom);

    // Preserve the relative shape of the stored cluster by translating from its centroid.
    let centroidX = 0;
    let centroidY = 0;
    for (const p of injectedParticles) {
      centroidX += p.x;
      centroidY += p.y;
    }
    centroidX /= injectedParticles.length;
    centroidY /= injectedParticles.length;

    const restored = injectedParticles.map((particle) => ({
      ...particle,
      x: centerX + (particle.x - centroidX),
      y: centerY + (particle.y - centroidY),
      vx: 0,
      vy: 0,
      dead: false,
    }));

    // Build a circular exclusion zone and push existing particles outside that radius.
    const existing = particlesRef.current;
    let maxClusterDistance = 0;
    for (const spawned of restored) {
      const dx = spawned.x - centerX;
      const dy = spawned.y - centerY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance > maxClusterDistance) maxClusterDistance = distance;
    }

    const exclusionRadius = Math.max(40, maxClusterDistance + 18);
    const exclusionRadiusSq = exclusionRadius * exclusionRadius;

    for (const p of existing) {
      if (p.dead) continue;

      let dx = p.x - centerX;
      let dy = p.y - centerY;
      let distSq = dx * dx + dy * dy;

      if (distSq >= exclusionRadiusSq) continue;

      // If exactly at center, choose a random radial direction.
      if (distSq < 0.0001) {
        const angle = Math.random() * PI2;
        dx = Math.cos(angle);
        dy = Math.sin(angle);
        distSq = 1;
      }

      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const targetRadius = exclusionRadius + 2;

      p.x = centerX + nx * targetRadius;
      p.y = centerY + ny * targetRadius;
      p.vx *= 0.25;
      p.vy *= 0.25;
    }

    const protectUntil = performance.now() + INJECTION_STABILIZE_MS;
    for (const spawned of restored) {
      injectionProtectionUntilRef.current.set(spawned, protectUntil);
    }

    particlesRef.current = existing.concat(restored);
  }, [injectedParticlesVersion, injectedParticles]);

  const random = (min: number, max: number) => Math.random() * (max - min) + min;

  const createRules = useCallback(() => {
    const newRules: number[][] = [];
    for (let i = 0; i < COLORS.length; i++) {
      newRules[i] = [];
      for (let j = 0; j < COLORS.length; j++) {
        newRules[i][j] = random(-1, 1);
      }
    }
    rulesRef.current = newRules;
  }, []);

  const createParticles = useCallback((initialCounts: number[], width: number, height: number) => {
    const newParticles: Particle[] = [];
    const centerX = width / 2;
    const centerY = height / 2;

    const normalizedCounts = COLORS.map((_, index) => {
      const raw = Number(initialCounts?.[index] ?? 0);
      return Math.max(0, Math.min(500, Number.isFinite(raw) ? Math.round(raw) : 0));
    });

    const totalCount = normalizedCounts.reduce((sum, count) => sum + count, 0);
    const spawnRadius = Math.max(70, Math.min(420, Math.sqrt(Math.max(1, totalCount)) * 9));

    const randomPointInSpread = () => {
      const angle = random(0, PI2);
      const distance = Math.sqrt(Math.random()) * spawnRadius;
      return {
        x: Math.max(0, Math.min(width, centerX + Math.cos(angle) * distance)),
        y: Math.max(0, Math.min(height, centerY + Math.sin(angle) * distance)),
      };
    };

    for (let colorIndex = 0; colorIndex < normalizedCounts.length; colorIndex++) {
      const countForColor = normalizedCounts[colorIndex];
      for (let i = 0; i < countForColor; i++) {
        const spawn = randomPointInSpread();
        newParticles.push({
          x: spawn.x,
          y: spawn.y,
          vx: 0,
          vy: 0,
          color: colorIndex,
          clusterSize: 0,
          energy: random(50, 100),
          dead: false,
        });
      }
    }
    particlesRef.current = newParticles;
    foodRef.current = [];
    scaleRef.current = 1.0;
  }, []);

  const applyForce = (d: number, force: number, radius: number, beta: number) => {
    if (d < radius * beta) {
      return d / (radius * beta) - 1;
    } else if (d > radius * beta && d < radius) {
      return force * (1 - Math.abs(d - radius * beta) / (radius * (1 - beta)));
    }
    return 0;
  };

  const activeToolRef = useRef(activeTool);
  useEffect(() => { activeToolRef.current = activeTool; }, [activeTool]);

  const isCameraModeRef = useRef(isCameraMode);
  useEffect(() => { isCameraModeRef.current = isCameraMode; }, [isCameraMode]);

  const simulationSpeedRef = useRef(simulationSpeed);
  useEffect(() => { simulationSpeedRef.current = simulationSpeed; }, [simulationSpeed]);

  const updateEcosystem = useCallback((worldWidth: number, worldHeight: number) => {
    const particles = particlesRef.current;
    const foods = foodRef.current;
    const rules = rulesRef.current;
    const { 
      friction, radius, beta, bondRadius, clusterThreshold, shieldStrength,
      foodSpawnRate, energyDecay, reproductionChance, maxParticles
    } = configRef.current;
    
    // updateEcosystem is now always called, but moves logic after check.
    // In draw(), updateEcosystem is called at the end.
    // We only skip physics update if paused.

    const timeScale = (isCameraModeRef.current ? CAMERA_TICK_FACTOR : 1) * simulationSpeedRef.current;
    const frictionVal = 1 - ((friction / 100) * (isCameraModeRef.current ? CAMERA_TICK_FACTOR : 1) * simulationSpeedRef.current);
    const shieldFactor = 1 - (shieldStrength / 100);
    
    // Precalculate values for performance
    const radiusSq = radius * radius;
    const bondRadiusSq = bondRadius * bondRadius;
    const halfWidth = worldWidth / 2;
    const halfHeight = worldHeight / 2;
    const radiusBeta = radius * beta;
    const radiusOneMinusBeta = radius * (1 - beta);

    // --- Zero-Allocation Spatial Grid Setup ---
    const cellSize = Math.max(10, Math.max(radius, bondRadius));
    const cols = Math.ceil(worldWidth / cellSize);
    const rows = Math.ceil(worldHeight / cellSize);
    const numCells = cols * rows;

    if (gridHeadsRef.current.length < numCells) {
      gridHeadsRef.current = new Int32Array(numCells);
    }
    gridHeadsRef.current.fill(-1, 0, numCells);

    if (particleNextRef.current.length < maxParticles * 2) { // 여유 공간 확보
      particleNextRef.current = new Int32Array(maxParticles * 2);
    }
    
    const heads = gridHeadsRef.current;
    const nexts = particleNextRef.current;

    // Populate grid
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.dead = false;
      if (p.groupIntegrity === undefined) p.groupIntegrity = GROUP_INTEGRITY_MAX;
      if (p.dominantColor === undefined) p.dominantColor = p.color;
      
      // Wrap positions strictly before grid assignment
      if (p.x < 0) p.x += worldWidth;
      else if (p.x >= worldWidth) p.x -= worldWidth;
      if (p.y < 0) p.y += worldHeight;
      else if (p.y >= worldHeight) p.y -= worldHeight;

      let col = Math.floor(p.x / cellSize);
      let row = Math.floor(p.y / cellSize);
      if (col < 0) col = 0; else if (col >= cols) col = cols - 1;
      if (row < 0) row = 0; else if (row >= rows) row = rows - 1;

      const cellIdx = col + row * cols;
      nexts[i] = heads[cellIdx];
      heads[cellIdx] = i;
    }

    const nowTime = performance.now();

    // --- Tool Interactions ---
    // Allow tool interactions even when paused (except physics-heavy bombs/explosions if you want, but feed/hand should work)
    if (mouseRef.current.isDown) {
      const mx = mouseRef.current.x;
      const my = mouseRef.current.y;

      if (activeToolRef.current === 'hand' && grabbedParticlesRef.current.length > 0) {
        for (const grabbed of grabbedParticlesRef.current) {
          grabbed.p.x = mx + grabbed.offsetX;
          grabbed.p.y = my + grabbed.offsetY;
          grabbed.p.vx = 0;
          grabbed.p.vy = 0;
        }
      }
    }

    // 자동 먹이 생성: 일시정지 상태면 생성하지 않음
    if (!isPausedRef.current) {
      const scaledFoodSpawn = foodSpawnRate * timeScale;
      const spawnCount = Math.floor(scaledFoodSpawn) + (Math.random() < (scaledFoodSpawn % 1) ? 1 : 0);
      for (let i = 0; i < spawnCount; i++) {
        if (foods.length < 2000) {
          foods.push({
            x: random(0, worldWidth),
            y: random(0, worldHeight),
            value: random(10, 30),
            createdAt: nowTime,
          });
        }
      }
    }

    // skip physics if paused
    if (isPausedRef.current) return;

    // --- Pass 1: Cluster Size ---
    for (let i = 0; i < particles.length; i++) {
      const p1 = particles[i];
      if (p1.dead) continue;
      let neighborCount = 0;
      
      let col = Math.floor(p1.x / cellSize);
      let row = Math.floor(p1.y / cellSize);
      if (col < 0) col = 0; else if (col >= cols) col = cols - 1;
      if (row < 0) row = 0; else if (row >= rows) row = rows - 1;

      for (let dRow = -1; dRow <= 1; dRow++) {
        for (let dCol = -1; dCol <= 1; dCol++) {
          let ncol = (col + dCol + cols) % cols;
          let nrow = (row + dRow + rows) % rows;
          
          let curr = heads[ncol + nrow * cols];
          while (curr !== -1) {
            if (i !== curr) {
              const p2 = particles[curr];
              if (!p2.dead) {
                let dx = p2.x - p1.x;
                let dy = p2.y - p1.y;
                if (dx > halfWidth) dx -= worldWidth;
                else if (dx < -halfWidth) dx += worldWidth;
                if (dy > halfHeight) dy -= worldHeight;
                else if (dy < -halfHeight) dy += worldHeight;

                if (dx * dx + dy * dy < bondRadiusSq) {
                  neighborCount++;
                }
              }
            }
            curr = nexts[curr];
          }
        }
      }

      p1.clusterSize = Math.min(neighborCount, config.maxBondSize);
    }

    // --- Large cluster -> possible Warm mutation ---
    // check max cluster size this tick
    let maxCluster = 0;
    let cx = 0, cy = 0, cc = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if ((p.clusterSize || 0) >= 1000) {
        maxCluster = Math.max(maxCluster, p.clusterSize || 0);
        cx += p.x; cy += p.y; cc++;
      }
    }
    if (maxCluster >= 1000 && cc > 0) {
      const nowT = performance.now();
      if (!warmCandidateSinceRef.current) warmCandidateSinceRef.current = nowT;
      else if (nowT - warmCandidateSinceRef.current >= 60_000) {
        // sustained 1 minute -> low chance to mutate
        if (Math.random() < 0.0002) {
          const spawnX = cx / cc;
          const spawnY = cy / cc;
          // remove cluster particles and collect eaten list
          const eaten: {x:number;y:number;color?:number}[] = [];
          for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            if ((p.clusterSize || 0) >= 1000) {
              eaten.push({ x: p.x, y: p.y, color: p.color });
              particles.splice(i, 1);
            }
          }
          // spawn Warm
          const pathInit: {x:number;y:number}[] = [];
          for (let i = 0; i < 80; i++) pathInit.push({ x: spawnX - i*8, y: spawnY + Math.sin(i*0.4)*6 });
          const warm: Warm = { id: Date.now(), x: spawnX, y: spawnY, vx:0, vy:0, health:10, eaten, path: pathInit, pulse: 0, glows: [] };
          warmsRef.current.push(warm);
        }
        warmCandidateSinceRef.current = null;
      }
    } else {
      warmCandidateSinceRef.current = null;
    }

    // --- Pass 2: Forces & Update ---
    const grabbedSet = new Set(grabbedParticlesRef.current.map(g => g.p));

    for (let i = particles.length - 1; i >= 0; i--) {
      let p1 = particles[i];
      if (p1.dead) continue;
      if (grabbedSet.has(p1)) continue;

      const protectedUntil = injectionProtectionUntilRef.current.get(p1);
      if (protectedUntil && protectedUntil > nowTime) {
        p1.vx = 0;
        p1.vy = 0;
        continue;
      }
      if (protectedUntil && protectedUntil <= nowTime) {
        injectionProtectionUntilRef.current.delete(p1);
      }

      let fx = 0;
      let fy = 0;
      let isShielded = p1.clusterSize >= clusterThreshold && p1.energy > 0;

      let col = Math.floor(p1.x / cellSize);
      let row = Math.floor(p1.y / cellSize);
      if (col < 0) col = 0; else if (col >= cols) col = cols - 1;
      if (row < 0) row = 0; else if (row >= rows) row = rows - 1;

      for (let dRow = -1; dRow <= 1; dRow++) {
        for (let dCol = -1; dCol <= 1; dCol++) {
          let ncol = (col + dCol + cols) % cols;
          let nrow = (row + dRow + rows) % rows;
          
          let curr = heads[ncol + nrow * cols];
          while (curr !== -1) {
            if (i !== curr) {
              const p2 = particles[curr];
              if (!p2.dead) {
                let dx = p2.x - p1.x;
                let dy = p2.y - p1.y;
                if (dx > halfWidth) dx -= worldWidth;
                else if (dx < -halfWidth) dx += worldWidth;
                if (dy > halfHeight) dy -= worldHeight;
                else if (dy < -halfHeight) dy += worldHeight;

                const dSq = dx * dx + dy * dy;
                if (dSq > 0 && dSq < radiusSq) {
                  let d = Math.sqrt(dSq);
                  let force = rules[p1.color][p2.color];
                  
                  let f = 0;
                  if (d < radiusBeta) {
                    f = d / radiusBeta - 1;
                  } else if (d < radius) {
                    f = force * (1 - Math.abs(d - radiusBeta) / radiusOneMinusBeta);
                  }

                  if (isShielded && d > bondRadius && f > 0) {
                    f *= shieldFactor;
                  }

                  fx += (f * dx) / d;
                  fy += (f * dy) / d;
                }

              }
            }
            curr = nexts[curr];
          }
        }
      }

      p1.vx = (p1.vx + fx * timeScale) * frictionVal;
      p1.vy = (p1.vy + fy * timeScale) * frictionVal;

      // Apply speed limit
      const maxSpeed = config.maxSpeed;
      if (maxSpeed > 0) {
        const speedSq = p1.vx * p1.vx + p1.vy * p1.vy;
        if (speedSq > maxSpeed * maxSpeed) {
          const speed = Math.sqrt(speedSq);
          p1.vx = (p1.vx / speed) * maxSpeed;
          p1.vy = (p1.vy / speed) * maxSpeed;
        }
      }

      p1.x += p1.vx * timeScale;
      p1.y += p1.vy * timeScale;

      if (p1.x < 0) p1.x += worldWidth;
      else if (p1.x >= worldWidth) p1.x -= worldWidth;
      if (p1.y < 0) p1.y += worldHeight;
      else if (p1.y >= worldHeight) p1.y -= worldHeight;

      if (isShielded) p1.energy -= energyDecay * timeScale;

      let speedSq = p1.vx * p1.vx + p1.vy * p1.vy;
      if (speedSq > 2 && Math.random() < 0.05 * timeScale) {
        if (foods.length < 2000) foods.push({ x: p1.x, y: p1.y, value: 5, createdAt: nowTime });
        p1.energy -= 1 * timeScale;
      }

      if (isShielded && p1.energy > 80 && particles.length < maxParticles) {
        if (Math.random() < reproductionChance * timeScale) {
          p1.energy -= 40 * timeScale;
          particles.push({
            x: p1.x + random(-5, 5),
            y: p1.y + random(-5, 5),
            vx: -p1.vx,
            vy: -p1.vy,
            color: p1.color,
            clusterSize: 0,
            energy: 40,
            dead: false
          });
        }
      }

      if (p1.energy < -30) {
        if (foods.length < 2000) foods.push({ x: p1.x, y: p1.y, value: 40, createdAt: nowTime });
        p1.dead = true; // Mark as dead instead of splicing immediately
      }

    }

    // Age food from white to black and despawn once fully black.
    for (let i = foods.length - 1; i >= 0; i--) {
      if (nowTime - foods[i].createdAt >= FOOD_DECAY_TO_BLACK_MS) {
        foods.splice(i, 1);
      }
    }

    // --- Pass 3: Food Eating (Optimized with Grid) ---
    for (let j = foods.length - 1; j >= 0; j--) {
      let f = foods[j];
      let col = Math.floor(f.x / cellSize);
      let row = Math.floor(f.y / cellSize);
      if (col < 0) col = 0; else if (col >= cols) col = cols - 1;
      if (row < 0) row = 0; else if (row >= rows) row = rows - 1;

      let eaten = false;
      for (let dRow = -1; dRow <= 1 && !eaten; dRow++) {
        for (let dCol = -1; dCol <= 1 && !eaten; dCol++) {
          let ncol = (col + dCol + cols) % cols;
          let nrow = (row + dRow + rows) % rows;
          
          let curr = heads[ncol + nrow * cols];
          while (curr !== -1) {
            const p = particles[curr];
            if (!p.dead) {
              let dx = p.x - f.x;
              let dy = p.y - f.y;
              if (dx > halfWidth) dx -= worldWidth;
              else if (dx < -halfWidth) dx += worldWidth;
              if (dy > halfHeight) dy -= worldHeight;
              else if (dy < -halfHeight) dy += worldHeight;

              if (dx * dx + dy * dy < 144) { // 12^2
                p.energy = Math.min(100, p.energy + f.value);
                foods.splice(j, 1);
                eaten = true;
                break;
              }
            }
            curr = nexts[curr];
          }
        }
      }
    }

    // --- Warm movement & eating ---
    const warms = warmsRef.current;
    if (warms && warms.length > 0) {
      const searchRadius = 140;
      const searchRadiusSq = searchRadius * searchRadius;
      for (let wi = warms.length - 1; wi >= 0; wi--) {
        const w = warms[wi];
        // find best-scoring particle favoring larger clusters (score = clusterSize^power / (distance^2 + bias))
        let targetIndex = -1;
        let bestScore = 0;
        let bestDistSq = Infinity;
        for (let pi = 0; pi < particles.length; pi++) {
          const p = particles[pi];
          const dx = p.x - w.x;
          const dy = p.y - w.y;
          const dSq = dx*dx + dy*dy;
          if (dSq > searchRadiusSq) continue;
          const clusterSize = Math.max(1, p.clusterSize || 1);
          // favor cluster size strongly (exponent) but penalize distance
          const score = Math.pow(clusterSize, 1.25) / (dSq + 20);
          if (score > bestScore) {
            bestScore = score;
            bestDistSq = dSq;
            targetIndex = pi;
          }
        }

        if (targetIndex !== -1) {
          const p = particles[targetIndex];
          const d = Math.sqrt(bestDistSq) || 0.0001;
          // strength scales with cluster size but with diminishing returns
          const strength = Math.max(0.4, Math.min(4.0, Math.pow((p.clusterSize || 1), 0.7)));
          const speedMax = 2; // px/s cap (user requested)

          // Desired velocity towards target (aim for speedMax)
          const dirX = (p.x - w.x) / d;
          const dirY = (p.y - w.y) / d;
          const desiredVX = dirX * speedMax;
          const desiredVY = dirY * speedMax;

          // Steering = desired - current; limit sudden turns
          let steerX = desiredVX - w.vx;
          let steerY = desiredVY - w.vy;
          const steerMag = Math.hypot(steerX, steerY) || 0.0001;
          const maxSteer = 0.6; // lower -> tighter turn radius (can't change direction quickly)
          if (steerMag > maxSteer) {
            steerX = (steerX / steerMag) * maxSteer;
            steerY = (steerY / steerMag) * maxSteer;
          }
          // apply steer gradually (small factor gives inertia)
          const steerFactor = 0.16 * Math.min(1, strength / 1.5) * timeScale;
          w.vx += steerX * steerFactor;
          w.vy += steerY * steerFactor;

          // add additional pull for large clusters
          if ((p.clusterSize || 0) >= clusterThreshold) {
            w.vx += dirX * 0.18 * strength * timeScale;
            w.vy += dirY * 0.18 * strength * timeScale;
          }

          // Apply lateral damping to create sliding/inertia while turning
          const forward = w.vx * dirX + w.vy * dirY;
          const lateralX = w.vx - forward * dirX;
          const lateralY = w.vy - forward * dirY;
          const lateralDamping = 0.9; // closer to 1 -> more slip
          w.vx = forward * dirX + lateralX * lateralDamping;
          w.vy = forward * dirY + lateralY * lateralDamping;

          // cap speed
          const sp = Math.hypot(w.vx, w.vy);
          if (sp > speedMax) { w.vx = (w.vx/sp)*speedMax; w.vy = (w.vy/sp)*speedMax; }

          // eat if very close
          if (bestDistSq < 9*9) {
            w.eaten.push({ x: p.x, y: p.y, color: p.color });
            particles[targetIndex].dead = true;
            w.glows = w.glows || [];
            w.glows.push({ color: p.color, progress: 0, life: 1 });
            // small burst instead of large multiplier
            w.vx *= 1.06; w.vy *= 1.06;
          }
        } else {
          // gentle wandering jitter
          w.vx += (Math.random()-0.5)*1.2*timeScale; w.vy += (Math.random()-0.5)*1.2*timeScale;
        }

        // integrate
        w.x += w.vx * timeScale; w.y += w.vy * timeScale;
        // apply damping to keep speeds controlled
        w.vx *= 0.88; w.vy *= 0.88;
        if (w.x < 0) w.x += worldWidth; else if (w.x >= worldWidth) w.x -= worldWidth;
        if (w.y < 0) w.y += worldHeight; else if (w.y >= worldHeight) w.y -= worldHeight;

        // update path
        w.path.unshift({ x: w.x, y: w.y });
        if (w.path.length > 240) w.path.length = 240;
        w.pulse = (w.pulse || 0) + 0.02;

        // update moving glows (advance from head -> tail)
        if (w.glows && w.glows.length) {
          for (let gi = w.glows.length - 1; gi >= 0; gi--) {
            const g = w.glows[gi];
            g.progress += 0.03 * (1 + timeScale * 0.2);
            g.life = (g.life ?? 1) - 0.01 * (1 + timeScale * 0.2);
            if (g.progress > 1 || (g.life !== undefined && g.life <= 0)) {
              w.glows.splice(gi, 1);
            }
          }
        }

        // death/explode handling
        if (w.health <= 0) {
          // release eaten particles
          const releaseCount = 500;
          for (let r = 0; r < releaseCount; r++) {
            const angle = Math.random()*PI2;
            const dist = Math.random()*140;
            particles.push({
              x: w.x + Math.cos(angle)*dist,
              y: w.y + Math.sin(angle)*dist,
              vx: (Math.random()-0.5)*240,
              vy: (Math.random()-0.5)*240,
              color: Math.floor(Math.random()*COLORS.length),
              clusterSize: 0,
              energy: 40,
              dead: false
            });
          }
          warms.splice(wi,1);
        }
      }
    }

    // --- Cleanup Dead Particles (In-place filtering) ---
    let aliveCount = 0;
    for (let i = 0; i < particles.length; i++) {
      if (!particles[i].dead) {
        particles[aliveCount++] = particles[i];
      }
    }
    particles.length = aliveCount;

  }, []);

  const drawEntities = useCallback((ctx: CanvasRenderingContext2D) => {
    const particles = particlesRef.current;
    const foods = foodRef.current;
    const { clusterThreshold } = configRef.current;
    const grabbedSet = new Set(grabbedParticlesRef.current.map(({ p }) => p));

    // Draw Food
    for (let i = 0; i < foods.length; i++) {
      const f = foods[i];
      const size = Math.min(4, Math.max(1.5, f.value / 10));
      ctx.fillStyle = 'rgba(250, 204, 21, 0.8)';
      ctx.beginPath();
      ctx.arc(f.x, f.y, size, 0, PI2);
      ctx.fill();
    }

    // Draw Particles (Optimized rendering)
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.dead) continue;
      if (grabbedSet.has(p)) continue;
      const isShielded = p.clusterSize >= clusterThreshold && p.energy > 0;

      ctx.fillStyle = COLORS[p.color];
      ctx.globalAlpha = Math.max(0.2, (p.energy + 30) / 130);
      
      ctx.beginPath();
      ctx.arc(p.x, p.y, isShielded ? 3.5 : 2.5, 0, PI2);
      ctx.fill();

      if (isShielded) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.1 + (p.energy / 400)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.5, 0, PI2);
        ctx.fill();
      }
    }

    // Draw grabbed particles last so hand-selected clusters stay visually on top.
    if (grabbedSet.size > 0) {
      for (const grabbed of grabbedParticlesRef.current) {
        const p = grabbed.p;
        if (p.dead) continue;
        const isShielded = p.clusterSize >= clusterThreshold && p.energy > 0;

        ctx.fillStyle = COLORS[p.color];
        ctx.globalAlpha = 1.0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, isShielded ? 4.4 : 3.6, 0, PI2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, isShielded ? 6.6 : 5.4, 0, PI2);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1.0;
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = dimensionsRef.current;
    const particles = particlesRef.current;
    const foods = foodRef.current;

    const currentScale = 1;
    scaleRef.current = 1;
    const worldWidth = FIELD_WIDTH;
    const worldHeight = FIELD_HEIGHT;

    // --- FPS & Time Calculation ---
    const now = performance.now();
    framesRef.current++;
    if (now - lastFpsTimeRef.current >= 1000) {
      currentFpsRef.current = Math.round((framesRef.current * 1000) / (now - lastFpsTimeRef.current));
      framesRef.current = 0;
      lastFpsTimeRef.current = now;
    }

    const dt = Math.max(0.001, Math.min(0.05, (now - lastFrameTimeRef.current) / 1000));
    lastFrameTimeRef.current = now;
    if (activeToolRef.current === 'none' || isCameraModeRef.current) {
      const accel = 2800;
      const maxSpeed = 960;
      const damping = 0.82;
      let ax = 0;
      let ay = 0;
      if (keyStateRef.current.left) ax -= accel;
      if (keyStateRef.current.right) ax += accel;
      if (keyStateRef.current.up) ay -= accel;
      if (keyStateRef.current.down) ay += accel;

      keyVelocityRef.current.x = (keyVelocityRef.current.x + ax * dt) * damping;
      keyVelocityRef.current.y = (keyVelocityRef.current.y + ay * dt) * damping;
      keyVelocityRef.current.x = Math.max(-maxSpeed, Math.min(maxSpeed, keyVelocityRef.current.x));
      keyVelocityRef.current.y = Math.max(-maxSpeed, Math.min(maxSpeed, keyVelocityRef.current.y));

      if (Math.abs(keyVelocityRef.current.x) > 0.01 || Math.abs(keyVelocityRef.current.y) > 0.01) {
        applyViewState((prev) => ({
          ...prev,
          x: prev.x + keyVelocityRef.current.x * dt,
          y: prev.y + keyVelocityRef.current.y * dt,
        }));
      }
    }
    
    const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
    const h = Math.floor(elapsed / 3600).toString().padStart(2, '0');
    const m = Math.floor((elapsed % 3600) / 60).toString().padStart(2, '0');
    const s = (elapsed % 60).toString().padStart(2, '0');
    const timeStr = `${h}:${m}:${s}`;
    // ------------------------------

    // Clear background
    ctx.fillStyle = isCameraModeRef.current ? 'rgba(15, 23, 42, 1)' : 'rgba(15, 23, 42, 0.3)';
    ctx.fillRect(0, 0, width, height);

    const { x: viewX, y: viewY, zoom: viewZoom } = viewStateRef.current;

    // Draw normal scene (frame viewport over fixed field)
    ctx.save();
    ctx.translate(-viewX * viewZoom, -viewY * viewZoom);
    ctx.scale(viewZoom, viewZoom);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, FIELD_WIDTH - 2, FIELD_HEIGHT - 2);

    drawEntities(ctx);
    // Draw Warms on top of entities
    try {
      for (const w of warmsRef.current) drawWarm(ctx, w);
    } catch (e) {
      // ignore
    }
    
    // Draw Bomb Effect Preview
    if (activeToolRef.current === 'bomb' && mouseRef.current.isDown) {
       ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
       ctx.beginPath();
       ctx.arc(mouseRef.current.x, mouseRef.current.y, 100, 0, PI2);
       ctx.fill();
    }

    const nowMs = performance.now();
    bombWavesRef.current = bombWavesRef.current.filter((wave) => {
      const elapsed = nowMs - wave.startAt;
      if (elapsed > 700) return false;

      const progress = elapsed / 700;
      const radius = 28 + progress * 140;
      ctx.strokeStyle = `rgba(251, 113, 133, ${0.6 * (1 - progress)})`;
      ctx.lineWidth = 2.2 - progress * 1.2;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, radius, 0, PI2);
      ctx.stroke();
      return true;
    });
    ctx.restore();

    // Draw Camera Frame & Magnifier
    if (isCameraModeRef.current) {
      const { x: cx, y: cy } = cameraFrameRef.current;
      const focusPoint = getCameraFocusPoint();

      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cx - FRAME_WIDTH/2, cy - FRAME_HEIGHT/2, FRAME_WIDTH, FRAME_HEIGHT, 16);
      ctx.clip();

      ctx.fillStyle = '#0f172a';
      ctx.fill();

      ctx.translate(cx, cy);
      ctx.translate(-focusPoint.x, -focusPoint.y);

      ctx.save();
      drawEntities(ctx);
      ctx.restore();

      ctx.restore();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx - FRAME_WIDTH/2, cy - FRAME_HEIGHT/2, FRAME_WIDTH, FRAME_HEIGHT, 16);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy);
      ctx.lineTo(cx + 15, cy);
      ctx.moveTo(cx, cy - 15);
      ctx.lineTo(cx, cy + 15);
      ctx.stroke();

    }

    // Edge glow effect when zoom limit reached (screen-space overlay)
    const glowUntil = edgeGlowUntilRef.current;
    if (glowUntil && now < glowUntil) {
      const remaining = glowUntil - now;
      const progress = Math.max(0, Math.min(1, remaining / EDGE_GLOW_DURATION));
      const alpha = progress; // fades out

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glowColor = `rgba(56,189,248,${0.85 * alpha})`;
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 15 * alpha + 4; // reduced by ~50%
      ctx.shadowBlur = 20 * alpha; // reduced by ~50%
      ctx.shadowColor = glowColor;
      ctx.beginPath();
      ctx.rect(4, 4, width - 8, height - 8);
      ctx.stroke();
      ctx.restore();
    }

    // Draw HUD (Hide if recording)
    if (ENABLE_MONITORING_HUD && !isCameraModeRef.current && activeToolRef.current !== 'recording') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`Particles: ${particles.length}`, width - 20, 30);
      ctx.fillText(`Food: ${foods.length}`, width - 20, 50);
      ctx.fillText(`Frame Zoom: ${viewZoom.toFixed(2)}x`, width - 20, 70);
      ctx.fillText(`Time: ${timeStr}`, width - 20, 90);
      ctx.fillText(`FPS: ${currentFpsRef.current}`, width - 20, 110);
      ctx.fillText(`Field: ${FIELD_WIDTH}x${FIELD_HEIGHT}`, width - 20, 130);
      ctx.fillText(`Frame: ${Math.round(viewX)}, ${Math.round(viewY)}`, width - 20, 150);
    }

    updateEcosystem(worldWidth, worldHeight);
    requestRef.current = requestAnimationFrame(draw);
  }, [updateEcosystem, drawEntities, getCameraFocusPoint, applyViewState]);

  // --- Pointer Event Handlers (mouse + touch) ---
  const activePointerIdRef = useRef<number | null>(null);

  const getPointerPos = (clientX: number, clientY: number) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  useEffect(() => {
    if (activeTool !== 'hand') {
      onPointerHoverTarget?.(null);
    }
  }, [activeTool, onPointerHoverTarget]);

  const releasePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    touchPointsRef.current.delete(e.pointerId);
    if (touchPointsRef.current.size < 2) {
      pinchRef.current.active = false;
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    frameDragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    mouseRef.current.isDown = false;
    grabbedParticlesRef.current = [];
    frameDragRef.current.active = false;
    handOverlayRef.current = null;
    onHandDragOverlayChange?.(null);
  };

  const buildClusterOverlayDataUrl = (cluster: Particle[]) => {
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

    const pad = 14;
    const width = Math.max(48, Math.min(220, maxX - minX + pad * 2));
    const height = Math.max(48, Math.min(220, maxY - minY + pad * 2));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const p of cluster) {
      const px = p.x - minX + pad;
      const py = p.y - minY + pad;
      ctx.fillStyle = COLORS[p.color] || '#93c5fd';
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, PI2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.75, 0.75, canvas.width - 1.5, canvas.height - 1.5);

    return canvas.toDataURL('image/png');
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointsRef.current.size >= 2) {
        const points = Array.from(touchPointsRef.current.values());
        const dx = points[0].x - points[1].x;
        const dy = points[0].y - points[1].y;
        pinchRef.current = {
          active: true,
          baseDistance: Math.max(1, Math.sqrt(dx * dx + dy * dy)),
          baseZoom: viewStateRef.current.zoom,
        };
      }
    }

    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pinchRef.current.active) return;
    if (activePointerIdRef.current !== null) return;

    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();

    if (onInteract) onInteract();

    // 레코딩 모드일 때 화면을 클릭하면 레코딩 모드 해제
    if (activeTool === 'recording') {
      onToolComplete();
      releasePointer(e);
      return;
    }

    const pos = getPointerPos(e.clientX, e.clientY);
    
    if (activeTool === 'none' || isCameraMode) {
      e.currentTarget.setPointerCapture(e.pointerId);
      frameDragRef.current = {
        active: true,
        startX: pos.x,
        startY: pos.y,
        baseViewX: viewStateRef.current.x,
        baseViewY: viewStateRef.current.y,
      };
      mouseRef.current.isDown = false;
      return;
    }

    const simPos = screenToWorld(pos.x, pos.y);
    mouseRef.current = { x: simPos.x, y: simPos.y, isDown: true };

    if (activeTool === 'bomb') {
      const bombRadius = 100;
      const bombRadiusSq = bombRadius * bombRadius;
      const nowTime = performance.now();
      bombWavesRef.current.push({ x: simPos.x, y: simPos.y, startAt: nowTime });
      
      particlesRef.current = particlesRef.current.filter(p => {
        const dx = p.x - simPos.x;
        const dy = p.y - simPos.y;
        if (dx * dx + dy * dy < bombRadiusSq) {
          if (foodRef.current.length < 3000) {
             foodRef.current.push({ x: p.x, y: p.y, value: 15, createdAt: nowTime });
          }
          return false;
        }
        return true;
      });

      // If bomb (eraser) hits Warm head region, damage it
      for (let wi = warmsRef.current.length - 1; wi >= 0; wi--) {
        const w = warmsRef.current[wi];
        const dx = w.x - simPos.x;
        const dy = w.y - simPos.y;
        if (dx*dx + dy*dy < 30*30) {
          w.health -= 1;
          if (w.health <= 0) {
            // explode into many particles
            const release = 500;
            for (let r = 0; r < release; r++) {
              const angle = Math.random()*PI2;
              const dist = Math.random()*200;
              particlesRef.current.push({
                x: w.x + Math.cos(angle)*dist,
                y: w.y + Math.sin(angle)*dist,
                vx: (Math.random()-0.5)*240,
                vy: (Math.random()-0.5)*240,
                color: Math.floor(Math.random()*COLORS.length),
                clusterSize: 0,
                energy: 40,
                dead: false,
              });
            }
            warmsRef.current.splice(wi,1);
          }
        }
      }
    } else if (activeTool === 'hand') {
      const { bondRadius, clusterThreshold } = configRef.current;
      const particles = particlesRef.current;
      let nearest: Particle | null = null;
      const grabRadius = (e.pointerType === 'touch' ? 80 : 50) / viewStateRef.current.zoom;
      let minDistSq = grabRadius * grabRadius;

      for (const p of particles) {
        if (p.dead) continue;
        const dx = p.x - simPos.x;
        const dy = p.y - simPos.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < minDistSq && p.clusterSize >= clusterThreshold) {
          minDistSq = dSq;
          nearest = p;
        }
      }

      if (nearest) {
        e.currentTarget.setPointerCapture(e.pointerId);
        const cluster = new Set<Particle>();
        const queue = [nearest];
        cluster.add(nearest);
        const bondRadiusSq = bondRadius * bondRadius;
        const maxHandSelectionRadius = 60 / viewStateRef.current.zoom;
        const maxHandSelectionRadiusSq = maxHandSelectionRadius * maxHandSelectionRadius;

        while (queue.length > 0) {
          const curr = queue.shift()!;
          for (const p of particles) {
            if (!p.dead && !cluster.has(p)) {
              const dx = p.x - curr.x;
              const dy = p.y - curr.y;
              if (dx * dx + dy * dy < bondRadiusSq) {
                // 핸드툴 선택 반경 제한 추가 (최초 선택 개체를 중심으로 일정 반경 내의 개체만 선택)
                const ddx = p.x - nearest.x;
                const ddy = p.y - nearest.y;
                if (ddx * ddx + ddy * ddy < maxHandSelectionRadiusSq) {
                  cluster.add(p);
                  queue.push(p);
                }
              }
            }
          }
        }

        const selected = Array.from(cluster);
        grabbedParticlesRef.current = selected.map(p => ({
          p,
          offsetX: p.x - simPos.x,
          offsetY: p.y - simPos.y
        }));

        const overlayDataUrl = buildClusterOverlayDataUrl(selected);
        if (overlayDataUrl) {
          handOverlayRef.current = {
            dataUrl: overlayDataUrl,
            count: selected.length,
          };
          onHandDragOverlayChange?.({
            x: e.clientX,
            y: e.clientY,
            dataUrl: overlayDataUrl,
            count: selected.length,
          });
        }
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && touchPointsRef.current.has(e.pointerId)) {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchRef.current.active && touchPointsRef.current.size >= 2) {
        const points = Array.from(touchPointsRef.current.values());
        const dx = points[0].x - points[1].x;
        const dy = points[0].y - points[1].y;
        const distance = Math.max(1, Math.sqrt(dx * dx + dy * dy));
        const centerClientX = (points[0].x + points[1].x) / 2;
        const centerClientY = (points[0].y + points[1].y) / 2;
        const center = getPointerPos(centerClientX, centerClientY);
        const nextZoom = Math.max(MIN_VIEW_ZOOM, Math.min(MAX_VIEW_ZOOM, pinchRef.current.baseZoom * (distance / pinchRef.current.baseDistance)));
        zoomAtScreenPoint(nextZoom, center.x, center.y);
        return;
      }
    }

    if (activePointerIdRef.current !== e.pointerId) return;

    const pos = getPointerPos(e.clientX, e.clientY);

    // Hover detection for container during hand drag
    if (activeTool === 'hand' && grabbedParticlesRef.current.length > 0) {
      const { clientX, clientY } = e;
      
      // Use a small padding for easier interaction
      const padding = 5;
      
      const isOverPanel = !!(containerDropZone &&
        clientX >= containerDropZone.left - padding &&
        clientX <= containerDropZone.right + padding &&
        clientY >= containerDropZone.top - padding &&
        clientY <= containerDropZone.bottom + padding);
        
      const isOverIcon = !!(containerIconRect &&
        clientX >= containerIconRect.left - padding &&
        clientX <= containerIconRect.right + padding &&
        clientY >= containerIconRect.top - padding &&
        clientY <= containerIconRect.bottom + padding);
        
      const isOverToolbar = !!(toolbarRect &&
        clientX >= toolbarRect.left - padding &&
        clientX <= toolbarRect.right + padding &&
        clientY >= toolbarRect.top - padding &&
        clientY <= toolbarRect.bottom + padding);

      if (isOverIcon) onPointerHoverTarget?.('icon');
      else if (isOverPanel) onPointerHoverTarget?.('panel');
      else if (isOverToolbar) onPointerHoverTarget?.('toolbar');
      else onPointerHoverTarget?.(null);
    }

    if (frameDragRef.current.active && (activeTool === 'none' || isCameraMode)) {
      const dx = pos.x - frameDragRef.current.startX;
      const dy = pos.y - frameDragRef.current.startY;
      const zoom = viewStateRef.current.zoom;
      applyViewState({
        x: frameDragRef.current.baseViewX - dx / zoom,
        y: frameDragRef.current.baseViewY - dy / zoom,
        zoom,
      });
      return;
    }

    const simPos = screenToWorld(pos.x, pos.y);
    mouseRef.current.x = simPos.x;
    mouseRef.current.y = simPos.y;

    if (activeTool === 'hand' && grabbedParticlesRef.current.length > 0) {
      const currentOverlay = handOverlayRef.current;
      if (currentOverlay) {
        onHandDragOverlayChange?.({
          x: e.clientX,
          y: e.clientY,
          dataUrl: currentOverlay.dataUrl,
          count: currentOverlay.count,
        });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pinchRef.current.active) {
      releasePointer(e);
      return;
    }

    if (
      activeTool === 'hand' &&
      onStoreHandCluster &&
      (containerDropZone || containerIconRect) &&
      grabbedParticlesRef.current.length > 0
    ) {
      const { clientX, clientY } = e;
      const padding = 5;
      
      const isOverPanel = containerDropZone &&
        clientX >= containerDropZone.left - padding &&
        clientX <= containerDropZone.right + padding &&
        clientY >= containerDropZone.top - padding &&
        clientY <= containerDropZone.bottom + padding;
        
      const isOverIcon = containerIconRect &&
        clientX >= containerIconRect.left - padding &&
        clientX <= containerIconRect.right + padding &&
        clientY >= containerIconRect.top - padding &&
        clientY <= containerIconRect.bottom + padding;

      if (isOverPanel || isOverIcon) {
        const clusterToStore = grabbedParticlesRef.current.map(({ p }) => ({ ...p, dead: false }));
        const accepted = onStoreHandCluster(clusterToStore);

        if (accepted) {
          const grabbedSet = new Set(grabbedParticlesRef.current.map(({ p }) => p));
          particlesRef.current = particlesRef.current.filter((particle) => !grabbedSet.has(particle));
        }
      }
    }

    onPointerHoverTarget?.(null);
    releasePointer(e);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.max(MIN_VIEW_ZOOM, Math.min(MAX_VIEW_ZOOM, viewStateRef.current.zoom * delta));
    const pos = getPointerPos(e.clientX, e.clientY);
    zoomAtScreenPoint(nextZoom, pos.x, pos.y);
  };

  // --- Camera Capture Logic ---
  const playShutterSound = () => {
    // 1. 외부 오디오 파일 재생 시도
    const audio = new Audio(AUDIO_PATHS.SHUTTER_SOUND);
    audio.play().catch(() => {
      // 2. 파일이 없거나 재생 실패 시 부드러운 신디사이저 효과음으로 대체 (Fallback)
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const audioCtx = new AudioContext();
      
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.1);
      
      gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.5, audioCtx.currentTime + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
      
      osc.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      
      osc.start();
      osc.stop(audioCtx.currentTime + 0.1);
    });
  };

  const handleCapture = () => {
    playShutterSound();

    const captureCanvas = document.createElement('canvas');
    const textHeight = 80;
    captureCanvas.width = FRAME_WIDTH;
    captureCanvas.height = FRAME_HEIGHT + textHeight;
    const ctx = captureCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);

    ctx.save();
    ctx.translate(FRAME_WIDTH / 2, FRAME_HEIGHT / 2);
    const focusPoint = getCameraFocusPoint();
    ctx.translate(-focusPoint.x, -focusPoint.y);

    drawEntities(ctx);
    ctx.restore();

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, FRAME_HEIGHT, FRAME_WIDTH, textHeight);
    
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, FRAME_WIDTH, captureCanvas.height);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px Inter, sans-serif';
    ctx.fillText('Particle Life', 12, FRAME_HEIGHT + 25);
    
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(`P: ${particlesRef.current.length} | F: ${foodRef.current.length}`, 12, FRAME_HEIGHT + 45);
    ctx.fillText(`Fric: ${config.friction} | Shld: ${config.shieldStrength}%`, 12, FRAME_HEIGHT + 60);

    const dataUrl = captureCanvas.toDataURL('image/png');
    onCapture(dataUrl);
  };

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        const width = window.innerWidth;
        const height = window.innerHeight;
        canvasRef.current.width = width;
        canvasRef.current.height = height;
        dimensionsRef.current = { width, height };
        
        cameraFrameRef.current = { x: width / 2, y: height / 2 };

        const fittedZoom = Math.max(1, Math.min(width / FIELD_WIDTH, height / FIELD_HEIGHT));
        if (viewStateRef.current.x === 0 && viewStateRef.current.y === 0 && viewStateRef.current.zoom === 1) {
          applyViewState({
            x: Math.max(0, (FIELD_WIDTH - width / fittedZoom) / 2),
            y: Math.max(0, (FIELD_HEIGHT - height / fittedZoom) / 2),
            zoom: fittedZoom,
          });
        } else {
          applyViewState((prev) => prev);
        }
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, [applyViewState]);

  useEffect(() => {
    createRules();
    createParticles(configRef.current.initialCounts, FIELD_WIDTH, FIELD_HEIGHT);
    
    // Reset timers
    startTimeRef.current = Date.now();
    framesRef.current = 0;
    lastFpsTimeRef.current = performance.now();
    currentFpsRef.current = 0;
  }, [resetTrigger, createRules, createParticles]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(draw);
    return () => {
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
      }
    };
  }, [draw]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') keyStateRef.current.up = true;
      else if (e.key === 'ArrowDown') keyStateRef.current.down = true;
      else if (e.key === 'ArrowLeft') keyStateRef.current.left = true;
      else if (e.key === 'ArrowRight') keyStateRef.current.right = true;
      else return;

      e.preventDefault();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') keyStateRef.current.up = false;
      else if (e.key === 'ArrowDown') keyStateRef.current.down = false;
      else if (e.key === 'ArrowLeft') keyStateRef.current.left = false;
      else if (e.key === 'ArrowRight') keyStateRef.current.right = false;
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  let cursorClass = 'cursor-default';
  if ((activeTool === 'none' || isCameraMode) && !isCameraMode) cursorClass = frameDragRef.current.active ? 'cursor-grabbing' : 'cursor-grab';
  if (isCameraMode) cursorClass = frameDragRef.current.active ? 'cursor-grabbing' : 'cursor-grab';
  if (activeTool === 'hand') cursorClass = 'cursor-grab active:cursor-grabbing';
  else if (activeTool === 'bomb') cursorClass = 'cursor-crosshair';
  else if (activeTool === 'recording') cursorClass = 'cursor-pointer';

  const frameWorldWidth = (dimensionsRef.current.width || window.innerWidth) / viewState.zoom;
  const frameWorldHeight = (dimensionsRef.current.height || window.innerHeight) / viewState.zoom;
  const mapFrameLeft = (viewState.x / FIELD_WIDTH) * 100;
  const mapFrameTop = (viewState.y / FIELD_HEIGHT) * 100;
  const mapFrameWidth = (frameWorldWidth / FIELD_WIDTH) * 100;
  const mapFrameHeight = (frameWorldHeight / FIELD_HEIGHT) * 100;

  return (
    <div className="relative w-full h-full">
      <canvas
        ref={canvasRef}
        className={`block w-full h-full touch-none ${cursorClass}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handlePointerUp}
        onWheel={handleWheel}
      />

      {/* Warm test spawn button (top-right) */}
      <div className="absolute top-3 right-3 z-40 pointer-events-auto">
        <button
          onClick={() => spawnWarm()}
          className="px-3 py-1 rounded bg-amber-500 text-white"
          title="Warm 소환"
        >
          Warm 소환
        </button>
      </div>

      {ENABLE_MINIMAP && !isCameraMode && (
        <div className="absolute bottom-3 right-3 md:bottom-4 md:right-4 z-30 pointer-events-none rounded-xl border border-slate-500/60 bg-slate-900/65 backdrop-blur px-2 py-2 w-36 md:w-44">
          <div className="text-[10px] text-slate-200 mb-1">Map 1920x1080</div>
          <div className="relative w-full aspect-[16/9] rounded-md bg-slate-800 border border-slate-600 overflow-hidden">
            <div
              className="absolute border border-cyan-300 bg-cyan-300/20 rounded-sm"
              style={{
                left: `${Math.max(0, Math.min(100, mapFrameLeft))}%`,
                top: `${Math.max(0, Math.min(100, mapFrameTop))}%`,
                width: `${Math.max(4, Math.min(100, mapFrameWidth))}%`,
                height: `${Math.max(4, Math.min(100, mapFrameHeight))}%`,
              }}
            />
          </div>
        </div>
      )}

      {isCameraMode && (
        <>
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex gap-2 bg-slate-800/80 backdrop-blur-md p-2 rounded-2xl border border-slate-700 shadow-xl">
            {SCREEN_ZOOM_LEVELS.map((level) => {
              const isActive = Math.abs(viewState.zoom - level) < 0.06;
              return (
                <button
                  key={`screen-zoom-${level}`}
                  onClick={() => {
                    const width = dimensionsRef.current.width || window.innerWidth;
                    const height = dimensionsRef.current.height || window.innerHeight;
                    const sx = width / 2;
                    const sy = height / 2;
                    zoomAtScreenPoint(level, sx, sy);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/50'
                      : 'bg-slate-700/50 text-slate-300 hover:bg-slate-600 hover:text-white'
                  }`}
                >
                  {level}x
                </button>
              );
            })}
          </div>

          <div 
            className="absolute pointer-events-none z-30"
            style={{ 
              left: cameraFrameRef.current.x,
              top: cameraFrameRef.current.y,
              width: FRAME_WIDTH,
              height: FRAME_HEIGHT,
              transform: 'translate(-50%, -50%)'
            }}
          >
          <div className="absolute top-2 left-1/2 -translate-x-1/2 pointer-events-auto">
            <button
              onPointerUp={(e) => { e.preventDefault(); onToolComplete(); }}
              className="w-8 h-8 bg-slate-800/90 text-white rounded-full border border-slate-400 shadow-lg hover:bg-slate-700 active:scale-95 transition-all flex items-center justify-center touch-manipulation select-none"
              title="닫기"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-auto">
            <button
              onPointerUp={(e) => { e.preventDefault(); handleCapture(); }}
              className="w-8 h-8 bg-white rounded-full border-2 border-slate-300 shadow-lg hover:scale-105 active:scale-95 transition-transform flex items-center justify-center group touch-manipulation select-none"
              title="촬영"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-slate-900">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9.75l2.106-2.106A2.25 2.25 0 017.447 7.5h1.686a2.25 2.25 0 001.591-.659l.878-.878A2.25 2.25 0 0113.193 5.25h3.36a2.25 2.25 0 012.25 2.25v8.25a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15.75V11.34a2.25 2.25 0 01.75-1.59z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
          </div>

          </div>
        </>
      )}
    </div>
  );
};
