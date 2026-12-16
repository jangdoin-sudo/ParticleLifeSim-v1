import React, { useEffect, useRef, useCallback, useState } from 'react';
import { Particle, Food, SimulationConfig, ToolType } from '../types';
import { COLORS, AUDIO_PATHS } from '../constants';
import { createCreatureManager } from './Creature';
import type { Creature } from './Creature';
import { createCameraControl } from './CameraControl';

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
  isUiHidden?: boolean;
  showCreatureButton?: boolean;
  captureTrigger?: number;
}

type ImportShieldState = {
  groupId: number;
  transitionStartsAt: number;
  expiresAt: number;
  centerX: number;
  centerY: number;
  radius: number;
};

const getImportInteractionStrength = (shield: ImportShieldState | undefined, now: number) => {
  if (!shield || now >= shield.expiresAt) return 1;
  if (now <= shield.transitionStartsAt) return 0;
  const progress = Math.min(1, (now - shield.transitionStartsAt) / (shield.expiresAt - shield.transitionStartsAt));
  return progress * progress * (3 - 2 * progress);
};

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
  isUiHidden = false,
  showCreatureButton = true,
  captureTrigger,
}) => {
  const requestRef = useRef<number | undefined>(undefined);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const PI2 = Math.PI * 2;
  const IMPORT_SHIELD_DURATION_MS = 10_000;
  const IMPORT_SHIELD_RELEASE_MS = 5_000;
  const FORCE_NORMALIZATION_NEIGHBOR_THRESHOLD = 32;
  const MAX_INTERACTION_FORCE = 8;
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
  const ENABLE_MINIMAP = false;
  const ENABLE_MONITORING_HUD = false;
  const creatureManagerRef = useRef(createCreatureManager());
  const { creaturesRef, creatureCandidateSinceRef, spawnCreature: managerSpawnCreature, update: updateCreatures, handleBombHit, drawAll } = creatureManagerRef.current;
  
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
  const importShieldByParticleRef = useRef<WeakMap<Particle, ImportShieldState>>(new WeakMap());
  const importShieldGroupsRef = useRef<Map<number, ImportShieldState>>(new Map());
  const nextImportShieldGroupIdRef = useRef(0);
  const handOverlayRef = useRef<{ dataUrl: string; count: number } | null>(null);
  const bombWavesRef = useRef<Array<{ x: number; y: number; startAt: number }>>([]);
  const [isCameraMode, setIsCameraMode] = useState(false);
  
  // camera control instance will be created after isCameraModeRef is defined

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
  // Edge glow is handled by CameraControl

  // Manual spawn helper for testing (spawns at camera center or given coords)
  const spawnCreature = useCallback((sx?: number, sy?: number) => {
    managerSpawnCreature(sx, sy, particlesRef.current);
  }, []);
  
  const configRef = useRef(config);
  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    setIsCameraMode(activeTool === 'camera');
  }, [activeTool]);

  useEffect(() => {
    // noop here; camera is initialized later. effect moved after cameraRef creation.
  }, [isCameraMode]);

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
      if (dx > FIELD_WIDTH / 2) dx -= FIELD_WIDTH;
      else if (dx < -FIELD_WIDTH / 2) dx += FIELD_WIDTH;
      if (dy > FIELD_HEIGHT / 2) dy -= FIELD_HEIGHT;
      else if (dy < -FIELD_HEIGHT / 2) dy += FIELD_HEIGHT;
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
      if (p.x < 0) p.x += FIELD_WIDTH;
      else if (p.x >= FIELD_WIDTH) p.x -= FIELD_WIDTH;
      if (p.y < 0) p.y += FIELD_HEIGHT;
      else if (p.y >= FIELD_HEIGHT) p.y -= FIELD_HEIGHT;
      p.vx *= 0.25;
      p.vy *= 0.25;
    }

    const shieldStartedAt = performance.now();
    const shieldState = {
      groupId: ++nextImportShieldGroupIdRef.current,
      transitionStartsAt: shieldStartedAt + IMPORT_SHIELD_DURATION_MS,
      expiresAt: shieldStartedAt + IMPORT_SHIELD_DURATION_MS + IMPORT_SHIELD_RELEASE_MS,
      centerX,
      centerY,
      radius: exclusionRadius,
    };
    importShieldGroupsRef.current.set(shieldState.groupId, shieldState);
    for (const spawned of restored) {
      importShieldByParticleRef.current.set(spawned, shieldState);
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

  const isUiHiddenRef = useRef(isUiHidden);
  useEffect(() => { isUiHiddenRef.current = isUiHidden; }, [isUiHidden]);

  const cameraRef = useRef(createCameraControl({ dimensionsRef, viewStateRef, setViewState, isCameraModeRef }));
  const camera = cameraRef.current;

  useEffect(() => {
    if (isCameraMode) {
      const focus = camera.getCameraFocusPoint();
      camera.setCameraCenter(focus.x, focus.y);
    }
  }, [isCameraMode, camera]);

  const screenToWorld = useCallback((sx: number, sy: number) => camera.screenToWorld(sx, sy), [camera]);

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
    for (const [groupId, shieldState] of importShieldGroupsRef.current) {
      if (shieldState.expiresAt <= nowTime) importShieldGroupsRef.current.delete(groupId);
    }
    const hasActiveImportShields = importShieldGroupsRef.current.size > 0;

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

    // --- Large cluster -> possible Creature mutation ---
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
      if (!creatureCandidateSinceRef.current) creatureCandidateSinceRef.current = nowT;
      else if (nowT - creatureCandidateSinceRef.current >= 60_000) {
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
          // spawn Creature
          const pathInit: {x:number;y:number}[] = [];
          for (let i = 0; i < 80; i++) pathInit.push({ x: spawnX - i*8, y: spawnY + Math.sin(i*0.4)*6 });
          const creature: Creature = { id: Date.now(), x: spawnX, y: spawnY, vx:0, vy:0, health:10, eaten, path: pathInit, pulse: 0, glows: [] };
          creaturesRef.current.push(creature);
        }
        creatureCandidateSinceRef.current = null;
      }
    } else {
      creatureCandidateSinceRef.current = null;
    }

    // --- Pass 2: Forces & Update ---
    const grabbedSet = new Set(grabbedParticlesRef.current.map(g => g.p));

    for (let i = particles.length - 1; i >= 0; i--) {
      let p1 = particles[i];
      if (p1.dead) continue;
      if (grabbedSet.has(p1)) continue;

      const p1ImportShield = hasActiveImportShields ? importShieldByParticleRef.current.get(p1) : undefined;
      const isP1ImportShielded = p1ImportShield !== undefined && p1ImportShield.expiresAt > nowTime;
      const p1InteractionStrength = getImportInteractionStrength(p1ImportShield, nowTime);

      let fx = 0;
      let fy = 0;
      let forceCount = 0;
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
              const p2ImportShield = hasActiveImportShields ? importShieldByParticleRef.current.get(p2) : undefined;
              const interactionStrength = Math.min(
                p1InteractionStrength,
                getImportInteractionStrength(p2ImportShield, nowTime)
              );

              if (!p2.dead && interactionStrength > 0) {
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

                  f *= interactionStrength;
                  if (f !== 0) {
                    fx += (f * dx) / d;
                    fy += (f * dy) / d;
                    forceCount++;
                  }
                }

              }
            }
            curr = nexts[curr];
          }
        }
      }

      if (forceCount > FORCE_NORMALIZATION_NEIGHBOR_THRESHOLD) {
        const normalization = Math.sqrt(FORCE_NORMALIZATION_NEIGHBOR_THRESHOLD / forceCount);
        fx *= normalization;
        fy *= normalization;
      }

      const forceMagnitude = Math.hypot(fx, fy);
      if (forceMagnitude > MAX_INTERACTION_FORCE) {
        const normalization = MAX_INTERACTION_FORCE / forceMagnitude;
        fx *= normalization;
        fy *= normalization;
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

      if (hasActiveImportShields) {
        for (const shieldState of importShieldGroupsRef.current.values()) {
          if (shieldState.expiresAt <= nowTime) continue;

          const isShieldMember =
            isP1ImportShielded && p1ImportShield?.groupId === shieldState.groupId;
          let dx = p1.x - shieldState.centerX;
          let dy = p1.y - shieldState.centerY;
          if (dx > worldWidth / 2) dx -= worldWidth;
          else if (dx < -worldWidth / 2) dx += worldWidth;
          if (dy > worldHeight / 2) dy -= worldHeight;
          else if (dy < -worldHeight / 2) dy += worldHeight;

          let distance = Math.hypot(dx, dy);
          const boundaryRadius = isShieldMember
            ? Math.max(0, shieldState.radius - 6)
            : shieldState.radius + 2;
          const crossedBoundary = isShieldMember
            ? distance > boundaryRadius
            : distance < boundaryRadius;
          if (!crossedBoundary) continue;

          if (distance < 0.0001) {
            const angle = Math.random() * PI2;
            dx = Math.cos(angle);
            dy = Math.sin(angle);
            distance = 1;
          }

          const nx = dx / distance;
          const ny = dy / distance;
          p1.x = shieldState.centerX + nx * boundaryRadius;
          p1.y = shieldState.centerY + ny * boundaryRadius;
          if (p1.x < 0) p1.x += worldWidth;
          else if (p1.x >= worldWidth) p1.x -= worldWidth;
          if (p1.y < 0) p1.y += worldHeight;
          else if (p1.y >= worldHeight) p1.y -= worldHeight;

          const radialVelocity = p1.vx * nx + p1.vy * ny;
          if ((isShieldMember && radialVelocity > 0) || (!isShieldMember && radialVelocity < 0)) {
            p1.vx -= radialVelocity * nx;
            p1.vy -= radialVelocity * ny;
          }
        }
      }

      if (isShielded) p1.energy -= energyDecay * timeScale * p1InteractionStrength;

      let speedSq = p1.vx * p1.vx + p1.vy * p1.vy;
      if (speedSq > 2 && Math.random() < 0.05 * timeScale * p1InteractionStrength) {
        if (foods.length < 2000) foods.push({ x: p1.x, y: p1.y, value: 5, createdAt: nowTime });
        p1.energy -= 1 * timeScale * p1InteractionStrength;
      }

      if (isShielded && p1.energy > 80 && particles.length < maxParticles) {
        if (Math.random() < reproductionChance * timeScale * p1InteractionStrength) {
          p1.energy -= 40 * timeScale * p1InteractionStrength;
          const offspring: Particle = {
            x: p1.x + random(-5, 5),
            y: p1.y + random(-5, 5),
            vx: -p1.vx,
            vy: -p1.vy,
            color: p1.color,
            clusterSize: 0,
            energy: 40,
            dead: false
          };
          particles.push(offspring);
          if (isP1ImportShielded && p1ImportShield) {
            importShieldByParticleRef.current.set(offspring, p1ImportShield);
          }
        }
      }

      if (p1.energy < -30 && !isP1ImportShielded) {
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

    // Update creatures (movement, eating, death). Handed off to creature manager.
    updateCreatures(particles, configRef.current, timeScale, worldWidth, worldHeight);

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
    const nowTime = performance.now();
    const hasActiveImportShields = importShieldGroupsRef.current.size > 0;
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

    if (hasActiveImportShields) {
      const pulse = 0.5 + 0.5 * Math.sin(nowTime * 0.008);
      for (const shieldState of importShieldGroupsRef.current.values()) {
        if (shieldState.expiresAt <= nowTime) continue;
        const remaining = Math.min(1, (shieldState.expiresAt - nowTime) / 1000);
        const visibility = 1 - getImportInteractionStrength(shieldState, nowTime) * 0.75;
        ctx.save();
        ctx.fillStyle = `rgba(34, 211, 238, ${(0.025 + pulse * 0.025) * visibility})`;
        ctx.strokeStyle = `rgba(103, 232, 249, ${(0.35 + pulse * 0.35) * visibility * remaining})`;
        ctx.lineWidth = 2;
        ctx.shadowBlur = 10;
        ctx.shadowColor = 'rgba(103, 232, 249, 0.7)';
        ctx.beginPath();
        ctx.arc(shieldState.centerX, shieldState.centerY, shieldState.radius, 0, PI2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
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
    if (activeToolRef.current === 'none' || isCameraModeRef.current || isUiHiddenRef.current) {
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
        camera.applyViewState((prev) => ({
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
    // Draw Creatures on top of entities
    drawAll(ctx);
    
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

      // Camera masking removed: camera mode no longer shows a centered frame.
    ctx.restore();

    // Camera magnifier drawing removed — masking handled above and camera centering handled by CameraControl

    // Edge glow effect when zoom limit reached (screen-space overlay)
    const glowUntil = camera.edgeGlowUntilRef.current;
    if (glowUntil && now < glowUntil) {
      const remaining = glowUntil - now;
      const progress = Math.max(0, Math.min(1, remaining / camera.EDGE_GLOW_DURATION));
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
  }, [updateEcosystem, drawEntities, camera]);

  // --- Pointer Event Handlers (mouse + touch) ---
  const activePointerIdRef = useRef<number | null>(null);

  const getPointerPos = (clientX: number, clientY: number) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    // Map client coords to canvas bitmap coords in case of DPI scaling
    const cssX = clientX - rect.left;
    const cssY = clientY - rect.top;
    const scaleX = canvasRef.current.width / rect.width || 1;
    const scaleY = canvasRef.current.height / rect.height || 1;
    return {
      x: cssX * scaleX,
      y: cssY * scaleY,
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
    if (activeTool === 'recording' && !isUiHiddenRef.current) {
      onToolComplete();
      releasePointer(e);
      return;
    }

    const pos = getPointerPos(e.clientX, e.clientY);
    
    if (activeTool === 'none' || isCameraMode || isUiHiddenRef.current) {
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

      // If bomb (eraser) hits Creature head region, damage it (delegated to creature manager)
      particlesRef.current = handleBombHit(simPos, particlesRef.current);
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
        camera.zoomAtScreenPoint(nextZoom, center.x, center.y);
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

    if (frameDragRef.current.active && (activeTool === 'none' || isCameraMode || isUiHiddenRef.current)) {
      const dx = pos.x - frameDragRef.current.startX;
      const dy = pos.y - frameDragRef.current.startY;
      const zoom = viewStateRef.current.zoom;
      camera.applyViewState({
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
    e.stopPropagation();

    const pos = getPointerPos(e.clientX, e.clientY);

    // Use exponential scale for smooth zooming and to avoid large jumps
    const wheel = -e.deltaY; // invert so positive => zoom in
    const factor = Math.exp(wheel * 0.0012);
    let nextZoom = viewStateRef.current.zoom * factor;
    // Clamp to allowed zoom range
    nextZoom = Math.max(MIN_VIEW_ZOOM, Math.min(MAX_VIEW_ZOOM, nextZoom));

    // If zoom didn't change (already clamped), do nothing
    if (Math.abs(nextZoom - viewStateRef.current.zoom) < 1e-6) return;

    camera.zoomAtScreenPoint(nextZoom, pos.x, pos.y);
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

    // Capture the visible canvas content (full-screen) instead of a framed area.
    if (canvasRef.current) {
      try {
        const dataUrl = canvasRef.current.toDataURL('image/png');
        onCapture(dataUrl);
      } catch (e) {
        // Fallback: draw via offscreen copy if direct toDataURL fails
        const w = canvasRef.current.width;
        const h = canvasRef.current.height;
        const captureCanvas = document.createElement('canvas');
        captureCanvas.width = w;
        captureCanvas.height = h;
        const ctx = captureCanvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(canvasRef.current, 0, 0);
        const dataUrl = captureCanvas.toDataURL('image/png');
        onCapture(dataUrl);
      }
    }
  };

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        const width = window.innerWidth;
        const height = window.innerHeight;
        canvasRef.current.width = width;
        canvasRef.current.height = height;
        dimensionsRef.current = { width, height };
        
        camera.cameraFrameRef.current = { x: width / 2, y: height / 2 };

        const fittedZoom = Math.max(1, Math.min(width / FIELD_WIDTH, height / FIELD_HEIGHT));
        if (viewStateRef.current.x === 0 && viewStateRef.current.y === 0 && viewStateRef.current.zoom === 1) {
          camera.applyViewState({
            x: Math.max(0, (FIELD_WIDTH - width / fittedZoom) / 2),
            y: Math.max(0, (FIELD_HEIGHT - height / fittedZoom) / 2),
            zoom: fittedZoom,
          });
        } else {
            camera.applyViewState((prev) => prev);
        }
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, []);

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

  // External capture trigger (incrementing number triggers a capture)
  const lastCaptureTriggerRef = useRef<number | null>(null);
  useEffect(() => {
    if (typeof captureTrigger === 'number') {
      if (lastCaptureTriggerRef.current !== captureTrigger) {
        lastCaptureTriggerRef.current = captureTrigger;
        handleCapture();
      }
    }
  }, [captureTrigger]);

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

      {/* Creature test spawn button (top-right) */}
      {showCreatureButton && !isUiHidden && (
        <div className="absolute top-3 right-3 z-40 pointer-events-auto">
          <button
            onClick={() => spawnCreature()}
            className="px-3 py-1 rounded bg-amber-500 text-white"
            title="Spawn creature"
          >
            Spawn Creature
          </button>
        </div>
      )}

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

      {/* camera UI removed: camera functionality handled by CameraControl and masking */}
    </div>
  );
};
