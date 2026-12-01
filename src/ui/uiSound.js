// Menu sounds made with the Web Audio API: no audio files. One shared instance; call install() once.
// Hover tick, click, confirm, error and race start. Quiet by design; volume follows the master volume.

let ctx = null;
let opts = { enabled: true, volume: 0.7 };
let lastHover = null;
let installed = false;

// name -> list of notes (freq in Hz, optional end freq for a glide, dur and at in seconds)
const SOUNDS = {
  hover: [{ freq: 1500, dur: 0.03, gain: 0.025 }],
  click: [{ freq: 620, end: 380, dur: 0.07, type: 'triangle', gain: 0.09 }],
  confirm: [
    { freq: 660, dur: 0.09, type: 'triangle', gain: 0.09 },
    { freq: 990, dur: 0.14, type: 'triangle', gain: 0.09, at: 0.07 },
  ],
  error: [{ freq: 200, end: 120, dur: 0.16, type: 'square', gain: 0.05 }],
  start: [
    { freq: 520, dur: 0.12, type: 'triangle', gain: 0.1 },
    { freq: 780, dur: 0.12, type: 'triangle', gain: 0.1, at: 0.1 },
    { freq: 1040, dur: 0.2, type: 'triangle', gain: 0.1, at: 0.2 },
  ],
};

function context(create) {
  if (!ctx && create) {
    const Ctx = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!Ctx) return null;
    try {
      ctx = new Ctx();
    } catch {
      return null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function note(c, { freq, end = freq, dur, type = 'sine', gain, at = 0 }) {
  const t = c.currentTime + at;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (end !== freq) osc.frequency.exponentialRampToValueAtTime(end, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(gain * opts.volume, 0.0002), t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const uiSound = {
  // { enabled, volume (0..1) }
  setOptions(next) {
    opts = { ...opts, ...next };
  },
  play(name) {
    const notes = SOUNDS[name];
    if (!notes || !opts.enabled || opts.volume <= 0) return;
    // Hover only sounds once a click has already made the audio context (browsers block it before that).
    const c = context(name !== 'hover');
    if (!c || (name === 'hover' && c.state !== 'running')) return;
    for (const n of notes) note(c, n);
  },
  install() {
    if (installed || typeof document === 'undefined') return;
    installed = true;
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const b = e.target.closest?.('button');
      if (!b || b.disabled) {
        lastHover = null;
        return;
      }
      if (b === lastHover) return;
      lastHover = b;
      uiSound.play('hover');
    }, true);
    document.addEventListener('click', (e) => {
      const b = e.target.closest?.('button');
      if (!b || b.disabled || b.classList.contains('mm-race')) return; // the race button has its own sound
      uiSound.play(b.classList.contains('primary') ? 'confirm' : 'click');
    }, true);
  },
};
