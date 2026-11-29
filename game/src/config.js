// BRIDGEWORKS — 「搭一座桥，看它塌。」
// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 600, pitFloor: 660 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity in px/s^2, applied to every free particle. */
export const GRAVITY = 1500;

/** Grid snap for placement, in px. */
export const GRID = 20;

/** Game name: original, no commercial game name is used anywhere. */
export const GAME_NAME = 'BRIDGEWORKS';
export const GAME_TAGLINE = '搭一座桥，看它塌。';

/** Theme: construction yard — site yellow + steel blue + timber brown + dusk navy + alert red. */
export const PALETTE = {
  backdrop: '#141b26',
  skyTop: '#9fc6dd',
  skyBottom: '#e9f2f6',
  cloud: '#ffffff',
  hill: '#7d9b6a',
  dirt: '#6b5b45',
  dirtDark: '#54452f',
  grass: '#5e9b4d',
  wood: '#a9743c',
  woodDark: '#7d5222',
  steel: '#3e6b8e',
  steelDark: '#2a4a63',
  rope: '#d9b36a',
  truck: '#f2c94c',
  truckDark: '#b98f1d',
  alert: '#e5534b',
  ok: '#3fae5a',
  warn: '#e8a13a',
  panel: '#1c2733',
  panelEdge: '#33465c',
  text: '#eef1f5',
  textDark: '#1e2a33',
  muted: '#93a3b3',
  toolbar: '#202d3b',
  toolbarActive: '#f2c94c',
};

/** Beam materials: breakStrain is the strain at which a joint snaps; breakLoad is the
 *  per-step correction (px) that snaps it under load; cost is budget units. */
export const MATERIALS = {
  wood: { label: '木梁', maxLen: 230, breakStrain: 0.055, breakLoad: 6, cost: 1, stiffness: 1 },
  steel: { label: '钢梁', maxLen: 270, breakStrain: 0.11, breakLoad: 14, cost: 2, stiffness: 1 },
  rope: { label: '绳索', maxLen: 320, breakStrain: 0.16, breakLoad: 10, cost: 1, stiffness: 0.9, tensionOnly: true },
};

/** Feedback caps (Stitchbound rule: every effect has a trigger, a strength and a hard cap). */
export const FX = {
  maxParticles: 700,
  maxShake: 28,
  maxFloaters: 12,
  particleLife: 0.9,
};

/** The three bridge levels: gap widens, truck gets heavier, budget tightens. */
export const LEVELS = [
  { gapStart: 430, gapEnd: 690, truckMass: 1.0, budget: 18, par: 12, name: '第一关 · 小溪' },
  { gapStart: 390, gapEnd: 730, truckMass: 1.5, budget: 17, par: 13, name: '第二关 · 深谷' },
  { gapStart: 350, gapEnd: 770, truckMass: 2.2, budget: 17, par: 14, name: '第三关 · 大峡谷' },
];

/** Tool order on the toolbar (keys 1-9). */
export const TOOLS = [
  { id: 'wood', key: '1', label: '木梁' },
  { id: 'steel', key: '2', label: '钢梁' },
  { id: 'rope', key: '3', label: '绳索' },
  { id: 'wheel', key: '4', label: '轮子' },
  { id: 'weight', key: '5', label: '重物' },
  { id: 'erase', key: '6', label: '删除' },
  { id: 'undo', key: '7', label: '撤销' },
  { id: 'clear', key: '8', label: '清空' },
  { id: 'gravity', key: '9', label: '重力' },
];

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'bridgeworks.best';
export const STARS_KEY = 'bridgeworks.stars';

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
