// Synthesised sound: twin props, wind, the drop whoosh, radio-style blips.
// No audio files, everything is oscillators and filtered noise.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let windGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

  // Twin-prop drone: two detuned saws through a lowpass, pitch follows throttle.
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 420;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engineOsc = [ctx.createOscillator(), ctx.createOscillator()];
  engineOsc[0].type = 'sawtooth'; engineOsc[1].type = 'sawtooth';
  engineOsc[0].frequency.value = 82; engineOsc[1].frequency.value = 84.5;
  engineOsc.forEach((o) => { o.connect(lp); o.start(); });
  lp.connect(engineGain); engineGain.connect(master);

  // Wind: looping noise buffer, gain follows airspeed.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  src.connect(bp); bp.connect(windGain); windGain.connect(master);
  src.start();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}
export function isMuted() { return muted; }

export function engineSound(throttle, speed, flying) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const f = 62 + throttle * 74;
  engineOsc[0].frequency.setTargetAtTime(f, t, 0.12);
  engineOsc[1].frequency.setTargetAtTime(f * 1.031, t, 0.12);
  engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.2);
  windGain.gain.setTargetAtTime(flying ? Math.min(0.16, speed / 1400) : 0, t, 0.25);
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const gn = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gn.gain.setValueAtTime(vol, t0);
  gn.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(gn); gn.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, freq, vol = 0.22, slideTo = null) {
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  const gn = ctx.createGain(); gn.gain.value = vol;
  src.connect(f); f.connect(gn); gn.connect(master);
  src.start();
}

export function playCue(name) {
  if (!ctx) return;
  switch (name) {
    case 'start': tone(392, 0.14, 'triangle', 0.18); tone(587, 0.2, 'triangle', 0.18, null, 0.13); break;
    case 'drop': noiseBurst(1.15, 1500, 0.3, 320); break;
    case 'hit': noiseBurst(0.7, 500, 0.3, 160); tone(523, 0.16, 'triangle', 0.16, null, 0.1); break;
    case 'fireout': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.18, null, i * 0.11)); break;
    case 'miss': tone(220, 0.3, 'sine', 0.14, 164); break;
    case 'denied': tone(185, 0.16, 'square', 0.07); tone(185, 0.16, 'square', 0.07, null, 0.2); break;
    case 'scoop': noiseBurst(0.9, 900, 0.24, 1900); tone(440, 0.18, 'triangle', 0.14, null, 0.55); break;
    case 'gate': tone(880, 0.12, 'sine', 0.16); tone(1318, 0.2, 'sine', 0.14, null, 0.1); break;
    case 'landed': [392, 523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.17, null, i * 0.14)); break;
    case 'crash': noiseBurst(1.4, 240, 0.42, 60); tone(98, 1.1, 'sawtooth', 0.2, 49); break;
    default: break;
  }
}
