export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  clusterSize: number;
  energy: number;
  groupIntegrity?: number;
  dominantColor?: number;
  dead?: boolean;
}

export interface Food {
  x: number;
  y: number;
  value: number;
  createdAt: number;
}

export interface SimulationConfig {
  initialCounts: number[];
  friction: number;
  radius: number;
  beta: number;
  bondRadius: number;
  clusterThreshold: number;
  shieldStrength: number;
  foodSpawnRate: number;
  energyDecay: number;
  reproductionChance: number;
  maxParticles: number;
  maxSpeed: number;
  maxBondSize: number;
}

export type ToolType = 'none' | 'camera' | 'bomb' | 'hand' | 'recording';

export interface Snapshot {
  id: string;
  dataUrl: string;
  timestamp: number;
}

export interface ContainerItem {
  id: string;
  name: string;
  particles: Particle[];
  previewDataUrl?: string;
  createdAt: number;
}

export interface ContainerSaveData {
  version: 1;
  gridCols: number;
  gridRows: number;
  savedAt: number;
  slots: Array<ContainerItem | null>;
}

export type RepeatMode = 'all' | 'one' | 'none';

export interface AudioTrack {
  id: string;
  name: string;
  url: string;
}

export interface Advertisement {
  id: string;
  imageUrl: string; // GIF 등 이미지 URL
  linkUrl: string;
  altText: string;
  expiryDate: string; // ISO 8601 형식 (예: '2024-12-31T23:59:59Z')
}
