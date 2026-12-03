// Neon Valley Grand Prix — tuning constants: physics, race format, colours and driver roster in one place.
export const CFG = {
  totalLaps: 3,
  fieldSize: 8,
  segmentLength: 200,
  rumbleLength: 3,
  roadWidth: 2100,
  cameraHeight: 1050,
  cameraDepth: 0.84,
  drawDistance: 180,
  fogDensity: 5,
  maxSpeed: 12000,
  nitroTopSpeed: 15600,
  accel: 2600,
  braking: -8200,
  decel: -1400,
  offRoadDecel: -5200,
  offRoadLimit: 3000,
  centrifugal: 0.31,
  playerStartOffset: 0,
};

export const PALETTE = {
  skyTop: '#1b0f3d',
  skyMid: '#5b2a86',
  skyLow: '#ff7e5f',
  sunCore: '#ffd166',
  mountainFar: '#2c1a56',
  mountainNear: '#1d113d',
  treeDark: '#120a2a',
  grassA: '#17351f',
  grassB: '#14301c',
  roadA: '#3a3a46',
  roadB: '#34343f',
  lane: '#e8e4ff',
  rumbleA: '#ff4fa3',
  rumbleB: '#f4f0ff',
  fog: '#241448',
};

export const ROSTER = [
  { name: '你 · YOU', color: '#ff4fa3', accent: '#ffd166', skill: 0 },
  { name: '阿岚 Aran', color: '#22d3ee', accent: '#e0fbff', skill: 0.93 },
  { name: '小葵 Kui', color: '#a3e635', accent: '#f7fee7', skill: 0.9 },
  { name: '雷叔 Ray', color: '#f97316', accent: '#ffedd5', skill: 0.96 },
  { name: 'Momo', color: '#e879f9', accent: '#fae8ff', skill: 0.88 },
  { name: '大熊 Bear', color: '#facc15', accent: '#713f12', skill: 0.85 },
  { name: '夜莺 Night', color: '#818cf8', accent: '#e0e7ff', skill: 0.98 },
  { name: '铁头 Tetsu', color: '#94a3b8', accent: '#f1f5f9', skill: 0.82 },
];

export function formatTime(ms) {
  if (!isFinite(ms) || ms == null) return '--:--.-';
  const total = Math.max(0, ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const t = Math.floor((total % 1000) / 100);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + t;
}
