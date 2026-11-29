// Verlet particles: position now, position last step, acceleration accumulated per step.
// No velocities are stored — velocity is (x - px), which makes the integrator stable for
// stiff bridge joints and trivially deterministic given the same inputs.
import { GRAVITY } from '../config.js';

export function createParticle(x, y, opts = {}) {
  const mass = opts.mass ?? 1;
  return {
    x, y, px: x, py: y, ax: 0, ay: 0,
    pinned: !!opts.pinned,
    mass,
    invMass: opts.pinned ? 0 : 1 / mass,
    r: opts.r ?? 3,
    kind: opts.kind ?? 'joint',
    dead: false,
  };
}

/** One verlet integration step for every free particle. dt is the fixed step (1/60). */
export function integrate(particles, dt, gravityOn, damping = 0.999) {
  const g = gravityOn ? GRAVITY : 0;
  const dt2 = dt * dt;
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    if (p.pinned || p.dead) continue;
    const vx = (p.x - p.px) * damping;
    const vy = (p.y - p.py) * damping;
    const nx = p.x + vx + p.ax * dt2;
    const ny = p.y + vy + (p.ay + g) * dt2;
    p.px = p.x;
    p.py = p.y;
    p.x = nx;
    p.y = ny;
    p.ax = 0;
    p.ay = 0;
  }
}

/** Shove a particle as if a force acted for one step (used by the truck motor). */
export function push(p, fx, fy, dt) {
  if (p.pinned || p.dead) return;
  p.ax += fx / p.mass;
  p.ay += fy / p.mass;
}
