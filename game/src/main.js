// Emberline Air Tanker entry point: input, fixed-step loop, screenshot states.

import { newGame, step, startFlight, dropWater } from './flight.js';
import { draw } from './render.js';
import { initAudio, playCue, engineSound, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('cv');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
let game = newGame(seed);
const keys = new Set();
let mouse = null;
let last = performance.now();
let accumulator = 0;

function reset() {
  game = newGame(seed);
  window.__game = game;
}

function input() {
  let bank = 0, pitch = 0, throttleDelta = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) bank -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) bank += 1;
  if (keys.has('ArrowUp')) pitch += 1;
  if (keys.has('ArrowDown')) pitch -= 1;
  if (keys.has('KeyW')) throttleDelta += 0.55;
  if (keys.has('KeyS')) throttleDelta -= 0.55;
  if (mouse && game.mode === 'flying') {
    const rect = canvas.getBoundingClientRect();
    const nx = ((mouse.x - rect.left) / rect.width) * 2 - 1;
    const ny = ((mouse.y - rect.top) / rect.height) * 2 - 1;
    if (Math.abs(nx) > 0.12) bank = Math.max(-1, Math.min(1, nx * 1.5));
    if (Math.abs(ny) > 0.16) pitch = Math.max(-1, Math.min(1, -ny * 1.3));
  }
  return { bank, pitch, throttleDelta };
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  initAudio();
  keys.add(e.code);
  if (e.code === 'Enter' && game.mode === 'title') startFlight(game);
  if (e.code === 'Space') {
    if (game.mode === 'title') startFlight(game);
    else dropWater(game);
  }
  if (e.code === 'KeyR' && game.mode !== 'flying') { reset(); startFlight(game); }
  if (e.code === 'KeyM') setMuted(!isMuted());
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('mouseleave', () => { mouse = null; });
canvas.addEventListener('click', () => {
  initAudio();
  if (game.mode === 'title') startFlight(game);
  else if (game.mode === 'flying') dropWater(game);
  else { reset(); startFlight(game); }
});

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  accumulator += dt;
  const stepDt = 1 / 60;
  let guard = 0;
  while (accumulator >= stepDt && guard++ < 8) {
    step(game, input(), stepDt);
    accumulator -= stepDt;
  }
  for (const cue of game.events.splice(0)) playCue(cue);
  engineSound(game.plane.throttle, game.plane.speed, game.mode === 'flying');
  draw(ctx, game);
  requestAnimationFrame(frame);
}

// --- Pinned screenshot states: real game states, posed for the camera. -----
function pose(shot) {
  const g = game;
  if (shot === 'title') {
    g.mode = 'title';
    Object.assign(g.plane, { x: 4500, y: 900, alt: 520, heading: 4, speed: 124, bank: -9, pitch: 2 });
    g.t = 12.4;
  } else if (shot === 'cover') {
    // Mid-drop on Fire 2: plume falling, gate ring ahead, checklist alive,
    // lake behind, smoke column and flame front filling the frame.
    g.mode = 'flying';
    g.fires[0].out = true; g.fires[0].health = 0;
    g.gates[0].done = true; g.gates[1].done = true;
    g.gatesHit = 2; g.drops = 3; g.scoops = 1; g.score = 3420;
    g.tank = 34; g.fuel = 81; g.hull = 93;
    Object.assign(g.plane, { x: 5050, y: 4680, alt: 400, heading: 13, speed: 116, bank: -13, pitch: 1 });
    g.dropsList.push({
      x: 5250, y: 5220, alt: 170, vx: 9, vy: 52, vz: -38,
      amount: 66, spread: 68, born: 0,
    });
    g.message = 'DROP AWAY - FIRE 2 CINDER GULCH';
    g.messageT = 3;
    g.t = 96.2;
    for (let i = 0; i < 26; i++) {
      g.particles.push({
        x: 5250 + (g.rng() - 0.5) * 180, y: 5220 + (g.rng() - 0.5) * 180,
        alt: 30 + g.rng() * 150, vx: 0, vy: 20, vz: -30,
        life: 2.4, age: g.rng() * 0.7, kind: 'spray', size: 20 + g.rng() * 26,
      });
    }
  } else if (shot === 'scoop') {
    g.mode = 'flying';
    g.fires[0].out = true; g.fires[0].health = 0;
    g.fires[1].health = 44;
    g.gatesHit = 2; g.gates[0].done = true; g.gates[1].done = true;
    g.drops = 4; g.scoops = 1; g.score = 4180;
    g.tank = 68; g.fuel = 74; g.hull = 90;
    g.scooping = true;
    Object.assign(g.plane, { x: 4480, y: 430, alt: 78, heading: 2, speed: 104, bank: 5, pitch: 1 });
    g.message = 'SCOOPING MIRROR LAKE - TANK FILLING';
    g.messageT = 3;
    g.t = 151.7;
    for (let i = 0; i < 60; i++) {
      g.particles.push({
        x: 4480 + (g.rng() - 0.5) * 300, y: 360 - g.rng() * 300,
        alt: 12 + g.rng() * 90, vx: (g.rng() - 0.5) * 30, vy: -18, vz: 26 + g.rng() * 30,
        life: 1.8, age: g.rng() * 0.8, kind: 'spray', size: 18 + g.rng() * 30,
      });
    }
  } else if (shot === 'debrief') {
    g.mode = 'debrief';
    g.fires.forEach((f) => { f.out = true; f.health = 0; });
    g.gates.forEach((gt) => { gt.done = true; });
    g.gatesHit = 7; g.drops = 11; g.scoops = 5; g.score = 9840;
    g.tank = 22; g.fuel = 38; g.hull = 86;
    g.landed = { pts: 912, grade: 'S', speed: 84, sink: 42, centre: 9 };
    Object.assign(g.plane, { x: 4500, y: 13100, alt: 210, heading: 0, speed: 92, bank: 0, pitch: 0 });
    g.t = 402.3;
  }
  draw(ctx, g);
}

const shot = params.get('shot');
if (shot) {
  pose(shot);
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}

// Hooks for the headless playtest.
window.__game = game;
window.__api = {
  start: () => startFlight(game),
  drop: () => dropWater(game),
  step: (inp, seconds) => {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) step(game, inp, 1 / 60);
    draw(ctx, game);
    return game;
  },
  reset: () => { reset(); return game; },
  draw: () => draw(ctx, game),
};
