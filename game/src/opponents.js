// Neon Valley Grand Prix — rival cars: simple pace-and-line AI that brakes for sharp corners, wobbles naturally and fights back on straights.
import { CFG } from './config.js';

export class Opponent {
  constructor(rosterEntry, gridIndex, track) {
    this.name = rosterEntry.name;
    this.color = rosterEntry.color;
    this.accent = rosterEntry.accent;
    this.skill = rosterEntry.skill;
    this.track = track;
    // Grid: rivals start ahead of and behind the player in two columns.
    this.z = (gridIndex * 2 + 6) * CFG.segmentLength * 3;
    this.offset = (gridIndex % 2 === 0 ? -0.45 : 0.45);
    this.speed = 0;
    this.percent = 0;
    this.laps = 0;
    this.finished = false;
    this.finishTime = null;
    this.wobbleSeed = gridIndex * 1.73 + 0.4;
    this.aggression = 0.85 + rosterEntry.skill * 0.3;
  }
  reset(gridIndex) {
    this.z = (gridIndex * 2 + 6) * CFG.segmentLength * 3;
    this.offset = (gridIndex % 2 === 0 ? -0.45 : 0.45);
    this.speed = 0; this.laps = 0; this.finished = false; this.finishTime = null;
  }
  update(dt, raceTimeMs, playerProgress) {
    if (this.finished) return;
    const seg = this.track.segments[Math.floor(this.z / CFG.segmentLength) % this.track.segments.length];
    const curve = seg ? seg.curve : 0;
    // Target speed drops in sharp corners, scaled by driver skill.
    const cornerFactor = Math.max(0.42, 1 - Math.abs(curve) * 0.16 * (1.15 - this.skill * 0.3));
    // Gentle rubber-band around the player: stragglers hurry, runaways ease off.
    let band = 1;
    if (typeof playerProgress === 'number') {
      const diff = playerProgress - this.totalProgress();
      if (diff > this.track.trackLength * 0.22) band = 1.06;
      else if (diff < -this.track.trackLength * 0.22) band = 0.95;
    }
    const topSpeed = CFG.maxSpeed * (0.9 + this.skill * 0.13) * band;
    const target = topSpeed * cornerFactor * this.aggression > topSpeed ? topSpeed : topSpeed * cornerFactor;
    const wanted = Math.min(topSpeed, target * (0.97 + 0.05 * Math.sin(raceTimeMs / 1900 + this.wobbleSeed * 9)));
    if (this.speed < wanted) this.speed = Math.min(wanted, this.speed + CFG.accel * 0.82 * dt);
    else this.speed = Math.max(wanted, this.speed + CFG.braking * 0.55 * dt);
    // Racing line: lean into the curve, with a gentle human wobble.
    const lineTarget = Math.max(-0.72, Math.min(0.72, -curve * 0.16 + Math.sin(raceTimeMs / 2400 + this.wobbleSeed * 7) * 0.13));
    this.offset += (lineTarget - this.offset) * Math.min(1, dt * 1.6);
    const prevLapZ = this.z;
    this.z += this.speed * dt;
    if (Math.floor(prevLapZ / this.track.trackLength) < Math.floor(this.z / this.track.trackLength)) {
      this.laps += 1;
      if (this.laps >= 3 && !this.finished) { this.finished = true; this.finishTime = raceTimeMs; }
    }
    this.percent = (this.z % this.track.trackLength) / this.track.trackLength;
  }
  totalProgress() { return this.laps * this.track.trackLength + (this.z % this.track.trackLength); }
}

export function buildField(roster, track) {
  const field = [];
  for (let i = 1; i < roster.length; i++) field.push(new Opponent(roster[i], i - 1, track));
  return field;
}
