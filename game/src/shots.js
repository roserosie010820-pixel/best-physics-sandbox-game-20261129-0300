// The screenshot scenes behind ?shot=collapse|crossing|build|result. Each one plays the
// real rules forward from a fresh world, steered by the same build/drive calls a player
// uses, so the frame is what a short game really looks like and the same seed always gives
// the same frame. replayToBest runs the scene once to find the most dramatic step, then
// re-runs from scratch to exactly that step and freezes there.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Run `setup` + steps once, score every step, then re-run to the best step. */
function replayToBest(world, setup, maxSteps, scoreFn) {
  let bestStep = 0;
  let bestScore = -Infinity;
  setup();
  for (let i = 0; i < maxSteps; i += 1) {
    world.step(STEP);
    const s = scoreFn(world.state, i);
    if (s > bestScore) {
      bestScore = s;
      bestStep = i;
    }
    if (world.state.result) break;
  }
  setup();
  for (let i = 0; i < bestStep; i += 1) world.step(STEP);
  return bestScore;
}

function brokenCount(state) {
  let n = 0;
  for (const c of state.beams) if (c.broken) n += 1;
  return n;
}

function truckCentre(state) {
  if (!state.truck) return { x: 0, y: 0 };
  const t = state.truck.parts;
  return { x: (t[0].x + t[1].x) / 2, y: (t[0].y + t[1].y) / 2 };
}

function totalStress(state) {
  let s = 0;
  for (const c of state.beams) if (!c.broken) s += Math.min(1, c.stress);
  return s;
}

function stageCollapse(world) {
  const setup = () => {
    world.reset(1, 'level');
    world.buildBridge('weak');
    world.drive(true);
  };
  // The replay's first run may win/lose and add score; the frozen frame is a
  // mid-collapse moment, so restore the pre-run score and stars afterwards.
  const score0 = world.state.score;
  const stars0 = [...world.state.stars];
  replayToBest(world, setup, 8 * 60, (state) => {
    const tc = truckCentre(state);
    return brokenCount(state) * 40 + Math.max(0, tc.y - 560);
  });
  world.state.score = score0;
  world.state.stars = stars0;
  return { screen: SCREEN_PLAY, best: 0, tool: 'wood' };
}

function stageCrossing(world) {
  const setup = () => {
    world.reset(0, 'level');
    world.buildBridge('strong');
    world.drive(true);
  };
  const score0 = world.state.score;
  const stars0 = [...world.state.stars];
  replayToBest(world, setup, 10 * 60, (state) => {
    const tc = truckCentre(state);
    const midGap = tc.x > state.level.gapStart && tc.x < state.level.gapEnd ? 120 : 0;
    return totalStress(state) * 10 + midGap + tc.x * 0.05;
  });
  world.state.score = score0;
  world.state.stars = stars0;
  return { screen: SCREEN_PLAY, best: 0, tool: 'steel' };
}

function stageBuild(world) {
  world.resetSandbox();
  world.buildTower();
  // Let the wheel and the weight settle onto the tower / ground so nothing floats.
  for (let i = 0; i < 60; i += 1) world.step(STEP);
  return { screen: SCREEN_PLAY, best: 0, tool: 'wood' };
}

function stageResult(world) {
  world.reset(0, 'level');
  world.buildBridge('strong');
  world.drive(true);
  for (let i = 0; i < 12 * 60; i += 1) {
    world.step(STEP);
    if (world.state.result) break;
  }
  return { screen: SCREEN_OVER, best: world.state.score, tool: 'wood' };
}

function stageStart(world) {
  world.reset(0, 'level');
  world.buildBridge('strong');
  world.drive(true);
  for (let i = 0; i < 5 * 60; i += 1) world.step(STEP);
  return { screen: SCREEN_TITLE, best: 0, tool: 'wood' };
}

/**
 * Set `world` to the named scene and return the screen to draw over it, the best score to
 * show, and the toolbar tool to highlight.
 */
export function stageShot(name, world) {
  if (name === 'collapse') return stageCollapse(world);
  if (name === 'crossing') return stageCrossing(world);
  if (name === 'build') return stageBuild(world);
  if (name === 'result') return stageResult(world);
  return stageStart(world);
}
