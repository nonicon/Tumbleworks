// Tumbleworks physics: a small custom rigid-body engine.
// Circles and convex boxes (axis-aligned in local space), gravity, sequential
// impulses with warm starting, joints (pin, rope, spring, weld) and sleep.
// Units are pixels and seconds; y grows downward.
import { FIELD, materialProps } from './config.js';

const ITERATIONS = 20;
const POSITION_PERCENT = 0.5;
const POSITION_SLOP = 0.5;
const BAUMGARTE = 0.02;
const SLEEP_SPEED = 8;
const SLEEP_TIME = 0.6;
const RESTITUTION_SPEED = 60;
const WAKE_SPEED = 40;
// A hair of contact slop: bodies that are exactly touching (or a hair
// apart) already count as in contact, so a stack that spawns resting is
// held from the first step instead of free-falling as a formation and
// landing row by row.
const CONTACT_SLOP = 0.01;

let nextId = 1;

export function createWorld(gravity = { x: 0, y: FIELD.gravity }) {
  return { gravity: { x: gravity.x, y: gravity.y }, bodies: [], joints: [], time: 0, bodySeq: 0, warmCache: new Map() };
}

// Warm-start bookkeeping: last step's accumulated contact impulses, kept
// per body pair so the next step can re-apply them before solving.
function pairKey(a, b) {
  return a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
}

function applyWarm(world, contacts) {
  const cache = world.warmCache;
  if (!cache) return;
  for (const c of contacts) {
    if (c.a.sleeping || c.b.sleeping) continue;
    const saved = cache.get(pairKey(c.a, c.b));
    if (!saved) continue;
    let best = null;
    let bestD = 15;
    for (const s of saved) {
      const d = Math.hypot(s.px - c.px, s.py - c.py);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (!best) continue;
    // The stored normal may point the other way if the pair's roles
    // swapped; flip both impulse signs then so the vector stays the same.
    let nImp = best.nImp;
    let tImp = best.tImp;
    if (best.nx * c.nx + best.ny * c.ny < 0) { nImp = -nImp; tImp = -tImp; }
    c.nImp = nImp;
    c.tImp = tImp;
    const jx = c.nx * nImp - c.ny * tImp;
    const jy = c.ny * nImp + c.nx * tImp;
    applyImpulse(c.b, jx, jy, c.px, c.py);
    applyImpulse(c.a, -jx, -jy, c.px, c.py);
  }
}

function saveWarm(world, contacts) {
  // Replace the whole cache each step: only pairs still in contact keep
  // their impulses, and only this step's contact points are remembered.
  const next = new Map();
  for (const c of contacts) {
    const key = pairKey(c.a, c.b);
    if (!next.has(key)) next.set(key, []);
    next.get(key).push({
      px: c.px, py: c.py, nx: c.nx, ny: c.ny, nImp: c.nImp, tImp: c.tImp,
    });
  }
  world.warmCache = next;
}

function finishBody(body, opts) {
  const props = materialProps(opts.material || 'wood');
  body.id = nextId++;
  body.material = opts.material || 'wood';
  body.static = !!opts.static;
  body.ghost = !!opts.ghost;
  body.label = opts.label || '';
  body.essential = !!opts.essential;
  body.vx = opts.vx || 0;
  body.vy = opts.vy || 0;
  body.av = opts.av || 0;
  body.angle = opts.angle || 0;
  body.friction = opts.friction !== undefined ? opts.friction : props.friction;
  body.restitution = opts.restitution !== undefined ? opts.restitution : props.restitution;
  body.sleepTime = 0;
  body.sleeping = false;
  body.impact = 0;
  body.bornAt = opts.bornAt !== undefined ? opts.bornAt : 0;
  body.color = opts.color || '';
  if (body.static) {
    body.mass = Infinity;
    body.invMass = 0;
    body.inertia = Infinity;
    body.invInertia = 0;
  } else {
    body.mass = props.density * body.area;
    body.invMass = 1 / body.mass;
    body.inertia = body.shape === 'circle'
      ? 0.5 * body.mass * body.r * body.r
      : (body.mass * (body.w * body.w + body.h * body.h)) / 12;
    body.invInertia = 1 / body.inertia;
  }
  return body;
}

export function boxBody(x, y, w, h, opts = {}) {
  return finishBody({ shape: 'box', x, y, w, h, area: w * h }, opts);
}

export function circleBody(x, y, r, opts = {}) {
  return finishBody({ shape: 'circle', x, y, r, area: Math.PI * r * r }, opts);
}

export function addBody(world, body) {
  body.seq = world.bodySeq++;
  if (body.bornAt === 0 && world.time > 0) body.bornAt = world.time;
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  const i = world.bodies.indexOf(body);
  if (i !== -1) world.bodies.splice(i, 1);
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
}

export function addJoint(world, joint) {
  world.joints.push(joint);
  return joint;
}

export function pinJoint(a, b, anchorA, anchorB) {
  return { type: 'pin', a, b, ax: anchorA, bx: anchorB };
}

export function ropeJoint(a, b, anchorA, anchorB, length) {
  return { type: 'rope', a, b, ax: anchorA, bx: anchorB, length };
}

export function springJoint(a, b, anchorA, anchorB, restLength, opts = {}) {
  return {
    type: 'spring', a, b, ax: anchorA, bx: anchorB, rest: restLength,
    stiffness: opts.stiffness !== undefined ? opts.stiffness : 0.25,
    damping: opts.damping !== undefined ? opts.damping : 0.05,
  };
}

export function weldJoint(a, b, anchorA1, anchorB1, anchorA2, anchorB2) {
  return { type: 'weld', a, b, pairs: [[anchorA1, anchorB1], [anchorA2, anchorB2]] };
}

// ---- small vector helpers (plain objects, no allocation in hot paths avoided where easy) ----
function rot(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.av * ry, y: body.vy + body.av * rx };
}

function applyImpulse(body, jx, jy, px, py) {
  if (body.static || body.sleeping) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.av += body.invInertia * (rx * jy - ry * jx);
}

function effInvMass(body) {
  return body.static || body.sleeping ? 0 : body.invMass;
}

function effInvInertia(body) {
  return body.static || body.sleeping ? 0 : body.invInertia;
}

function wake(body) {
  if (body.sleeping) {
    body.sleeping = false;
    body.sleepTime = 0;
  }
}

// ---- narrow phase ----
function boxAxes(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function boxVerts(body) {
  const hw = body.w / 2;
  const hh = body.h / 2;
  return [
    rot(body, -hw, -hh), rot(body, hw, -hh),
    rot(body, hw, hh), rot(body, -hw, hh),
  ];
}

function circleBox(a, b) {
  // a is the circle, b is the box. Returns a contact or null.
  const c = Math.cos(-b.angle);
  const s = Math.sin(-b.angle);
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hw = b.w / 2;
  const hh = b.h / 2;
  let nx;
  let ny;
  let pen;
  let px;
  let py;
  if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
    // Centre inside the box: push out along the shallowest face.
    const ox = hw - Math.abs(lx);
    const oy = hh - Math.abs(ly);
    if (ox < oy) {
      nx = lx >= 0 ? 1 : -1; ny = 0; pen = ox;
      px = b.x + nx * hw; py = b.y;
    } else {
      nx = 0; ny = ly >= 0 ? 1 : -1; pen = oy;
      px = b.x; py = b.y + ny * hh;
    }
    const wc = Math.cos(b.angle);
    const ws = Math.sin(b.angle);
    const rnx = nx * wc - ny * ws;
    const rny = nx * ws + ny * wc;
    nx = rnx; ny = rny;
  } else {
    const cx = Math.max(-hw, Math.min(hw, lx));
    const cy = Math.max(-hh, Math.min(hh, ly));
    const wc = Math.cos(b.angle);
    const ws = Math.sin(b.angle);
    px = b.x + cx * wc - cy * ws;
    py = b.y + cx * ws + cy * wc;
    let ddx = a.x - px;
    let ddy = a.y - py;
    const dist = Math.hypot(ddx, ddy);
    if (dist > a.r + CONTACT_SLOP) return null;
    if (dist < 1e-6) { ddx = 0; ddy = -1; }
    else { ddx /= dist; ddy /= dist; }
    nx = ddx; ny = ddy;
    pen = Math.max(0, a.r - dist);
  }
  // Normal must point from A (circle) to B (box): flip it.
  return { a, b, px, py, nx: -nx, ny: -ny, pen, rest: 0, nImp: 0, tImp: 0 };
}

function clipSegment(p1, p2, nx, ny, offset) {
  // Keep the part of segment p1-p2 with dot(p, n) <= offset.
  const d1 = p1.x * nx + p1.y * ny - offset;
  const d2 = p2.x * nx + p2.y * ny - offset;
  const out = [];
  if (d1 <= 0) out.push(p1);
  if (d2 <= 0) out.push(p2);
  if (d1 * d2 < 0) {
    const t = d1 / (d1 - d2);
    out.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
  }
  return out;
}

function boxBox(a, b) {
  const axesA = boxAxes(a);
  const axesB = boxAxes(b);
  const axes = [axesA[0], axesA[1], axesB[0], axesB[1]];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let minOverlap = Infinity;
  let minAxis = null;
  let minFromA = true;
  for (let i = 0; i < 4; i++) {
    const ax = axes[i];
    const ra = Math.abs((a.w / 2) * (axesA[0].x * ax.x + axesA[0].y * ax.y))
      + Math.abs((a.h / 2) * (axesA[1].x * ax.x + axesA[1].y * ax.y));
    const rb = Math.abs((b.w / 2) * (axesB[0].x * ax.x + axesB[0].y * ax.y))
      + Math.abs((b.h / 2) * (axesB[1].x * ax.x + axesB[1].y * ax.y));
    const dist = Math.abs(dx * ax.x + dy * ax.y);
    const overlap = ra + rb - dist;
    if (overlap < -CONTACT_SLOP) return [];
    if (overlap < minOverlap) {
      minOverlap = overlap;
      minAxis = ax;
      minFromA = i < 2;
    }
  }
  // Reference box owns the axis of least penetration; the separating normal
  // must point from the reference box toward the incident box, whichever
  // of A and B the reference box is.
  const ref = minFromA ? a : b;
  const inc = minFromA ? b : a;
  let nx = minAxis.x;
  let ny = minAxis.y;
  if ((inc.x - ref.x) * nx + (inc.y - ref.y) * ny < 0) { nx = -nx; ny = -ny; }
  const refAxes = boxAxes(ref);
  const incAxes = boxAxes(inc);
  // Reference face: the face whose outward normal best matches n.
  const dots = [
    refAxes[0].x * nx + refAxes[0].y * ny,
    -refAxes[0].x * nx - refAxes[0].y * ny,
    refAxes[1].x * nx + refAxes[1].y * ny,
    -refAxes[1].x * nx - refAxes[1].y * ny,
  ];
  let best = 0;
  for (let i = 1; i < 4; i++) if (dots[i] > dots[best]) best = i;
  const faceAxis = best < 2 ? refAxes[0] : refAxes[1];
  const faceSign = (best === 0 || best === 2) ? 1 : -1;
  const halfAlong = best < 2 ? ref.w / 2 : ref.h / 2;
  const halfAcross = best < 2 ? ref.h / 2 : ref.w / 2;
  const fc = {
    x: ref.x + faceAxis.x * faceSign * halfAlong,
    y: ref.y + faceAxis.y * faceSign * halfAlong,
  };
  const tx = -faceAxis.y * faceSign;
  const ty = faceAxis.x * faceSign;
  // Incident face: the face whose outward normal best opposes n.
  const idots = [
    incAxes[0].x * nx + incAxes[0].y * ny,
    -incAxes[0].x * nx - incAxes[0].y * ny,
    incAxes[1].x * nx + incAxes[1].y * ny,
    -incAxes[1].x * nx - incAxes[1].y * ny,
  ];
  let ibest = 0;
  for (let i = 1; i < 4; i++) if (idots[i] < idots[ibest]) ibest = i;
  const ifaceAxis = ibest < 2 ? incAxes[0] : incAxes[1];
  const ifaceSign = (ibest === 0 || ibest === 2) ? 1 : -1;
  const ihalfAlong = ibest < 2 ? inc.w / 2 : inc.h / 2;
  const ihalfAcross = ibest < 2 ? inc.h / 2 : inc.w / 2;
  const ifc = {
    x: inc.x + ifaceAxis.x * ifaceSign * ihalfAlong,
    y: inc.y + ifaceAxis.y * ifaceSign * ihalfAlong,
  };
  const itx = -ifaceAxis.y * ifaceSign;
  const ity = ifaceAxis.x * ifaceSign;
  let seg = [
    { x: ifc.x + itx * ihalfAcross, y: ifc.y + ity * ihalfAcross },
    { x: ifc.x - itx * ihalfAcross, y: ifc.y - ity * ihalfAcross },
  ];
  // Clip against the reference face's side planes.
  seg = clipSegment(seg[0], seg[1], tx, ty, fc.x * tx + fc.y * ty + halfAcross);
  if (seg.length < 2) return [];
  seg = clipSegment(seg[0], seg[1], -tx, -ty, -(fc.x * tx + fc.y * ty) + halfAcross);
  if (seg.length < 2) return [];
  const contacts = [];
  for (const p of seg) {
    const sep = (p.x - fc.x) * nx + (p.y - fc.y) * ny;
    if (sep <= 0.5) {
      // Normal must point from A to B.
      const flip = ref === a ? 1 : -1;
      contacts.push({
        a, b, px: p.x, py: p.y,
        nx: nx * flip, ny: ny * flip,
        pen: Math.max(0, -sep), rest: 0, nImp: 0, tImp: 0,
      });
    }
  }
  return contacts;
}

function collide(a, b) {
  if (a.ghost || b.ghost) return [];
  if (a.shape === 'circle' && b.shape === 'circle') {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const pen = a.r + b.r - dist;
    if (pen < -CONTACT_SLOP) return [];
    let nx = 1;
    let ny = 0;
    if (dist > 1e-6) { nx = dx / dist; ny = dy / dist; }
    return [{
      a, b, px: a.x + nx * a.r, py: a.y + ny * a.r,
      nx, ny, pen: Math.max(0, pen), rest: 0, nImp: 0, tImp: 0,
    }];
  }
  if (a.shape === 'circle' && b.shape === 'box') return circleBox(a, b) ? [circleBox(a, b)] : [];
  if (a.shape === 'box' && b.shape === 'circle') {
    const c = circleBox(b, a);
    if (!c) return [];
    return [{ a, b, px: c.px, py: c.py, nx: -c.nx, ny: -c.ny, pen: c.pen, rest: 0, nImp: 0, tImp: 0 }];
  }
  return boxBox(a, b);
}

// ---- constraint solving ----
function solveContact(c, dt) {
  const { a, b } = c;
  const ima = effInvMass(a);
  const imb = effInvMass(b);
  const iia = effInvInertia(a);
  const iib = effInvInertia(b);
  if (ima + imb === 0) return;
  const rax = c.px - a.x;
  const ray = c.py - a.y;
  const rbx = c.px - b.x;
  const rby = c.py - b.y;
  const va = pointVelocity(a, c.px, c.py);
  const vb = pointVelocity(b, c.px, c.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  // Normal impulse.
  const vn = rvx * c.nx + rvy * c.ny;
  const rnA = rax * c.ny - ray * c.nx;
  const rnB = rbx * c.ny - rby * c.nx;
  const kn = ima + imb + iia * rnA * rnA + iib * rnB * rnB;
  const bias = (BAUMGARTE / dt) * Math.max(0, c.pen - POSITION_SLOP);
  const target = c.rest + bias;
  let dl = (target - vn) / kn;
  const oldN = c.nImp;
  c.nImp = Math.max(0, oldN + dl);
  dl = c.nImp - oldN;
  applyImpulse(b, c.nx * dl, c.ny * dl, c.px, c.py);
  applyImpulse(a, -c.nx * dl, -c.ny * dl, c.px, c.py);
  // Friction impulse, clamped by the accumulated normal impulse.
  const tx = -c.ny;
  const ty = c.nx;
  const va2 = pointVelocity(a, c.px, c.py);
  const vb2 = pointVelocity(b, c.px, c.py);
  const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const rtA = rax * ty - ray * tx;
  const rtB = rbx * ty - rby * tx;
  const kt = ima + imb + iia * rtA * rtA + iib * rtB * rtB;
  const mu = Math.sqrt(a.friction * b.friction);
  let dtImp = -vt / kt;
  const maxF = mu * c.nImp;
  const oldT = c.tImp;
  c.tImp = Math.max(-maxF, Math.min(maxF, oldT + dtImp));
  dtImp = c.tImp - oldT;
  applyImpulse(b, tx * dtImp, ty * dtImp, c.px, c.py);
  applyImpulse(a, -tx * dtImp, -ty * dtImp, c.px, c.py);
}

function solvePinPair(a, b, anchorA, anchorB, dt) {
  const ima = effInvMass(a);
  const imb = effInvMass(b);
  const iia = effInvInertia(a);
  const iib = effInvInertia(b);
  if (ima + imb === 0) return;
  const pa = rot(a, anchorA.x, anchorA.y);
  const pb = rot(b, anchorB.x, anchorB.y);
  const cx = pb.x - pa.x;
  const cy = pb.y - pa.y;
  const err = Math.hypot(cx, cy);
  if (err > 2 && ((a.sleeping && !b.sleeping) || (b.sleeping && !a.sleeping))) {
    wake(a);
    wake(b);
  }
  const va = pointVelocity(a, pa.x, pa.y);
  const vb = pointVelocity(b, pb.x, pb.y);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const rax = pa.x - a.x;
  const ray = pa.y - a.y;
  const rbx = pb.x - b.x;
  const rby = pb.y - b.y;
  const bias = 0.2 / dt;
  const bx = bias * cx;
  const by = bias * cy;
  // 2x2 effective mass matrix.
  const k11 = ima + imb + iia * ray * ray + iib * rby * rby;
  const k12 = -(iia * rax * ray + iib * rbx * rby);
  const k22 = ima + imb + iia * rax * rax + iib * rbx * rbx;
  const rhsx = -(rvx + bx);
  const rhsy = -(rvy + by);
  const det = k11 * k22 - k12 * k12;
  if (Math.abs(det) < 1e-12) return;
  const lx = (rhsx * k22 - rhsy * k12) / det;
  const ly = (k11 * rhsy - k12 * rhsx) / det;
  applyImpulse(b, lx, ly, pb.x, pb.y);
  applyImpulse(a, -lx, -ly, pa.x, pa.y);
}

function solveJoint(j, dt) {
  const { a, b } = j;
  if (j.type === 'pin') {
    solvePinPair(a, b, j.ax, j.bx, dt);
  } else if (j.type === 'weld') {
    for (const [aa, bb] of j.pairs) solvePinPair(a, b, aa, bb, dt);
  } else if (j.type === 'rope') {
    const ima = effInvMass(a);
    const imb = effInvMass(b);
    const iia = effInvInertia(a);
    const iib = effInvInertia(b);
    if (ima + imb === 0) return;
    const pa = rot(a, j.ax.x, j.ax.y);
    const pb = rot(b, j.bx.x, j.bx.y);
    let dx = pb.x - pa.x;
    let dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= j.length) return;
    if (dist < 1e-6) { dx = 0; dy = -1; } else { dx /= dist; dy /= dist; }
    const va = pointVelocity(a, pa.x, pa.y);
    const vb = pointVelocity(b, pb.x, pb.y);
    const rv = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
    const rax = pa.x - a.x;
    const ray = pa.y - a.y;
    const rbx = pb.x - b.x;
    const rby = pb.y - b.y;
    const crA = rax * dy - ray * dx;
    const crB = rbx * dy - rby * dx;
    const k = ima + imb + iia * crA * crA + iib * crB * crB;
    const bias = (0.2 / dt) * (dist - j.length);
    let lambda = (rv + bias) / k;
    if (lambda < 0) lambda = 0;
    applyImpulse(b, -dx * lambda, -dy * lambda, pb.x, pb.y);
    applyImpulse(a, dx * lambda, dy * lambda, pa.x, pa.y);
  }
}

export function stepWorld(world, dt) {
  world.time += dt;
  const bodies = world.bodies;
  const g = world.gravity;
  for (const b of bodies) b.impact = 0;

  // Spring joints apply forces before integration.
  for (const j of world.joints) {
    if (j.type !== 'spring') continue;
    const pa = rot(j.a, j.ax.x, j.ax.y);
    const pb = rot(j.b, j.bx.x, j.bx.y);
    let dx = pb.x - pa.x;
    let dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6) continue;
    dx /= dist; dy /= dist;
    const va = pointVelocity(j.a, pa.x, pa.y);
    const vb = pointVelocity(j.b, pb.x, pb.y);
    const rel = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
    const pull = j.stiffness * 8 * (dist - j.rest) + j.damping * 8 * rel;
    // pull is an acceleration along the spring axis: stretched springs draw
    // the two anchors together, and damping bleeds the relative motion.
    if (!j.a.static && !j.a.sleeping) {
      j.a.vx += dx * pull * dt;
      j.a.vy += dy * pull * dt;
    }
    if (!j.b.static && !j.b.sleeping) {
      j.b.vx -= dx * pull * dt;
      j.b.vy -= dy * pull * dt;
    }
  }

  // Gravity (balloons float: net upward pull, capped rise speed).
  for (const b of bodies) {
    if (b.static || b.sleeping) continue;
    if (b.material === 'balloon') {
      b.vy -= 0.25 * g.y * dt;
      if (b.vy < -220) b.vy = -220;
    } else {
      b.vx += g.x * dt;
      b.vy += g.y * dt;
    }
  }

  // Contacts, with the restitution target fixed at creation time so it stays
  // constant across every solver pass of this step.
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (let k = i + 1; k < bodies.length; k++) {
      const b = bodies[k];
      if (a.static && b.static) continue;
      if (a.sleeping && b.sleeping) continue;
      const found = collide(a, b);
      for (const c of found) {
        const va = pointVelocity(a, c.px, c.py);
        const vb = pointVelocity(b, c.px, c.py);
        const approach = -((vb.x - va.x) * c.nx + (vb.y - va.y) * c.ny);
        if (approach > WAKE_SPEED) { wake(a); wake(b); }
        c.rest = approach > RESTITUTION_SPEED
          ? Math.max(a.restitution, b.restitution) * approach
          : 0;
        if (approach > 0) {
          a.impact = Math.max(a.impact, approach);
          b.impact = Math.max(b.impact, approach);
        }
        contacts.push(c);
      }
    }
  }

  // Warm start: re-apply last step's accumulated impulses so the solver
  // only has to handle this step's change (gravity's new contribution),
  // which is what makes a tall stack converge instead of slowly sinking.
  applyWarm(world, contacts);

  // Velocity solver: 20 passes. The order of the contact points inside
  // each pair's manifold alternates every pass (symmetric Gauss-Seidel),
  // while the pairs themselves stay in generation order so a stack is
  // always solved bottom-up.
  const groups = [];
  {
    let start = 0;
    for (let i = 1; i <= contacts.length; i++) {
      if (i === contacts.length || contacts[i].a !== contacts[start].a || contacts[i].b !== contacts[start].b) {
        groups.push([start, i]);
        start = i;
      }
    }
  }
  for (let iter = 0; iter < ITERATIONS; iter++) {
    if (iter % 2 === 0) {
      for (const c of contacts) solveContact(c, dt);
    } else {
      for (const [s, e] of groups) {
        for (let i = e - 1; i >= s; i--) solveContact(contacts[i], dt);
      }
    }
    for (const j of world.joints) solveJoint(j, dt);
  }
  // Remember this step's accumulated impulses so the next step starts warm.
  saveWarm(world, contacts);

  // Integrate positions.
  for (const b of bodies) {
    if (b.static || b.sleeping) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
  }

  // Positional correction: push overlapping bodies apart (50% of the
  // penetration beyond a small slop), split by inverse mass.
  for (const c of contacts) {
    const ima = effInvMass(c.a);
    const imb = effInvMass(c.b);
    const sum = ima + imb;
    if (sum === 0) continue;
    const correction = Math.max(0, c.pen - POSITION_SLOP) * POSITION_PERCENT;
    if (correction <= 0) continue;
    const ax = c.nx * correction * (ima / sum);
    const ay = c.ny * correction * (ima / sum);
    const bx = c.nx * correction * (imb / sum);
    const by = c.ny * correction * (imb / sum);
    if (!c.a.static && !c.a.sleeping) { c.a.x -= ax; c.a.y -= ay; }
    if (!c.b.static && !c.b.sleeping) { c.b.x += bx; c.b.y += by; }
  }

  // Sleep: resting-contact impulses never touch the timer; only the body's
  // own speed does. A body with no contact and no joint at all wakes up, so
  // a body whose support was removed falls instead of hanging in the air.
  const touched = new Set();
  for (const c of contacts) { touched.add(c.a); touched.add(c.b); }
  for (const j of world.joints) { touched.add(j.a); touched.add(j.b); }
  for (const b of bodies) {
    if (b.static) continue;
    if (b.sleeping) {
      if (!touched.has(b)) wake(b);
      continue;
    }
    const speed = Math.hypot(b.vx, b.vy);
    if (speed < SLEEP_SPEED && Math.abs(b.av) < 0.2) {
      b.sleepTime += dt;
      if (b.sleepTime > SLEEP_TIME) {
        b.sleeping = true;
        b.vx = 0; b.vy = 0; b.av = 0;
      }
    } else {
      b.sleepTime = 0;
    }
  }
}
