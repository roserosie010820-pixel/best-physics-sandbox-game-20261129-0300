// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the random pattern. ?shot=collapse|crossing|build|result (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?demo=1 runs the title demo.
import { BEST_KEY, LEVELS, STEP, TOOLS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BREAK, EVENT_FAIL, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_GRAVITY, ACTION_MUTE, ACTION_PAUSE, ACTION_SANDBOX, ACTION_UNDO, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
const TOOLBAR_Y = 668;
const TOOL_WIDTH = 118;
const TOOL_GAP = 6;
const TOOL_X0 = 14;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function toolAt(x, y) {
  if (y < TOOLBAR_Y || y > TOOLBAR_Y + 44) return null;
  for (let i = 0; i < TOOLS.length; i += 1) {
    const tx = TOOL_X0 + i * (TOOL_WIDTH + TOOL_GAP);
    if (x >= tx && x <= tx + TOOL_WIDTH) return TOOLS[i].id;
  }
  return null;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { tool: scene.tool });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let tool = 'wood';
  let ghost = null;
  let dragStart = null;
  let accumulator = 0;
  let last = performance.now();
  let demoMode = params.get('demo') === '1';

  function announce(message) {
    status.textContent = message;
  }

  function startLevel(index) {
    world.reset(index, 'level');
    tool = 'wood';
    ghost = null;
    dragStart = null;
    screen = SCREEN_PLAY;
    announce(`Playing ${LEVELS[index].name}. Build a bridge, then press Space to drive.`);
  }

  function startSandbox() {
    world.resetSandbox();
    tool = 'wood';
    screen = SCREEN_PLAY;
    announce('Free sandbox. Build anything.');
  }

  function startDemo() {
    world.reset(0, 'level');
    world.buildBridge('strong');
    world.drive(true);
    demoMode = true;
  }

  function endLevel() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(world.state.result && world.state.result.crossed
      ? `Crossed! Score ${world.state.score}. Best ${best}.`
      : `The bridge collapsed. Score ${world.state.score}. Best ${best}.`);
  }

  function applyToolAction(id) {
    if (id === 'undo') {
      if (world.undo()) audio.click();
    } else if (id === 'clear') {
      world.clearAll();
      audio.click();
    } else if (id === 'gravity') {
      world.toggleGravity();
      audio.click();
    } else {
      tool = id;
      audio.click();
    }
  }

  function handlePointer() {
    const p = input.pointer;
    if (screen !== SCREEN_PLAY) return;
    // Toolbar clicks select tools; they never place beams.
    if (p.down && dragStart === null) {
      const hit = toolAt(p.x, p.y);
      if (hit) {
        applyToolAction(hit);
        dragStart = 'toolbar';
        return;
      }
    }
    if (dragStart === 'toolbar') {
      if (!p.down) dragStart = null;
      return;
    }
    if (tool === 'wood' || tool === 'steel' || tool === 'rope') {
      if (p.down && dragStart === null) {
        dragStart = { x: p.x, y: p.y };
      }
      if (dragStart && typeof dragStart === 'object') {
        const rot = input.takeRotate();
        let dx = p.x - dragStart.x;
        let dy = p.y - dragStart.y;
        if (rot > 0) {
          const len = Math.hypot(dx, dy) || 60;
          const ang = Math.atan2(dy, dx) + (rot * Math.PI) / 12;
          dx = Math.cos(ang) * len;
          dy = Math.sin(ang) * len;
        }
        ghost = { x1: dragStart.x, y1: dragStart.y, x2: dragStart.x + dx, y2: dragStart.y + dy };
      }
      if (input.takeRelease() && dragStart && typeof dragStart === 'object') {
        const r = world.placeBeam(dragStart.x, dragStart.y, p.releasedX, p.releasedY, tool);
        if (r === 'ok') audio.place();
        ghost = null;
        dragStart = null;
      }
    } else if (tool === 'wheel' || tool === 'weight') {
      if (input.takeRelease()) {
        world.placeBall(p.releasedX, p.releasedY, tool);
        audio.place();
      }
    } else if (tool === 'erase') {
      if (input.takeRelease()) {
        if (world.eraseAt(p.releasedX, p.releasedY) === 'ok') audio.click();
      }
    }
    if (!p.down && dragStart !== 'toolbar') {
      if (tool !== 'wood' && tool !== 'steel' && tool !== 'rope') dragStart = null;
      else if (ghost === null) dragStart = null;
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions) audio.unlock();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_GRAVITY && screen === SCREEN_PLAY) {
      world.toggleGravity();
    }
    if (actions & ACTION_UNDO && screen === SCREEN_PLAY) {
      if (world.undo()) audio.click();
    }
    const toolKey = input.takeToolKey();
    if (toolKey) {
      const t = TOOLS[Number(toolKey) - 1];
      if (t) applyToolAction(t.id);
    }
    if (actions & ACTION_SANDBOX && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startSandbox();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) {
        startLevel(0);
      } else if (screen === SCREEN_OVER) {
        const r = world.state.result;
        if (r && r.crossed && world.state.levelIndex < LEVELS.length - 1) startLevel(world.state.levelIndex + 1);
        else if (r && r.crossed) startSandbox();
        else startLevel(world.state.levelIndex);
      } else if (screen === SCREEN_PLAY) {
        world.drive(!world.state.driving);
        if (world.state.driving) audio.click();
      }
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP);
      if (world.state.result) startDemo();
      return;
    }
    const events = world.step(STEP);
    if (events & EVENT_BREAK) audio.break_();
    if (events & EVENT_WIN) {
      audio.win();
      endLevel();
    } else if (events & EVENT_FAIL) {
      audio.fail();
      endLevel();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handlePointer();
    audio.update(1 / 60);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { tool, ghost });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  startDemo();
  announce('BRIDGEWORKS. Press Space to start, S for the free sandbox.');
  requestAnimationFrame(frame);
}

// ---- test hooks: the same API the game uses, exposed for fuzz / autopilot / verify ----
window.__game = {
  world,
  get state() {
    return world.state;
  },
  /** Autopilot: build the strong bridge on level `i`, drive, run to the result. */
  autopilot(i = 0) {
    world.reset(i, 'level');
    world.buildBridge('strong');
    world.drive(true);
    let steps = 0;
    for (; steps < 15 * 60; steps += 1) {
      world.step(STEP);
      if (world.state.result) break;
    }
    return {
      crossed: !!(world.state.result && world.state.result.crossed),
      stars: world.state.result ? world.state.result.stars : 0,
      steps,
      beamsUsed: world.state.beamsUsed,
      score: world.state.score,
    };
  },
  /** Fuzz: `rounds` random build/drive sessions, each 90 fixed steps. Returns any errors. */
  fuzz(rounds = 400, fuzzSeed = 7) {
    const rng = createRandom(fuzzSeed);
    const mats = ['wood', 'steel', 'rope'];
    const errors = [];
    for (let r = 0; r < rounds; r += 1) {
      try {
        if (rng() < 0.5) world.reset(Math.floor(rng() * 3), 'level');
        else world.resetSandbox();
        if (rng() < 0.7) world.buildBridge(rng() < 0.5 ? 'strong' : 'weak');
        for (let s = 0; s < 90; s += 1) {
          const a = rng();
          if (a < 0.12) {
            world.placeBeam(rng() * 1280, 300 + rng() * 360, rng() * 1280, 300 + rng() * 360, mats[Math.floor(rng() * 3)]);
          } else if (a < 0.16) {
            world.placeBall(rng() * 1280, 200 + rng() * 400, rng() < 0.5 ? 'wheel' : 'weight');
          } else if (a < 0.19) {
            world.eraseAt(rng() * 1280, 300 + rng() * 360);
          } else if (a < 0.21) {
            world.undo();
          } else if (a < 0.23) {
            world.toggleGravity();
          }
          if (rng() < 0.3) world.drive(rng() < 0.6);
          world.step(STEP);
        }
      } catch (err) {
        errors.push({ round: r, message: String(err && err.message ? err.message : err) });
        if (errors.length >= 5) break;
      }
    }
    return { rounds, errors };
  },
  /** Determinism probe: same setup twice must hash identical. */
  determinism() {
    const run = () => {
      world.reset(1, 'level');
      world.buildBridge('weak');
      world.drive(true);
      for (let i = 0; i < 600; i += 1) world.step(STEP);
      return world.hash();
    };
    const h1 = run();
    const h2 = run();
    return { h1, h2, same: h1 === h2 };
  },
};

if (shot) runShot(shot);
else runGame();
