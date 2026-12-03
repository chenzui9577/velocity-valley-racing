// Neon Valley Grand Prix — HUD and screens: lap/position/speed readouts, nitro bar, minimap, countdown, messages and the results table.
import { CFG, formatTime } from './config.js';

export class Hud {
  constructor(doc) {
    this.lapEl = doc.getElementById('hud-lap');
    this.posEl = doc.getElementById('hud-pos');
    this.timeEl = doc.getElementById('hud-time');
    this.speedEl = doc.getElementById('hud-speed');
    this.bestEl = doc.getElementById('hud-best');
    this.nitroFill = doc.getElementById('nitro-fill');
    this.msgEl = doc.getElementById('hud-msg');
    this.minimap = doc.getElementById('minimap').getContext('2d');
    this.msgUntil = 0;
  }
  showMessage(text, ms, now) {
    this.msgEl.textContent = text;
    this.msgUntil = now + ms;
  }
  update(state, now) {
    this.lapEl.textContent = 'LAP ' + Math.min(state.lap, CFG.totalLaps) + '/' + CFG.totalLaps;
    this.posEl.textContent = 'POS ' + state.rank + '/' + CFG.fieldSize + ' · 名次';
    this.timeEl.textContent = formatTime(state.raceTimeMs) + ' · LAP ' + formatTime(state.lapTimeMs);
    const kmh = Math.round(state.speed / CFG.maxSpeed * 298);
    this.speedEl.textContent = String(kmh);
    this.bestEl.textContent = 'BEST ' + formatTime(state.bestLapMs);
    this.nitroFill.style.width = Math.round(state.nitro * 100) + '%';
    if (now > this.msgUntil) {
      this.msgEl.textContent = state.slipstream ? 'SLIPSTREAM · 尾流加速' : (state.drifting ? 'DRIFT · 漂移蓄氮' : '');
    }
    this.drawMinimap(state);
  }
  drawMinimap(state) {
    const ctx = this.minimap; const W = 150, H = 150;
    ctx.clearRect(0, 0, W, H);
    // Track outline as a rounded loop whose radius breathes with the circuit's corners.
    ctx.strokeStyle = 'rgba(200,185,255,0.85)'; ctx.lineWidth = 5; ctx.beginPath();
    const segs = state.track.segments;
    for (let i = 0; i <= segs.length; i += 6) {
      const seg = segs[i % segs.length];
      const ang = (i / segs.length) * Math.PI * 2 - Math.PI / 2;
      const rad = 56 + seg.curve * 5;
      const x = W / 2 + Math.cos(ang) * rad, y = H / 2 + Math.sin(ang) * rad * 0.86;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.stroke();
    // Start tick.
    ctx.fillStyle = '#ffd166'; ctx.fillRect(W / 2 - 2, H / 2 - 62, 4, 10);
    // Rival dots then the player dot.
    for (const car of state.opponents) {
      const ang = car.percent * Math.PI * 2 - Math.PI / 2;
      ctx.fillStyle = car.color; ctx.beginPath();
      ctx.arc(W / 2 + Math.cos(ang) * 56, H / 2 + Math.sin(ang) * 48, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    const ang = state.playerPercent * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ff4fa3'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W / 2 + Math.cos(ang) * 56, H / 2 + Math.sin(ang) * 48, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

export function gradeFor(position, collisions) {
  if (position === 1 && collisions <= 2) return ['S', '冠军之夜！弯心干净、出弯果断，这就是霓虹谷的王。'];
  if (position === 1) return ['A', '赢了！有几下蹭墙有点险，但速度是真的。'];
  if (position === 2) return ['A', '就差一口气——亚军同样漂亮，下次氮气留到最后直道。'];
  if (position === 3) return ['B', '登上领奖台了。发夹弯早刹一点，名次还能往前挪。'];
  if (position <= 5) return ['B', '稳稳完赛。中段跟住集团，别在下坡段轻易让线。'];
  return ['C', '完赛就是胜利。先把每个弯的刹车点记熟，再回来冲。'];
}

export function fillResults(doc, rows, playerIndex) {
  const table = doc.getElementById('finish-table');
  let html = '<tr><th>#</th><th>车手 DRIVER</th><th>成绩 TIME</th></tr>';
  rows.forEach((row, i) => {
    html += '<tr class="' + (i === playerIndex ? 'me' : '') + '"><td>' + (i + 1) + '</td><td>' + row.name + '</td><td>' + (row.time == null ? '—' : formatTime(row.time)) + '</td></tr>';
  });
  table.innerHTML = html;
}
