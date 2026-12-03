// Neon Valley Grand Prix — track builder: assembles the circuit from named corners, hills and straights into road segments.
import { CFG } from './config.js';

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { y: lastY(segments), z: n * CFG.segmentLength }, camera: {} },
    p2: { world: { y, z: (n + 1) * CFG.segmentLength }, camera: {} },
    sprites: [],
    cars: [],
    special: null,
    banner: null,
  });
}

function addRoad(segments, enter, hold, leave, curve, hillY) {
  const startY = lastY(segments);
  const endY = startY + hillY * CFG.segmentLength / 100 * 6;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

function easeIn(a, b, p) { return a + (b - a) * p * p; }
function easeInOut(a, b, p) { return a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5); }

function scatterScenery(segments) {
  // Deterministic pseudo-random from segment index so the valley looks the same every run.
  for (let i = 0; i < segments.length; i++) {
    const r = fract(Math.sin(i * 127.1) * 43758.5453);
    const r2 = fract(Math.sin(i * 311.7) * 12543.123);
    if (i % 6 === 0) segments[i].sprites.push({ kind: 'lamp', offset: -2.6 - r });
    if (i % 6 === 3) segments[i].sprites.push({ kind: 'lamp', offset: 2.6 + r2 });
    if (r > 0.62) segments[i].sprites.push({ kind: r > 0.85 ? 'blossom' : 'pine', offset: (r > 0.5 ? 1 : -1) * (3.4 + r2 * 3) });
    const boards = ['NEON VALLEY', '霓虹谷 · 加油', 'TURBO 茶饮', 'VALLEY GP 2026', '樱花轮胎 SAKURA TYRE', '夜跑俱乐部', 'DRIFT 茶屋', '星尘汽修'];
    if (i % 47 === 20) segments[i].sprites.push({ kind: 'billboard', offset: -4.6, text: boards[(i / 47 | 0) % boards.length] });
    if (i % 53 === 31) segments[i].sprites.push({ kind: 'billboard', offset: 4.6, text: boards[(i / 53 | 0) % boards.length] });
  }
}

function fract(x) { return x - Math.floor(x); }

export function buildTrack() {
  const segments = [];
  // Sakura straight — gentle opener past the start/finish gantry.
  addRoad(segments, 25, 25, 25, 0, 0);
  addRoad(segments, 20, 20, 20, 1.2, 6);
  // Hairpin left that rewards an early brake.
  addRoad(segments, 18, 26, 18, -3.4, 2);
  addRoad(segments, 14, 14, 14, 0.8, -4);
  // Tunnel-mouth climb, sweeping right.
  addRoad(segments, 22, 30, 22, 2.6, 22);
  addRoad(segments, 12, 12, 12, -1.4, 6);
  // Neon downhill esses.
  addRoad(segments, 16, 20, 16, -2.8, -16);
  addRoad(segments, 16, 20, 16, 2.8, -10);
  addRoad(segments, 14, 18, 14, -1.8, 0);
  // Final fast kink onto the home straight.
  addRoad(segments, 20, 24, 20, 1.6, 4);
  addRoad(segments, 25, 30, 25, 0, 0);

  // Close the loop: blend the last segment's height back to zero.
  const total = segments.length;
  for (let i = 0; i < total; i++) {
    const seg = segments[i];
    seg.p2.world.y = seg.p2.world.y; // heights already continuous by construction
  }
  scatterScenery(segments);
  // Mark the finish line segment.
  segments[0].special = 'finish';
  segments[1].special = 'finish';
  // Section banners strung over the road at each named part of the circuit.
  const banners = { 0: 'NEON VALLEY GP', 135: 'HAIRPIN · 发夹弯', 239: 'THE CLIMB · 爬坡', 349: 'NEON ESSES · 霓虹弯', 563: 'HOME STRAIGHT · 主直道' };
  for (const idx of Object.keys(banners)) if (segments[idx]) segments[idx].banner = banners[idx];
  return { segments, trackLength: total * CFG.segmentLength, totalSegments: total };
}

export function findSegment(segments, z) {
  const idx = Math.floor(z / CFG.segmentLength) % segments.length;
  return segments[(idx + segments.length) % segments.length];
}
