// Collision: the ground (two banks with a gap between them), the cliff walls, and round
// bodies (truck wheels, weight balls) rolling on beam segments. Beams themselves are held by
// their joints; only round bodies need segment collision, which keeps the solver cheap.
import { FIELD } from '../config.js';

/** Push a particle out of the ground and cliff walls. Returns true if it touched ground. */
export function collideGround(p, gapStart, gapEnd) {
  if (p.pinned || p.dead) return false;
  let touched = false;
  const onBank = p.x < gapStart || p.x > gapEnd;
  if (onBank && p.y + p.r > FIELD.groundY) {
    p.y = FIELD.groundY - p.r;
    // Ground friction: kill most of the horizontal slide on contact.
    p.px += (p.x - p.px) * 0.25;
    touched = true;
  }
  // Cliff walls: only a body already below ground level (fallen into the gap) is
  // pushed out of the cliff face. A wheel rolling on the bank sits with its centre
  // above groundY and must never be clamped here.
  if (p.y > FIELD.groundY && p.y < FIELD.height) {
    if (p.x > gapStart - p.r && p.x < gapStart) {
      p.x = gapStart - p.r;
      touched = true;
    } else if (p.x < gapEnd + p.r && p.x > gapEnd) {
      p.x = gapEnd + p.r;
      touched = true;
    }
  }
  // Anything that falls below the world is caught at the pit floor so it never escapes.
  if (p.y > FIELD.pitFloor) {
    p.y = FIELD.pitFloor;
    p.py = p.y;
    p.px = p.x;
  }
  return touched;
}

/**
 * Push a round particle out of a beam segment (a)-(b). Two-sided: the particle is
 * pushed out fully, and the beam's ends are pushed the other way by a share of the
 * penetration — that is how the truck's weight gets into the bridge. Without the
 * reaction the bridge never feels the truck at all and any deck holds anything.
 */
export function collideSegment(p, a, b) {
  if (p.pinned || p.dead) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return false;
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + dx * t;
  const cy = a.y + dy * t;
  let ox = p.x - cx;
  let oy = p.y - cy;
  const d = Math.hypot(ox, oy);
  if (d >= p.r || d === 0) return false;
  ox /= d;
  oy /= d;
  const pen = p.r - d;
  p.x = cx + ox * p.r;
  p.y = cy + oy * p.r;
  // Reaction: the nearer end takes the bigger share; pinned ends take none.
  const push = pen * 1.0;
  if (a.invMass > 0) {
    a.x -= ox * push * (1 - t);
    a.y -= oy * push * (1 - t);
  }
  if (b.invMass > 0) {
    b.x -= ox * push * t;
    b.y -= oy * push * t;
  }
  return true;
}
