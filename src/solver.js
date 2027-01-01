import { LEVELS, PLATE_COLS, PLATE_ROWS, gearRadiusUnits } from './levels.js';

const STORAGE_KEY = 'caliber_horology_records_v1';

export class CaliberEngine {
  constructor(audio, callbacks = {}) {
    this.audio = audio;
    this.cb = callbacks;

    this.mode = 'campaign'; // 'campaign' | 'sandbox'
    this.phase = 'title'; // 'title' | 'playing' | 'won'
    this.levelIdx = 0;

    this.selectedLayer = 0; // 0 = Brass Lower, 1 = Silver Upper
    this.selectedTeeth = 8; // 8, 12, 16, 24, or 0 (Lift/Erase)
    this.hoverCell = null; // { gx, gy }

    // All gears currently on movement plate:
    // { id, gx, gy, teeth, layer, fixed, role: 'mainspring'|'target'|'player', targetRpm?, label?, rpm, angle, phaseOffset, jammed, locked }
    this.gears = [];
    this.jammed = false;
    this.solvedBannerShown = false;

    this.time = 0;
    this.tickAccum = 0;
    this.jamShake = 0;

    this.records = this._loadRecords();
    this._loadLevel(0, false);
  }

  _loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return { solved: p.solved || {} };
      }
    } catch (_) {
      // Ignore storage errors
    }
    return { solved: {} };
  }

  _saveRecords() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
    } catch (_) {
      // Ignore storage errors
    }
  }

  startCampaign(idx = 0) {
    this.audio.unlock();
    this.mode = 'campaign';
    this._loadLevel(idx, true);
  }

  startSandbox() {
    this.audio.unlock();
    this.mode = 'sandbox';
    this.phase = 'playing';
    this.solvedBannerShown = false;
    this.gears = [
      {
        id: 'main',
        gx: 8,
        gy: 5,
        teeth: 16,
        layer: 0,
        fixed: true,
        role: 'mainspring',
        rpm: 60,
        baseRpm: 60,
        angle: 0,
        phaseOffset: 0,
        jammed: false,
        locked: false,
      },
    ];
    this.solveTrain();
    this._notify();
  }

  _loadLevel(idx, enterPlay = true) {
    this.levelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
    const lvl = LEVELS[this.levelIdx];
    this.solvedBannerShown = false;
    this.phase = enterPlay ? 'playing' : 'title';

    const list = [
      {
        id: 'main',
        gx: lvl.mainspring.gx,
        gy: lvl.mainspring.gy,
        teeth: lvl.mainspring.teeth,
        layer: lvl.mainspring.layer,
        fixed: true,
        role: 'mainspring',
        rpm: lvl.mainspring.rpm,
        baseRpm: lvl.mainspring.rpm,
        angle: 0,
        phaseOffset: 0,
        jammed: false,
        locked: false,
      },
    ];

    lvl.targets.forEach((t, i) => {
      list.push({
        id: `target-${i}`,
        gx: t.gx,
        gy: t.gy,
        teeth: t.teeth,
        layer: t.layer,
        fixed: true,
        role: 'target',
        targetRpm: t.targetRpm,
        label: t.label,
        rpm: 0,
        angle: 0,
        phaseOffset: 0,
        jammed: false,
        locked: false,
      });
    });

    this.gears = list;
    this.solveTrain();
    this._notify();
  }

  selectLevel(idx) {
    this.audio.unlock();
    this.mode = 'campaign';
    this._loadLevel(idx, true);
  }

  nextLevel() {
    this.selectLevel((this.levelIdx + 1) % LEVELS.length);
  }

  clearPlacedGears() {
    this.audio.unlock();
    this.gears = this.gears.filter((g) => g.fixed);
    this.solvedBannerShown = false;
    if (this.phase === 'won') this.phase = 'playing';
    this.audio.playRemoveGear();
    this.solveTrain();
    this._notify();
  }

  setLayer(layer) {
    this.selectedLayer = layer === 1 ? 1 : 0;
    this._notify();
  }

  setTeeth(teeth) {
    this.selectedTeeth = teeth;
    this._notify();
  }

  canPlaceGear(gx, gy, teeth, layer) {
    if (gx < 1 || gy < 1 || gx >= PLATE_COLS - 1 || gy >= PLATE_ROWS - 1) {
      return { ok: false, reason: 'Edge of case' };
    }
    const rNew = gearRadiusUnits(teeth);
    // Keep outer rim inside case bounds
    if (gx - rNew < -0.1 || gx + rNew > PLATE_COLS - 0.9 || gy - rNew < -0.1 || gy + rNew > PLATE_ROWS - 0.9) {
      return { ok: false, reason: 'Hits bezel' };
    }

    let meshesCount = 0;
    let coaxExists = false;
    for (const g of this.gears) {
      const dist = Math.hypot(g.gx - gx, g.gy - gy);
      if (g.layer === layer) {
        if (dist < 0.01) {
          return { ok: false, reason: 'Occupied' };
        }
        const sumR = rNew + gearRadiusUnits(g.teeth);
        if (dist < sumR - 0.04) {
          return { ok: false, reason: 'Overlap' };
        }
        if (Math.abs(dist - sumR) <= 0.05) {
          meshesCount += 1;
        }
      } else if (dist < 0.01) {
        coaxExists = true;
      }
    }
    return { ok: true, meshesCount, coaxExists };
  }

  interactCell(gx, gy, forceRemove = false) {
    if (this.phase === 'title') return;
    this.audio.unlock();

    if (forceRemove || this.selectedTeeth === 0) {
      // Remove player gear on selected layer first; fallback to other layer on same arbor
      let idx = this.gears.findIndex((g) => !g.fixed && g.gx === gx && g.gy === gy && g.layer === this.selectedLayer);
      if (idx < 0) {
        idx = this.gears.findIndex((g) => !g.fixed && g.gx === gx && g.gy === gy);
      }
      if (idx >= 0) {
        this.gears.splice(idx, 1);
        this.audio.playRemoveGear();
        if (this.phase === 'won') this.phase = 'playing';
        this.solveTrain();
        this._notify();
      }
      return;
    }

    // Clicking an existing player gear on active layer lifts it for fast 1-click editing!
    const existingIdx = this.gears.findIndex(
      (g) => !g.fixed && g.gx === gx && g.gy === gy && g.layer === this.selectedLayer,
    );
    if (existingIdx >= 0) {
      const prev = this.gears[existingIdx];
      this.gears.splice(existingIdx, 1);
      if (prev.teeth === this.selectedTeeth) {
        this.audio.playRemoveGear();
        if (this.phase === 'won') this.phase = 'playing';
        this.solveTrain();
        this._notify();
        return;
      }
      // Replace with newly selected tooth size if it fits!
      const chk = this.canPlaceGear(gx, gy, this.selectedTeeth, this.selectedLayer);
      if (!chk.ok) {
        this.gears.splice(existingIdx, 0, prev);
        this.audio.playJamClunk();
        return;
      }
    }

    const check = this.canPlaceGear(gx, gy, this.selectedTeeth, this.selectedLayer);
    if (!check.ok) {
      this.audio.playJamClunk();
      return;
    }

    this.gears.push({
      id: `p-${Math.random().toString(36).slice(2, 8)}`,
      gx,
      gy,
      teeth: this.selectedTeeth,
      layer: this.selectedLayer,
      fixed: false,
      role: 'player',
      rpm: 0,
      angle: 0,
      phaseOffset: 0,
      jammed: false,
      locked: false,
    });

    this.audio.playPlaceGear(this.selectedTeeth, this.selectedLayer);
    this.solveTrain();

    if (this.jammed) {
      this.audio.playJamClunk();
      this.jamShake = 0.25;
    }

    this._checkWin();
    this._notify();
  }

  solveTrain() {
    // Reset dynamic kinematic state
    for (const g of this.gears) {
      g.rpm = 0;
      g.jammed = false;
      g.locked = false;
      g.visited = false;
      g.phaseOffset = 0;
    }
    this.jammed = false;

    const main = this.gears.find((g) => g.role === 'mainspring');
    if (!main) return;

    main.rpm = main.baseRpm;
    main.visited = true;
    main.phaseOffset = 0;

    // Exact BFS propagation across both same-layer meshing & cross-layer coaxial shafts
    const queue = [main];
    let head = 0;
    const jammedSet = new Set();

    while (head < queue.length) {
      const a = queue[head++];
      for (const b of this.gears) {
        if (b === a) continue;
        const dx = b.gx - a.gx;
        const dy = b.gy - a.gy;
        const dist = Math.hypot(dx, dy);

        let coupled = false;
        let expectedRpm = 0;
        let expectedPhase = 0;

        if (a.layer !== b.layer && dist < 0.01) {
          // Coaxial compound pinion on same ruby arbor -> identical RPM & direction!
          coupled = true;
          expectedRpm = a.rpm;
          expectedPhase = a.phaseOffset;
        } else if (a.layer === b.layer) {
          const sumR = gearRadiusUnits(a.teeth) + gearRadiusUnits(b.teeth);
          if (Math.abs(dist - sumR) <= 0.05) {
            coupled = true;
            expectedRpm = -a.rpm * (a.teeth / b.teeth);
            // Exact tooth-to-valley phase alignment at contact angle phi
            const phi = Math.atan2(dy, dx);
            expectedPhase = phi + Math.PI + Math.PI / b.teeth - (a.teeth / b.teeth) * (a.phaseOffset - phi);
          }
        }

        if (!coupled) continue;

        if (!b.visited) {
          b.visited = true;
          b.rpm = expectedRpm;
          b.phaseOffset = expectedPhase;
          queue.push(b);
        } else if (Math.abs(b.rpm - expectedRpm) > 0.08) {
          // Mechanical speed or direction conflict -> gear train binds!
          this.jammed = true;
          jammedSet.add(a);
          jammedSet.add(b);
        }
      }
    }

    if (this.jammed) {
      for (const g of this.gears) {
        if (g.visited || jammedSet.has(g)) {
          g.jammed = true;
          g.rpm = 0;
        }
      }
    }

    // Evaluate target escapement lock
    for (const g of this.gears) {
      if (g.role === 'target') {
        g.locked = !this.jammed && Math.abs(g.rpm - g.targetRpm) < 0.12;
      }
    }
  }

  _checkWin() {
    if (this.mode !== 'campaign' || this.jammed) return;
    const targets = this.gears.filter((g) => g.role === 'target');
    if (targets.length > 0 && targets.every((t) => t.locked)) {
      const lvl = LEVELS[this.levelIdx];
      const placed = this.gears.filter((g) => !g.fixed).length;
      const prev = this.records.solved[lvl.id];
      if (!prev || placed < prev) {
        this.records.solved[lvl.id] = placed;
        this._saveRecords();
      }
      if (!this.solvedBannerShown) {
        this.solvedBannerShown = true;
        this.phase = 'won';
        this.audio.playCertifyChime();
        if (this.cb.onWin) {
          this.cb.onWin({
            level: lvl,
            placed,
            par: lvl.par,
          });
        }
      }
    }
  }

  dismissWinToInspect() {
    if (this.phase === 'won') {
      this.phase = 'playing';
      this._notify();
    }
  }

  update(dt) {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.time += cdt;

    if (this.jamShake > 0) {
      this.jamShake = Math.max(0, this.jamShake - cdt);
    }

    // Advance phase-locked rotation smoothly (visual speed scaled cleanly so 60 RPM = 0.5 rev/s readable!)
    const visualFactor = 0.5;
    for (const g of this.gears) {
      if (g.jammed || Math.abs(g.rpm) < 0.01) continue;
      // Compute absolute angle from mainspring time + exact tooth phase offset so teeth NEVER drift apart!
      const omegaRadPerSec = (g.rpm / 60) * Math.PI * 2 * visualFactor;
      g.angle = g.phaseOffset + omegaRadPerSec * this.time;
    }

    // Subtle mechanical escapement tick-tock synced to running chronometer
    if (this.phase === 'playing' && !this.jammed) {
      const activeTargets = this.gears.filter((g) => g.role === 'target' && Math.abs(g.rpm) > 0.1);
      const tickRate = activeTargets.length > 0 ? Math.min(6, Math.max(2, Math.abs(activeTargets[0].rpm) / 20)) : 2.5;
      this.tickAccum += cdt * tickRate;
      if (this.tickAccum >= 1) {
        this.tickAccum -= 1;
        this.audio.playTick();
      }
    }
  }

  _notify() {
    if (this.cb.onStateChange) this.cb.onStateChange(this.getHUDState());
  }

  getHUDState() {
    const lvl = LEVELS[this.levelIdx];
    const targets = this.gears.filter((g) => g.role === 'target');
    const lockedCount = targets.filter((t) => t.locked).length;
    const placedCount = this.gears.filter((g) => !g.fixed).length;
    return {
      mode: this.mode,
      phase: this.phase,
      levelIdx: this.levelIdx,
      level: lvl,
      levels: LEVELS,
      selectedLayer: this.selectedLayer,
      selectedTeeth: this.selectedTeeth,
      placedCount,
      jammed: this.jammed,
      targets,
      lockedCount,
      allSolved: targets.length > 0 && lockedCount === targets.length && !this.jammed,
      records: this.records,
    };
  }
}
