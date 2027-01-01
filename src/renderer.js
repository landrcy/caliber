import { PLATE_COLS, PLATE_ROWS, gearRadiusUnits } from './levels.js';

export class CaliberRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.w = 640;
    this.h = 460;
    this.gridStep = 36;
    this.ox = 20;
    this.oy = 20;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2.2, window.devicePixelRatio || 1);
    this.w = Math.max(280, Math.round(rect.width));
    this.h = Math.max(260, Math.round(rect.height));
    const cw = Math.round(this.w * this.dpr);
    const ch = Math.round(this.h * this.dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }

    const padX = 24;
    const padTop = 44;
    const padBot = 24;
    const stepX = (this.w - padX * 2) / (PLATE_COLS - 1);
    const stepY = (this.h - padTop - padBot) / (PLATE_ROWS - 1);
    this.gridStep = Math.max(14, Math.min(stepX, stepY));
    this.ox = (this.w - this.gridStep * (PLATE_COLS - 1)) * 0.5;
    this.oy = padTop + (this.h - padTop - padBot - this.gridStep * (PLATE_ROWS - 1)) * 0.5;
  }

  gridToPx(gx, gy) {
    return {
      x: this.ox + gx * this.gridStep,
      y: this.oy + gy * this.gridStep,
    };
  }

  pxToGrid(px, py) {
    const gx = Math.round((px - this.ox) / this.gridStep);
    const gy = Math.round((py - this.oy) / this.gridStep);
    if (gx < 0 || gy < 0 || gx >= PLATE_COLS || gy >= PLATE_ROWS) return null;
    return { gx, gy };
  }

  render(engine) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const shake = engine.jamShake > 0 ? Math.sin(engine.time * 90) * 3 : 0;
    ctx.translate(shake, 0);

    this._drawMovementPlate(ctx, engine);
    this._drawRubyArbors(ctx, engine);

    // Draw Lower Brass Plate (layer 0) first, then subtle bridge shadows, then Upper Silver Plate (layer 1)
    const lowerGears = engine.gears.filter((g) => g.layer === 0);
    const upperGears = engine.gears.filter((g) => g.layer === 1);

    for (const g of lowerGears) this._drawGear(ctx, g, engine);
    if (engine.hoverCell && engine.phase === 'playing' && engine.selectedLayer === 0 && engine.selectedTeeth > 0) {
      this._drawGhostGear(ctx, engine);
    }

    for (const g of upperGears) this._drawGear(ctx, g, engine);
    if (engine.hoverCell && engine.phase === 'playing' && engine.selectedLayer === 1 && engine.selectedTeeth > 0) {
      this._drawGhostGear(ctx, engine);
    }

    // Draw coaxially locked hub pins + crisp RPM badges on top so telemetry is never occluded
    this._drawCoaxialPins(ctx, engine);
    this._drawDialLabels(ctx, engine);

    ctx.restore();
  }

  _drawMovementPlate(ctx, engine) {
    const w = this.w;
    const h = this.h;
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    grad.addColorStop(0, '#2a2933');
    grad.addColorStop(0.62, '#1d1c23');
    grad.addColorStop(1, '#121116');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle Swiss Perlage (circular engine-turned overlapping watchmaker stipple rings)
    ctx.save();
    ctx.strokeStyle = 'rgba(242, 207, 126, 0.045)';
    ctx.lineWidth = 1;
    const pr = Math.max(18, this.gridStep * 0.85);
    for (let y = this.oy; y <= this.oy + (PLATE_ROWS - 1) * this.gridStep; y += pr * 1.35) {
      for (let x = this.ox; x <= this.ox + (PLATE_COLS - 1) * this.gridStep; x += pr * 1.35) {
        ctx.beginPath();
        ctx.arc(x, y, pr * 0.65, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Engraved brass movement inner border & 4 heat-blued steel screws
    const left = this.ox - this.gridStep * 0.55;
    const top = this.oy - this.gridStep * 0.55;
    const bw = (PLATE_COLS - 1) * this.gridStep + this.gridStep * 1.1;
    const bh = (PLATE_ROWS - 1) * this.gridStep + this.gridStep * 1.1;
    ctx.strokeStyle = engine.jammed ? 'rgba(207, 61, 99, 0.55)' : 'rgba(208, 162, 76, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left, top, bw, bh);

    // 4 heat-blued steel case screws
    const screws = [
      [left + 12, top + 12],
      [left + bw - 12, top + 12],
      [left + 12, top + bh - 12],
      [left + bw - 12, top + bh - 12],
    ];
    for (const [sx, sy] of screws) {
      ctx.fillStyle = '#3b6ca8';
      ctx.strokeStyle = '#9ec4f2';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#142338';
      ctx.beginPath();
      ctx.moveTo(sx - 3.2, sy - 1.5);
      ctx.lineTo(sx + 3.2, sy + 1.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawRubyArbors(ctx, engine) {
    // Draw subtle precision hairlines and ruby jewel bearings at interior arbors
    ctx.save();
    for (let gy = 1; gy < PLATE_ROWS - 1; gy++) {
      for (let gx = 1; gx < PLATE_COLS - 1; gx++) {
        const { x, y } = this.gridToPx(gx, gy);
        const isHover = engine.hoverCell && engine.hoverCell.gx === gx && engine.hoverCell.gy === gy;

        ctx.fillStyle = isHover ? 'rgba(242, 207, 126, 0.3)' : 'rgba(207, 61, 99, 0.28)';
        ctx.beginPath();
        ctx.arc(x, y, isHover ? 4.4 : 2.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isHover ? '#f2cf7e' : '#c83b5c';
        ctx.beginPath();
        ctx.arc(x, y, isHover ? 2.2 : 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawGear(ctx, g, engine) {
    const { x, y } = this.gridToPx(g.gx, g.gy);
    const pitchR = gearRadiusUnits(g.teeth) * this.gridStep;
    const mod = this.gridStep / 8;
    const outerR = pitchR + mod * 0.85;
    const rootR = Math.max(6, pitchR - mod * 0.95);
    const isUpper = g.layer === 1;

    ctx.save();
    ctx.translate(x, y);

    // Target escapement halo ring beneath wheel
    if (g.role === 'target') {
      ctx.strokeStyle = g.locked ? '#4cd495' : g.jammed ? '#cf3d63' : 'rgba(106, 162, 224, 0.65)';
      ctx.lineWidth = g.locked ? 3.2 : 2;
      ctx.setLineDash(g.locked ? [] : [5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, outerR + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (g.role === 'mainspring') {
      ctx.strokeStyle = 'rgba(242, 207, 126, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, outerR + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Soft cast shadow (stronger for Silver Upper Bridge layer so depth reads immediately!)
    ctx.fillStyle = isUpper ? 'rgba(0, 0, 0, 0.48)' : 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.arc(isUpper ? 4 : 2, isUpper ? 5 : 2.5, outerR, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(g.angle);

    // Procedural Involute Spur Gear Tooth Profile
    ctx.beginPath();
    const stepA = (Math.PI * 2) / g.teeth;
    for (let i = 0; i < g.teeth; i++) {
      const a0 = i * stepA;
      const a1 = a0 + stepA * 0.16;
      const a2 = a0 + stepA * 0.34;
      const a3 = a0 + stepA * 0.54;
      const a4 = a0 + stepA * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      else ctx.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * rootR, Math.sin(a3) * rootR);
      ctx.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
    }
    ctx.closePath();

    // Metallic brushed Brass (Lower) vs Silver Steel (Upper) shading
    const grad = ctx.createRadialGradient(-outerR * 0.25, -outerR * 0.25, 2, 0, 0, outerR);
    if (g.jammed) {
      grad.addColorStop(0, '#ff9fb8');
      grad.addColorStop(0.55, '#c83b5c');
      grad.addColorStop(1, '#5e1427');
    } else if (g.locked) {
      grad.addColorStop(0, '#d8ffe9');
      grad.addColorStop(0.55, '#4cd495');
      grad.addColorStop(1, '#1b6b46');
    } else if (isUpper) {
      grad.addColorStop(0, '#f4f8fc');
      grad.addColorStop(0.52, '#b2c5da');
      grad.addColorStop(1, '#5c728a');
    } else {
      grad.addColorStop(0, '#fff0c2');
      grad.addColorStop(0.52, '#d5a446');
      grad.addColorStop(1, '#7a5416');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = isUpper ? '#e8f1fa' : '#ffe9ab';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Carved watchmaker spoke cutouts for larger wheels (16T & 24T)
    if (g.teeth >= 16) {
      const spokes = g.teeth >= 24 ? 5 : 4;
      const innerCutR = rootR * 0.36;
      const outerCutR = rootR * 0.78;
      ctx.fillStyle = isUpper ? 'rgba(20, 22, 30, 0.58)' : 'rgba(18, 17, 22, 0.65)';
      for (let s = 0; s < spokes; s++) {
        const sa = (s * Math.PI * 2) / spokes + 0.18;
        const ea = ((s + 1) * Math.PI * 2) / spokes - 0.18;
        ctx.beginPath();
        ctx.arc(0, 0, outerCutR, sa, ea);
        ctx.arc(0, 0, innerCutR, ea, sa, true);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Center hub + direction pointer hand (makes spin speed & CW/CCW visually unmistakable!)
    if (g.role === 'target' || g.role === 'mainspring') {
      ctx.strokeStyle = '#141317';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(rootR * 0.76, 0);
      ctx.stroke();

      ctx.strokeStyle = g.role === 'mainspring' ? '#fff4d4' : '#6aa2e0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(rootR * 0.74, 0);
      ctx.stroke();
    }

    // Ruby jewel center pivot
    ctx.fillStyle = '#cf3d63';
    ctx.strokeStyle = '#f5d996';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, this.gridStep * 0.17), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  _drawGhostGear(ctx, engine) {
    const { gx, gy } = engine.hoverCell;
    const chk = engine.canPlaceGear(gx, gy, engine.selectedTeeth, engine.selectedLayer);
    const { x, y } = this.gridToPx(gx, gy);
    const pitchR = gearRadiusUnits(engine.selectedTeeth) * this.gridStep;

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = chk.ok
      ? engine.selectedLayer === 1
        ? 'rgba(216, 228, 240, 0.2)'
        : 'rgba(242, 207, 126, 0.22)'
      : 'rgba(207, 61, 99, 0.22)';
    ctx.strokeStyle = chk.ok ? (chk.meshesCount > 0 || chk.coaxExists ? '#4cd495' : '#f2cf7e') : '#ff6b8f';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, pitchR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#f3ede0';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chk.ok ? `${engine.selectedTeeth}T` : '✕', 0, 0);
    ctx.restore();
  }

  _drawCoaxialPins(ctx, engine) {
    // Highlight arbors where BOTH Brass Lower and Silver Upper wheels are coaxially pinned together
    const byKey = new Map();
    for (const g of engine.gears) {
      const k = `${g.gx},${g.gy}`;
      byKey.set(k, (byKey.get(k) || 0) + 1);
    }
    for (const [k, count] of byKey.entries()) {
      if (count < 2) continue;
      const [gx, gy] = k.split(',').map(Number);
      const { x, y } = this.gridToPx(gx, gy);
      ctx.save();
      ctx.strokeStyle = '#6aa2e0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(6.5, this.gridStep * 0.24), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawDialLabels(ctx, engine) {
    for (const g of engine.gears) {
      if (g.role === 'player') continue;
      const { x, y } = this.gridToPx(g.gx, g.gy);
      const r = gearRadiusUnits(g.teeth) * this.gridStep;
      const labelY = y + r + 15;

      ctx.save();
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let text = '';
      let bg = 'rgba(20, 19, 23, 0.9)';
      let fg = '#f2cf7e';
      let border = 'rgba(242, 207, 126, 0.55)';

      if (g.role === 'mainspring') {
        text = `DRIVE +${g.baseRpm} CW`;
      } else {
        const dir = g.targetRpm > 0 ? 'CW' : 'CCW';
        const cur = Math.abs(g.rpm) > 0.05 ? `${g.rpm > 0 ? '+' : ''}${Math.round(g.rpm)}` : '0';
        text = `${g.label} ${cur}/${g.targetRpm > 0 ? '+' : ''}${g.targetRpm} ${dir}`;
        if (g.locked) {
          fg = '#4cd495';
          border = '#4cd495';
        } else {
          fg = g.layer === 1 ? '#d8e4f0' : '#f2cf7e';
          border = g.layer === 1 ? 'rgba(216, 228, 240, 0.55)' : 'rgba(242, 207, 126, 0.55)';
        }
      }

      const tw = ctx.measureText(text).width + 12;
      ctx.fillStyle = bg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.fillRect(x - tw * 0.5, labelY - 8, tw, 16);
      ctx.strokeRect(x - tw * 0.5, labelY - 8, tw, 16);

      ctx.fillStyle = fg;
      ctx.fillText(text, x, labelY + 0.5);
      ctx.restore();
    }
  }
}
