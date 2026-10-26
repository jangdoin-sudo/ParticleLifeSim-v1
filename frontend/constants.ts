import { Advertisement, AudioTrack } from './types';

export const COLORS = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#a78bfa'];

export const DEFAULT_CONFIG = {
  initialCounts: [500, 500, 500, 500, 500],
  friction: 50,
  radius: 80,
  beta: 0.3,
  bondRadius: 35,
  clusterThreshold: 6,
  shieldStrength: 80,
  foodSpawnRate: 2.0, // Average food spawned per frame
  energyDecay: 0.2, // Energy lost per frame when bonded
  reproductionChance: 0.005, // Probability to split per frame when conditions are met
  maxParticles: 3000,
  maxSpeed: 0,
  maxBondSize: 200,
};

// 메인 화면 하단 스폰서 광고 (기간이 지난 광고는 표시되지 않음)
export const MAIN_SPONSORS: Advertisement[] = [
  { id: 'sp1', imageUrl: 'https://picsum.photos/120/60?random=1', linkUrl: '#', altText: 'Sponsor 1', expiryDate: '2099-12-31T23:59:59Z' },
  { id: 'sp2', imageUrl: 'https://picsum.photos/120/60?random=2', linkUrl: '#', altText: 'Sponsor 2', expiryDate: '2099-12-31T23:59:59Z' },
  { id: 'sp3', imageUrl: 'https://picsum.photos/120/60?random=3', linkUrl: '#', altText: 'Sponsor 3', expiryDate: '2099-12-31T23:59:59Z' },
  { id: 'sp4', imageUrl: 'https://picsum.photos/120/60?random=4', linkUrl: '#', altText: 'Sponsor 4', expiryDate: '2099-12-31T23:59:59Z' },
  { id: 'sp5_expired', imageUrl: 'https://picsum.photos/120/60?random=5', linkUrl: '#', altText: 'Expired Sponsor', expiryDate: '2020-01-01T00:00:00Z' }, // 만료된 광고 테스트용
];

// 시뮬레이션 화면 상단 슬라이드 광고
export const SIMULATION_ADS: Advertisement[] = [
  { id: 'sim_ad1', imageUrl: 'https://picsum.photos/320/80?random=6', linkUrl: '#', altText: 'Simulation Event Ad', expiryDate: '2099-12-31T23:59:59Z' },
  { id: 'sim_ad2_expired', imageUrl: 'https://picsum.photos/320/80?random=7', linkUrl: '#', altText: 'Expired Ad', expiryDate: '2020-01-01T00:00:00Z' }
];

// 광고 전체 활성화 플래그 (코드에서 true/false로 제어)
export const ENABLE_ADS = false;

// 오디오 파일 경로 설정
export const AUDIO_PATHS = {
  SHUTTER_SOUND: './audio/sfx_shutter.mp3',
};

// 기본 BGM 플레이리스트 (Supabase 스토리지의 직접 스트리밍 가능한 MP3 URL 5개)
export const DEFAULT_PLAYLIST: AudioTrack[] = [
  {
    id: 'default-bgm-1',
    name: 'Particle Life BGM 01',
    url: 'https://ksrygudextuklkwzqdyj.supabase.co/storage/v1/object/public/BGM/ParticleLifeBGM01.mp3',
  },
  {
    id: 'default-bgm-2',
    name: 'Particle Life BGM 02',
    url: 'https://ksrygudextuklkwzqdyj.supabase.co/storage/v1/object/public/BGM/ParticleLifeBGM02.mp3',
  },
  {
    id: 'default-bgm-3',
    name: 'Particle Life BGM 03',
    url: 'https://ksrygudextuklkwzqdyj.supabase.co/storage/v1/object/public/BGM/ParticleLifeBGM03.mp3',
  },
  {
    id: 'default-bgm-4',
    name: 'Particle Life BGM 04',
    url: 'https://ksrygudextuklkwzqdyj.supabase.co/storage/v1/object/public/BGM/ParticleLifeBGM04.mp3',
  },
  {
    id: 'default-bgm-5',
    name: 'Particle Life BGM 05',
    url: 'https://ksrygudextuklkwzqdyj.supabase.co/storage/v1/object/public/BGM/ParticleLifeBGM05.mp3',
  }
];
