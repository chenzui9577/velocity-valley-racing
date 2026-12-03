// Neon Valley Grand Prix — renderer: layered dusk sky, mountains, pseudo-3D road polygons, roadside lamps/trees/billboards, rival cars and the player car with shadow, drift smoke and nitro flames.
import { CFG, PALETTE } from './config.js';

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function project(p, cameraX, cameraY, cameraZ, width, height) {
  const dz = Math.max(1, p.world.z - cameraZ);
  const scale = CFG.cameraDepth / dz;
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = dz;
  p.screen = {
    scale,
    x: Math.round(width / 2 + scale * p.camera.x * width / 2),
    y: Math.round(height / 2 - scale * p.camera.y * height / 2),
    w: Math.round(scale * CFG.roadWidth * width / 2),
  };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = canvas.width;
    this.height = canvas.height;
    this.particles = [];
  }

  drawBackground(playerPercent, speedRatio) {
    const { ctx, width, height } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.62);
    sky.addColorStop(0, PALETTE.skyTop); sky.addColorStop(0.55, PALETTE.skyMid); sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
    // Stars in the upper sky.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 173.3 + playerPercent * -900) % width + width) % width;
      const sy = (i * 37.7) % (height * 0.3);
      if (sy < height * 0.28) ctx.fillRect(sx, sy, 2, 2);
    }
    // Low sun disc.
    const sunX = width * 0.72, sunY = height * 0.4;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 92);
    sunGrad.addColorStop(0, 'rgba(255,209,102,0.95)'); sunGrad.addColorStop(0.5, 'rgba(255,150,110,0.55)'); sunGrad.addColorStop(1, 'rgba(255,120,120,0)');
    ctx.fillStyle = sunGrad; ctx.beginPath(); ctx.arc(sunX, sunY, 92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.sunCore; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
    // Two mountain layers parallaxing with progress.
    this.drawRidge(PALETTE.mountainFar, height * 0.46, 26, playerPercent * -260, 0.6);
    this.drawRidge(PALETTE.mountainNear, height * 0.55, 40, playerPercent * -560, 1.4);
    // Valley floor.
    ctx.fillStyle = PALETTE.grassA; ctx.fillRect(0, height * 0.55, width, height * 0.45);
    void speedRatio;
  }

  drawRidge(color, baseY, amp, shift, jag) {
    const { ctx, width } = this;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, baseY);
    for (let x = 0; x <= width; x += 32) {
      const y = baseY - Math.abs(Math.sin((x + shift) * 0.011 * jag)) * amp - Math.sin((x + shift) * 0.003) * amp * 0.5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, baseY + 60); ctx.lineTo(0, baseY + 60); ctx.closePath(); ctx.fill();
  }

  render(state) {
    const { ctx, width, height } = this;
    const track = state.track;
    const segments = track.segments;
    this.drawBackground(state.playerPercent, state.speed / CFG.maxSpeed);
    const baseSegment = segments[Math.floor(state.position / CFG.segmentLength) % segments.length];
    const basePercent = (state.position % CFG.segmentLength) / CFG.segmentLength;
    const playerSegment = segments[Math.floor((state.position + state.playerZ) / CFG.segmentLength) % segments.length];
    const playerPercent = ((state.position + state.playerZ) % CFG.segmentLength) / CFG.segmentLength;
    const maxY = height;
    let x = 0, dx = -(baseSegment.curve * basePercent);
    const cameraY = CFG.cameraHeight + interpolate(baseSegment.p1.world.y, baseSegment.p2.world.y, basePercent);

    // Project the visible segments.
    const visible = [];
    for (let n = 0; n < CFG.drawDistance; n++) {
      const seg = segments[(baseSegment.index + n) % segments.length];
      seg.looped = seg.index < baseSegment.index;
      seg.fog = Math.exp(-CFG.fogDensity * (n / CFG.drawDistance) * (n / CFG.drawDistance));
      seg.clip = maxY;
      const camZ = state.position - (seg.looped ? track.trackLength : 0);
      project(seg.p1, state.playerX * CFG.roadWidth - x, cameraY, camZ, width, height);
      project(seg.p2, state.playerX * CFG.roadWidth - x - dx, cameraY, camZ, width, height);
      x += dx; dx += seg.curve;
      if (seg.p1.camera.z <= CFG.cameraDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
      visible.push(seg);
    }
    // Paint far to near.
    for (let n = visible.length - 1; n >= 0; n--) {
      const seg = visible[n];
      this.drawSegment(seg, segments.length);
    }
    // Sprites and rival cars, far to near.
    for (let n = visible.length - 1; n >= 0; n--) {
      const seg = visible[n];
      for (const spr of seg.sprites) this.drawRoadside(seg, spr);
    }
    this.drawRivals(state, visible);
    // Player car.
    const bounce = Math.sin(state.raceTimeMs / 90) * Math.min(2.2, state.speed / CFG.maxSpeed * 2.2);
    const steerTilt = state.steerVisual * 10;
    this.drawPlayerCar(width / 2 + state.steerVisual * 26, height - 108 + bounce, steerTilt, state);
    this.drawParticles(state);
    // Speed streaks at high speed.
    if (state.speed > CFG.maxSpeed * 0.72) {
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const y = (i * 83 + state.raceTimeMs / 6) % height;
        ctx.beginPath(); ctx.moveTo(i % 2 ? 0 : width, y); ctx.lineTo(i % 2 ? 90 : width - 90, y + 14); ctx.stroke();
      }
    }
    void playerSegment; void playerPercent;
  }

  drawSegment(seg, totalSegments) {
    const { ctx, width } = this;
    const r = CFG.rumbleLength;
    const alt = Math.floor(seg.index / r) % 2 === 0;
    const grass = alt ? PALETTE.grassA : PALETTE.grassB;
    const road = seg.special === 'finish' ? '#f4f0ff' : (alt ? PALETTE.roadA : PALETTE.roadB);
    const p1 = seg.p1.screen, p2 = seg.p2.screen;
    ctx.fillStyle = grass; ctx.fillRect(0, p2.y, width, p1.y - p2.y);
    const r1 = p1.w / 5.2, r2 = p2.w / 5.2;
    polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, alt ? PALETTE.rumbleA : PALETTE.rumbleB);
    polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, alt ? PALETTE.rumbleA : PALETTE.rumbleB);
    polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, road);
    if (seg.special === 'finish') {
      // Chequered start/finish band.
      const cells = 10; const cw1 = (p1.w * 2) / cells, cw2 = (p2.w * 2) / cells;
      for (let i = 0; i < cells; i++) {
        ctx.fillStyle = i % 2 ? '#14101f' : '#ffffff';
        polygon(ctx, p1.x - p1.w + i * cw1, p1.y, p1.x - p1.w + (i + 1) * cw1, p1.y, p2.x - p2.w + (i + 1) * cw2, p2.y, p2.x - p2.w + i * cw2, p2.y, ctx.fillStyle);
      }
      // Gantry posts on the first finish segment.
      if (seg.index === 0) {
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(p1.x - p1.w - 14, p1.y - 120, 10, 120); ctx.fillRect(p1.x + p1.w + 4, p1.y - 120, 10, 120);
        ctx.fillRect(p1.x - p1.w - 14, p1.y - 132, p1.w * 2 + 28, 16);
        ctx.fillStyle = '#1b0730'; ctx.font = '900 11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('NEON VALLEY GP · 霓虹谷', p1.x, p1.y - 120);
      }
    } else if (alt) {
      const l1 = p1.w / 28, l2 = p2.w / 28;
      polygon(ctx, p1.x - l1 / 2, p1.y, p1.x + l1 / 2, p1.y, p2.x + l2 / 2, p2.y, p2.x - l2 / 2, p2.y, PALETTE.lane);
    }
    if (seg.fog < 0.55) {
      ctx.fillStyle = `rgba(36,20,72,${(0.55 - seg.fog) * 0.85})`;
      ctx.fillRect(0, p2.y, width, p1.y - p2.y);
    }
    void totalSegments;
  }

  drawRoadside(seg, spr) {
    const { ctx } = this;
    const p = seg.p1.screen; if (!p || p.scale <= 0) return;
    const destW = spr.kind === 'billboard' ? p.w * 1.5 : p.w * (spr.kind === 'lamp' ? 0.22 : 0.85);
    const x = p.x + p.scale * spr.offset * CFG.roadWidth * this.width / 2;
    const y = p.y;
    if (x < -200 || x > this.width + 200 || destW < 3) return;
    if (spr.kind === 'lamp') {
      const h = destW * 3.4;
      ctx.strokeStyle = '#0e0a24'; ctx.lineWidth = Math.max(2, destW * 0.14);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
      ctx.fillStyle = '#7df9ff'; ctx.beginPath(); ctx.arc(x, y - h, Math.max(2, destW * 0.22), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(125,249,255,0.18)'; ctx.beginPath(); ctx.arc(x, y - h, Math.max(4, destW * 0.55), 0, Math.PI * 2); ctx.fill();
    } else if (spr.kind === 'pine' || spr.kind === 'blossom') {
      const h = destW * 2.1;
      ctx.fillStyle = '#0d0820'; ctx.fillRect(x - destW * 0.05, y - h * 0.3, destW * 0.1, h * 0.3);
      ctx.fillStyle = spr.kind === 'blossom' ? '#ff9ed2' : PALETTE.treeDark;
      ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x - destW * 0.55, y - h * 0.25); ctx.lineTo(x + destW * 0.55, y - h * 0.25); ctx.closePath(); ctx.fill();
      if (spr.kind === 'blossom') { ctx.fillStyle = '#ffd3ec'; ctx.beginPath(); ctx.arc(x, y - h * 0.72, destW * 0.16, 0, Math.PI * 2); ctx.fill(); }
    } else if (spr.kind === 'billboard') {
      const h = destW * 0.52;
      ctx.fillStyle = '#160d33'; ctx.fillRect(x - destW / 2, y - h - destW * 0.3, destW, h);
      ctx.strokeStyle = '#e879f9'; ctx.lineWidth = 2; ctx.strokeRect(x - destW / 2, y - h - destW * 0.3, destW, h);
      ctx.fillStyle = '#ffe9fb'; ctx.font = `800 ${Math.max(8, destW * 0.11)}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(spr.text || 'NEON', x, y - h * 0.55 - destW * 0.3 + h * 0.3);
      ctx.fillStyle = '#0e0a24'; ctx.fillRect(x - 3, y - destW * 0.3, 6, destW * 0.3);
    }
  }

  drawRivals(state, visible) {
    const sorted = [...state.opponents].sort((a, b) => b.z - a.z);
    for (const car of sorted) {
      // Find the visible segment holding this car. Rival z grows lap over lap
      // while the camera position wraps, so the gap is taken modulo the track.
      const trackLen = state.track.trackLength;
      const relZ = ((car.z - state.position) % trackLen + trackLen) % trackLen;
      if (relZ > CFG.drawDistance * CFG.segmentLength) continue;
      const carZ = ((car.z % trackLen) + trackLen) % trackLen;
      const segIdx = Math.floor(carZ / CFG.segmentLength) % state.track.segments.length;
      const seg = state.track.segments[segIdx];
      if (!seg.p1.screen) continue;
      const percent = (carZ % CFG.segmentLength) / CFG.segmentLength;
      const screenX = interpolate(seg.p1.screen.x, seg.p2.screen.x, percent) + interpolate(seg.p1.screen.scale, seg.p2.screen.scale, percent) * car.offset * CFG.roadWidth * this.width / 2;
      const screenY = interpolate(seg.p1.screen.y, seg.p2.screen.y, percent);
      const scale = interpolate(seg.p1.screen.scale, seg.p2.screen.scale, percent);
      const w = Math.max(6, scale * CFG.roadWidth * this.width / 2 * 0.42);
      void visible;
      this.drawCarBody(screenX, screenY, w, car.color, car.accent, car.name, false, 0);
    }
  }

  drawPlayerCar(cx, baseY, tilt, state) {
    const w = 190;
    if (state.nitroOn && state.speed > 500) {
      const { ctx } = this;
      const flick = 26 + Math.random() * 22;
      const grad = ctx.createLinearGradient(cx, baseY + 34, cx, baseY + 34 + flick + 30);
      grad.addColorStop(0, 'rgba(125,249,255,0.95)'); grad.addColorStop(0.5, 'rgba(232,121,249,0.7)'); grad.addColorStop(1, 'rgba(255,120,80,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(cx - 58, baseY + 30); ctx.lineTo(cx - 30, baseY + 30); ctx.lineTo(cx - 44, baseY + 44 + flick + 26); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + 30, baseY + 30); ctx.lineTo(cx + 58, baseY + 30); ctx.lineTo(cx + 44, baseY + 44 + flick + 26); ctx.closePath(); ctx.fill();
    }
    this.drawCarBody(cx, baseY + 46, w, '#ff4fa3', '#ffd166', '', true, tilt, state.drifting);
  }

  drawCarBody(cx, groundY, w, color, accent, name, isPlayer, tilt, drifting) {
    const { ctx } = this;
    const h = w * 0.42;
    const topY = groundY - h;
    ctx.save(); ctx.translate(cx, groundY); ctx.rotate((tilt || 0) * Math.PI / 180); ctx.translate(-cx, -groundY);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.beginPath(); ctx.ellipse(cx, groundY + h * 0.06, w * 0.52, h * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    // Tyres.
    ctx.fillStyle = '#0a0a12';
    ctx.fillRect(cx - w * 0.5, groundY - h * 0.34, w * 0.14, h * 0.34);
    ctx.fillRect(cx + w * 0.36, groundY - h * 0.34, w * 0.14, h * 0.34);
    // Rear body with a clear silhouette.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.46, groundY);
    ctx.lineTo(cx - w * 0.44, topY + h * 0.38);
    ctx.lineTo(cx - w * 0.26, topY + h * 0.16);
    ctx.lineTo(cx + w * 0.26, topY + h * 0.16);
    ctx.lineTo(cx + w * 0.44, topY + h * 0.38);
    ctx.lineTo(cx + w * 0.46, groundY);
    ctx.closePath(); ctx.fill();
    // Cabin glass.
    ctx.fillStyle = '#101830';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.24, topY + h * 0.34);
    ctx.lineTo(cx - w * 0.15, topY);
    ctx.lineTo(cx + w * 0.15, topY);
    ctx.lineTo(cx + w * 0.24, topY + h * 0.34);
    ctx.closePath(); ctx.fill();
    // Spoiler and stripe.
    ctx.fillStyle = accent; ctx.fillRect(cx - w * 0.48, topY + h * 0.1, w * 0.96, h * 0.1);
    ctx.fillRect(cx - w * 0.05, topY + h * 0.36, w * 0.1, h * 0.64);
    // Tail lights.
    ctx.fillStyle = '#ff2d55'; ctx.fillRect(cx - w * 0.4, groundY - h * 0.3, w * 0.2, h * 0.11); ctx.fillRect(cx + w * 0.2, groundY - h * 0.3, w * 0.2, h * 0.11);
    ctx.fillStyle = 'rgba(255,45,85,0.35)'; ctx.fillRect(cx - w * 0.42, groundY - h * 0.34, w * 0.24, h * 0.2); ctx.fillRect(cx + w * 0.18, groundY - h * 0.34, w * 0.24, h * 0.2);
    ctx.restore();
    if (name && w > 44) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.font = `700 ${Math.max(9, w * 0.09)}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(name, cx, topY - 6);
    }
    if (isPlayer && drifting) {
      ctx.fillStyle = 'rgba(230,230,240,0.5)';
      ctx.beginPath(); ctx.ellipse(cx - w * 0.5, groundY + 2, w * 0.16, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + w * 0.5, groundY + 2, w * 0.13, 6, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  spawnDrift(state) {
    if (state.drifting && state.speed > 3500 && Math.random() < 0.6) {
      this.particles.push({ x: this.width / 2 + (Math.random() < 0.5 ? -82 : 82), y: this.height - 58, life: 1, size: 8 + Math.random() * 12 });
    }
  }
  drawParticles(state) {
    this.spawnDrift(state);
    const { ctx } = this;
    this.particles = this.particles.filter(p => p.life > 0);
    for (const p of this.particles) {
      p.life -= 0.03; p.y -= 1.4; p.size += 0.7;
      ctx.fillStyle = `rgba(235,235,245,${p.life * 0.32})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function interpolate(a, b, p) { return a + (b - a) * p; }
