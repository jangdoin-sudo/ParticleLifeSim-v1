import { Particle, SimulationConfig } from '../types';
import { COLORS } from '../constants';

export type Creature = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  health: number;
  eaten: { x: number; y: number; color?: number }[];
  glows?: { color: number; progress: number; life?: number }[];
  path: { x: number; y: number }[];
  pulse?: number;
};

const PI2 = Math.PI * 2;

export function drawCreature(ctx: CanvasRenderingContext2D, c: Creature) {
  if (!c.path || c.path.length < 2) return;
  const now = performance.now();
  const pulse = 0.7 + 0.3 * Math.sin((c.pulse || 0) + now * 0.004);
  ctx.save();
  ctx.globalAlpha = 1.0;
  for (let i = c.path.length - 1; i >= 0; i--) {
    const p = c.path[i];
    const t = 1 - i / Math.max(1, c.path.length - 1);
    const r = (3 + 12 * t) * 0.5;
    ctx.beginPath();
    ctx.fillStyle = `rgba(255,220,140,${0.035 * pulse + 0.005 * t})`;
    ctx.shadowBlur = 2 * t * pulse;
    ctx.shadowColor = 'rgba(255,200,120,0.35)';
    ctx.arc(p.x, p.y, r, 0, PI2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  if (c.glows && c.glows.length && c.path.length > 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let gi = 0; gi < c.glows.length; gi++) {
      const g = c.glows[gi];
      const t = Math.max(0, Math.min(1, g.progress));
      const len = c.path.length;
      const idxF = t * (len - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(i0 + 1, len - 1);
      const frac = idxF - i0;
      const p0 = c.path[i0];
      const p1 = c.path[i1];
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

  const head = c.path[0];
  const next = c.path[1] || head;
  const ang = Math.atan2(head.y - next.y, head.x - next.x);
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.fillStyle = `rgba(255,230,180,${0.6 * pulse})`;
  ctx.ellipse(0, 0, 10, 7, 0, 0, PI2);
  ctx.fill();
  ctx.shadowBlur = 0;
  const eyeAngle = Math.PI / 4;
  const eyeDist = 9;
  const ex1 = Math.cos(eyeAngle) * eyeDist;
  const ey1 = -Math.sin(eyeAngle) * eyeDist;
  const ex2 = Math.cos(eyeAngle) * eyeDist;
  const ey2 = Math.sin(eyeAngle) * eyeDist;
  ctx.beginPath(); ctx.fillStyle = 'white'; ctx.arc(ex1, ey1, 3.2, 0, PI2); ctx.fill();
  ctx.beginPath(); ctx.fillStyle = 'white'; ctx.arc(ex2, ey2, 3.2, 0, PI2); ctx.fill();
  ctx.beginPath(); ctx.fillStyle = 'black'; ctx.arc(ex1 + 1.6, ey1 + 0.6, 1.3, 0, PI2); ctx.fill();
  ctx.beginPath(); ctx.fillStyle = 'black'; ctx.arc(ex2 + 1.6, ey2 - 0.2, 1.3, 0, PI2); ctx.fill();
  ctx.restore();

  const bw = 34, bh = 5;
  ctx.beginPath(); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(head.x - bw/2 -1, head.y - 34 -1, bw+2, bh+2);
  ctx.beginPath(); ctx.fillStyle = `rgba(${220 - 16 * c.health}, ${40 + 18 * c.health}, 60, 1)`; ctx.fillRect(head.x - bw/2, head.y - 34, bw * Math.max(0, Math.min(1, c.health / 10)), bh);
  ctx.restore();
}

export function createCreatureManager() {
  const creaturesRef: { current: Creature[] } = { current: [] };
  const creatureCandidateSinceRef: { current: number | null } = { current: null };

  function spawnCreature(sx?: number, sy?: number, particles?: Particle[]) {
    const center = (sx !== undefined && sy !== undefined) ? { x: sx, y: sy } : { x: 960, y: 540 };
    const eaten: {x:number;y:number;color?:number}[] = [];
    if (particles) {
      const eatRadius = 120;
      const eatRadiusSq = eatRadius * eatRadius;
      const pushOutDistance = eatRadius + 8; // distance to push particles out to
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - center.x;
        const dy = p.y - center.y;
        const dSq = dx*dx + dy*dy;
        if (dSq <= eatRadiusSq) {
          eaten.push({ x: p.x, y: p.y, color: p.color });
          // push particle outward instead of removing
          let nx = dx;
          let ny = dy;
          let dist = Math.sqrt(dSq) || 0.0001;
          if (dist < 0.0001) {
            const ang = Math.random() * Math.PI * 2;
            nx = Math.cos(ang);
            ny = Math.sin(ang);
            dist = 1;
          }
          nx = nx / dist;
          ny = ny / dist;
          p.x = center.x + nx * pushOutDistance;
          p.y = center.y + ny * pushOutDistance;
          p.vx *= 0.25;
          p.vy *= 0.25;
        }
      }
    }
    const path: {x:number;y:number}[] = [];
    for (let i = 0; i < 80; i++) path.push({ x: center.x - i*8, y: center.y + Math.sin(i*0.4)*6 });
    const creature: Creature = { id: Date.now(), x: center.x, y: center.y, vx:0, vy:0, health:10, eaten, path, pulse: 0, glows: [] };
    creaturesRef.current.push(creature);
  }

  function update(particles: Particle[], config: SimulationConfig, timeScale: number, worldWidth: number, worldHeight: number) {
    const creatures = creaturesRef.current;
    if (!creatures || creatures.length === 0) return;
    const searchRadius = 140;
    const searchRadiusSq = searchRadius * searchRadius;
    const clusterThreshold = (config as any).clusterThreshold || 20;

    for (let wi = creatures.length - 1; wi >= 0; wi--) {
      const c = creatures[wi];
      let targetIndex = -1;
      let bestScore = 0;
      let bestDistSq = Infinity;
      for (let pi = 0; pi < particles.length; pi++) {
        const p = particles[pi];
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        const dSq = dx*dx + dy*dy;
        if (dSq > searchRadiusSq) continue;
        const clusterSize = Math.max(1, p.clusterSize || 1);
        const score = Math.pow(clusterSize, 1.25) / (dSq + 20);
        if (score > bestScore) { bestScore = score; bestDistSq = dSq; targetIndex = pi; }
      }

      if (targetIndex !== -1) {
        const p = particles[targetIndex];
        const d = Math.sqrt(bestDistSq) || 0.0001;
        const strength = Math.max(0.4, Math.min(4.0, Math.pow((p.clusterSize || 1), 0.7)));
        const speedMax = 2;
        const dirX = (p.x - c.x) / d;
        const dirY = (p.y - c.y) / d;
        const desiredVX = dirX * speedMax;
        const desiredVY = dirY * speedMax;
        let steerX = desiredVX - c.vx;
        let steerY = desiredVY - c.vy;
        const steerMag = Math.hypot(steerX, steerY) || 0.0001;
        const maxSteer = 0.6;
        if (steerMag > maxSteer) { steerX = (steerX / steerMag) * maxSteer; steerY = (steerY / steerMag) * maxSteer; }
        const steerFactor = 0.16 * Math.min(1, strength / 1.5) * timeScale;
        c.vx += steerX * steerFactor; c.vy += steerY * steerFactor;
        if ((p.clusterSize || 0) >= clusterThreshold) { c.vx += dirX * 0.18 * strength * timeScale; c.vy += dirY * 0.18 * strength * timeScale; }
        const forward = c.vx * dirX + c.vy * dirY;
        const lateralX = c.vx - forward * dirX;
        const lateralY = c.vy - forward * dirY;
        const lateralDamping = 0.9;
        c.vx = forward * dirX + lateralX * lateralDamping;
        c.vy = forward * dirY + lateralY * lateralDamping;
        const sp = Math.hypot(c.vx, c.vy);
        if (sp > speedMax) { c.vx = (c.vx/sp)*speedMax; c.vy = (c.vy/sp)*speedMax; }
        if (bestDistSq < 9*9) {
          c.eaten.push({ x: p.x, y: p.y, color: p.color });
          particles[targetIndex].dead = true;
          c.glows = c.glows || [];
          c.glows.push({ color: p.color, progress: 0, life: 1 });
          c.vx *= 1.06; c.vy *= 1.06;
        }
      } else {
        c.vx += (Math.random()-0.5)*1.2*timeScale; c.vy += (Math.random()-0.5)*1.2*timeScale;
      }

      c.x += c.vx * timeScale; c.y += c.vy * timeScale;
      c.vx *= 0.88; c.vy *= 0.88;
      if (c.x < 0) c.x += worldWidth; else if (c.x >= worldWidth) c.x -= worldWidth;
      if (c.y < 0) c.y += worldHeight; else if (c.y >= worldHeight) c.y -= worldHeight;

      c.path.unshift({ x: c.x, y: c.y }); if (c.path.length > 240) c.path.length = 240;
      c.pulse = (c.pulse || 0) + 0.02;

      if (c.glows && c.glows.length) {
        for (let gi = c.glows.length - 1; gi >= 0; gi--) {
          const g = c.glows[gi];
          g.progress += 0.03 * (1 + timeScale * 0.2);
          g.life = (g.life ?? 1) - 0.01 * (1 + timeScale * 0.2);
          if (g.progress > 1 || (g.life !== undefined && g.life <= 0)) { c.glows.splice(gi, 1); }
        }
      }

      if (c.health <= 0) {
        const releaseCount = 500;
        for (let r = 0; r < releaseCount; r++) {
          const angle = Math.random()*PI2;
          const dist = Math.random()*140;
          particles.push({
            x: c.x + Math.cos(angle)*dist,
            y: c.y + Math.sin(angle)*dist,
            vx: (Math.random()-0.5)*240,
            vy: (Math.random()-0.5)*240,
            color: Math.floor(Math.random()*COLORS.length),
            clusterSize: 0,
            energy: 40,
            dead: false
          });
        }
        creatures.splice(wi,1);
      }
    }
  }

  function handleBombHit(simPos: { x: number; y: number }, particles: Particle[]) {
    const nowTime = performance.now();
    const bombRadiusSq = 100 * 100;
    // remove particles in bomb radius and add food
    particles = particles.filter(p => {
      const dx = p.x - simPos.x;
      const dy = p.y - simPos.y;
      if (dx * dx + dy * dy < bombRadiusSq) {
        return false;
      }
      return true;
    });
    for (let wi = creaturesRef.current.length - 1; wi >= 0; wi--) {
      const c = creaturesRef.current[wi];
      const dx = c.x - simPos.x; const dy = c.y - simPos.y;
      if (dx*dx + dy*dy < 30*30) {
        c.health -= 1;
        if (c.health <= 0) {
          const release = 500;
          for (let r = 0; r < release; r++) {
            const angle = Math.random()*PI2;
            const dist = Math.random()*200;
            particles.push({
              x: c.x + Math.cos(angle)*dist,
              y: c.y + Math.sin(angle)*dist,
              vx: (Math.random()-0.5)*240,
              vy: (Math.random()-0.5)*240,
              color: Math.floor(Math.random()*COLORS.length),
              clusterSize: 0,
              energy: 40,
              dead: false,
            });
          }
          creaturesRef.current.splice(wi,1);
        }
      }
    }
    return particles;
  }

  function drawAll(ctx: CanvasRenderingContext2D) {
    try {
      for (const c of creaturesRef.current) drawCreature(ctx, c);
    } catch (e) {
      // ignore drawing errors
    }
  }

  return {
    creaturesRef,
    creatureCandidateSinceRef,
    spawnCreature,
    update,
    handleBombHit,
    drawAll,
  } as const;
}
