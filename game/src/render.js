// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Wood gets grain, steel gets rivets, rope gets a sag curve; every beam is tinted
// green -> yellow -> red by its live stress, so the player sees the snap coming.
import { FIELD, FONT, LEVELS, MATERIALS, PALETTE, TOOLS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 78 };
const TOOLBAR = { y: 668, h: 44, pad: 8 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

/** Stress 0..1 -> green -> yellow -> red. */
export function stressColor(s) {
  const t = Math.max(0, Math.min(1, s));
  if (t < 0.5) {
    const k = t / 0.5;
    return `rgb(${Math.round(63 + (232 - 63) * k)},${Math.round(174 + (161 - 174) * k)},${Math.round(90 + (58 - 90) * k)})`;
  }
  const k = (t - 0.5) / 0.5;
  return `rgb(${Math.round(232 + (229 - 232) * k)},${Math.round(161 + (83 - 161) * k)},${Math.round(58 + (75 - 58) * k)})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const budgetLabel = cachedLabel('Budget ');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.fillText(value, x, y);
  }

  function drawSky() {
    const g = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Sun + clouds.
    context.fillStyle = '#f7d774';
    context.beginPath();
    context.arc(1120, 96, 44, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.cloud;
    for (const [cx, cy, s] of [[220, 110, 1], [640, 70, 0.8], [980, 150, 0.7]]) {
      context.beginPath();
      context.arc(cx, cy, 26 * s, 0, Math.PI * 2);
      context.arc(cx + 30 * s, cy + 6 * s, 20 * s, 0, Math.PI * 2);
      context.arc(cx - 32 * s, cy + 8 * s, 18 * s, 0, Math.PI * 2);
      context.fill();
    }
    // Distant hills + a crane silhouette on the right bank.
    context.fillStyle = PALETTE.hill;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(300, 560, 640, FIELD.groundY);
    context.quadraticCurveTo(980, 590, 1280, FIELD.groundY);
    context.closePath();
    context.fill();
    context.strokeStyle = '#5a4632';
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(1150, FIELD.groundY);
    context.lineTo(1150, 420);
    context.lineTo(1240, 420);
    context.moveTo(1150, 460);
    context.lineTo(1090, 420);
    context.stroke();
    context.strokeStyle = '#5a4632';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(1240, 420);
    context.lineTo(1240, 500);
    context.stroke();
    context.fillStyle = PALETTE.truck;
    context.fillRect(1232, 500, 16, 14);
    // A second, smaller crane on the left bank.
    context.strokeStyle = '#6b543a';
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(150, FIELD.groundY);
    context.lineTo(150, 440);
    context.lineTo(230, 440);
    context.moveTo(150, 470);
    context.lineTo(100, 440);
    context.stroke();
    context.strokeStyle = '#6b543a';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(230, 440);
    context.lineTo(230, 500);
    context.stroke();
    context.fillStyle = PALETTE.steel;
    context.fillRect(223, 500, 14, 12);
    // Bunting strung across the sky + a few birds.
    const flagColors = ['#f2c94c', '#e5534b', '#3e6b8e', '#3fae5a'];
    context.strokeStyle = '#33465c';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(40, 130);
    context.quadraticCurveTo(360, 210, 720, 140);
    context.stroke();
    for (let i = 0; i < 12; i += 1) {
      const t = i / 11;
      const bx = 40 + (720 - 40) * t;
      const by = 130 + (140 - 130) * t + Math.sin(t * Math.PI) * 42;
      context.fillStyle = flagColors[i % flagColors.length];
      context.beginPath();
      context.moveTo(bx - 9, by);
      context.lineTo(bx + 9, by);
      context.lineTo(bx, by + 18);
      context.closePath();
      context.fill();
    }
    context.strokeStyle = '#33465c';
    context.lineWidth = 2;
    for (const [bx, by] of [[900, 220], [950, 200], [1000, 230]]) {
      context.beginPath();
      context.moveTo(bx - 8, by);
      context.quadraticCurveTo(bx, by - 6, bx + 8, by);
      context.stroke();
    }
  }

  function drawGround(state) {
    const { gapStart, gapEnd } = state.level;
    context.fillStyle = PALETTE.dirt;
    context.fillRect(0, FIELD.groundY, gapStart, FIELD.height - FIELD.groundY);
    context.fillRect(gapEnd, FIELD.groundY, FIELD.width - gapEnd, FIELD.height - FIELD.groundY);
    // Pit walls down to the pit floor.
    context.fillStyle = PALETTE.dirtDark;
    context.fillRect(gapStart - 6, FIELD.groundY, 6, FIELD.pitFloor - FIELD.groundY);
    context.fillRect(gapEnd, FIELD.groundY, 6, FIELD.pitFloor - FIELD.groundY);
    // Grass tops.
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, FIELD.groundY, gapStart, 10);
    context.fillRect(gapEnd, FIELD.groundY, FIELD.width - gapEnd, 10);
    // Cliff edge warning stripes.
    context.fillStyle = PALETTE.truck;
    for (let x = gapStart - 46; x < gapStart; x += 14) {
      context.save();
      context.translate(x, FIELD.groundY + 2);
      context.rotate(Math.PI / 4);
      context.fillRect(0, 0, 5, 12);
      context.restore();
    }
    for (let x = gapEnd; x < gapEnd + 46; x += 14) {
      context.save();
      context.translate(x, FIELD.groundY + 2);
      context.rotate(Math.PI / 4);
      context.fillRect(0, 0, 5, 12);
      context.restore();
    }
    // Gap depth: dark water at the bottom of the pit.
    context.fillStyle = '#274b63';
    context.fillRect(gapStart, FIELD.groundY + 36, gapEnd - gapStart, FIELD.pitFloor - FIELD.groundY - 36);
  }

  function drawBeam(c) {
    const { a, b } = c;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) return;
    const nx = -dy / len;
    const ny = dx / len;
    const stress = Math.min(1, c.stress);
    if (c.type === 'rope') {
      // Rope sags: quadratic curve through the midpoint dropped by slack.
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + Math.max(0, len - Math.hypot(dx, dy) * 0.2) * 0.08 + 6;
      context.strokeStyle = stress > 0.6 ? stressColor(stress) : PALETTE.rope;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.quadraticCurveTo(mx, my, b.x, b.y);
      context.stroke();
      return;
    }
    const width = c.type === 'steel' ? 10 : 12;
    const base = c.type === 'steel' ? PALETTE.steel : PALETTE.wood;
    const dark = c.type === 'steel' ? PALETTE.steelDark : PALETTE.woodDark;
    // Body.
    context.strokeStyle = base;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.stroke();
    // Grain / flange lines.
    context.strokeStyle = dark;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(a.x + nx * (width / 2 - 2), a.y + ny * (width / 2 - 2));
    context.lineTo(b.x + nx * (width / 2 - 2), b.y + ny * (width / 2 - 2));
    context.moveTo(a.x - nx * (width / 2 - 2), a.y - ny * (width / 2 - 2));
    context.lineTo(b.x - nx * (width / 2 - 2), b.y - ny * (width / 2 - 2));
    context.stroke();
    // Stress tint: the hotter the beam, the stronger the overlay.
    if (stress > 0.25) {
      context.strokeStyle = stressColor(stress);
      context.globalAlpha = 0.25 + 0.65 * stress;
      context.lineWidth = width + 2;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
      context.globalAlpha = 1;
    }
    // Rivets / bolts at the joints.
    context.fillStyle = '#dfe7ee';
    for (const p of [a, b]) {
      context.beginPath();
      context.arc(p.x, p.y, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawBall(p) {
    if (p.ballKind === 'weight') {
      context.fillStyle = '#3a3f46';
      context.beginPath();
      context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#e5534b';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, p.y, p.r - 5, 0, Math.PI * 2);
      context.stroke();
      text('10t', p.x, p.y + 5, 13, '#fff', 'center');
    } else {
      context.fillStyle = '#22262b';
      context.beginPath();
      context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#c8d2da';
      context.beginPath();
      context.arc(p.x, p.y, 5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTruck(truck) {
    if (!truck) return;
    const [bl, br, wl, wr] = truck.parts;
    // Wheels.
    for (const w of [wl, wr]) {
      context.fillStyle = '#22262b';
      context.beginPath();
      context.arc(w.x, w.y, 16, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#c8d2da';
      context.beginPath();
      context.arc(w.x, w.y, 6, 0, Math.PI * 2);
      context.fill();
    }
    // Chassis + cab + cargo.
    const x = Math.min(bl.x, br.x);
    const y = Math.min(bl.y, br.y);
    const w = Math.abs(br.x - bl.x) + 8;
    context.fillStyle = PALETTE.truck;
    context.fillRect(x - 4, y - 6, w, 26);
    context.fillStyle = PALETTE.truckDark;
    context.fillRect(x - 4, y + 14, w, 6);
    context.fillStyle = '#7fb3d5';
    context.fillRect(br.x - 2, y - 6, 22, 18);
    context.fillStyle = '#5e4630';
    context.fillRect(x + 8, y - 22, 30, 16);
    text('货', x + 23, y - 9, 13, '#fff', 'center');
  }

  function drawDebris(state) {
    for (const d of state.debris) {
      context.globalAlpha = Math.max(0, d.life / 0.9);
      context.fillStyle = d.color;
      context.fillRect(d.x - d.size / 2, d.y - d.size / 2, d.size, d.size);
    }
    context.globalAlpha = 1;
  }

  function drawFloaters(state) {
    context.textBaseline = 'alphabetic';
    for (const f of state.floaters) {
      context.globalAlpha = Math.max(0, Math.min(1, f.life));
      text(f.text, f.x, f.y, 26, '#e5534b', 'center');
    }
    context.globalAlpha = 1;
  }

  function drawGhost(ghost, tool) {
    if (!ghost || (tool !== 'wood' && tool !== 'steel' && tool !== 'rope')) return;
    const mat = MATERIALS[tool];
    const len = Math.hypot(ghost.x2 - ghost.x1, ghost.y2 - ghost.y1);
    const ok = len >= 28 && len <= mat.maxLen;
    context.save();
    context.globalAlpha = 0.6;
    context.strokeStyle = ok ? PALETTE.ok : PALETTE.alert;
    context.setLineDash([8, 6]);
    context.lineWidth = 10;
    context.beginPath();
    context.moveTo(ghost.x1, ghost.y1);
    context.lineTo(ghost.x2, ghost.y2);
    context.stroke();
    context.setLineDash([]);
    context.restore();
    text(ok ? `${Math.round(len)}px` : '太长 / 太短', ghost.x2 + 10, ghost.y2 - 10, 16, ok ? PALETTE.ok : PALETTE.alert, 'left');
  }

  function drawToolbar(state, tool) {
    const bar = TOOLBAR;
    context.fillStyle = PALETTE.toolbar;
    context.fillRect(0, bar.y, FIELD.width, bar.h);
    context.textBaseline = 'middle';
    const bw = 118;
    const gap = 6;
    let x = 14;
    for (const t of TOOLS) {
      const active = tool === t.id;
      const isGravity = t.id === 'gravity';
      const label = isGravity ? (state.gravityOn ? '重力:开' : '重力:关') : t.label;
      context.fillStyle = active ? PALETTE.toolbarActive : '#2e3d4e';
      context.fillRect(x, bar.y + 6, bw, 32);
      context.fillStyle = active ? '#1e2a33' : PALETTE.text;
      text(`${t.key} ${label}`, x + bw / 2, bar.y + 22, 16, active ? '#1e2a33' : PALETTE.text, 'center');
      x += bw + gap;
    }
    text('拖梁搭建 · 空格发车', x + 8, bar.y + 22, 14, PALETTE.muted, 'left');
  }

  function drawHud(state, best) {
    context.textBaseline = 'top';
    text(state.mode === 'sandbox' ? '自由沙盒' : LEVELS[state.levelIndex].name, 24, 16, 26, PALETTE.textDark, 'left');
    text(scoreLabel(state.score), 24, 48, 20, PALETTE.textDark, 'left');
    const budget = state.mode === 'sandbox' ? '预算 ∞' : budgetLabel(state.level.budget - state.budgetUsed);
    text(budget, FIELD.width / 2, 16, 24, PALETTE.textDark, 'center');
    text(state.mode === 'sandbox' ? '自由沙盒' : `第 ${state.levelIndex + 1}/3 关`, FIELD.width / 2, 46, 18, PALETTE.textDark, 'center');
    text(bestLabel(best), FIELD.width - 24, 16, 22, PALETTE.textDark, 'right');
    text('空格 发车 · P 暂停 · M 静音 · Z 撤销', FIELD.width - 24, 46, 16, PALETTE.textDark, 'right');
    // Stars earned per level.
    for (let i = 0; i < 3; i += 1) {
      const sx = FIELD.width / 2 - 30 + i * 30;
      context.fillStyle = state.stars[i] > 0 ? PALETTE.truck : 'rgba(30,42,51,0.25)';
      context.beginPath();
      context.arc(sx, 84, 11, 0, Math.PI * 2);
      context.fill();
      if (state.stars[i] > 0) text(String(state.stars[i]), sx, 80, 13, '#1e2a33', 'center');
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(20,27,38,0.82)';
    context.fillRect(x - 8, y - 8, PANEL.width + 16, height + 16);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent ?? PALETTE.toolbarActive;
    context.lineWidth = 4;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.truck, 'center');
  }

  function drawField(state, ghost, tool) {
    drawSky();
    drawGround(state);
    for (const a of state.anchors) {
      context.fillStyle = '#33465c';
      context.beginPath();
      context.arc(a.x, a.y, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#f2c94c';
      context.beginPath();
      context.arc(a.x, a.y, 3, 0, Math.PI * 2);
      context.fill();
    }
    for (const c of state.beams) if (!c.broken) drawBeam(c);
    for (const p of state.parts) if (p.kind === 'ball') drawBall(p);
    drawTruck(state.truck);
    drawDebris(state);
    drawFloaters(state);
    drawGhost(ghost, tool);
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, ui = {}) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake * 0.5 : 0;
    const shakeY = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake * 0.5 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawField(state, ui.ghost, ui.tool ?? 'wood');
    if (screen === SCREEN_TITLE) {
      drawPanel('BRIDGEWORKS', ['搭一座桥，看它塌。', '木梁、钢梁、绳索 —— 搭过峡谷，送货车过去。', '空格开始闯关 · S 自由沙盒'], '按空格或点击开始', PALETTE.truck);
      return;
    }
    drawHud(state, best);
    drawToolbar(state, ui.tool ?? 'wood');
    if (screen === SCREEN_PAUSED) {
      drawPanel('暂停', ['桥不会自己塌，等你回来。'], '按 P 继续', PALETTE.steel);
    } else if (screen === SCREEN_OVER) {
      const r = state.result;
      const stars = r ? '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) : '';
      const lines = r && r.crossed
        ? [`${stars}`, `本关 +${r.score} 分`, `总分 ${state.score}`]
        : ['桥塌了，货车掉下去了。', '按 Z 撤销，换个搭法再试一次。', `总分 ${state.score}`];
      drawPanel(r && r.crossed ? '过桥了！' : '塌了！', lines, r && r.crossed ? '按空格去下一关' : '按空格重搭本关', r && r.crossed ? PALETTE.truck : PALETTE.alert);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
