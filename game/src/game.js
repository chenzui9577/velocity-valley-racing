// Neon Valley Grand Prix — race engine: state machine (menu, briefing, countdown, racing, paused, finished), player physics with steering inertia, drift and nitro, lap timing, positions and gentle rival collisions.
import { CFG, ROSTER, formatTime } from './config.js';
import { buildTrack, findSegment } from './track.js';
import { buildField } from './opponents.js';
import { Renderer } from './render.js';
import { Hud, gradeFor, fillResults } from './hud.js';

const BEST_KEY = 'neon-valley-best-lap-ms';

export class Game {
  constructor(doc, input, sound) {
    this.doc = doc;
    this.input = input;
    this.sound = sound;
    this.canvas = doc.getElementById('game-canvas');
    this.renderer = new Renderer(this.canvas);
    this.hud = new Hud(doc);
    this.trackData = buildTrack();
    this.track = this.trackData;
    this.opponents = buildField(ROSTER, this.track);
    this.mode = 'menu';
    this.bestLapMs = loadBest();
    this.resetRace();
    this.bindScreens();
    this.lastTs = 0;
    this.demoMode = new URLSearchParams(location.search).get('demo');
    if (this.demoMode) this.setupDemo(this.demoMode);
  }

  resetRace() {
    this.position = 0;               // camera Z along the track
    this.playerX = 0;
    this.playerZ = CFG.cameraHeight * CFG.cameraDepth;
    this.speed = 0;
    this.steerVisual = 0;
    this.nitro = 0.65;
    this.nitroOn = false;
    this.drifting = false;
    this.lap = 1;
    this.lapStartMs = 0;
    this.raceTimeMs = 0;
    this.lapTimeMs = 0;
    this.lastLapMs = null;
    this.collisions = 0;
    this.bumpCooldown = 0;
    this.slipstream = false;
    this.shake = 0;
    this.countdownStep = 0;
    this.countdownAt = 0;
    this.finished = false;
    this.finishTimeMs = null;
    this.playerPercent = 0;
    this.offTrack = false;
    this.opponents.forEach((car, i) => car.reset(i));
  }

  bindScreens() {
    const show = (id) => {
      for (const el of this.doc.querySelectorAll('.screen')) el.classList.add('hidden');
      if (id) this.doc.getElementById(id).classList.remove('hidden');
    };
    this.show = show;
    this.doc.getElementById('btn-start').addEventListener('click', () => { this.sound.unlock(); show('screen-brief'); this.mode = 'brief'; });
    this.doc.getElementById('btn-grid').addEventListener('click', () => this.startCountdown());
    this.doc.getElementById('btn-resume').addEventListener('click', () => this.resume());
    this.doc.getElementById('btn-restart2').addEventListener('click', () => { this.resetRace(); this.startCountdown(); });
    this.doc.getElementById('btn-again').addEventListener('click', () => { this.resetRace(); this.startCountdown(); });
    this.input.onPause = () => {
      if (this.mode === 'racing') { this.mode = 'paused'; show('screen-pause'); this.sound.muteEngine(); }
      else if (this.mode === 'paused') this.resume();
    };
  }

  setupDemo(kind) {
    // Deterministic showcase used for screenshots and smoke tests: AI drives the player car.
    this.demo = kind;
    this.resetRace();
    this.mode = 'racing';
    this.show(null);
    this.doc.getElementById('hud').classList.remove('hidden');
    this.speed = CFG.maxSpeed * 0.62;
    const target = kind === 'finish' ? 0.985 : kind === 'approach' ? 0.955 : kind === 'drift' ? 0.235 : 0.16;
    this.position = this.track.trackLength * target;
    this.lap = (kind === 'finish' || kind === 'approach') ? 3 : 1;
    this.raceTimeMs = (kind === 'finish' || kind === 'approach') ? 187000 : 42000;
    // Place two rivals just ahead in view and the rest scattered behind, deterministically.
    this.opponents.forEach((car, i) => {
      if (i === 0) { car.z = this.position + CFG.segmentLength * 14; car.offset = 0.32; }
      else if (i === 1) { car.z = this.position + CFG.segmentLength * 34; car.offset = -0.3; }
      else { car.z = this.position - CFG.segmentLength * (10 + i * 9); car.offset = i % 2 ? 0.4 : -0.4; }
      car.speed = CFG.maxSpeed * 0.6;
    });
    this.input.up = true;
  }

  startCountdown() {
    this.show('screen-count');
    this.doc.getElementById('hud').classList.remove('hidden');
    this.mode = 'countdown';
    this.countdownStep = 3;
    this.countdownAt = performance.now();
    this.doc.getElementById('count-num').textContent = '3';
    this.doc.getElementById('count-sub').textContent = 'READY · 握紧方向盘';
    this.sound.unlock(); this.sound.beep(false);
  }

  resume() {
    this.show(null); this.mode = 'racing';
  }

  frame(ts) {
    requestAnimationFrame((t) => this.frame(t));
    if (!this.lastTs) this.lastTs = ts;
    let dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    if (this.mode === 'countdown') this.tickCountdown(ts);
    if (this.mode === 'racing') this.update(dt, ts);
    if (this.mode === 'menu' || this.mode === 'brief' || this.mode === 'finished' || this.mode === 'countdown') {
      // Idle scene: slow scenic pan along the opening straight so menus still show the track and cars.
      if (this.mode !== 'countdown') { this.position += dt * 900; this.speed = 900; }
      if (this.position >= this.track.trackLength) this.position -= this.track.trackLength;
      for (const car of this.opponents) { car.speed = CFG.maxSpeed * 0.25; car.z += car.speed * dt; }
    }
    const state = this.snapshot(ts);
    this.renderer.render(state);
    if (this.mode === 'racing' || this.mode === 'countdown' || this.demo) this.hud.update(state, ts);
  }

  tickCountdown(ts) {
    if (ts - this.countdownAt < 820) return;
    this.countdownAt = ts;
    this.countdownStep -= 1;
    const numEl = this.doc.getElementById('count-num');
    if (this.countdownStep > 0) { numEl.textContent = String(this.countdownStep); this.sound.beep(false); }
    else {
      numEl.textContent = 'GO!';
      this.doc.getElementById('count-sub').textContent = '出发 · GO GO GO';
      this.sound.beep(true);
      setTimeout(() => { if (this.mode === 'countdown') { this.show(null); this.mode = 'racing'; this.lapStartMs = 0; } }, 480);
    }
  }

  update(dt, ts) {
    const input = this.input;
    if (this.demo) this.autoDrive();
    const playerSegment = findSegment(this.track.segments, this.position + this.playerZ);
    const speedRatio = this.speed / CFG.maxSpeed;
    const steerAmount = dt * 2.1 * (0.55 + speedRatio * 0.65);
    let steer = 0;
    if (input.left) steer = -1; if (input.right) steer = 1;
    this.steerVisual += (steer - this.steerVisual) * Math.min(1, dt * 9);
    this.drifting = !!(input.drift && this.speed > 3200 && steer !== 0);
    const grip = this.drifting ? 0.55 : 1;
    this.playerX += steer * steerAmount * grip * (this.drifting ? 1.35 : 1);
    // Centrifugal push in corners.
    this.playerX -= dxFromCurve(playerSegment.curve, speedRatio, dt);
    // Nitro management.
    this.nitroOn = !!(input.nitro && this.nitro > 0.03 && input.up && this.speed > 800);
    if (this.nitroOn) this.nitro = Math.max(0, this.nitro - dt * 0.34);
    else this.nitro = Math.min(1, this.nitro + dt * (this.drifting ? 0.11 : 0.028));
    const topSpeed = this.nitroOn ? CFG.nitroTopSpeed : CFG.maxSpeed;
    // Acceleration / braking / drag.
    if (input.up) this.speed += CFG.accel * (this.nitroOn ? 1.5 : 1) * dt;
    else this.speed += CFG.decel * dt;
    if (input.down) this.speed += CFG.braking * dt;
    if (this.drifting) this.speed += CFG.decel * 0.7 * dt;
    this.offTrack = Math.abs(this.playerX) > 1;
    if (this.offTrack) {
      if (this.speed > CFG.offRoadLimit) this.speed += CFG.offRoadDecel * dt;
      this.playerX = Math.max(-2.4, Math.min(2.4, this.playerX));
    } else {
      this.playerX = Math.max(-1, Math.min(1, this.playerX));
    }
    this.speed = Math.max(0, Math.min(topSpeed, this.speed));
    // Advance.
    const prevPosition = this.position;
    this.position += this.speed * dt;
    if (this.position >= this.track.trackLength) this.position -= this.track.trackLength;
    this.raceTimeMs += dt * 1000;
    this.lapTimeMs = this.raceTimeMs - this.lapStartMs;
    // Lap crossing: total progress passes a multiple of track length.
    this.totalProgress = (this.lap - 1) * this.track.trackLength + this.position;
    const crossed = Math.floor((prevPosition + (this.speed * dt)) / 1); // placeholder, real check below
    void crossed;
    if (this.position < prevPosition && this.speed > 0) this.onLapLine(ts);
    // Slipstream: tuck in behind a rival and the tow pulls you forward while nitro trickles back.
    this.slipstream = false;
    if (this.speed > 4200) {
      const myProg = (this.lap - 1) * this.track.trackLength + this.position;
      for (const car of this.opponents) {
        let gap = car.totalProgress() - myProg;
        if (gap > CFG.segmentLength * 1.5 && gap < CFG.segmentLength * 11 && Math.abs(car.offset - this.playerX) < 0.45) { this.slipstream = true; break; }
      }
    }
    if (this.slipstream) {
      this.speed = Math.min(topSpeed, this.speed + CFG.accel * 0.55 * dt);
      this.nitro = Math.min(1, this.nitro + dt * 0.05);
    }
    this.shake = Math.max(0, this.shake - dt * 1.6);
    // Rivals (with a gentle rubber-band so the pack stays a race, not a parade).
    const playerProgress = (this.lap - 1) * this.track.trackLength + this.position;
    for (const car of this.opponents) car.update(dt, this.raceTimeMs, playerProgress);
    if (this.demo) {
      // Showcase pacing: keep the two nearest rivals in frame ahead of the player.
      this.opponents.forEach((car, i) => {
        if (i > 1) return;
        const want = CFG.segmentLength * (i === 0 ? 12 : 24);
        let gap = car.z - (this.position + this.playerZ);
        if (gap < -CFG.segmentLength) gap += this.track.trackLength;
        if (gap > want * 1.25) car.speed = Math.min(car.speed, this.speed * 0.94);
        else if (gap < want * 0.7) car.speed = Math.max(car.speed, this.speed * 1.04);
      });
    }
    this.checkRivalContact(dt, ts);
    this.playerPercent = this.position / this.track.trackLength;
    this.positionRank = this.computePosition();
    this.sound.setEngine(speedRatio, this.nitroOn);
  }

  autoDrive() {
    const ahead = findSegment(this.track.segments, this.position + this.playerZ + CFG.segmentLength * 16);
    const here = findSegment(this.track.segments, this.position + this.playerZ);
    const curve = ahead.curve * 0.7 + here.curve * 0.3;
    // Aim for the inside of the coming corner, and re-centre when running wide.
    const desired = Math.max(-0.62, Math.min(0.62, -curve * 0.2));
    this.input.up = true;
    this.input.left = this.playerX > desired + 0.06;
    this.input.right = this.playerX < desired - 0.06;
    this.input.drift = Math.abs(curve) > 2.9 && this.speed > 5000;
    this.input.down = Math.abs(curve) > 3 && this.speed > 8800;
    this.input.nitro = Math.abs(curve) < 0.4 && this.nitro > 0.4;
  }

  onLapLine(ts) {
    if (this.lapStartMs === 0 && this.lap === 1) { this.lapStartMs = 0; }
    const lapMs = this.lapTimeMs;
    if (this.lap >= 1 && lapMs > 5000) {
      this.lastLapMs = lapMs;
      if (this.bestLapMs == null || lapMs < this.bestLapMs) {
        this.bestLapMs = lapMs; saveBest(lapMs);
        this.hud.showMessage('BEST LAP · 最快单轮 ' + formatTime(lapMs), 1800, ts);
      } else {
        this.hud.showMessage('LAP ' + this.lap + ' · ' + formatTime(lapMs), 1500, ts);
      }
    }
    this.lap += 1;
    this.lapStartMs = this.raceTimeMs;
    if (this.lap > CFG.totalLaps && !this.finished) this.finishRace(ts);
  }

  computePosition() {
    const mine = (this.lap - 1) * this.track.trackLength + this.position;
    let ahead = 0;
    for (const car of this.opponents) if (car.totalProgress() > mine) ahead += 1;
    return ahead + 1;
  }

  checkRivalContact(dt, ts) {
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    const mySeg = Math.floor(((this.position + this.playerZ) % this.track.trackLength) / CFG.segmentLength);
    for (const car of this.opponents) {
      const carSeg = Math.floor((car.z % this.track.trackLength) / CFG.segmentLength);
      let segGap = Math.abs(carSeg - mySeg);
      segGap = Math.min(segGap, this.track.segments.length - segGap);
      if (segGap <= 1 && Math.abs(car.offset - this.playerX) < 0.34 && this.bumpCooldown <= 0) {
        // Gentle, readable contact: lose a little speed, nudge apart, count it for grading.
        this.speed *= 0.82;
        this.playerX += (this.playerX < car.offset ? -0.16 : 0.16);
        this.collisions += 1;
        this.shake = 0.55;
        this.bumpCooldown = 0.8;
        this.sound.thud();
        this.hud.showMessage('碰擦 · CONTACT', 700, ts);
      }
    }
  }

  finishRace(ts) {
    this.finished = true;
    this.finishTimeMs = this.raceTimeMs;
    this.mode = 'finished';
    this.sound.muteEngine(); this.sound.cheer();
    const rows = [{ name: ROSTER[0].name, time: this.finishTimeMs, progress: Infinity }];
    for (const car of this.opponents) rows.push({ name: car.name, time: car.finished ? car.finishTime : null, progress: car.totalProgress() });
    const mine = (CFG.totalLaps) * this.track.trackLength;
    rows.sort((a, b) => {
      const pa = a.time != null ? Infinity : a.progress, pb = b.time != null ? Infinity : b.progress;
      if (a.time != null && b.time != null) return a.time - b.time;
      if (a.time != null) return -1; if (b.time != null) return 1;
      return pb - pa; void mine;
    });
    const myIndex = rows.findIndex(r => r.name === ROSTER[0].name);
    const position = myIndex + 1;
    const [grade, comment] = gradeFor(position, this.collisions);
    this.doc.getElementById('finish-title').textContent = '第 ' + position + ' 名 · P' + position;
    this.doc.getElementById('finish-grade').textContent = grade;
    this.doc.getElementById('finish-comment').textContent = comment + ' 总成绩 ' + formatTime(this.finishTimeMs) + '，碰擦 ' + this.collisions + ' 次。';
    fillResults(this.doc, rows, myIndex);
    this.show('screen-finish');
    void ts;
  }

  snapshot(ts) {
    return {
      track: this.track,
      position: this.position,
      playerZ: this.playerZ,
      playerX: this.playerX,
      speed: this.speed,
      steerVisual: this.steerVisual,
      nitroOn: this.nitroOn,
      nitro: this.nitro,
      drifting: this.drifting,
      opponents: this.opponents,
      playerPercent: this.playerPercent || 0,
      raceTimeMs: this.raceTimeMs,
      lapTimeMs: this.lapTimeMs,
      lap: this.lap,
      rank: this.positionRank || this.computePosition(),
      bestLapMs: this.bestLapMs,
      braking: !!this.input.down,
      slipstream: this.slipstream,
      shake: this.shake || 0,
      finished: this.finished,
    };
  }
}

function dxFromCurve(curve, speedRatio, dt) {
  return curve * speedRatio * speedRatio * CFG.centrifugal * dt * 1.55;
}
function loadBest() {
  try { const v = localStorage.getItem(BEST_KEY); return v ? Number(v) : null; } catch (e) { return null; }
}
function saveBest(ms) {
  try { localStorage.setItem(BEST_KEY, String(Math.round(ms))); } catch (e) { /* private mode */ }
}
