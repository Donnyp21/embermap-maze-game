// Procedural WebAudio: a low ambient pad for the gardens, and small
// synthesized chimes, thuds and fanfares for every event. No audio files.

export function makeAudio() {
  return { ctx: null, master: null, muted: false, padNodes: [] };
}

/** Browsers want a user gesture first; call from the first click or key. */
export function wakeAudio(audio) {
  if (audio.ctx) { if (audio.ctx.state === "suspended") audio.ctx.resume(); return; }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  audio.ctx = new Ctor();
  audio.master = audio.ctx.createGain();
  audio.master.gain.value = audio.muted ? 0 : 0.55;
  audio.master.connect(audio.ctx.destination);
  startAmbientPad(audio);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.55;
  return audio.muted;
}

function startAmbientPad(audio) {
  const ctx = audio.ctx;
  const padGain = ctx.createGain();
  padGain.gain.value = 0.045;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 520;
  padGain.connect(filter).connect(audio.master);
  // A slow minor drone: root, fifth, and a drifting octave.
  for (const [freq, detune] of [[110, 0], [164.8, 4], [220, -5], [261.6, 3]]) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    osc.detune.value = detune;
    osc.connect(padGain);
    osc.start();
    audio.padNodes.push(osc);
  }
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 160;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();
}

function tone(audio, { freq, end, type = "sine", seconds = 0.18, volume = 0.2, delay = 0 }) {
  if (!audio.ctx) return;
  const ctx = audio.ctx;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), t0 + seconds);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(gain).connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

export const sfx = {
  ember(audio) { tone(audio, { freq: 1320, end: 1760, seconds: 0.09, volume: 0.07 }); },
  flask(audio) {
    tone(audio, { freq: 620, end: 940, type: "triangle", seconds: 0.16, volume: 0.14 });
    tone(audio, { freq: 1240, seconds: 0.12, volume: 0.06, delay: 0.07 });
  },
  key(audio) {
    [880, 1108.7, 1318.5, 1760].forEach((f, i) =>
      tone(audio, { freq: f, type: "triangle", seconds: 0.34, volume: 0.16, delay: i * 0.09 }));
  },
  brazier(audio) {
    tone(audio, { freq: 392, type: "triangle", seconds: 0.5, volume: 0.16 });
    tone(audio, { freq: 587.3, seconds: 0.5, volume: 0.1, delay: 0.12 });
  },
  caught(audio) {
    tone(audio, { freq: 150, end: 55, type: "square", seconds: 0.4, volume: 0.2 });
    tone(audio, { freq: 90, end: 45, seconds: 0.55, volume: 0.24, delay: 0.05 });
  },
  wardenSpotsYou(audio) {
    tone(audio, { freq: 233, end: 466, type: "sawtooth", seconds: 0.22, volume: 0.06 });
  },
  gateOpens(audio) {
    [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) =>
      tone(audio, { freq: f, type: "triangle", seconds: 0.7, volume: 0.17, delay: i * 0.13 }));
    tone(audio, { freq: 130.8, seconds: 1.4, volume: 0.16 });
  },
  gateSealed(audio) {
    tone(audio, { freq: 196, end: 147, type: "square", seconds: 0.25, volume: 0.1 });
  },
  levelComplete(audio) {
    [659.3, 784, 987.8, 1318.5].forEach((f, i) =>
      tone(audio, { freq: f, type: "triangle", seconds: 0.55, volume: 0.16, delay: i * 0.12 }));
  },
  gameOver(audio) {
    [392, 349.2, 293.7, 196].forEach((f, i) =>
      tone(audio, { freq: f, type: "triangle", seconds: 0.8, volume: 0.16, delay: i * 0.26 }));
  },
  click(audio) { tone(audio, { freq: 740, seconds: 0.06, volume: 0.08 }); },
  step(audio) { tone(audio, { freq: 180 + Math.random() * 40, end: 120, seconds: 0.05, volume: 0.025 }); },
};
