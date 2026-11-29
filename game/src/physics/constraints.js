// Distance constraints (the beams, ropes and truck frame): each one holds two particles a
// fixed rest length apart. strain = |dist - rest| / rest; stress = strain / breakStrain, so
// stress 1.0 is the snap point. A constraint that sits past its break strain for two steps in
// a row breaks — that delay stops single-frame spikes from snapping a healthy bridge.
export function createConstraint(a, b, material) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b,
    rest: Math.hypot(dx, dy),
    type: material,
    broken: false,
    stress: 0,
    load: 0,
    overSteps: 0,
  };
}

/** Solve one constraint once. Returns the strain measured this pass. */
export function solveConstraint(c, breakStrain, stiffness, tensionOnly) {
  if (c.broken) return 0;
  const { a, b } = c;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  if (dist === 0) return 0;
  // A rope only pulls when stretched; it never pushes back when slack.
  if (tensionOnly && dist < c.rest) {
    c.stress = 0;
    return 0;
  }
  const strain = Math.abs(dist - c.rest) / c.rest;
  // Peak strain this step (the solver converges it away, so keep the max), and the
  // positional correction this pass needed — the load signal: a beam carrying the truck
  // needs a big correction every step, an idle one almost none.
  const s = strain / breakStrain;
  if (s > c.stress) c.stress = s;
  c.load += Math.abs(dist - c.rest);
  const diff = (dist - c.rest) / dist;
  const w = a.invMass + b.invMass;
  if (w === 0) return strain;
  // Move each end along the axis by its share of the error, weighted by inverse mass.
  const ax = (dx * diff * a.invMass) / w;
  const ay = (dy * diff * a.invMass) / w;
  const bx = (dx * diff * b.invMass) / w;
  const by = (dy * diff * b.invMass) / w;
  a.x += ax;
  a.y += ay;
  b.x -= bx;
  b.y -= by;
  return strain;
}

/**
 * Run the solver over all constraints. Returns the list of constraints that snapped this
 * call (each carries its midpoint for the break effect). `breakable` gates breaking so the
 * title-screen demo never snaps.
 */
export function solveAll(constraints, materials, iterations, breakable, onBreak) {
  const snapped = [];
  for (let i = 0; i < constraints.length; i += 1) {
    constraints[i].stress = 0;
    constraints[i].load = 0;
  }
  for (let it = 0; it < iterations; it += 1) {
    for (let i = 0; i < constraints.length; i += 1) {
      const c = constraints[i];
      if (c.broken) continue;
      const m = materials[c.type];
      solveConstraint(c, m.breakStrain, m.stiffness, !!m.tensionOnly);
    }
  }
  // Fold nothing else into stress here: geometric peak strain is the display value;
  // bending failure is judged in world.js from joint angles, and the load signal
  // (c.load) is recorded for debugging only — it cannot separate a loaded truss
  // from a sagging deck, so it must never break a beam.
  for (let i = 0; i < constraints.length; i += 1) {
    constraints[i].stress = Math.min(2, constraints[i].stress);
  }
  if (!breakable) return snapped;
  for (let i = 0; i < constraints.length; i += 1) {
    const c = constraints[i];
    if (c.broken) continue;
    const m = materials[c.type];
    if (c.stress >= 1) {
      c.overSteps += 1;
      if (c.overSteps >= 2) {
        c.broken = true;
        snapped.push(c);
        if (onBreak) onBreak(c);
      }
    } else {
      c.overSteps = 0;
    }
  }
  return snapped;
}
