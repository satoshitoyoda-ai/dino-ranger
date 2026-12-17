// Synthesized Web Audio (ported from v2.1): deep roars with reverb, footsteps, engine, music loop, ranger radio.
import { rnd, clamp } from './util.js';

let detail = false;
let S = null, ACTf = () => true, rootf = () => 45;
export function audioBind(settings, act, root) { S = settings; ACTf = act; rootf = root; }

export let AC = null;
let master, sfxG, musG, ambG, revIn, NB = null, eng = null, rainG = null;
function impulse(sec) { const n = Math.floor(AC.sampleRate * sec), b = AC.createBuffer(2, n, AC.sampleRate); for (let c = 0; c < 2; c++) { const a = b.getChannelData(c); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); } return b; }
function noiseBuf() { if (!NB) { NB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const a = NB.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; } return NB; }
export function audioInit() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  if (AC) { if (AC.state !== 'running') AC.resume().catch(() => {}); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  AC = new C();
  master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);
  const eq = AC.createBiquadFilter(); eq.type = 'lowshelf'; eq.frequency.value = 170; eq.gain.value = 8;
  const comp = AC.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
  eq.connect(comp); comp.connect(master);
  sfxG = AC.createGain(); sfxG.gain.value = 0.6; sfxG.connect(eq);
  musG = AC.createGain(); musG.gain.value = 0.0001; musG.connect(eq);
  revIn = AC.createGain(); const conv = AC.createConvolver(); conv.buffer = impulse(2.6); const revOut = AC.createGain(); revOut.gain.value = 0.3; revIn.connect(conv); conv.connect(revOut); revOut.connect(comp);
  ambG = AC.createGain(); ambG.gain.value = 0.0001; ambG.connect(master);
  const b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start(0);
  const o1 = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
  o1.type = 'sawtooth'; o1.frequency.value = 28; o2.type = 'square'; o2.frequency.value = 42; f.type = 'lowpass'; f.frequency.value = 200; g.gain.value = 0.0001;
  o1.connect(f); o2.connect(f); f.connect(g); g.connect(sfxG); o1.start(); o2.start(); eng = { o1, o2, g };
  const n = AC.createBufferSource(); n.buffer = noiseBuf(); n.loop = true; const nf = AC.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 3200; nf.Q.value = 0.6;
  const ng = AC.createGain(); ng.gain.value = 0.02; n.connect(nf); nf.connect(ng); ng.connect(ambG); n.start(); wind = { f: nf, g: ng };
  // rain hiss (volume follows the weather)
  const rn = AC.createBufferSource(); rn.buffer = noiseBuf(); rn.loop = true; const rf = AC.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 2600; const rh = AC.createBiquadFilter(); rh.type = 'highpass'; rh.frequency.value = 300;
  rainG = AC.createGain(); rainG.gain.value = 0.0001; rn.connect(rf); rf.connect(rh); rh.connect(rainG); rainG.connect(master); rn.start(AC.currentTime + 0.37);
}
export function setRain(v) { if (rainG) rainG.gain.setTargetAtTime(S.sound ? 0.0001 + v * 0.16 : 0.0001, AC.currentTime, 0.5); }
export function tone(f, dur, type = 'sine', vol = 0.3, f2 = null, delay = 0, dest) {
  if (!AC || !S.sound) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || sfxG); o.start(t); o.stop(t + dur + 0.05);
}
export function noise(dur, vol = 0.2, freq = 1000, delay = 0, type = 'bandpass', q = 1.2) {
  if (!AC || !S.sound) return;
  const t = AC.currentTime + delay, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxG); s.start(t); s.stop(t + dur + 0.05);
}
function filtered(type, f1, f2, dur, vol, ff, q, vib, vibAmt, delay = 0) {
  if (!AC || !S.sound) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), fl = AC.createBiquadFilter(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  if (vib) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = vib; lg.gain.value = vibAmt; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1); }
  fl.type = 'bandpass'; fl.frequency.value = ff; fl.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.06); g.gain.setValueAtTime(vol, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(fl); fl.connect(g); g.connect(sfxG); g.connect(revIn); o.start(t); o.stop(t + dur + 0.1);
}
function roar(sz, vol, dur) {
  if (!AC || !S.sound) return;
  const t = AC.currentTime;
  const s = AC.createBufferSource(); s.buffer = noiseBuf(); s.loop = true; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
  f.frequency.setValueAtTime(600 / sz, t); f.frequency.linearRampToValueAtTime(850 / sz, t + dur * 0.25); f.frequency.exponentialRampToValueAtTime(130 / sz, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.18); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxG); g.connect(revIn); s.start(t); s.stop(t + dur + 0.1);
  filtered('sawtooth', 92 / sz, 34 / sz, dur, vol * 0.9, 240, 0.7, 22, 14 / sz);
  filtered('triangle', 205 / sz, 87 / sz, dur * 0.82, vol * 0.55, 230 / sz, 0.8, 8, 6, 0.09);
  tone(46 / sz, dur, 'sine', vol * 0.9, 28 / sz);
}
let lastDing = 0, nextStep = 0;
export const sfx = {
  rapid() { tone(420, 0.085, 'triangle', 0.17, 145); noise(0.055, 0.13, 2550); },
  spread() { tone(128, 0.24, 'sine', 0.43, 45); noise(0.22, 0.32, 960, 0, 'lowpass', 0.7); noise(0.13, 0.2, 1700, 0.045); if (detail) tone(260, 0.095, 'triangle', 0.15, 114, 0.21); },
  launch() { tone(110, 0.35, 'sine', 0.4, 48); noise(0.33, 0.26, 690); if (detail) tone(240, 0.36, 'triangle', 0.13, 680, 0.045); },
  boom() { tone(75, 0.95, 'sine', 0.5, 30); noise(0.98, 0.36, 370, 0, 'lowpass', 0.7); tone(392, 0.8, 'sine', 0.09, 196, 0.08); if (detail) tone(587, 0.86, 'sine', 0.065, 294, 0.16); },
  thunder() { const d = 0.3 + Math.random() * 0.6; noise(2.6, 0.5, 140, d, 'lowpass', 0.6); tone(38, 2.2, 'sine', 0.35, 26, d); noise(0.4, 0.25, 900, d, 'bandpass', 0.5); },
  hurt() { tone(55, 0.5, 'sine', 0.7, 28); noise(0.25, 0.45, 600, 0, 'bandpass', 0.8); noise(0.12, 0.3, 2500, 0.02, 'bandpass', 1.2); tone(220, 0.18, 'sawtooth', 0.06, 110, 0.03); },
  heart() { tone(48, 0.16, 'sine', 0.35, 36); tone(44, 0.16, 'sine', 0.28, 34, 0.22); },
  mg() { tone(135, 0.068, 'triangle', 0.23, 55); noise(0.065, 0.24, 1120, 0, 'bandpass', 0.8); tone(640, 0.035, 'triangle', 0.065, 405, 0.024); },
  npc() { tone(170, 0.1, 'sine', 0.1, 60); noise(0.06, 0.05, 2200, 0, 'highpass', 0.7); },
  dart() { tone(196, 0.17, 'sine', 0.34, 55); noise(0.12, 0.21, 1950); tone(880, 0.19, 'sine', 0.07, 420, 0.028); },
  thunk(head) { tone(164, 0.15, 'sine', 0.24, 74); noise(0.075, 0.12, 710, 0, 'lowpass', 1); tone(head ? 784 : 523, 0.26, 'sine', 0.085, null, 0.025); },
  miss() { tone(90, 0.1, 'sine', 0.15, 50); noise(0.14, 0.12, 400, 0, 'lowpass', 0.7); },
  bump() { tone(58, 0.55, 'sine', 0.6, 26); noise(0.45, 0.4, 170, 0, 'lowpass', 0.7); },
  bite() { noise(0.12, 0.35, 900, 0, 'bandpass', 1.5); tone(70, 0.3, 'sine', 0.5, 35); },
  step(v, mass) {
    if (!AC || !S.sound || AC.currentTime < nextStep) return;
    const size = clamp(mass / 4, 0, 1), pitch = 128 - size * 76;
    nextStep = AC.currentTime + (mass < 1.6 ? 0.105 : 0.055);
    tone(pitch, 0.12 + size * 0.23, 'sine', v, pitch * 0.56);
    noise(0.08 + size * 0.12, v * 0.52, 1050 - size * 820, 0.012, 'lowpass', 0.85);
  },
  fall(big) { tone(big ? 44 : 62, big ? 1.0 : 0.55, 'sine', 0.65, 24); noise(big ? 1.4 : 0.7, big ? 0.45 : 0.28, 130, 0.02, 'lowpass', 0.8); },
  ding() { if (!AC || AC.currentTime - lastDing < 0.07) return; lastDing = AC.currentTime; tone(1568, 0.1, 'triangle', 0.05); tone(2093, 0.12, 'triangle', 0.04, null, 0.05); },
  sleepy(big) {
    const f = big ? 262 : 523;
    tone(f * 1.5, 0.55, 'sine', 0.12, null, 0);
    tone(f, 0.85, 'sine', 0.11, null, 0.19);
    if (detail) tone(f * 2, 0.62, 'sine', 0.043, null, 0.34);
  },
  fanfare() { const n = [392, 523, 659, 784]; n.forEach((f, i) => filtered('sawtooth', f, f, 0.3, 0.09, 1400, 0.7, 5, 3, i * 0.14)); filtered('sawtooth', 1047, 1047, 0.8, 0.09, 1600, 0.7, 5, 4, 0.58); filtered('sawtooth', 784, 784, 0.8, 0.07, 1400, 0.7, 5, 3, 0.58); },
  ui() { tone(520, 0.06, 'square', 0.05); },
  bird(level) { const b = habitat[level][3] * rnd(0.93, 1.09); for (let i = 0; i < 3; i++) tone(b + rnd(-200, 300), 0.14, 'sine', 0.018, b * rnd(1.1, 1.3), i * 0.11, ambG); },
};
// Calls use the same family as before, with a pitch and cadence for each animal.
const calls = {
  compy: [1060, 0.18], raptor: [650, 0.31], alphaRaptor: [365, 0.46], dilo: [820, 0.39],
  ptera: [720, 0.28], quetzal: [440, 0.44], para: [205, 0.88], apato: [110, 1.42],
  pachy: [175, 0.52], carno: [116, 0.75], anky: [103, 0.62], trike: [92, 0.85], stego: [81, 1.04],
  bigStego: [67, 1.38], bigTrike: [73, 1.25], frostTrike: [78, 1.34],
  spino: [86, 1.68], bigSpino: [77, 1.86], rex: [70, 1.98], kingRex: [61, 2.12], shadowRex: [66, 1.86],
};
let nextCall = 0;
export function cry(kind, mul = 1, species, preview = false) {
  if (!AC || !S.sound) return;
  // One voice per volley, even when six pellets land together.
  if (!preview && mul < 1 && AC.currentTime < nextCall) return;
  const [f, dur] = calls[species] || [110, 0.8], gentle = !ACTf(), g = (gentle ? 0.36 : 1) * mul;
  nextCall = AC.currentTime + Math.min(0.45, dur * 0.35);
  if (kind === 'screech' || kind === 'squawk') {
    const peak = f * (kind === 'squawk' ? 1.16 : 1.48);
    tone(f, dur * 0.68, 'sine', 0.115 * g, peak);
    filtered('triangle', peak, f * 0.72, dur, 0.105 * g, f, 1.4, 0, 0, dur * 0.4);
    if (!gentle) noise(dur, 0.065 * g, f * 3.2, 0.03, 'bandpass', 1.3);
  } else if (gentle || kind === 'hoot') {
    // Gentle giants hum a quiet descending interval instead of growling.
    const root = Math.max(128, f);
    filtered('triangle', root * 1.5, root, dur * 0.78, 0.14 * g, root * 1.4, 0.9, 4, 3);
    tone(root * 2, dur, 'sine', 0.085 * g, root * 1.5, dur * 0.26);
  } else if (kind === 'roar') {
    roar(92 / f, 0.23 * g, dur);
  } else {
    filtered('sawtooth', f * 1.22, f * 0.65, dur, 0.155 * g, f * 2.7, 1, 6, 4);
    tone(f, dur, 'sine', 0.19 * g, f * 0.56);
    if (detail) filtered('triangle', f * 2.4, f * 1.4, dur * 0.72, 0.1 * g, f * 2, 0.8, 0, 0, 0.08);
  }
}
// Wind centre frequency, wind gain, water gain and bird pitch, in mission order.
const habitat = [
  [840, 0.036, 0, 2250], [1150, 0.044, 0.064, 1820], [330, 0.065, 0, 960],
  [650, 0.04, 0.025, 1320], [450, 0.055, 0, 1600], [920, 0.035, 0, 2080],
  [580, 0.032, 0, 630], [1020, 0.04, 0.052, 1560], [510, 0.06, 0, 1130],
];
let wind, water, nextInsect = 0;
function landscape(level) {
  const [freq, gain, river] = habitat[level], t = AC.currentTime;
  const swell = Math.sin(t * (level === 7 ? 1.1 : 0.57));
  wind.f.frequency.setTargetAtTime(freq * (1 + swell * 0.2), t, 0.4);
  wind.g.gain.setTargetAtTime(gain * (1 + swell * 0.28), t, 0.4);
  if (detail && river && !water) {
    const n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
    n.buffer = noiseBuf(); n.loop = true; n.playbackRate.value = 0.82;
    f.type = 'bandpass'; f.frequency.value = 2350; f.Q.value = 0.55; g.gain.value = 0;
    n.connect(f); f.connect(g); g.connect(ambG); n.start(); water = { n, g };
  }
  if (water) {
    water.g.gain.setTargetAtTime(river * (1 + 0.32 * swell), t, 0.35);
    if (!detail || !river) { water.n.stop(t + 1.5); water = null; }
  }
  if (detail && t >= nextInsect && level !== 2 && level !== 4 && level !== 8) {
    nextInsect = t + (level === 6 ? 1.4 : 3.4) + 0.48 * swell;
    const f = 3660 + 260 * swell;
    for (let i = 0; i < 4; i++) tone(f, 0.07, 'sine', 0.006, f * 1.045, i * 0.09, ambG);
  }
}
// engine + ambience follow the jeep speed
export function audioTick(on, speedK, amb, level, rich) {
  detail = rich;
  if (!AC) return;
  if (amb) landscape(level);
  else if (water) { water.n.stop(AC.currentTime + 0.3); water = null; }
  eng.g.gain.setTargetAtTime(on ? 0.045 + 0.04 * clamp(speedK, 0, 1) : 0.0001, AC.currentTime, 0.2);
  eng.o1.frequency.setTargetAtTime(26 + speedK * 10, AC.currentTime, 0.3); eng.o2.frequency.setTargetAtTime(39 + speedK * 15, AC.currentTime, 0.3);
  ambG.gain.setTargetAtTime(amb ? 1 : 0.0001, AC.currentTime, 0.4);
}
export function ambOff() { if (AC) ambG.gain.setTargetAtTime(0.0001, AC.currentTime, 0.05); }

// music: original adventure loop (A minor, drums + bass + horn)
const midi = m => 440 * Math.pow(2, (m - 69) / 12);
const BASSP = [0, 0, 12, 0, 3, 0, 7, 5], CHORD = [0, 0, -4, -2], HORN = [12, null, 15, 17, 19, null, 17, 15, 12, null, 10, 12, 15, null, null, null];
const mus = { on: false, step: 0, next: 0, iv: null };
function mnote(f, dur, type, vol, t, cut) { const o = AC.createOscillator(), g = AC.createGain(), fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cut || 2000; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (type === 'sawtooth' ? 0.05 : 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(fl); fl.connect(g); g.connect(musG); o.start(t); o.stop(t + dur + 0.05); }
function drum(t, f1, f2, vol, dur) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(musG); o.start(t); o.stop(t + dur + 0.02); }
function hat(t, vol) { const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf(); f.type = 'highpass'; f.frequency.value = 6000; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); s.connect(f); f.connect(g); g.connect(musG); s.start(t); s.stop(t + 0.06); }
function musicTick() {
  if (!AC) return; const spb = 60 / 126 / 2, root = rootf();
  if (mus.next < AC.currentTime) mus.next = AC.currentTime + 0.05;
  while (mus.next < AC.currentTime + 0.3) {
    const i = mus.step, t = mus.next, bar = Math.floor(i / 8) % 4, ch = CHORD[bar];
    mnote(midi(root - 12 + ch + BASSP[i % 8]), spb * 0.9, 'sawtooth', 0.26, t, 320);
    if (i % 4 === 0) drum(t, 105, 36, 0.6, 0.35);
    if (i % 8 === 4) { drum(t, 220, 120, 0.25, 0.12); hat(t, 0.12); }
    hat(t, i % 2 ? 0.025 : 0.05);
    if (Math.floor(i / 32) % 2 === 1) { const h = HORN[i % 16]; if (h !== null) mnote(midi(root + 12 + h + ch), spb * 1.8, 'sawtooth', 0.09, t, 1500); }
    // Soft plucked answers and a sustained fifth behind the horn.
    if (detail) {
      if (i % 8 === 0) {
        mnote(midi(root + ch + 12), spb * 8, 'triangle', 0.085, t, 860);
        mnote(midi(root + ch + 19), spb * 7, 'sine', 0.06, t + 0.03, 1200);
      }
      if (i % 2 && i % 64 < 32) {
        const note = [19, 24, 27, 24, 19, 22, 24, 19][Math.floor(i / 2) % 8];
        mnote(midi(root + ch + note), spb * 2.3, 'triangle', 0.095, t + 0.025, 1800);
      }
    }
    mus.step++; mus.next += spb;
  }
}
export function musicStart() { if (!AC || !S.music || mus.on) return; mus.on = true; mus.next = AC.currentTime + 0.1; musG.gain.cancelScheduledValues(AC.currentTime); musG.gain.setTargetAtTime(0.26, AC.currentTime, 0.4); mus.iv = setInterval(musicTick, 60); }
export function musicStop() { if (!mus.on) return; mus.on = false; clearInterval(mus.iv); if (AC) musG.gain.setTargetAtTime(0.0001, AC.currentTime, 0.15); }

// ranger radio (device voice)
// Picks the most natural voice the device has (Premium / Enhanced / neural voices first, never the novelty voices)
// and speaks sentence by sentence with varied pitch and pace so it sounds less flat.
const NOVELTY = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Grandma|Grandpa|Rocko|Shelley|Flo|Eddy|Reed|Sandy/i;
let voiceCache = null;
export function englishVoices() {
  const vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
  return vs.filter(v => /^en/i.test(v.lang) && !NOVELTY.test(v.name)).sort((a, b) => voiceScore(b) - voiceScore(a));
}
function voiceScore(v) {
  let sc = 0; const n = v.name;
  if (/premium/i.test(n)) sc += 100; if (/enhanced|neural|natural|online/i.test(n)) sc += 80;
  if (/Ava|Zoe|Evan|Nathan|Samantha|Allison|Susan|Joelle|Noelle|Tom|Aaron|Nicky|Siri/i.test(n)) sc += 40;
  if (/Google US English/i.test(n)) sc += 35; if (/Microsoft (Aria|Jenny|Guy|Ana)/i.test(n)) sc += 45;
  if (/en[-_]US/i.test(v.lang)) sc += 10; if (/en[-_](GB|AU)/i.test(v.lang)) sc += 5;
  if (v.localService) sc += 3;   // works offline
  return sc;
}
function pickVoice() {
  if (voiceCache) return voiceCache;
  const list = englishVoices();
  voiceCache = (S.voiceName && list.find(v => v.name === S.voiceName)) || list[0] || null;
  return voiceCache;
}
export function resetVoice() { voiceCache = null; }
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => { voiceCache = null; };
// mood: 'alert' (warnings, boss), 'cheer' (praise), 'calm' (mission intro), default = radio chatter
const MOOD = { alert: [1.06, 1.08], cheer: [1.04, 1.16], calm: [0.94, 1.0], radio: [1.0, 1.04] };
export function say(text, interrupt = true, mood = 'radio', key = null) {
  if (!S.voice) return;
  // a grown-up's recording for this moment beats the computer voice
  if (key && REC[key] && AC) { const tts = window.speechSynthesis; if (!interrupt && (recSrc || (tts && tts.speaking))) return; if (tts) tts.cancel(); playRec(key).then(ok => { if (!ok) speak(text, mood); }).catch(() => speak(text, mood)); return; }
  if (!interrupt && (recSrc || (window.speechSynthesis && speechSynthesis.speaking))) return;
  if (interrupt) stopRec();
  speak(text, mood, interrupt);
}
function speak(text, mood = 'radio', interrupt = true) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  try {
    if (interrupt) speechSynthesis.cancel();
    const v = pickVoice(), [rate0, pitch0] = MOOD[mood] || MOOD.radio;
    const parts = String(text).match(/[^.!?]+[.!?]*/g) || [text];
    parts.forEach((p, i) => {
      const t = p.trim(); if (!t) return;
      const excl = /!$/.test(t), ques = /\?$/.test(t), short = t.split(' ').length <= 3;
      const u = new SpeechSynthesisUtterance(t); u.lang = v ? v.lang : 'en-US'; if (v) u.voice = v;
      // varied delivery: shouts quicker and higher, short calls punchier, later sentences settle a little
      u.rate = Math.min(1.25, rate0 * (excl ? 1.06 : 1) * (short ? 1.05 : 1) * (1 - i * 0.015) * (0.97 + Math.random() * 0.06));
      u.pitch = Math.min(1.4, pitch0 * (excl ? 1.08 : ques ? 1.05 : 0.98) * (0.96 + Math.random() * 0.08));
      u.volume = 1;
      speechSynthesis.speak(u);
    });
  } catch (e) {}
}

// ---------- recorded ranger lines: a grown-up's own voice, kept on this device (IndexedDB) ----------
export const LINES = [
  ['start', 'Mission start', 'Here we go, ranger! Dinosaurs ahead!'],
  ['boss', 'Big boss appears', 'Here comes the big one! Fire, fire, fire!'],
  ['angry', 'Boss gets angry', "It's getting angry! Keep firing!"],
  ['down', 'Boss beaten', 'Great shot, ranger! You did it!'],
  ['hurt', 'Jeep gets bitten', 'Ouch! Hang on tight!'],
  ['weather', 'Weather changes', 'Look at the weather! Watch closely!'],
  ['complete', 'Course complete', 'Mission complete! Great job, ranger!'],
  ['over', 'Out of energy', "Oh no! Let's try again!"],
  ['pick', 'Course picker', 'Pick a course, ranger!'],
  ['sleep', 'No missions left today', 'The dinosaurs are sleeping. See you tomorrow!'],
];
const REC = {};
let dbP = null;
function idb() { return dbP || (dbP = new Promise((res, rej) => { const r = indexedDB.open('dino-ranger-voice', 1); r.onupgradeneeded = () => r.result.createObjectStore('lines'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); }
async function store(mode, fn) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction('lines', mode); fn(t.objectStore('lines')); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
export async function loadRecordings() {
  try { const d = await idb(); await new Promise(res => { const c = d.transaction('lines', 'readonly').objectStore('lines').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { REC[cur.key] = { blob: cur.value }; cur.continue(); } else res(); }; c.onerror = () => res(); }); } catch (e) {}
  await Promise.all(LINES.map(([k]) => builtin(k)));
  return REC;
}
// built-in ranger voice (voice/<key>.mp3, made with a neural voice) fills any line without a grown-up's recording
async function builtin(k) {
  if (REC[k]) return;
  try { const r = await fetch('voice/' + k + '.mp3'); if (r.ok) { const blob = await r.blob(); if (!REC[k]) REC[k] = { blob, builtin: true }; } } catch (e) {}
}
export function hasRec(k) { return !!REC[k]; }
export function isMine(k) { return !!REC[k] && !REC[k].builtin; }
export async function saveRec(k, blob) { REC[k] = { blob }; try { await store('readwrite', s => s.put(blob, k)); } catch (e) {} }
export async function delRec(k) { delete REC[k]; try { await store('readwrite', s => s.delete(k)); } catch (e) {} await builtin(k); }
let recSrc = null;
async function recBuf(k) {
  const r = REC[k]; if (!r || !AC) return null;
  if (!r.buf) {
    const ab = await r.blob.arrayBuffer(); r.buf = await new Promise((res, rej) => AC.decodeAudioData(ab, res, rej));
    // trim the silence before and after the words
    const a = r.buf.getChannelData(0), sr = r.buf.sampleRate; let i0 = 0, i1 = a.length - 1;
    while (i0 < a.length && Math.abs(a[i0]) < 0.03) i0++; while (i1 > i0 && Math.abs(a[i1]) < 0.03) i1--;
    r.off = Math.max(0, i0 / sr - 0.06); r.dur = Math.max(0.2, Math.min(r.buf.duration - r.off, (i1 - i0) / sr + 0.2));
  }
  return r;
}
export function recBusy() { return !!recSrc; }
export function stopRec() { if (recSrc) { try { recSrc.stop(); } catch (e) {} recSrc = null; } }
export async function playRec(k) {
  if (!AC) audioInit(); if (!AC) return false;
  const r = await recBuf(k); if (!r) return false;
  stopRec(); const src = AC.createBufferSource(), g = AC.createGain(); g.gain.value = 1.5; src.buffer = r.buf; src.connect(g); g.connect(master);
  src.onended = () => { if (recSrc === src) recSrc = null; }; recSrc = src; src.start(0, r.off, r.dur); return true;
}
let mr = null, chunks = [], micStream = null;
export async function startRecording() {
  micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const mt = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
  mr = new MediaRecorder(micStream, mt ? { mimeType: mt } : undefined); chunks = [];
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); }; mr.start();
}
export function stopRecording() {
  return new Promise(res => {
    if (!mr) return res(null);
    const m = mr; mr = null;
    m.onstop = () => { const b = new Blob(chunks, { type: m.mimeType || 'audio/mp4' }); if (micStream) micStream.getTracks().forEach(t => t.stop()); micStream = null; res(b.size ? b : null); };
    m.stop();
  });
}
export function recording() { return !!mr; }
