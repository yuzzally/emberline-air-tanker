// Flight model and mission logic for the Emberline tanker.
// Arcade-honest physics: bank turns you, pitch trades speed for altitude,
// the tank makes you heavy, smoke columns shove you around, and the fire
// itself is a hazard. Everything the HUD shows comes from this state.

import { WORLD, FIRES, GATES, terrainAt, overLake, mulberry } from './world.js';

const DEG = Math.PI / 180;

export function newGame(seed = 7) {
  return {
    mode: 'title', // title | flying | debrief | crashed
    t: 0,
    rng: mulberry(seed * 7919 + 13),
    plane: {
      x: WORLD.start.x, y: WORLD.start.y, alt: WORLD.start.alt,
      heading: WORLD.start.heading, speed: WORLD.start.speed, // knots
      bank: 0, pitch: 0, throttle: 0.72, vy: 0,
    },
    tank: 100,          // water, percent. A full drop empties it.
    fuel: 100,
    hull: 100,
    score: 0,
    fires: FIRES.map((f) => ({ ...f, maxHealth: f.health, out: false, steam: 0 })),
    gates: GATES.map((g) => ({ ...g, done: false })),
    drops: 0, scoops: 0, gatesHit: 0,
    dropsList: [],      // falling water plumes {x,y,alt,vx,vy,amount,hit}
    particles: [],      // spray, steam, embers, splash
    message: '', messageT: 0,
    warning: '',
    wind: 0, gust: 0,   // crosswind knots, gust phase
    scooping: false,
    landed: null,       // landing grade record
    crashReason: '',
    shake: 0,
    events: [],         // sound cues drained by main
  };
}

export function objective(g) {
  const fire = g.fires.find((f) => !f.out);
  if (g.mode === 'debrief' || g.mode === 'crashed') return null;
  if (!fire) return { kind: 'land', x: WORLD.runway.x, y: WORLD.runway.y, label: 'LAND AT EMBER BASE RWY 36' };
  if (g.tank < 25) return { kind: 'scoop', x: WORLD.lake.x, y: WORLD.lake.y, label: 'SCOOP WATER - MIRROR LAKE, LOW AND SLOW' };
  return { kind: 'fire', x: fire.x, y: fire.y, label: `DROP ON ${fire.name}` };
}

function say(g, text) { g.message = text; g.messageT = 3.2; }
function cue(g, name) { g.events.push(name); }

export function startFlight(g) {
  if (g.mode === 'title') { g.mode = 'flying'; say(g, 'TANK FULL - FIRE 1 AHEAD, FOLLOW THE MARKER'); cue(g, 'start'); }
}

export function dropWater(g) {
  if (g.mode !== 'flying') return false;
  if (g.tank < 10) { say(g, 'TANK EMPTY - SCOOP AT MIRROR LAKE'); cue(g, 'denied'); return false; }
  const p = g.plane;
  const amount = g.tank;
  g.tank = 0;
  g.drops++;
  // The plume keeps the plane's momentum, then gravity and drag take it.
  // Dropping high or fast spreads it thin: altitude is accuracy.
  const v = p.speed * 0.514; // m/s
  g.dropsList.push({
    x: p.x, y: p.y, alt: p.alt,
    vx: Math.sin(p.heading * DEG) * v, vy: Math.cos(p.heading * DEG) * v,
    vz: -6, amount, spread: 60 + Math.max(0, p.alt - 260) * 0.55,
    born: g.t,
  });
  say(g, `DROP AWAY - ${amount.toFixed(0)}% TANK`);
  cue(g, 'drop');
  return true;
}

function burst(g, x, y, alt, n, kind, spread = 90) {
  for (let i = 0; i < n; i++) {
    const a = g.rng() * Math.PI * 2;
    const r = g.rng() * spread;
    g.particles.push({
      x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, alt: alt + g.rng() * 60,
      vx: Math.cos(a) * (8 + g.rng() * 26), vy: Math.sin(a) * (8 + g.rng() * 26),
      vz: 14 + g.rng() * 42, life: 1.6 + g.rng() * 2.2, age: 0, kind,
      size: 14 + g.rng() * 30,
    });
  }
  if (g.particles.length > 900) g.particles.splice(0, g.particles.length - 900);
}

function landCheck(g) {
  const p = g.plane;
  const r = WORLD.runway;
  const along = p.y - (r.y - r.length / 2);
  const across = Math.abs(p.x - r.x);
  const aligned = Math.min(Math.abs(p.heading % 360), 360 - Math.abs(p.heading % 360)) < 14
    || Math.abs(((p.heading % 360) + 360) % 360 - 180) < 14;
  if (along > -80 && along < r.length && across < r.width && p.alt < 26) {
    const sink = Math.abs(Math.min(0, p.vy));
    const centre = across;
    let pts = 1000 - Math.max(0, p.speed - 82) * 9 - sink * 26 - centre * 4;
    if (!aligned) pts -= 320;
    pts = Math.max(60, Math.round(pts));
    const grade = pts >= 880 ? 'S' : pts >= 720 ? 'A' : pts >= 540 ? 'B' : pts >= 340 ? 'C' : 'D';
    g.landed = { pts, grade, speed: Math.round(p.speed), sink: Math.round(sink), centre: Math.round(centre) };
    g.score += pts;
    g.mode = 'debrief';
    cue(g, 'landed');
    return true;
  }
  return false;
}

function crash(g, reason) {
  g.mode = 'crashed';
  g.crashReason = reason;
  burst(g, g.plane.x, g.plane.y, g.plane.alt, 90, 'ember', 160);
  cue(g, 'crash');
}

// input: {bank:-1..1, pitch:-1..1, throttleDelta, drop}
export function step(g, input, dt) {
  g.t += dt;
  if (g.messageT > 0) g.messageT -= dt;
  // Particles and falling water keep moving on every screen.
  for (const pt of g.particles) {
    pt.age += dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.alt += pt.vz * dt;
    pt.vz -= (pt.kind === 'spray' ? 55 : 9) * dt;
    if (pt.alt < 4) { pt.alt = 4; pt.vz = 0; }
  }
  g.particles = g.particles.filter((pt) => pt.age < pt.life);
  for (const d of g.dropsList) {
    d.vz -= 52 * dt;
    d.vx *= (1 - 0.22 * dt); d.vy *= (1 - 0.22 * dt);
    d.x += d.vx * dt; d.y += d.vy * dt; d.alt += d.vz * dt;
    if (g.rng() < 0.75) {
      g.particles.push({
        x: d.x + (g.rng() - 0.5) * d.spread, y: d.y + (g.rng() - 0.5) * d.spread,
        alt: d.alt, vx: d.vx * 0.4, vy: d.vy * 0.4, vz: d.vz * 0.5,
        life: 0.9, age: 0, kind: 'spray', size: 16 + g.rng() * 26,
      });
    }
    if (d.alt <= terrainAt(d.x, d.y) + 6 && !d.hit) {
      d.hit = true;
      let best = null, bestDist = 1e9;
      for (const f of g.fires) {
        if (f.out) continue;
        const dist = Math.hypot(d.x - f.x, d.y - f.y);
        if (dist < bestDist) { bestDist = dist; best = f; }
      }
      burst(g, d.x, d.y, 30, 46, 'spray', d.spread);
      if (best && bestDist < best.radius + d.spread * 0.7) {
        const accuracy = Math.max(0.12, 1 - bestDist / (best.radius * 1.7));
        const damage = d.amount * 1.55 * accuracy;
        best.health -= damage;
        best.steam = 1;
        const pts = Math.round(damage * 6);
        g.score += pts;
        burst(g, best.x, best.y, 90, 60, 'steam', best.radius * 0.8);
        if (best.health <= 0) {
          best.out = true;
          g.score += 750;
          say(g, `${best.name} IS OUT - +${pts + 750} PTS`);
          cue(g, 'fireout');
          if (g.fires.every((f) => f.out)) say(g, 'ALL FIRES OUT - LAND AT EMBER BASE RWY 36');
        } else {
          say(g, `HIT ${best.name} - ${Math.round(best.health)}% LEFT, +${pts} PTS`);
          cue(g, 'hit');
        }
      } else {
        say(g, 'DROP MISSED THE FIRE LINE');
        cue(g, 'miss');
      }
    }
  }
  g.dropsList = g.dropsList.filter((d) => !d.hit);
  for (const f of g.fires) if (f.steam > 0) f.steam = Math.max(0, f.steam - dt * 0.25);

  if (g.mode !== 'flying') return;
  const p = g.plane;

  // --- controls -----------------------------------------------------------
  const bankTarget = input.bank * 52;
  p.bank += (bankTarget - p.bank) * Math.min(1, dt * 3.4);
  const pitchTarget = input.pitch * 16;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.8);
  p.throttle = Math.max(0, Math.min(1, p.throttle + input.throttleDelta * dt));

  // --- airspeed: thrust vs drag vs gravity along the flight path ----------
  const heavy = 1 + (g.tank / 100) * 0.22;
  const thrust = p.throttle * 46;
  const drag = 0.00165 * p.speed * p.speed * heavy + Math.abs(p.bank) * 0.055;
  p.speed += (thrust - drag - p.pitch * 1.55) * dt;
  p.speed = Math.max(28, Math.min(215, p.speed));

  // --- turn, climb, wind ---------------------------------------------------
  const turnRate = (p.bank / 52) * 26 * (105 / Math.max(55, p.speed));
  p.heading = ((p.heading + turnRate * dt) % 360 + 360) % 360;
  const lift = Math.cos(p.bank * DEG);
  const stallSpeed = 68 * heavy;
  const stalled = p.speed < stallSpeed;
  p.vy = p.pitch * (p.speed / 9.5) * lift - (stalled ? (stallSpeed - p.speed) * 1.5 : 0);
  g.gust += dt;
  g.wind = 9 * Math.sin(g.t / 23) + 6 * Math.sin(g.t / 7.3);
  const v = p.speed * 0.514;
  p.x += (Math.sin(p.heading * DEG) * v + g.wind * 0.514) * dt;
  p.y += Math.cos(p.heading * DEG) * v * dt;
  p.alt += p.vy * dt;
  p.x = Math.max(240, Math.min(WORLD.width - 240, p.x));
  p.y = Math.max(240, Math.min(WORLD.length - 240, p.y));
  p.alt = Math.min(2400, p.alt);
  g.fuel = Math.max(0, g.fuel - dt * (0.32 + p.throttle * 0.55));

  // --- smoke columns: turbulence and heat ----------------------------------
  g.warning = '';
  g.shake = Math.max(0, g.shake - dt * 2.2);
  for (const f of g.fires) {
    if (f.out) continue;
    const dist = Math.hypot(p.x - f.x, p.y - f.y);
    if (dist < f.radius * 1.25 && p.alt < 780) {
      g.hull -= dt * (p.alt < 380 ? 5.2 : 2.1);
      g.shake = Math.min(1, g.shake + dt * 2.4);
      p.alt += dt * 46; // thermal column throws you upward
      p.bank += Math.sin(g.t * 9 + f.id) * dt * 26;
      g.warning = 'THERMAL - HULL HEATING, CLIMB OR TURN AWAY';
      if (g.rng() < 0.4) burst(g, p.x, p.y, p.alt, 2, 'ember', 60);
    }
  }
  if (stalled) g.warning = 'STALL - NOSE DOWN, ADD POWER';
  else if (p.speed > 185) { g.warning = 'OVERSPEED - HULL STRAIN'; g.hull -= dt * 1.6; }
  else if (g.fuel < 18) g.warning = 'LOW FUEL - FINISH AND LAND';
  if (g.hull <= 0) { crash(g, 'The hull cooked through in a smoke column.'); return; }
  if (g.fuel <= 0 && p.alt <= terrainAt(p.x, p.y) + 30) { crash(g, 'Tanks dry, the tanker bellied into the pines.'); return; }

  // --- scooping: low over the lake, tank fills, spray flies ----------------
  g.scooping = false;
  if (overLake(p.x, p.y) && p.alt < 95 && p.speed > 62 && p.speed < 150) {
    g.scooping = true;
    const before = g.tank;
    g.tank = Math.min(100, g.tank + dt * 34);
    g.shake = Math.min(0.55, g.shake + dt);
    if (g.rng() < 0.85) burst(g, p.x, p.y - 40, 26, 3, 'spray', 70);
    if (before < 100 && g.tank >= 100) { g.scoops++; say(g, 'TANK FULL - CLIMB AWAY, NEXT FIRE'); cue(g, 'scoop'); }
  }

  // --- canyon gates ---------------------------------------------------------
  for (const gate of g.gates) {
    if (gate.done) continue;
    if (Math.hypot(p.x - gate.x, p.y - gate.y) < 210 && Math.abs(p.alt - gate.alt) < 190) {
      gate.done = true;
      g.gatesHit++;
      g.score += 300;
      say(g, `CANYON GATE ${gate.id}/7 THREADED - +300 PTS`);
      cue(g, 'gate');
      burst(g, gate.x, gate.y, gate.alt, 26, 'spark', 130);
    }
  }

  // --- ground ---------------------------------------------------------------
  const ground = terrainAt(p.x, p.y);
  if (p.alt <= ground + 14) {
    if (overLake(p.x, p.y) && p.speed < 150 && p.vy > -190) {
      p.alt = Math.max(p.alt, 34); // skimming the lake on the scoop run
    } else if (!landCheck(g)) {
      crash(g, ground > 300
        ? 'The tanker clipped the canyon wall.'
        : 'The tanker went into the pines short of the strip.');
    }
  }
}

export function compass(heading) {
  const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return pts[Math.round(((heading % 360) + 360) % 360 / 45) % 8];
}
