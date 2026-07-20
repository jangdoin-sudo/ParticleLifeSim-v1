import React, { useEffect, useRef } from 'react';

interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
}

interface Food {
  x: number;
  y: number;
}

export const FishBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  
  const fishesRef = useRef<Fish[]>([]);
  const foodsRef = useRef<Food[]>([]);
  const dimensionsRef = useRef({ width: 0, height: 0 });

  const FISH_COLORS = ['#60a5fa', '#a78bfa', '#34d399', '#f472b6', '#fbbf24'];
  const FISH_COUNT = 30;
  const MAX_SPEED = 3;
  const STEER_FORCE = 0.05;

  const initEntities = (width: number, height: number) => {
    const fishes: Fish[] = [];
    for (let i = 0; i < FISH_COUNT; i++) {
      fishes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * MAX_SPEED,
        vy: (Math.random() - 0.5) * MAX_SPEED,
        color: FISH_COLORS[Math.floor(Math.random() * FISH_COLORS.length)],
      });
    }
    fishesRef.current = fishes;
    foodsRef.current = [];
  };

  const drawFish = (ctx: CanvasRenderingContext2D, fish: Fish) => {
    const angle = Math.atan2(fish.vy, fish.vx);
    
    ctx.save();
    ctx.translate(fish.x, fish.y);
    ctx.rotate(angle);

    ctx.fillStyle = fish.color;

    // Fake Glow Effect (shadowBlur 대체 - 성능 최적화)
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw Fish Body (Oval)
    ctx.globalAlpha = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw Fish Tail (Triangle)
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-14, -5);
    ctx.lineTo(-14, 5);
    ctx.fill();

    ctx.restore();
  };

  const updateAndDraw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = dimensionsRef.current;
    const fishes = fishesRef.current;
    const foods = foodsRef.current;

    // Clear with trail effect
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(0, 0, width, height);

    // Randomly spawn food
    if (Math.random() < 0.05 && foods.length < 50) {
      foods.push({
        x: Math.random() * width,
        y: Math.random() * height,
      });
    }

    // Draw Food (Batching - 성능 최적화)
    if (foods.length > 0) {
      ctx.fillStyle = '#fef08a'; // yellow-200
      
      // Solid center
      ctx.beginPath();
      for (let i = 0; i < foods.length; i++) {
        ctx.moveTo(foods[i].x, foods[i].y);
        ctx.arc(foods[i].x, foods[i].y, 2, 0, Math.PI * 2);
      }
      ctx.fill();

      // Fake glow
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      for (let i = 0; i < foods.length; i++) {
        ctx.moveTo(foods[i].x, foods[i].y);
        ctx.arc(foods[i].x, foods[i].y, 5, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalAlpha = 1.0;
    }

    // Update and Draw Fishes
    for (let i = 0; i < fishes.length; i++) {
      const fish = fishes[i];

      // Find nearest food
      let nearestFood: Food | null = null;
      let minDistSq = Infinity;
      let nearestFoodIndex = -1;

      for (let j = 0; j < foods.length; j++) {
        const dx = foods[j].x - fish.x;
        const dy = foods[j].y - fish.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDistSq) {
          minDistSq = distSq;
          nearestFood = foods[j];
          nearestFoodIndex = j;
        }
      }

      // Steer towards food or wander
      if (nearestFood) {
        const dist = Math.sqrt(minDistSq);
        
        // Eat food if close enough
        if (dist < 10) {
          foods.splice(nearestFoodIndex, 1);
        } else {
          const desiredVx = ((nearestFood.x - fish.x) / dist) * MAX_SPEED;
          const desiredVy = ((nearestFood.y - fish.y) / dist) * MAX_SPEED;
          
          fish.vx += (desiredVx - fish.vx) * STEER_FORCE;
          fish.vy += (desiredVy - fish.vy) * STEER_FORCE;
        }
      } else {
        // Wander slightly if no food
        fish.vx += (Math.random() - 0.5) * 0.5;
        fish.vy += (Math.random() - 0.5) * 0.5;
      }

      // Limit speed
      const speedSq = fish.vx * fish.vx + fish.vy * fish.vy;
      const maxSpeedSq = MAX_SPEED * MAX_SPEED;
      const minSpeedSq = (MAX_SPEED * 0.5) * (MAX_SPEED * 0.5);

      if (speedSq > maxSpeedSq) {
        const speed = Math.sqrt(speedSq);
        fish.vx = (fish.vx / speed) * MAX_SPEED;
        fish.vy = (fish.vy / speed) * MAX_SPEED;
      } else if (speedSq < minSpeedSq) {
        const speed = Math.sqrt(speedSq);
        // Minimum speed to keep them moving
        fish.vx = (fish.vx / speed) * (MAX_SPEED * 0.5);
        fish.vy = (fish.vy / speed) * (MAX_SPEED * 0.5);
      }

      // Update position
      fish.x += fish.vx;
      fish.y += fish.vy;

      // Wrap around screen
      if (fish.x < -20) fish.x = width + 20;
      if (fish.x > width + 20) fish.x = -20;
      if (fish.y < -20) fish.y = height + 20;
      if (fish.y > height + 20) fish.y = -20;

      drawFish(ctx, fish);
    }

    requestRef.current = requestAnimationFrame(updateAndDraw);
  };

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        const width = window.innerWidth;
        const height = window.innerHeight;
        canvasRef.current.width = width;
        canvasRef.current.height = height;
        dimensionsRef.current = { width, height };
        
        // Re-initialize if dimensions change significantly (optional, but good for full screen)
        if (fishesRef.current.length === 0) {
          initEntities(width, height);
        }
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize(); // Initial setup

    requestRef.current = requestAnimationFrame(updateAndDraw);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full"
    />
  );
};
