import { CaliberAudio } from './audio.js';
import { CaliberRenderer } from './renderer.js';
import { CaliberEngine } from './solver.js';

const canvas = document.getElementById('game-canvas');
const hudLevel = document.getElementById('hud-level');
const hudGears = document.getElementById('hud-gears');
const hudStatus = document.getElementById('hud-status');
const briefBanner = document.getElementById('brief-banner');

const solvedCountEl = document.getElementById('solved-count');
const levelListEl = document.getElementById('level-list');
const targetProgressEl = document.getElementById('target-progress');
const targetListEl = document.getElementById('target-list');

const titleOverlay = document.getElementById('title-overlay');
const winOverlay = document.getElementById('win-overlay');
const winTitle = document.getElementById('win-title');
const winCopy = document.getElementById('win-copy');
const winStats = document.getElementById('win-stats');

const btnBench = document.getElementById('btn-bench');
const btnMute = document.getElementById('btn-mute');
const btnClear = document.getElementById('btn-clear');
const btnStartCampaign = document.getElementById('btn-start-campaign');
const btnStartSandbox = document.getElementById('btn-start-sandbox');
const btnWinStay = document.getElementById('btn-win-stay');
const btnWinNext = document.getElementById('btn-win-next');

const layerLowerBtn = document.getElementById('layer-lower');
const layerUpperBtn = document.getElementById('layer-upper');
const toothBtns = Array.from(document.querySelectorAll('.tooth-btn'));

const ICON_SOUND_ON =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
const ICON_SOUND_OFF =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

const audio = new CaliberAudio();
const renderer = new CaliberRenderer(canvas);
let engine = null;

function syncUI(st) {
  if (!st) return;

  hudLevel.textContent = st.mode === 'sandbox' ? 'SANDBOX' : `${st.level.num} / VIII`;
  hudGears.textContent = String(st.placedCount);

  if (st.jammed) {
    hudStatus.textContent = 'JAMMED';
    hudStatus.style.color = '#ff8aa8';
  } else if (st.allSolved) {
    hudStatus.textContent = 'LOCKED';
    hudStatus.style.color = '#4cd495';
  } else {
    hudStatus.textContent = st.mode === 'sandbox' ? 'RUNNING' : 'MESHING';
    hudStatus.style.color = '';
  }

  btnBench.classList.toggle('active', st.mode === 'sandbox');

  // Brief banner at top of plate
  briefBanner.classList.remove('jammed', 'solved');
  if (st.jammed) {
    briefBanner.textContent = 'TRAIN JAMMED — CONFLICTING GEAR SPEED OR DIRECTION';
    briefBanner.classList.add('jammed');
  } else if (st.allSolved) {
    briefBanner.textContent = `CALIBER ${st.level.num} CERTIFIED · ALL ESCAPEMENTS LOCKED!`;
    briefBanner.classList.add('solved');
  } else if (st.mode === 'sandbox') {
    briefBanner.textContent = 'FREE HOROLOGY BENCH · MESH BRASS & SILVER COAXIAL TRAINS';
  } else {
    briefBanner.textContent = st.level.brief;
  }

  // Layer & Tooth dock state
  layerLowerBtn.classList.toggle('active', st.selectedLayer === 0);
  layerUpperBtn.classList.toggle('active', st.selectedLayer === 1);
  toothBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.teeth) === st.selectedTeeth);
  });

  // Left Commission List
  const solvedTotal = Object.keys(st.records.solved || {}).length;
  solvedCountEl.textContent = `${solvedTotal} / ${st.levels.length}`;
  levelListEl.innerHTML = '';
  st.levels.forEach((lvl, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `level-btn${st.mode === 'campaign' && idx === st.levelIdx ? ' active' : ''}`;
    const best = st.records.solved[lvl.id];
    btn.innerHTML = `
      <div>
        <div class="lvl-name">${lvl.name}</div>
        <div class="lvl-sub">${lvl.sub}</div>
      </div>
      <span class="lvl-check">${best ? '✓' : '·'}</span>
    `;
    btn.addEventListener('click', () => engine.selectLevel(idx));
    levelListEl.appendChild(btn);
  });

  // Right Target Dials Readout
  targetProgressEl.textContent = st.mode === 'sandbox' ? 'FREE' : `${st.lockedCount} / ${st.targets.length}`;
  if (st.mode === 'sandbox') {
    targetListEl.innerHTML =
      '<div class="tray-copy">Click any ruby arbor to build custom compound gear trains across Brass Lower and Silver Upper plates.</div>';
  } else {
    targetListEl.innerHTML = st.targets
      .map((t) => {
        const layerTxt = t.layer === 1 ? 'SILVER UPPER' : 'BRASS LOWER';
        const dir = t.targetRpm > 0 ? 'CW' : 'CCW';
        const cur = Math.abs(t.rpm) > 0.05 ? `${t.rpm > 0 ? '+' : ''}${Math.round(t.rpm)} RPM` : '0 RPM';
        return `
          <div class="target-card${t.locked ? ' locked' : ''}">
            <div class="tc-top">
              <span>${t.label} (${t.teeth}T)</span>
              <span>${layerTxt}</span>
            </div>
            <div class="tc-sub">
              <span>Now: <strong>${cur}</strong></span>
              <span>Goal: <strong>${t.targetRpm > 0 ? '+' : ''}${t.targetRpm} ${dir}</strong></span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  titleOverlay.classList.toggle('hidden', st.phase !== 'title');
  winOverlay.classList.toggle('hidden', st.phase !== 'won');
}

function showWin(payload) {
  winTitle.textContent = `${payload.level.name.toUpperCase()} LOCKED`;
  winCopy.textContent =
    payload.placed <= payload.par
      ? 'Master Watchmaker precision — certified at or under par gear count!'
      : 'All escapement dials run cleanly in sync with zero binding.';
  winStats.innerHTML = [
    ['Wheels Placed', String(payload.placed)],
    ['Watchmaker Par', `${payload.par} wheels`],
    ['Gear Binding', '0 Jams'],
  ]
    .map(([k, v]) => `<div class="win-row"><span>${k}</span><strong>${v}</strong></div>`)
    .join('');
}

engine = new CaliberEngine(audio, {
  onStateChange: (s) => {
    if (!engine) return;
    syncUI(s);
  },
  onWin: (p) => {
    if (!engine) return;
    showWin(p);
  },
});

syncUI(engine.getHUDState());

// Canvas pointer interactions
canvas.addEventListener('pointermove', (e) => {
  if (!engine) return;
  const rect = canvas.getBoundingClientRect();
  engine.hoverCell = renderer.pxToGrid(e.clientX - rect.left, e.clientY - rect.top);
});

canvas.addEventListener('pointerleave', () => {
  if (engine) engine.hoverCell = null;
});

canvas.addEventListener('pointerdown', (e) => {
  if (!engine || engine.phase === 'title') return;
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const cell = renderer.pxToGrid(e.clientX - rect.left, e.clientY - rect.top);
  if (!cell) return;
  engine.hoverCell = cell;
  engine.interactCell(cell.gx, cell.gy, e.button === 2);
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Dock & header controls
layerLowerBtn.addEventListener('click', () => engine.setLayer(0));
layerUpperBtn.addEventListener('click', () => engine.setLayer(1));
toothBtns.forEach((btn) => {
  btn.addEventListener('click', () => engine.setTeeth(Number(btn.dataset.teeth)));
});

btnStartCampaign.addEventListener('click', () => engine.startCampaign(0));
btnStartSandbox.addEventListener('click', () => engine.startSandbox());
btnBench.addEventListener('click', () => {
  if (engine.mode === 'sandbox') engine.startCampaign(engine.levelIdx);
  else engine.startSandbox();
});
btnClear.addEventListener('click', () => engine.clearPlacedGears());
btnWinStay.addEventListener('click', () => engine.dismissWinToInspect());
btnWinNext.addEventListener('click', () => engine.nextLevel());

btnMute.addEventListener('click', () => {
  audio.unlock();
  const muted = audio.toggleMute();
  btnMute.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (!engine) return;
  const k = e.key.toLowerCase();
  if (k === '1') engine.setTeeth(8);
  else if (k === '2') engine.setTeeth(12);
  else if (k === '3') engine.setTeeth(16);
  else if (k === '4') engine.setTeeth(24);
  else if (k === '0' || k === 'x' || e.key === 'Backspace') engine.setTeeth(0);
  else if (e.key === 'Tab') {
    e.preventDefault();
    engine.setLayer(engine.selectedLayer === 0 ? 1 : 0);
  } else if (k === 'r' && engine.phase !== 'title') {
    engine.clearPlacedGears();
  } else if (k === 'm') {
    audio.unlock();
    const muted = audio.toggleMute();
    btnMute.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
  }
});

const onResize = () => renderer.resize();
window.addEventListener('resize', onResize);
onResize();

// Debug / QA handle
window.__caliber = {
  getState: () => engine.getHUDState(),
  engine,
};

let lastTs = performance.now();
function loop(ts) {
  const dt = (ts - lastTs) / 1000;
  lastTs = ts;
  engine.update(dt);
  renderer.render(engine);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
