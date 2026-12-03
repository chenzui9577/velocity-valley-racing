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
    // Stars in the upper sky, a few of them bright enough to twinkle.
    for (let i = 0; i < 64; i++) {
      const sx = ((i * 173.3 + playerPercent * -900) % width + width) % width;
      const sy = (i * 37.7) % (height * 0.3);
      if (sy >= height * 0.28) continue;
      const tw = i % 9 === 0 ? 3 : 2;
      ctx.fillStyle = i % 9 === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.6)';
      ctx.fillRect(sx, sy, tw, tw);
    }
    // Crescent moon opposite the sun.
    const moonX = width * 0.16, moonY = height * 0.14;
    ctx.fillStyle = 'rgba(240,244,255,0.9)'; ctx.beginPath(); ctx.arc(moonX, moonY, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.skyTop; ctx.beginPath(); ctx.arc(moonX + 8, moonY - 5, 14, 0, Math.PI * 2); ctx.fill();
    // Low sun disc.
    const sunX = width * 0.72, sunY = height * 0.4;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 92);
    sunGrad.addColorStop(0, 'rgba(255,209,102,0.95)'); sunGrad.addColorStop(0.5, 'rgba(255,150,110,0.55)'); sunGrad.addColorStop(1, 'rgba(255,120,120,0)');
    ctx.fillStyle = sunGrad; ctx.beginPath(); ctx.arc(sunX, sunY, 92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.sunCore; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
    // Two mountain layers parallaxing with progress.
    this.drawRidge(PALETTE.mountainFar, height * 0.46, 26, playerPercent * -260, 0.6);
    // Distant town on the valley floor: dark blocks with lit windows.
    this.drawTown(playerPercent);
    this.drawRidge(PALETTE.mountainNear, height * 0.55, 40, playerPercent * -560, 1.4);
    // Valley floor.
    ctx.fillStyle = PALETTE.grassA; ctx.fillRect(0, height * 0.55, width, height * 0.45);
    void speedRatio;
  }

  drawTown(playerPercent) {
    const { ctx, width, height } = this;
    const baseY = height * 0.545;
    const shift = playerPercent * -380;
    ctx.fillStyle = '#1d1440';
    for (let i = 0; i < 14; i++) {
      const bw = 26 + (i * 53) % 40;
      const bh = 14 + (i * 37) % 30;
      const bx = ((i * 149 + shift) % (width + 80) + width + 80) % (width + 80) - 40;
      ctx.fillRect(bx, baseY - bh, bw, bh);
      // Lit windows, deterministic per building.
      ctx.fillStyle = 'rgba(255,209,102,0.85)';
      for (let wy = 0; wy < Math.floor(bh / 7); wy++) for (let wx = 0; wx < Math.floor(bw / 9); wx++) {
        if ((i * 31 + wy * 7 + wx * 13) % 3 === 0) ctx.fillRect(bx + 3 + wx * 9, baseY - bh + 3 + wy * 7, 3, 4);
      }
      ctx.fillStyle = '#1d1440';
    }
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
    if (state.shake > 0.02) {
      ctx.save();
      ctx.translate((Math.random() - 0.5) * state.shake * 14, (Math.random() - 0.5) * state.shake * 10);
      this.renderScene(state);
      ctx.restore();
      return;
    }
    this.renderScene(state);
  }

  renderScene(state) {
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
      if (seg.banner) this.drawBanner(seg);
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
    // Grandstands flank the start/finish straight.
    if (seg.index <= 16 && p1.w > 26) {
      for (const side of [-1, 1]) {
        const baseX = p1.x + side * (p1.w + p1.w / 5.2 + p1.w * 0.62);
        const rows = 4, rowH = Math.max(2, p1.w * 0.09), rowW = p1.w * 0.95;
        for (let rI = 0; rI < rows; rI++) {
          const yTop = p1.y - rowH * (rI + 1);
          ctx.fillStyle = rI % 2 ? '#241547' : '#2d1a58';
          ctx.fillRect(baseX - rowW / 2 + side * rI * rowH * 0.7, yTop, rowW, rowH);
          // Crowd dots.
          for (let d = 0; d < 7; d++) {
            if ((seg.index * 13 + rI * 7 + d * 5) % 3 === 0) continue;
            ctx.fillStyle = ['#ffd166', '#7df9ff', '#ff9ed2', '#e6e6f0'][(seg.index + rI + d) % 4];
            ctx.fillRect(baseX - rowW / 2 + side * rI * rowH * 0.7 + 4 + d * (rowW - 8) / 7, yTop + rowH * 0.25, Math.max(1.5, rowH * 0.4), Math.max(1.5, rowH * 0.5));
          }
        }
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(baseX - rowW / 2 + side * rows * rowH * 0.7 - 2, p1.y - rowH * rows - Math.max(2, p1.w * 0.05), rowW + 4, Math.max(2, p1.w * 0.045));
      }
    }
    if (seg.fog < 0.55) {
      ctx.fillStyle = `rgba(36,20,72,${(0.55 - seg.fog) * 0.85})`;
      ctx.fillRect(0, p2.y, width, p1.y - p2.y);
    }
    void totalSegments;
  }

  drawBanner(seg) {
    const { ctx } = this;
    const p = seg.p1.screen; if (!p || p.scale <= 0 || p.w < 34 || p.w > 430) return;
    const topY = p.y - p.w * 1.02, h = p.w * 0.3;
    const xL = p.x - p.w * 1.32, xR = p.x + p.w * 1.32;
    ctx.fillStyle = '#0e0a24';
    ctx.fillRect(xL - 3, topY, 6, p.y - topY); ctx.fillRect(xR - 3, topY, 6, p.y - topY);
    ctx.fillStyle = '#1b0730'; ctx.fillRect(xL, topY, xR - xL, h);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.strokeRect(xL, topY, xR - xL, h);
    ctx.fillStyle = '#ffe9fb'; ctx.font = `900 ${Math.max(9, h * 0.52)}px sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(seg.banner, p.x, topY + h * 0.68);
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
    // Neon underglow pooling on the asphalt.
    const { ctx: gctx } = this;
    const glow = gctx.createRadialGradient(cx, baseY + 44, 8, cx, baseY + 44, 130);
    glow.addColorStop(0, 'rgba(255,79,163,0.4)'); glow.addColorStop(1, 'rgba(255,79,163,0)');
    gctx.fillStyle = glow; gctx.beginPath(); gctx.ellipse(cx, baseY + 44, 130, 24, 0, 0, Math.PI * 2); gctx.fill();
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
    // Brake-light flare while braking.
    if (state.braking) {
      const { ctx } = this;
      ctx.fillStyle = 'rgba(255,45,85,0.5)';
      ctx.beginPath(); ctx.ellipse(cx - w * 0.3, baseY + 22, w * 0.17, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + w * 0.3, baseY + 22, w * 0.17, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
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

  spawnParticles(state) {
    const { width, height } = this;
    if (state.drifting && state.speed > 3500 && Math.random() < 0.65) {
      this.particles.push({ kind: 'smoke', x: width / 2 + state.steerVisual * 26 + (Math.random() < 0.5 ? -82 : 82), y: height - 58, vx: (Math.random() - 0.5) * 0.6, vy: -1.2, life: 1, size: 8 + Math.random() * 12 });
    }
    // Cherry petals drift through the sakura sections (start and home straight).
    const segIdx = Math.floor(state.position / CFG.segmentLength) % state.track.segments.length;
    if ((segIdx < 200 || segIdx > 540) && Math.random() < 0.3) {
      this.particles.push({ kind: 'petal', x: Math.random() * width, y: -8, vx: 0.4 + Math.random() * 0.5, vy: 0.7 + Math.random() * 0.8, life: 1, size: 3 + Math.random() * 3, rot: Math.random() * 3 });
    }
    // Confetti rains once the player has finished.
    if (state.finished && Math.random() < 0.85) {
      const colors = ['#ffd166', '#7df9ff', '#ff4fa3', '#e879f9', '#a7f3d0'];
      this.particles.push({ kind: 'confetti', x: Math.random() * width, y: -8, vx: (Math.random() - 0.5) * 0.8, vy: 1.6 + Math.random() * 1.6, life: 1, size: 4 + Math.random() * 4, rot: Math.random() * 3, color: colors[(Math.random() * colors.length) | 0] });
    }
    if (this.particles.length > 260) this.particles.splice(0, this.particles.length - 260);
  }
  drawParticles(state) {
    this.spawnParticles(state);
    const { ctx } = this;
    this.particles = this.particles.filter(p => p.life > 0);
    for (const p of this.particles) {
      if (p.kind === 'smoke') {
        p.life -= 0.03; p.x += p.vx; p.y += p.vy; p.size += 0.7;
        ctx.fillStyle = `rgba(235,235,245,${p.life * 0.32})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'petal') {
        p.x += p.vx + Math.sin(p.y / 26 + p.rot) * 0.7; p.y += p.vy; p.rot += 0.03;
        if (p.y > this.height + 10) p.life = 0;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(255,158,210,0.85)'; ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        ctx.restore();
      } else {
        p.x += p.vx + Math.sin(p.y / 20 + p.rot) * 0.9; p.y += p.vy; p.rot += 0.06;
        if (p.y > this.height + 10) p.life = 0;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
    }
  }
}

export function interpolate(a, b, p) { return a + (b - a) * p; }
