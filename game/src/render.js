// Chase-view renderer: a painted sunset canyon, projected from the plane's
// own position and heading. No images, every shape is drawn each frame.

import { WORLD, TREES, SPIRES, TOWERS, terrainAt } from './world.js';
import { objective, compass } from './flight.js';

const W = 1280, H = 720;
const DEG = Math.PI / 180;

function makeProjector(g) {
  const p = g.plane;
  const sinH = Math.sin(p.heading * DEG), cosH = Math.cos(p.heading * DEG);
  const horizon = 292 + p.pitch * 5.2 + Math.min(46, p.alt / 42);
  const shakeX = g.shake ? Math.sin(g.t * 47) * g.shake * 7 : 0;
  const shakeY = g.shake ? Math.cos(g.t * 39) * g.shake * 5 : 0;
  return {
    horizon,
    // World point -> screen. Returns null behind the camera.
    at(x, y, alt = 0) {
      const dx = x - p.x, dy = y - p.y;
      const fwd = dx * sinH + dy * cosH;
      if (fwd < 26) return null;
      const right = dx * cosH - dy * sinH;
      const scale = 880 / fwd;
      return {
        x: W / 2 + right * scale + shakeX,
        y: horizon - (alt - p.alt) * scale * 0.92 + shakeY,
        scale, fwd,
      };
    },
  };
}

function poly(ctx, pts, fill) {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function skyAndMountains(ctx, g, proj) {
  const grad = ctx.createLinearGradient(0, 0, 0, proj.horizon + 130);
  grad.addColorStop(0, '#2b1a4d');
  grad.addColorStop(0.42, '#7c2d5e');
  grad.addColorStop(0.72, '#e05a3a');
  grad.addColorStop(1, '#ffb35c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Low sun, fixed in the north-west so turning swings it across the sky.
  const sunBearing = ((318 - g.plane.heading + 540) % 360) - 180;
  const sunX = W / 2 + sunBearing * 7.4;
  const sunY = proj.horizon - 74;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 300);
  glow.addColorStop(0, 'rgba(255,214,140,0.95)');
  glow.addColorStop(0.18, 'rgba(255,150,80,0.55)');
  glow.addColorStop(1, 'rgba(255,120,70,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 310, sunY - 310, 620, 620);
  ctx.beginPath(); ctx.arc(sunX, sunY, 40, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd98c'; ctx.fill();

  // Two mountain ridges, parallax by heading.
  for (const [base, amp, col, par] of [
    [proj.horizon + 6, 118, 'rgba(84,38,74,0.85)', 3.1],
    [proj.horizon + 26, 78, 'rgba(58,26,52,0.95)', 5.3],
  ]) {
    ctx.beginPath();
    ctx.moveTo(-40, base + 90);
    for (let x = -40; x <= W + 40; x += 32) {
      const a = (x + g.plane.heading * par) / 190;
      const y = base - Math.abs(Math.sin(a) * amp + Math.sin(a * 2.7 + 1.3) * amp * 0.42);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 40, base + 90);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }

  // Smoke haze band over the valley.
  const haze = ctx.createLinearGradient(0, proj.horizon - 60, 0, proj.horizon + 190);
  haze.addColorStop(0, 'rgba(255,170,110,0)');
  haze.addColorStop(0.55, 'rgba(255,160,105,0.20)');
  haze.addColorStop(1, 'rgba(120,50,60,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, proj.horizon - 60, W, 260);
}

function ground(ctx, g, proj) {
  const p = g.plane;
  // Valley floor base.
  const grad = ctx.createLinearGradient(0, proj.horizon, 0, H);
  grad.addColorStop(0, '#5d3a34');
  grad.addColorStop(0.35, '#4a3226');
  grad.addColorStop(1, '#2c2018');
  ctx.fillStyle = grad;
  ctx.fillRect(0, proj.horizon, W, H - proj.horizon);

  // Projected ground strips across the whole map, far to near, so the floor
  // has perspective texture and the canyon walls rise on both sides.
  const rows = [];
  for (let d = 6200; d >= 120; d -= d > 2600 ? 420 : d > 1100 ? 240 : 130) rows.push(d);
  const sinH = Math.sin(p.heading * DEG), cosH = Math.cos(p.heading * DEG);
  const pointAt = (fwd, right) => {
    const x = p.x + sinH * fwd + cosH * right;
    const y = p.y + cosH * fwd - sinH * right;
    return { x, y, alt: terrainAt(x, y) };
  };
  for (let i = 0; i < rows.length - 1; i++) {
    const d0 = rows[i], d1 = rows[i + 1];
    // Floor band between the walls.
    const floorPts = [];
    for (const [d, r] of [[d0, -2600], [d0, 2600], [d1, 2600], [d1, -2600]]) {
      const wp = pointAt(d, r);
      const s = proj.at(wp.x, wp.y, Math.min(wp.alt, 60));
      if (s) floorPts.push(s);
    }
    const shade = i % 2 ? '#54402c' : '#4c3826';
    poly(ctx, floorPts, shade);
    // Canyon walls: stepped rock bands climbing away from the floor.
    for (const side of [-1, 1]) {
      const bands = [[2600, 60], [3300, 420], [4300, 1050], [5800, 1900]];
      for (let b = 0; b < bands.length - 1; b++) {
        const pts = [];
        for (const [d, [r, alt]] of [[d0, bands[b]], [d0, bands[b + 1]], [d1, bands[b + 1]], [d1, bands[b]]]) {
          const wp = pointAt(d, side * r);
          const s = proj.at(wp.x, wp.y, alt);
          if (s) pts.push(s);
        }
        const cols = ['#6e4234', '#5d3440', '#472a3e'];
        poly(ctx, pts, cols[b]);
      }
    }
  }

  // The river: a bright ribbon down the valley centre to the lake.
  ctx.lineCap = 'round';
  for (const [width, col] of [[46, 'rgba(64,140,170,0.55)'], [26, 'rgba(120,200,225,0.75)']]) {
    ctx.beginPath();
    let started = false;
    for (let y = WORLD.length - 400; y >= WORLD.lake.y; y -= 260) {
      const x = 4500 + Math.sin(y / 1500) * 420;
      const s = proj.at(x, y, 2);
      if (!s || s.fwd > 6200) { started = false; continue; }
      const wdt = Math.max(1.2, width * s.scale * 0.24);
      ctx.lineWidth = wdt;
      ctx.strokeStyle = col;
      if (!started) { ctx.moveTo(s.x, s.y); started = true; }
      else { ctx.lineTo(s.x, s.y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s.x, s.y); }
    }
  }
}

function lakeAndRunway(ctx, g, proj) {
  // Mirror Lake as a projected ellipse polygon with a sun glitter path.
  const lakePts = [];
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 22) {
    const x = WORLD.lake.x + Math.cos(a) * WORLD.lake.rx;
    const y = WORLD.lake.y + Math.sin(a) * WORLD.lake.ry;
    const s = proj.at(x, y, 0);
    if (s) lakePts.push(s);
  }
  if (lakePts.length > 5) {
    poly(ctx, lakePts, '#2e7fa8');
    const c = proj.at(WORLD.lake.x, WORLD.lake.y, 0);
    if (c && c.fwd < 5200) {
      const gl = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, Math.max(30, 620 * c.scale));
      gl.addColorStop(0, 'rgba(255,205,140,0.75)');
      gl.addColorStop(1, 'rgba(255,205,140,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, Math.max(26, 900 * c.scale), Math.max(8, 240 * c.scale), 0, 0, Math.PI * 2);
      ctx.fill();
      if (c.fwd < 3400) label(ctx, c.x, c.y - 14, 'MIRROR LAKE - SCOOP LOW', '#bfe9ff', Math.min(22, Math.max(12, 30 * c.scale)));
    }
  }

  // Ember Base runway with threshold bars, centreline and edge lights.
  const r = WORLD.runway;
  const corners = [
    [r.x - r.width, r.y - r.length / 2], [r.x + r.width, r.y - r.length / 2],
    [r.x + r.width, r.y + r.length / 2], [r.x - r.width, r.y + r.length / 2],
  ].map(([x, y]) => proj.at(x, y, 4));
  if (corners.every(Boolean)) {
    poly(ctx, corners, '#33363d');
    ctx.strokeStyle = '#f5f2e8';
    ctx.lineWidth = Math.max(1, 5 * corners[0].scale);
    ctx.beginPath();
    const c0 = proj.at(r.x, r.y - r.length / 2 + 60, 6);
    const c1 = proj.at(r.x, r.y + r.length / 2 - 60, 6);
    if (c0 && c1) { ctx.setLineDash([16, 14]); ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y); ctx.stroke(); ctx.setLineDash([]); }
    for (let i = 0; i <= 10; i++) {
      const y = r.y - r.length / 2 + (r.length * i) / 10;
      for (const side of [-1, 1]) {
        const s = proj.at(r.x + side * (r.width + 26), y, 10);
        if (s) {
          ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1.6, 7 * s.scale), 0, Math.PI * 2);
          ctx.fillStyle = '#ffd76a'; ctx.fill();
        }
      }
    }
    const mid = proj.at(r.x, r.y, 8);
    if (mid && mid.fwd < 4600) label(ctx, mid.x, mid.y, 'EMBER BASE RWY 36', '#ffffff', Math.min(24, Math.max(13, 34 * mid.scale)));
  }
}

function label(ctx, x, y, text, col = '#fff', size = 15) {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = Math.max(3, size / 4);
  ctx.strokeStyle = 'rgba(20,8,10,0.72)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = col;
  ctx.fillText(text, x, y);
}

function treesAndSpires(ctx, g, proj) {
  const items = [];
  for (const s of SPIRES) {
    const pr = proj.at(s.x, s.y, 0);
    if (pr && pr.fwd < 6800) items.push({ kind: 'spire', s, pr });
  }
  for (const t of TREES) {
    const pr = proj.at(t.x, t.y, terrainAt(t.x, t.y));
    if (pr && pr.fwd < 4600 && pr.x > -80 && pr.x < W + 80) items.push({ kind: 'tree', s: t, pr });
  }
  for (const t of TOWERS) {
    const pr = proj.at(t.x, t.y, terrainAt(t.x, t.y));
    if (pr && pr.fwd < 5200) items.push({ kind: 'tower', s: t, pr });
  }
  items.sort((a, b) => b.pr.fwd - a.pr.fwd);
  for (const it of items) {
    const { pr } = it;
    if (it.kind === 'spire') {
      const w = it.s.w * pr.scale, h = it.s.h * pr.scale;
      const top = proj.at(it.s.x, it.s.y, it.s.h);
      if (!top) continue;
      poly(ctx, [
        { x: pr.x - w / 2, y: pr.y }, { x: top.x - w * 0.13, y: top.y },
        { x: top.x + w * 0.16, y: top.y + h * 0.1 }, { x: pr.x + w / 2, y: pr.y },
      ], it.s.tone > 0.5 ? '#5a3040' : '#4c2a3a');
      poly(ctx, [
        { x: top.x - w * 0.13, y: top.y }, { x: top.x + w * 0.16, y: top.y + h * 0.1 },
        { x: pr.x + w / 2, y: pr.y }, { x: pr.x + w * 0.08, y: pr.y },
      ], 'rgba(255,150,90,0.20)');
    } else if (it.kind === 'tree') {
      const h = Math.max(2, 118 * it.s.s * pr.scale);
      const w = h * 0.52;
      const burnt = g.fires.some((f) => !f.out && Math.hypot(it.s.x - f.x, it.s.y - f.y) < f.radius * 1.35);
      ctx.fillStyle = burnt ? '#1d1410' : it.s.tone > 0.6 ? '#274d2c' : '#1e4028';
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y - h);
      ctx.lineTo(pr.x - w / 2, pr.y);
      ctx.lineTo(pr.x + w / 2, pr.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = burnt ? 'rgba(255,110,40,0.35)' : 'rgba(255,170,90,0.16)';
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y - h);
      ctx.lineTo(pr.x + w / 2, pr.y);
      ctx.lineTo(pr.x + w * 0.1, pr.y);
      ctx.closePath(); ctx.fill();
    } else {
      const h = Math.max(4, 300 * pr.scale);
      ctx.strokeStyle = '#3a2a22';
      ctx.lineWidth = Math.max(1, 9 * pr.scale);
      ctx.beginPath();
      ctx.moveTo(pr.x - h * 0.16, pr.y); ctx.lineTo(pr.x - h * 0.07, pr.y - h);
      ctx.moveTo(pr.x + h * 0.16, pr.y); ctx.lineTo(pr.x + h * 0.07, pr.y - h);
      ctx.stroke();
      ctx.fillStyle = '#8a5a34';
      ctx.fillRect(pr.x - h * 0.17, pr.y - h - h * 0.16, h * 0.34, h * 0.17);
      ctx.fillStyle = '#c33d2a';
      ctx.beginPath();
      ctx.moveTo(pr.x - h * 0.21, pr.y - h - h * 0.16);
      ctx.lineTo(pr.x, pr.y - h - h * 0.34);
      ctx.lineTo(pr.x + h * 0.21, pr.y - h - h * 0.16);
      ctx.closePath(); ctx.fill();
    }
  }
}

function firesAndGates(ctx, g, proj) {
  // Gates first (behind smoke), as glowing rings to thread.
  for (const gate of g.gates) {
    const c = proj.at(gate.x, gate.y, gate.alt);
    if (!c || c.fwd > 5600) continue;
    const r = Math.max(4, 200 * c.scale);
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = gate.done ? 'rgba(120,255,170,0.5)' : 'rgba(255,214,90,0.95)';
    ctx.lineWidth = Math.max(2, 11 * c.scale);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(c.x, c.y, r * 0.82, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, 4 * c.scale);
    ctx.stroke();
    if (c.fwd < 3000) label(ctx, c.x, c.y - r - 8, `GATE ${gate.id}`, '#ffe28a', Math.max(12, 26 * c.scale));
  }

  const sorted = [...g.fires].sort((a, b) => {
    const da = Math.hypot(a.x - g.plane.x, a.y - g.plane.y);
    const db = Math.hypot(b.x - g.plane.x, b.y - g.plane.y);
    return db - da;
  });
  for (const f of sorted) {
    const base = proj.at(f.x, f.y, terrainAt(f.x, f.y));
    if (!base || base.fwd > 7200) continue;
    const strength = f.out ? 0 : f.health / f.maxHealth;
    // Scorched ground disc.
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, Math.max(8, f.radius * base.scale), Math.max(3, f.radius * base.scale * 0.3), 0, 0, Math.PI * 2);
    ctx.fillStyle = f.out ? 'rgba(40,34,30,0.85)' : 'rgba(46,20,14,0.88)';
    ctx.fill();

    if (!f.out) {
      // Smoke column: stacked drifting puffs, taller for bigger fires.
      const colH = 620 + strength * 720;
      for (let i = 0; i < 15; i++) {
        const frac = i / 15;
        const drift = Math.sin(g.t * 0.7 + f.id * 2 + frac * 5) * 130 * frac + g.wind * 6 * frac;
        const s = proj.at(f.x + drift, f.y, frac * colH);
        if (!s) continue;
        const r = Math.max(5, (90 + frac * 330) * s.scale);
        const dark = 44 + frac * 66;
        ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${dark + 26},${dark * 0.82},${dark * 0.9},${0.34 - frac * 0.13})`;
        ctx.fill();
      }
      // Flame front: layered flickering tongues around the disc edge.
      const flick = 0.86 + 0.14 * Math.sin(g.t * 11 + f.id * 3.1);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + f.id;
        const rr = f.radius * (0.35 + ((i * 37) % 10) / 16);
        const fx = f.x + Math.cos(a) * rr, fy = f.y + Math.sin(a) * rr * 0.8;
        const s = proj.at(fx, fy, terrainAt(fx, fy));
        if (!s) continue;
        const h = Math.max(3, (150 + ((i * 53) % 120)) * strength * flick * s.scale);
        const w = h * 0.46;
        const cols = ['rgba(255,84,26,0.92)', 'rgba(255,140,32,0.95)', 'rgba(255,205,74,0.98)'];
        for (let layer = 0; layer < 3; layer++) {
          const lw = w * (1 - layer * 0.3), lh = h * (1 - layer * 0.24);
          ctx.beginPath();
          ctx.moveTo(s.x - lw / 2, s.y);
          ctx.quadraticCurveTo(s.x - lw * 0.2, s.y - lh * 0.62, s.x + Math.sin(g.t * 9 + i) * lw * 0.16, s.y - lh);
          ctx.quadraticCurveTo(s.x + lw * 0.24, s.y - lh * 0.55, s.x + lw / 2, s.y);
          ctx.closePath();
          ctx.fillStyle = cols[layer];
          ctx.fill();
        }
      }
      // Ember glow core.
      const glow = ctx.createRadialGradient(base.x, base.y - 30 * base.scale, 4, base.x, base.y, Math.max(30, f.radius * 1.5 * base.scale));
      glow.addColorStop(0, 'rgba(255,160,60,0.5)');
      glow.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, Math.max(30, f.radius * 1.5 * base.scale), Math.max(14, f.radius * 0.62 * base.scale), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (f.steam > 0) {
      for (let i = 0; i < 10; i++) {
        const s = proj.at(f.x + Math.sin(i * 2.4) * f.radius * 0.5, f.y + Math.cos(i * 1.9) * f.radius * 0.4, 130 + i * 46);
        if (!s) continue;
        ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(6, 190 * s.scale) * f.steam, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(235,245,250,${0.3 * f.steam})`;
        ctx.fill();
      }
    }
    // Name plate + health bar, readable from the drop run.
    if (base.fwd < 4600) {
      const top = proj.at(f.x, f.y, 560 + strength * 420);
      if (top) {
        const size = Math.max(13, Math.min(25, 40 * base.scale));
        label(ctx, top.x, top.y, f.out ? `${f.name} - OUT` : f.name, f.out ? '#9fe8b4' : '#ffb37a', size);
        const bw = Math.max(64, 260 * base.scale);
        ctx.fillStyle = 'rgba(15,8,10,0.72)';
        ctx.fillRect(top.x - bw / 2, top.y + 8, bw, 9);
        ctx.fillStyle = f.out ? '#57d977' : '#ff7a2e';
        ctx.fillRect(top.x - bw / 2 + 1.5, top.y + 9.5, (bw - 3) * (f.out ? 1 : strength), 6);
      }
    }
  }
}

function particlesAndDrops(ctx, g, proj) {
  // Falling water plumes: a bright curtain under the plane.
  for (const d of g.dropsList) {
    const top = proj.at(d.x, d.y, d.alt + 130);
    const bot = proj.at(d.x, d.y, Math.max(10, d.alt - 160));
    if (!top || !bot) continue;
    const wTop = Math.max(6, d.spread * 0.55 * top.scale);
    const wBot = Math.max(12, d.spread * 1.25 * bot.scale);
    const grad = ctx.createLinearGradient(0, top.y, 0, bot.y);
    grad.addColorStop(0, 'rgba(190,235,255,0.92)');
    grad.addColorStop(1, 'rgba(90,180,235,0.55)');
    poly(ctx, [
      { x: top.x - wTop, y: top.y }, { x: top.x + wTop, y: top.y },
      { x: bot.x + wBot, y: bot.y }, { x: bot.x - wBot, y: bot.y },
    ], grad);
    label(ctx, bot.x, bot.y + 26, 'WATER AWAY', '#cdefff', 17);
  }
  const sorted = [...g.particles].sort((a, b) => Math.hypot(b.x - g.plane.x, b.y - g.plane.y) - Math.hypot(a.x - g.plane.x, a.y - g.plane.y));
  for (const pt of sorted) {
    const s = proj.at(pt.x, pt.y, pt.alt);
    if (!s || s.fwd > 4200) continue;
    const fade = 1 - pt.age / pt.life;
    const r = Math.max(1.4, pt.size * s.scale * (pt.kind === 'steam' ? 2.1 : 1));
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    if (pt.kind === 'spray') ctx.fillStyle = `rgba(190,232,255,${0.75 * fade})`;
    else if (pt.kind === 'steam') ctx.fillStyle = `rgba(240,246,250,${0.4 * fade})`;
    else if (pt.kind === 'spark') ctx.fillStyle = `rgba(255,226,120,${0.95 * fade})`;
    else ctx.fillStyle = `rgba(255,${120 + Math.floor(80 * fade)},40,${0.9 * fade})`;
    ctx.fill();
  }
}

// The tanker itself, big in frame: twin props, red cheatline, belly doors.
function plane(ctx, g) {
  const p = g.plane;
  const cx = W / 2 + Math.sin(g.t * 47) * g.shake * 6;
  const cy = 478 + Math.cos(g.t * 39) * g.shake * 4 - p.pitch * 1.6;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.bank * DEG * 0.92);

  // Ground shadow hint when low.
  const ground = terrainAt(p.x, p.y);
  const agl = p.alt - ground;
  if (agl < 620) {
    ctx.save();
    ctx.rotate(-p.bank * DEG * 0.92);
    ctx.beginPath();
    ctx.ellipse(26, 176 - agl * 0.1, 190, 26, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(10,6,8,${0.34 * (1 - agl / 620)})`;
    ctx.fill();
    ctx.restore();
  }

  const propBlur = (x, y, r) => {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30,26,34,0.22)'; ctx.fill();
    ctx.strokeStyle = 'rgba(240,235,225,0.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = g.t * 46 + i * (Math.PI * 2 / 3);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.96);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#c33d2a'; ctx.fill();
  };

  // Wings with red tips and lit nav lights.
  const wing = (side) => {
    poly(ctx, [
      { x: side * 26, y: -16 }, { x: side * 252, y: 26 },
      { x: side * 262, y: 52 }, { x: side * 30, y: 34 },
    ], '#e8e2d4');
    poly(ctx, [
      { x: side * 208, y: 17 }, { x: side * 252, y: 26 },
      { x: side * 262, y: 52 }, { x: side * 214, y: 44 },
    ], '#c33d2a');
    poly(ctx, [
      { x: side * 26, y: -16 }, { x: side * 252, y: 26 },
      { x: side * 252, y: 36 }, { x: side * 28, y: -2 },
    ], 'rgba(255,190,120,0.45)');
    ctx.beginPath(); ctx.arc(side * 258, 40, 6, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#ff4444' : '#44ff88';
    ctx.fill();
  };
  wing(-1); wing(1);

  // Engine nacelles + props.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 128, 8, 27, 40, side * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#d8d0be'; ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * 128, -6, 24, 26, side * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#3c4048'; ctx.fill();
    propBlur(side * 128, -14, 45);
  }

  // Fuselage in chase perspective: nose small and high, tail broad and low,
  // so the camera reads as flying right behind the tanker.
  poly(ctx, [
    { x: -17, y: -84 }, { x: 17, y: -84 }, { x: 40, y: -18 },
    { x: 46, y: 62 }, { x: 30, y: 102 }, { x: -30, y: 102 },
    { x: -46, y: 62 }, { x: -40, y: -18 },
  ], '#f2ecdc');
  poly(ctx, [
    { x: -40, y: -18 }, { x: 40, y: -18 }, { x: 46, y: 62 },
    { x: 30, y: 102 }, { x: -30, y: 102 }, { x: -46, y: 62 },
  ], 'rgba(255,178,110,0.35)');
  // Red cheatline sweeping back along both flanks.
  poly(ctx, [{ x: -41, y: 8 }, { x: -18, y: 2 }, { x: -16, y: 66 }, { x: -38, y: 74 }], '#c33d2a');
  poly(ctx, [{ x: 41, y: 8 }, { x: 18, y: 2 }, { x: 16, y: 66 }, { x: 38, y: 74 }], '#c33d2a');
  // Nose and cockpit glass catching the sunset.
  ctx.beginPath();
  ctx.ellipse(0, -84, 19, 17, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f7f2e2'; ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -66, 24, 19, 0, Math.PI * 1.04, Math.PI * 1.96);
  ctx.fillStyle = '#233248'; ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-8, -73, 10, 6, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,190,120,0.9)'; ctx.fill();
  // Spine stripe running to the tail.
  poly(ctx, [{ x: -5, y: -52 }, { x: 5, y: -52 }, { x: 9, y: 58 }, { x: -9, y: 58 }], '#d8cfb8');
  // Belly tank doors under the rear fuselage, open on a drop or scoop.
  const doorsOpen = g.dropsList.length > 0 || g.scooping;
  ctx.fillStyle = '#7e2418';
  ctx.fillRect(-24, 62, 22, 34);
  ctx.fillRect(2, 62, 22, 34);
  if (doorsOpen) {
    ctx.fillStyle = 'rgba(150,220,250,0.92)';
    ctx.fillRect(-19, 66, 38, 26);
  }
  label(ctx, 0, 44, 'TANKER 7', '#8a2a1c', 16);

  // Tail: tall red fin nearest the camera, stabilisers either side.
  poly(ctx, [{ x: -92, y: 96 }, { x: -16, y: 78 }, { x: -14, y: 100 }, { x: -84, y: 114 }], '#e8e2d4');
  poly(ctx, [{ x: 92, y: 96 }, { x: 16, y: 78 }, { x: 14, y: 100 }, { x: 84, y: 114 }], '#e8e2d4');
  poly(ctx, [{ x: -92, y: 96 }, { x: -64, y: 90 }, { x: -62, y: 108 }, { x: -84, y: 114 }], '#c33d2a');
  poly(ctx, [{ x: 92, y: 96 }, { x: 64, y: 90 }, { x: 62, y: 108 }, { x: 84, y: 114 }], '#c33d2a');
  poly(ctx, [{ x: -11, y: 104 }, { x: -6, y: 30 }, { x: 8, y: 18 }, { x: 13, y: 104 }], '#c33d2a');
  poly(ctx, [{ x: -6, y: 30 }, { x: 8, y: 18 }, { x: 10, y: 58 }, { x: -8, y: 62 }], '#e05038');
  label(ctx, 1, 92, '7', '#ffffff', 24);
  ctx.beginPath(); ctx.arc(0, 96, 5, 0, Math.PI * 2);
  ctx.fillStyle = (g.t % 1.1) < 0.55 ? '#ffffff' : '#8a8f98';
  ctx.fill();
  ctx.restore();
}

function panel(ctx, x, y, w, h, alpha = 0.66) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = `rgba(18,12,20,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,130,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bar(ctx, x, y, w, frac, col, labelText, valueText) {
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8dcc8';
  ctx.fillText(labelText, x, y - 5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = col;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x, y, w * Math.min(1, frac), 13, 6); ctx.fill(); }
}

function gauge(ctx, cx, cy, r, frac, col, text, sub) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#14101c'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,160,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.max(0, Math.min(1, frac)));
  ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${r * 0.52}px system-ui, sans-serif`;
  ctx.fillText(text, cx, cy + r * 0.18);
  ctx.fillStyle = '#cbb99e';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(sub, cx, cy + r * 0.62);
}

function hud(ctx, g, proj) {
  const p = g.plane;
  const obj = objective(g);

  // Objective banner, top centre, with a bearing arrow to the marker.
  if (obj && g.mode === 'flying') {
    panel(ctx, W / 2 - 330, 16, 660, 58);
    const dist = Math.hypot(obj.x - p.x, obj.y - p.y);
    label(ctx, W / 2, 44, obj.label, '#ffe2ae', 21);
    const bearing = ((Math.atan2(obj.x - p.x, obj.y - p.y) / DEG) + 360) % 360;
    const rel = ((bearing - p.heading + 540) % 360) - 180;
    ctx.save();
    ctx.translate(W / 2 - 292, 45);
    ctx.rotate(rel * DEG);
    ctx.beginPath();
    ctx.moveTo(0, -15); ctx.lineTo(10, 12); ctx.lineTo(0, 5); ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.fillStyle = '#ffd76a'; ctx.fill();
    ctx.restore();
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d8c8ae';
    ctx.fillText(`${(dist / 1000).toFixed(1)} km  -  wind ${g.wind >= 0 ? 'E' : 'W'} ${Math.abs(Math.round(g.wind))} kt`, W / 2, 66);
    // World marker diamond over the objective itself.
    const s = proj.at(obj.x, obj.y, obj.kind === 'fire' ? 760 : 420);
    if (s) {
      const bob = Math.sin(g.t * 3.4) * 7;
      ctx.save();
      ctx.translate(Math.max(50, Math.min(W - 50, s.x)), Math.max(110, Math.min(H - 190, s.y + bob)));
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(-13, -13, 26, 26);
      ctx.strokeStyle = '#20140c'; ctx.lineWidth = 3; ctx.strokeRect(-13, -13, 26, 26);
      ctx.restore();
    }
  }

  // Score block, top left.
  panel(ctx, 18, 16, 238, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cbb99e';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('EMBERLINE AIR TANKER', 36, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText(`${g.score.toLocaleString('en-US')} PTS`, 36, 78);
  const out = g.fires.filter((f) => f.out).length;
  ctx.fillStyle = '#ffb37a';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`FIRES OUT ${out}/6   GATES ${g.gatesHit}/7`, 36, 100);

  // Mission checklist, right side: the whole sortie in one glance.
  panel(ctx, W - 292, 16, 274, 252);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe2ae';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('MISSION CHECKLIST', W - 272, 44);
  ctx.font = '700 14.5px system-ui, sans-serif';
  let y = 72;
  for (const f of g.fires) {
    const active = obj && obj.kind === 'fire' && obj.label.includes(f.name);
    ctx.fillStyle = f.out ? '#57d977' : active ? '#ffd76a' : '#e8dcc8';
    ctx.fillText(`${f.out ? '[x]' : active ? '[>]' : '[ ]'} ${f.name}`, W - 272, y);
    if (!f.out) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(W - 272, y + 5, 234, 5);
      ctx.fillStyle = '#ff7a2e';
      ctx.fillRect(W - 272, y + 5, 234 * (f.health / f.maxHealth), 5);
    }
    y += 27;
  }
  const landActive = obj && obj.kind === 'land';
  ctx.fillStyle = landActive ? '#ffd76a' : '#e8dcc8';
  ctx.fillText(`${landActive ? '[>]' : '[ ]'} LAND EMBER BASE RWY 36`, W - 272, y + 4);

  // Minimap, left under the score: valley, lake, fires, plane.
  panel(ctx, 18, 124, 150, 252, 0.6);
  const mx = (x) => 30 + (x / WORLD.width) * 126;
  const my = (yy) => 362 - (yy / WORLD.length) * 226;
  ctx.fillStyle = '#2e7fa8';
  ctx.beginPath(); ctx.ellipse(mx(WORLD.lake.x), my(WORLD.lake.y), 21, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f5f2e8';
  ctx.fillRect(mx(WORLD.runway.x) - 2, my(WORLD.runway.y + 900), 4, 26);
  for (const f of g.fires) {
    ctx.beginPath(); ctx.arc(mx(f.x), my(f.y), 6, 0, Math.PI * 2);
    ctx.fillStyle = f.out ? '#57d977' : '#ff6a26'; ctx.fill();
  }
  ctx.save();
  ctx.translate(mx(p.x), my(p.y));
  ctx.rotate(p.heading * DEG);
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 3); ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#cbb99e';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERLINE VALLEY', 93, 140);

  // Instrument panel across the bottom: lit gauges, the required trio big.
  panel(ctx, 120, 598, 1040, 108, 0.78);
  gauge(ctx, 238, 652, 44, p.alt / 2000, '#7fd4ff', `${Math.round(p.alt)}`, 'ALT FT');
  gauge(ctx, 372, 652, 44, p.speed / 220, p.speed < 74 ? '#ff5544' : '#ffd76a', `${Math.round(p.speed)}`, 'SPD KT');
  gauge(ctx, 506, 652, 44, ((p.heading % 360) + 360) % 360 / 360, '#9fe8b4',
    `${String(Math.round(((p.heading % 360) + 360) % 360)).padStart(3, '0')}`, `HDG ${compass(p.heading)}`);
  // Artificial horizon.
  ctx.save();
  ctx.beginPath(); ctx.arc(640, 652, 44, 0, Math.PI * 2); ctx.clip();
  ctx.translate(640, 652);
  ctx.rotate(-p.bank * DEG);
  ctx.fillStyle = '#3a6ea8'; ctx.fillRect(-60, -60 + p.pitch * 2.4, 120, 60);
  ctx.fillStyle = '#7a4a28'; ctx.fillRect(-60, p.pitch * 2.4, 120, 60);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-60, p.pitch * 2.4 - 1.5, 120, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(640, 652, 44, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,210,160,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(606, 652); ctx.lineTo(628, 652); ctx.lineTo(640, 642); ctx.lineTo(652, 652); ctx.lineTo(674, 652);
  ctx.stroke();

  bar(ctx, 722, 626, 380, g.tank / 100, g.tank < 25 ? '#ff5544' : '#4db8e8', 'WATER TANK', `${Math.round(g.tank)}%`);
  bar(ctx, 722, 656, 180, g.fuel / 100, g.fuel < 18 ? '#ff5544' : '#ffb35c', 'FUEL', `${Math.round(g.fuel)}%`);
  bar(ctx, 922, 656, 180, g.hull / 100, g.hull < 35 ? '#ff5544' : '#57d977', 'HULL', `${Math.round(g.hull)}%`);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cbb99e';
  ctx.font = '700 12.5px system-ui, sans-serif';
  ctx.fillText('SPACE drop - low over lake scoops - arrows fly - W/S throttle', 722, 694);

  // Transient message + standing warning.
  if (g.messageT > 0 && g.message) {
    ctx.globalAlpha = Math.min(1, g.messageT);
    label(ctx, W / 2, 128, g.message, '#ffffff', 24);
    ctx.globalAlpha = 1;
  }
  if (g.warning && g.mode === 'flying') {
    if ((g.t % 0.9) < 0.62) label(ctx, W / 2, 162, `! ${g.warning} !`, '#ff6a55', 22);
  }
  if (g.scooping) label(ctx, W / 2, 196, 'SCOOPING - TANK FILLING', '#bfe9ff', 22);
}

function titleScreen(ctx, g) {
  ctx.fillStyle = 'rgba(16,8,18,0.44)';
  ctx.fillRect(0, 0, W, H);
  label(ctx, W / 2, 128, 'EMBERLINE', '#ffd76a', 84);
  label(ctx, W / 2, 186, 'A I R   T A N K E R', '#ffffff', 40);
  label(ctx, W / 2, 228, 'Six fire fronts. One valley. Scoop the lake, drop the water, land the tanker.', '#ffe2ae', 21);
  panel(ctx, W / 2 - 380, 262, 760, 196, 0.72);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2e8d5';
  ctx.font = '600 19px system-ui, sans-serif';
  const lines = [
    'ARROWS / A,D bank and pitch      W / S throttle      mouse steers too',
    'SPACE or CLICK drops the tank - low and centred hits hardest',
    'Skim MIRROR LAKE under 95 ft to scoop a fresh load',
    'Thread 7 canyon gates, mind the smoke columns, watch the hull',
    'Put out all 6 fires, then land at EMBER BASE RWY 36 for a grade',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2 - 348, 302 + i * 34));
  if ((g.t % 1.4) < 0.95) label(ctx, W / 2, 540, 'PRESS ENTER OR CLICK TO FLY', '#ffffff', 30);
}

function endScreen(ctx, g) {
  ctx.fillStyle = 'rgba(16,8,18,0.52)';
  ctx.fillRect(0, 0, W, H);
  if (g.mode === 'debrief' && g.landed) {
    const out = g.fires.filter((f) => f.out).length;
    label(ctx, W / 2, 150, out === 6 ? 'VALLEY SAVED' : 'TANKER DOWN SAFE', '#9fe8b4', 62);
    label(ctx, W / 2, 206, `LANDING GRADE ${g.landed.grade} - ${g.landed.pts} PTS`, '#ffd76a', 34);
    panel(ctx, W / 2 - 330, 244, 660, 238, 0.76);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2e8d5';
    ctx.font = '600 21px system-ui, sans-serif';
    const rows = [
      `Fires out            ${out} / 6`,
      `Water drops          ${g.drops}   (scoops ${g.scoops})`,
      `Canyon gates         ${g.gatesHit} / 7`,
      `Touchdown            ${g.landed.speed} kt, sink ${g.landed.sink}, centre ${g.landed.centre} m`,
      `Hull / fuel left     ${Math.round(g.hull)}% / ${Math.round(g.fuel)}%`,
      `FINAL SCORE          ${g.score.toLocaleString('en-US')} PTS`,
    ];
    rows.forEach((row, i) => ctx.fillText(row, W / 2 - 272, 292 + i * 36));
  } else {
    label(ctx, W / 2, 210, 'TANKER DOWN', '#ff6a55', 66);
    label(ctx, W / 2, 268, g.crashReason, '#ffe2ae', 24);
    const out = g.fires.filter((f) => f.out).length;
    label(ctx, W / 2, 330, `Fires out ${out}/6 - gates ${g.gatesHit}/7 - score ${g.score.toLocaleString('en-US')} PTS`, '#ffffff', 26);
  }
  if ((g.t % 1.4) < 0.95) label(ctx, W / 2, 560, 'PRESS R TO FLY AGAIN', '#ffffff', 28);
}

export function draw(ctx, g) {
  const proj = makeProjector(g);
  skyAndMountains(ctx, g, proj);
  ground(ctx, g, proj);
  lakeAndRunway(ctx, g, proj);
  treesAndSpires(ctx, g, proj);
  firesAndGates(ctx, g, proj);
  particlesAndDrops(ctx, g, proj);
  plane(ctx, g);
  hud(ctx, g, proj);
  if (g.mode === 'title') titleScreen(ctx, g);
  if (g.mode === 'debrief' || g.mode === 'crashed') endScreen(ctx, g);
}
