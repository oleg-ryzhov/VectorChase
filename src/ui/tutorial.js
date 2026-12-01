// Tutorial overlay: an onboarding question on first launch, then short dismissable hints for each screen.
// The layer never blocks the game or the settings: only the hint card and the first question take clicks.
// Steps live in tutorialSteps.js. The choice and the hints already shown are kept in localStorage.

import { el, button, addStyle } from './dom.js';
import { ensureTheme } from './widgets.js';
import { STEPS } from './tutorialSteps.js';

export const TUTORIAL_KEY = 'vectorchase.tutorial';
const MARGIN = 12;

const STYLE = `
.tut-layer{position:fixed;inset:0;z-index:60;pointer-events:none;color:var(--vc-text);font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
.tut-layer[hidden],.tut-layer [hidden]{display:none!important}
.tut-layer button:focus-visible{outline:3px solid var(--vc-blue);outline-offset:2px}
.tut-ring{position:fixed;border:2px solid var(--vc-blue);border-radius:14px;box-shadow:0 0 0 4px rgba(77,163,255,.25),0 0 28px rgba(77,163,255,.55);transition:left .2s var(--vc-ease),top .2s var(--vc-ease),width .2s var(--vc-ease),height .2s var(--vc-ease);animation:tut-pulse 1.6s ease-in-out infinite}
@keyframes tut-pulse{50%{box-shadow:0 0 0 8px rgba(77,163,255,.12),0 0 36px rgba(77,163,255,.7)}}
.tut-card,.tut-ask{background:linear-gradient(180deg,#18223a,var(--vc-panel));border:1px solid var(--vc-edge);border-radius:14px;box-shadow:0 18px 60px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06);pointer-events:auto;animation:vc-rise .2s var(--vc-ease)}
.tut-card{position:fixed;width:300px;padding:14px 16px}
.tut-count{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--vc-blue)}
.tut-text{margin:6px 0 12px;font-size:15px}
.tut-row{display:flex;align-items:center;justify-content:space-between;gap:10px}
.tut-modal{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(5,8,14,.7);pointer-events:auto;animation:vc-fade .16s ease-out}
.tut-ask{width:min(420px,92vw);padding:22px}
.tut-ask h2{margin:0 0 8px;font-size:22px}
.tut-ask p{margin:0 0 18px;color:var(--vc-mute)}
.tut-ask .tut-row{flex-direction:column;align-items:stretch}
.tut-link{background:none;border:0;color:var(--vc-mute);font:inherit;font-size:13px;cursor:pointer;padding:6px 4px;border-radius:8px}
.tut-link:hover{color:#fff}
@media (prefers-reduced-motion:reduce){.tut-ring,.tut-card,.tut-ask,.tut-modal{animation:none;transition:none}}
`;

function load(storage) {
  try {
    const data = JSON.parse(storage?.getItem(TUTORIAL_KEY) ?? 'null');
    if (data && typeof data === 'object') {
      return {
        choice: data.choice === 'yes' || data.choice === 'no' ? data.choice : null,
        seen: data.seen && typeof data.seen === 'object' && !Array.isArray(data.seen) ? data.seen : {},
      };
    }
  } catch {
    /* damaged data: start again */
  }
  return { choice: null, seen: {} };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// onHold(true) is called while a hint that asks for slow motion is on screen, onHold(false) when it is gone.
export function createTutorial({ getStorage, onHold = () => {} }) {
  ensureTheme();
  addStyle(STYLE);
  const storage = getStorage();
  let state = load(storage);
  let queue = [];
  let index = 0;
  let active = false;
  let holding = false;

  const save = () => {
    try {
      storage?.setItem(TUTORIAL_KEY, JSON.stringify(state));
    } catch {
      /* storage is blocked: the choice lasts for this visit */
    }
  };

  const layer = el('div', 'tut-layer');
  layer.hidden = true;
  const ring = el('div', 'tut-ring');
  const card = el('div', 'tut-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Tutorial hint');
  const count = el('div', 'tut-count');
  const text = el('div', 'tut-text');
  const skip = button('Skip tutorial', 'tut-link');
  const got = button('Got it', 'vc-btn primary small');
  const row = el('div', 'tut-row');
  row.append(skip, got);
  card.append(count, text, row);

  const modal = el('div', 'tut-modal');
  const ask = el('div', 'tut-ask');
  ask.setAttribute('role', 'dialog');
  ask.setAttribute('aria-label', 'Tutorial');
  const yes = button('Yes, show me', 'vc-btn primary');
  const no = button('No, I am self-taught', 'vc-btn');
  const askRow = el('div', 'tut-row');
  askRow.append(yes, no);
  ask.append(el('h2', '', 'Do you want a quick tutorial?'), el('p', '', 'Short hints will show on each screen. You can still change every setting, and Settings has a button to replay them.'), askRow);
  modal.append(ask);
  layer.append(ring, card, modal);
  document.body.append(layer);

  function hold(value) {
    if (value === holding) return;
    holding = value;
    onHold(value);
  }

  function clear() {
    queue = [];
    index = 0;
    active = false;
    layer.hidden = true;
    ring.hidden = true;
    card.hidden = true;
    modal.hidden = true;
    hold(false);
  }

  function place() {
    const step = queue[index];
    if (!step) return;
    const target = step.target ? document.querySelector(step.target) : null;
    const r = target ? target.getBoundingClientRect() : null;
    const found = r !== null && r.width > 0 && r.height > 0;
    ring.hidden = !found;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let x = (vw - cw) / 2;
    let y = vh - ch - 48;
    if (found) {
      const pad = 6;
      ring.style.left = `${r.left - pad}px`;
      ring.style.top = `${r.top - pad}px`;
      ring.style.width = `${r.width + pad * 2}px`;
      ring.style.height = `${r.height + pad * 2}px`;
      x = clamp(r.left + r.width / 2 - cw / 2, MARGIN, vw - cw - MARGIN);
      if (r.bottom + MARGIN + ch <= vh) y = r.bottom + MARGIN;
      else if (r.top - MARGIN - ch >= 0) y = r.top - MARGIN - ch;
      else y = vh - ch - MARGIN;
    }
    card.style.left = `${Math.round(x)}px`;
    card.style.top = `${Math.round(Math.max(MARGIN, y))}px`;
  }

  function show() {
    const step = queue[index];
    if (!step) {
      clear();
      return;
    }
    layer.hidden = false;
    modal.hidden = true;
    card.hidden = false;
    count.textContent = `Tip ${index + 1} of ${queue.length}`;
    text.textContent = step.text;
    hold(step.slow === true);
    place();
  }

  function run(id) {
    const steps = STEPS[id];
    if (state.choice !== 'yes' || state.seen[id] || !steps) return;
    state.seen[id] = true; // marked when shown, so a hint that was interrupted does not keep coming back
    save();
    queue = steps;
    index = 0;
    active = true;
    show();
  }

  function choose(choice) {
    state.choice = choice;
    save();
    clear();
    if (choice === 'yes') run('menu');
  }

  got.addEventListener('click', () => {
    index += 1;
    show();
  });
  skip.addEventListener('click', () => choose('no'));
  yes.addEventListener('click', () => choose('yes'));
  no.addEventListener('click', () => choose('no'));
  window.addEventListener('resize', () => {
    if (active && !card.hidden) place();
  });
  // Enter takes the next hint when nothing else has the focus (so it never fires a menu button).
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Enter' || !active || card.hidden) return;
    const focused = document.activeElement;
    if (focused && focused !== document.body) return;
    e.preventDefault();
    got.click();
  });

  return {
    get isActive() {
      return active;
    },
    // Call whenever the screen in front changes ('menu', 'race', 'tuner', 'settings', 'pause', 'results', or null).
    screenChanged(id) {
      if (active) clear();
      if (!id) return;
      if (state.choice === null) {
        if (id !== 'menu') return;
        active = true;
        layer.hidden = false;
        card.hidden = true;
        ring.hidden = true;
        modal.hidden = false;
        return;
      }
      run(id);
    },
    // Turns the tutorial on and shows every hint again, one screen at a time as the screens come up.
    replay() {
      state = { choice: 'yes', seen: {} };
      save();
      clear();
    },
  };
}
