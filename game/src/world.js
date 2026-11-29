// The game's rules and state, with no drawing and no browser in it: the verlet bridge, the
// truck, the three levels, the free sandbox, the budget, the score and the undo stack. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens or sound. Nothing here allocates after a level is
// built except break debris, which is capped.
import { FIELD, GRID, LEVELS, MATERIALS, STEP, FX } from './config.js';
import { createParticle, integrate, push } from './physics/verlet.js';
import { createConstraint, solveAll } from './physics/constraints.js';
import { collideGround, collideSegment } from './physics/collide.js';

export const EVENT_BREAK = 1;
export const EVENT_WIN = 2;
export const EVENT_FAIL = 4;
export const EVENT_PLACE = 8;

const SOLVER_ITERATIONS = 4;
const TRUCK_MAX_SPEED = 230;
const TRUCK_DRIVE = 26;
const MAX_UNDO = 40;

function snap(v) {
  return Math.round(v / GRID) * GRID;
}

function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function createWorld(random) {
  let nextUid = 1;
  const state = {
    mode: 'level', // 'level' | 'sandbox'
    levelIndex: 0,
    level: LEVELS[0],
    parts: [], // build joints + balls (kind 'joint' | 'ball')
    beams: [], // build constraints
    anchors: [], // pinned particles at the cliff edges
    truck: null,
    driving: false,
    gravityOn: true,
    budgetUsed: 0,
    beamsUsed: 0,
    score: 0,
    stars: [0, 0, 0],
    result: null, // { stars, score, crossed } once a level ends
    elapsed: 0,
    debris: [], // {x,y,vx,vy,life,color,size}
    floaters: [], // {x,y,text,life}
    shake: 0,
    hitStop: 0,
    undoStack: [],
  };

  // ---------- level setup ----------

  function makeAnchors() {
    const { gapStart, gapEnd } = state.level;
    state.anchors = [];
    // Deck anchors flush with the banks (groundY, so the truck rolls on smoothly)
    // and lower anchors on the cliff face for the under-deck truss.
    for (const [x, y] of [
      [gapStart - 12, FIELD.groundY], [gapStart - 12, 648],
      [gapEnd + 12, FIELD.groundY], [gapEnd + 12, 648],
    ]) {
      state.anchors.push(createParticle(x, y, { pinned: true, kind: 'anchor', r: 5 }));
    }
  }

  function makeTruck() {
    const m = state.level.truckMass;
    const startX = state.level.gapStart - 210;
    const gy = FIELD.groundY;
    const bodyL = createParticle(startX, gy - 52, { mass: 3 * m, kind: 'truck', r: 10 });
    const bodyR = createParticle(startX + 76, gy - 52, { mass: 3 * m, kind: 'truck', r: 10 });
    const wheelL = createParticle(startX + 8, gy - 16, { mass: 2 * m, kind: 'wheel', r: 16 });
    const wheelR = createParticle(startX + 68, gy - 16, { mass: 2 * m, kind: 'wheel', r: 16 });
    const parts = [bodyL, bodyR, wheelL, wheelR];
    const links = [];
    const link = (a, b) => {
      const c = createConstraint(a, b, 'steel');
      c.unbreakable = true;
      links.push(c);
      return c;
    };
    link(bodyL, bodyR);
    link(bodyL, wheelL);
    link(bodyR, wheelR);
    link(bodyL, wheelR);
    link(bodyR, wheelL);
    link(wheelL, wheelR);
    state.truck = { parts, links, crossed: false, failed: false, grounded: false };
  }

  function reset(levelIndex = 0, mode = 'level') {
    state.mode = mode;
    state.levelIndex = levelIndex;
    state.level = LEVELS[levelIndex];
    state.parts = [];
    state.beams = [];
    state.driving = false;
    state.gravityOn = true;
    state.budgetUsed = 0;
    state.beamsUsed = 0;
    state.result = null;
    state.elapsed = 0;
    state.debris = [];
    state.floaters = [];
    state.shake = 0;
    state.hitStop = 0;
    state.undoStack = [];
    makeAnchors();
    makeTruck();
  }

  function resetSandbox() {
    reset(0, 'sandbox');
    state.truck = null;
  }

  // ---------- building ----------

  function snapshot() {
    // Beam ends may be anchors (pinned cliff pins) as well as joints, so index them
    // against the combined [anchors, parts] list.
    const all = [...state.anchors, ...state.parts];
    state.undoStack.push(JSON.stringify({
      parts: state.parts.map((p) => [p.x, p.y, p.px, p.py, p.pinned, p.mass, p.r, p.kind, p.ballKind ?? '']),
      beams: state.beams.map((b) => [all.indexOf(b.a), all.indexOf(b.b), b.type]),
      budgetUsed: state.budgetUsed,
      beamsUsed: state.beamsUsed,
    }));
    if (state.undoStack.length > MAX_UNDO) state.undoStack.shift();
  }

  function undo() {
    const raw = state.undoStack.pop();
    if (!raw) return false;
    const data = JSON.parse(raw);
    state.parts = data.parts.map(([x, y, px, py, pinned, mass, r, kind, ballKind]) => {
      const p = createParticle(x, y, { pinned, mass, r, kind });
      p.px = px;
      p.py = py;
      if (ballKind) p.ballKind = ballKind;
      return p;
    });
    const all = [...state.anchors, ...state.parts];
    state.beams = data.beams
      .map(([ai, bi, type]) => {
        if (!all[ai] || !all[bi]) return null;
        const c = createConstraint(all[ai], all[bi], type);
        c.uid = nextUid;
        nextUid += 1;
        c.damage = 0;
        return c;
      })
      .filter(Boolean);
    state.budgetUsed = data.budgetUsed;
    state.beamsUsed = data.beamsUsed;
    return true;
  }

  function clearAll() {
    snapshot();
    state.parts = [];
    state.beams = [];
    state.budgetUsed = 0;
    state.beamsUsed = 0;
  }

  /** Find or make the joint particle for a snapped point. Anchors win over fresh joints. */
  function jointAt(x, y) {
    for (const a of state.anchors) {
      if (Math.hypot(a.x - x, a.y - y) < 26) return a;
    }
    for (const p of state.parts) {
      if (p.kind === 'joint' && Math.hypot(p.x - x, p.y - y) < 16) return p;
    }
    const p = createParticle(x, y, { kind: 'joint', r: 4, mass: 0.3 });
    state.parts.push(p);
    return p;
  }

  function addBeamRaw(x1, y1, x2, y2, type) {
    const a = jointAt(x1, y1);
    const b = jointAt(x2, y2);
    if (a === b) return null;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 28) return null;
    for (const c of state.beams) {
      if ((c.a === a && c.b === b) || (c.a === b && c.b === a)) return null;
    }
    const c = createConstraint(a, b, type);
    c.uid = nextUid;
    nextUid += 1;
    c.damage = 0;
    state.beams.push(c);
    return c;
  }

  /** Player build action: drag from (x1,y1) to (x2,y2) with grid snap. Returns 'ok' | reason. */
  function placeBeam(x1, y1, x2, y2, type) {
    const mat = MATERIALS[type];
    if (!mat) return 'no-material';
    const sx1 = snap(x1);
    const sy1 = snap(y1);
    const sx2 = snap(x2);
    const sy2 = snap(y2);
    const len = Math.hypot(sx2 - sx1, sy2 - sy1);
    if (len < 28) return 'too-short';
    if (len > mat.maxLen) return 'too-long';
    if (state.mode === 'level' && state.budgetUsed + mat.cost > state.level.budget) return 'no-budget';
    snapshot();
    const c = addBeamRaw(sx1, sy1, sx2, sy2, type);
    if (!c) {
      state.undoStack.pop();
      return 'duplicate';
    }
    state.budgetUsed += mat.cost;
    state.beamsUsed += 1;
    return 'ok';
  }

  function placeBall(x, y, kind) {
    snapshot();
    const r = kind === 'weight' ? 18 : 14;
    const mass = kind === 'weight' ? 6 : 2;
    const p = createParticle(snap(x), snap(y), { kind: 'ball', r, mass, ballKind: kind });
    p.ballKind = kind;
    state.parts.push(p);
    return 'ok';
  }

  function eraseAt(x, y) {
    let best = null;
    let bestD = 16;
    for (const c of state.beams) {
      const d = distToSeg(x, y, c.a.x, c.a.y, c.b.x, c.b.y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    if (best) {
      snapshot();
      state.beams.splice(state.beams.indexOf(best), 1);
      state.budgetUsed = Math.max(0, state.budgetUsed - MATERIALS[best.type].cost);
      pruneOrphans();
      return 'ok';
    }
    for (let i = state.parts.length - 1; i >= 0; i -= 1) {
      const p = state.parts[i];
      if (p.kind === 'ball' && Math.hypot(p.x - x, p.y - y) < p.r + 6) {
        snapshot();
        state.parts.splice(i, 1);
        return 'ok';
      }
    }
    return 'nothing';
  }

  function pruneOrphans() {
    const used = new Set();
    for (const c of state.beams) {
      used.add(c.a);
      used.add(c.b);
    }
    state.parts = state.parts.filter((p) => p.kind === 'ball' || used.has(p));
  }

  // ---------- autopilot builders (same API the player uses, no cheats) ----------

  function buildBridge(style) {
    // Under-deck truss: the deck sits at ground level so the truck rolls on without a
    // step, and the truss hangs below it — nothing crosses the truck's path.
    const { gapStart, gapEnd } = state.level;
    const deckY = FIELD.groundY;
    const lowY = 648;
    const n = 4;
    const stepX = (gapEnd - gapStart) / n;
    const xs = [];
    for (let i = 0; i <= n; i += 1) xs.push(gapStart - 12 + i * (stepX + 24 / n));
    const deck = (a, b, type) => addBeamRaw(a, deckY, b, deckY, type);
    const low = (a, b, type) => addBeamRaw(a, lowY, b, lowY, type);
    if (style === 'strong') {
      // Lean Warren truss: steel deck + wooden lower chord + one diagonal per bay,
      // alternating direction. 12 beams; nothing crosses the truck's path.
      for (let i = 0; i < n; i += 1) deck(xs[i], xs[i + 1], 'steel');
      for (let i = 0; i < n; i += 1) low(xs[i], xs[i + 1], 'wood');
      for (let i = 0; i < n; i += 1) {
        if (i % 2 === 0) addBeamRaw(xs[i], deckY, xs[i + 1], lowY, 'wood');
        else addBeamRaw(xs[i], lowY, xs[i + 1], deckY, 'wood');
      }
    } else {
      // Weak: a bare wooden deck, no truss — it sags and snaps under the truck.
      for (let i = 0; i < n; i += 1) deck(xs[i], xs[i + 1], 'wood');
    }
    state.budgetUsed = state.beams.reduce((s, c) => s + MATERIALS[c.type].cost, 0);
    state.beamsUsed = state.beams.length;
  }

  function buildTower() {
    // One big triangle with a centre post and a guy-rope: every joint is really
    // connected, so it stands instead of pancaking (stacked triangles only touch
    // at a point and fall through each other). Plus a wheel and a weight to play with.
    const bx = 980;
    const baseY = FIELD.groundY;
    addBeamRaw(bx - 85, baseY, bx, baseY, 'steel');
    addBeamRaw(bx, baseY, bx + 85, baseY, 'steel');
    addBeamRaw(bx - 85, baseY, bx, baseY - 180, 'steel');
    addBeamRaw(bx + 85, baseY, bx, baseY - 180, 'steel');
    addBeamRaw(bx, baseY, bx, baseY - 180, 'steel');
    addBeamRaw(bx, baseY - 180, bx + 170, baseY, 'rope');
    placeBall(bx, baseY - 180 - 40, 'wheel');
    placeBall(bx + 190, baseY - 120, 'weight');
    state.undoStack = [];
  }

  // ---------- effects ----------

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      if (state.debris.length >= FX.maxParticles) return;
      const a = random() * Math.PI * 2;
      const sp = 60 + random() * 260;
      state.debris.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 120,
        life: FX.particleLife * (0.6 + random() * 0.7),
        color,
        size: 2 + random() * 4,
      });
    }
  }

  function addFloater(x, y, text) {
    if (state.floaters.length >= FX.maxFloaters) state.floaters.shift();
    state.floaters.push({ x, y, text, life: 1.2 });
  }

  function onBreak(c) {
    const mx = (c.a.x + c.b.x) / 2;
    const my = (c.a.y + c.b.y) / 2;
    const color = c.type === 'steel' ? '#7d99b0' : c.type === 'rope' ? '#d9b36a' : '#a9743c';
    burst(mx, my, color, 14);
    state.shake = Math.min(FX.maxShake, state.shake + 7);
    state.hitStop = 0.06;
    addFloater(mx, my - 18, '啪！断了');
  }

  // ---------- step ----------

  function step(dt) {
    let events = 0;
    state.elapsed += dt;
    if (state.hitStop > 0) {
      state.hitStop -= dt;
      return events; // hit-stop freeze: one frozen frame sells the snap
    }
    const truckParts = state.truck ? state.truck.parts : [];
    const all = [...state.parts, ...truckParts, ...state.anchors];

    // Truck motor: push the wheels forward while driving, capped at max speed.
    // Force scales with wheel mass so acceleration is the same for every level's truck.
    if (state.truck && state.driving && !state.truck.crossed && !state.truck.failed) {
      for (const w of [state.truck.parts[2], state.truck.parts[3]]) {
        const vx = (w.x - w.px) / dt;
        if (vx < TRUCK_MAX_SPEED) push(w, TRUCK_DRIVE * 60 * (w.mass / 2), 0, dt);
      }
    }

    integrate(all, dt, state.gravityOn);
    let snapped = solveAll(state.beams, MATERIALS, SOLVER_ITERATIONS, state.mode === 'level' || state.mode === 'sandbox', onBreak);
    if (state.truck) solveAll(state.truck.links, MATERIALS, 4, false, null);

    // Bending: a beam remembers the angle it was built at. Past the bend limit the
    // beam takes damage, faster the further past it is, and snaps after ~12 steps
    // of overload. Wood bends little (0.45 rad), steel more (0.85), rope never
    // (it is meant to bend). This is what snaps a bare deck under the truck while a
    // triangulated truss holds — distance constraints alone cannot tell them apart.
    const BEND_LIMIT = { wood: 0.32, steel: 0.85, rope: Infinity };
    const joints = [...state.parts.filter((p) => p.kind === 'joint'), ...state.anchors];
    const normAngle = (a) => {
      while (a > Math.PI) a -= 2 * Math.PI;
      while (a < -Math.PI) a += 2 * Math.PI;
      return a;
    };
    for (const j of joints) {
      const attached = state.beams.filter((c) => !c.broken && (c.a === j || c.b === j));
      if (attached.length < 2) continue;
      j.restAngles = j.restAngles ?? {};
      for (let a = 0; a < attached.length; a += 1) {
        for (let b = a + 1; b < attached.length; b += 1) {
          const c1 = attached[a];
          const c2 = attached[b];
          const o1 = c1.a === j ? c1.b : c1.a;
          const o2 = c2.a === j ? c2.b : c2.a;
          const theta = normAngle(Math.atan2(o2.y - j.y, o2.x - j.x) - Math.atan2(o1.y - j.y, o1.x - j.x));
          let d = Math.abs(theta);
          if (d > Math.PI) d = 2 * Math.PI - d;
          const key = c1.uid < c2.uid ? `${c1.uid}:${c2.uid}` : `${c2.uid}:${c1.uid}`;
          if (j.restAngles[key] === undefined) {
            j.restAngles[key] = theta;
            continue;
          }
          const e = normAngle(theta - j.restAngles[key]);
          const dev = Math.abs(e);
          const limit = Math.min(BEND_LIMIT[c1.type], BEND_LIMIT[c2.type]);
          if (!Number.isFinite(limit)) continue;
          if (dev > (c1.bendDev ?? 0)) c1.bendDev = dev;
          if (dev > (c2.bendDev ?? 0)) c2.bendDev = dev;
          const s = dev / limit;
          if (s > c1.stress) c1.stress = Math.min(2, s);
          if (s > c2.stress) c2.stress = Math.min(2, s);
          if (dev > limit) {
            // Damage is permanent (fatigue): it only accumulates, never heals, so
            // brief overloads across a whole crossing add up. It grows faster the
            // further past the limit the bend is — a hard overload snaps a beam in
            // a few steps, and a chain reaction follows once one beam goes.
            c1.damage += 1 + (dev - limit) * 8;
            c2.damage += 1 + (dev - limit) * 8;
          }
        }
      }
    }
    for (const c of state.beams) {
      if (!c.broken && c.damage >= 4) {
        c.broken = true;
        snapped.push(c);
        onBreak(c);
      }
    }
    if (snapped.length > 0) events |= EVENT_BREAK;

    // Collisions: ground for everything, beams for round bodies and wheels.
    const { gapStart, gapEnd } = state.level;
    const roundBodies = [...state.parts.filter((p) => p.kind === 'ball'), ...truckParts.filter((p) => p.kind === 'wheel')];
    for (const p of all) collideGround(p, gapStart, gapEnd);
    for (const p of roundBodies) {
      for (const c of state.beams) {
        if (!c.broken) collideSegment(p, c.a, c.b);
      }
    }
    // Wheels also rest on the cliff banks: ground collision already covers the banks.

    // Debris + floaters + shake decay.
    for (let i = state.debris.length - 1; i >= 0; i -= 1) {
      const d = state.debris[i];
      d.life -= dt;
      d.vy += 900 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.life <= 0 || d.y > FIELD.height) state.debris.splice(i, 1);
    }
    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const f = state.floaters[i];
      f.life -= dt;
      f.y -= 34 * dt;
      if (f.life <= 0) state.floaters.splice(i, 1);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 40 * dt);

    // Truck win / fail.
    if (state.truck && !state.result) {
      const t = state.truck;
      const cx = (t.parts[0].x + t.parts[1].x) / 2;
      const cy = (t.parts[0].y + t.parts[1].y) / 2;
      if (cx > gapEnd + 40 && cy < FIELD.groundY + 30) {
        t.crossed = true;
        const stars = state.beamsUsed <= state.level.par ? 3 : state.beamsUsed <= state.level.par + 3 ? 2 : 1;
        const gained = stars * 100 + Math.max(0, state.level.budget - state.budgetUsed) * 10;
        state.score += gained;
        state.stars[state.levelIndex] = Math.max(state.stars[state.levelIndex], stars);
        state.result = { stars, score: gained, crossed: true };
        events |= EVENT_WIN;
        addFloater(cx, cy - 60, stars === 3 ? '三星！稳稳的' : '过桥了！');
      } else if (Math.max(t.parts[2].y, t.parts[3].y) > FIELD.groundY + 24 || t.parts[0].y > FIELD.height + 20) {
        t.failed = true;
        state.result = { stars: 0, score: 0, crossed: false };
        events |= EVENT_FAIL;
        addFloater(cx, Math.min(cy, FIELD.groundY - 40), '掉下去了…按 Z 撤销重搭');
      }
    }
    return events;
  }

  /** Determinism check helper: a cheap hash of the live state. */
  function hash() {
    let h = 0;
    const mix = (v) => {
      h = (Math.imul(h, 31) + (Math.round(v * 100) | 0)) | 0;
    };
    for (const p of [...state.parts, ...(state.truck ? state.truck.parts : [])]) {
      mix(p.x);
      mix(p.y);
    }
    for (const c of state.beams) mix(c.broken ? 1 : 0);
    return h;
  }

  reset(0, 'level');
  return {
    state, reset, resetSandbox, step, placeBeam, placeBall, eraseAt, undo, clearAll,
    buildBridge, buildTower, hash,
    drive(on) { state.driving = on; },
    toggleGravity() { state.gravityOn = !state.gravityOn; return state.gravityOn; },
  };
}
