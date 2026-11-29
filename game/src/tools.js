// Pointer tools for Tumbleworks: grab and drag, spawn shapes, TNT, joints,
// wrecking ball and erase. The harness drives grab-drag through these
// functions, so pointerDown/Move/Up take plain canvas coordinates.
import { FIELD } from './config.js';
import {
  addBody, addJoint, boxBody, circleBody, pinJoint, removeBody,
  ropeJoint, springJoint, weldJoint,
} from './physics.js';
import { detonate, launchWreckingBall } from './world.js';

export const TOOL_NAMES = ['grab', 'box', 'ball', 'tnt', 'wrecking', 'rope', 'pin', 'spring', 'weld', 'erase'];

export function createTools(game) {
  return {
    game,
    tool: 'grab',
    material: 'wood',
    shape: 'box',
    downPos: null,
    jointStart: null,
    mouse: null,
  };
}

export function setTool(tools, name) {
  if (TOOL_NAMES.includes(name)) {
    tools.tool = name;
    tools.game.tool = name;
    tools.jointStart = null;
    tools.game.mouse = null;
  }
  return tools.tool;
}

function bodyAt(game, x, y, radius) {
  const bodies = game.world.bodies;
  let best = null;
  let bestD = radius;
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    if (b.static || b.ghost) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    const reach = (b.shape === 'circle' ? b.r : Math.max(b.w, b.h) / 2) + 14;
    if (d < reach && d < bestD + reach) {
      if (!best || d < bestD) { best = b; bestD = d; }
    }
  }
  return best;
}

function localPoint(body, x, y) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = x - body.x;
  const dy = y - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function pointerDown(tools, x, y) {
  const game = tools.game;
  tools.downPos = { x, y };
  if (tools.tool === 'grab') {
    const body = bodyAt(game, x, y, 60);
    if (body) {
      game.mouse = { body, x, y };
      tools.mouse = game.mouse;
    }
    return;
  }
  if (tools.tool === 'box' || tools.tool === 'ball') {
    spawnShape(tools, x, y);
    return;
  }
  if (tools.tool === 'tnt') {
    const tnt = boxBody(x, y, 44, 44, { material: 'tnt', label: 'tnt' });
    addBody(game.world, tnt);
    return;
  }
  if (tools.tool === 'wrecking') {
    launchWreckingBall(game);
    return;
  }
  if (tools.tool === 'erase') {
    const body = bodyAt(game, x, y, 80);
    if (body && !body.essential) removeBody(game.world, body);
    return;
  }
  if (tools.tool === 'rope' || tools.tool === 'pin' || tools.tool === 'spring' || tools.tool === 'weld') {
    const body = bodyAt(game, x, y, 70);
    if (!body) {
      // Start a joint from a fresh anchor point in empty space.
      const anchor = boxBody(x, y, 10, 10, { static: true, ghost: true, label: 'anchor' });
      addBody(game.world, anchor);
      tools.jointStart = { body: anchor, point: { x: 0, y: 0 } };
      return;
    }
    if (!tools.jointStart) {
      tools.jointStart = { body, point: localPoint(body, x, y) };
      return;
    }
    const a = tools.jointStart.body;
    const b = body;
    const pa = tools.jointStart.point;
    const pb = localPoint(b, x, y);
    if (a === b) { tools.jointStart = null; return; }
    if (tools.tool === 'rope') {
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      addJoint(game.world, ropeJoint(a, b, pa, pb, Math.max(20, len)));
    } else if (tools.tool === 'pin') {
      addJoint(game.world, pinJoint(a, b, pa, pb));
    } else if (tools.tool === 'spring') {
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      addJoint(game.world, springJoint(a, b, pa, pb, Math.max(30, len * 0.7), { stiffness: 1.5, damping: 0.2 }));
    } else if (tools.tool === 'weld') {
      const off = 12;
      addJoint(game.world, weldJoint(
        a, b,
        { x: pa.x - off, y: pa.y }, { x: pb.x - off, y: pb.y },
        { x: pa.x + off, y: pa.y }, { x: pb.x + off, y: pb.y },
      ));
    }
    tools.jointStart = null;
  }
}

export function pointerMove(tools, x, y) {
  if (tools.game.mouse) {
    tools.game.mouse.x = x;
    tools.game.mouse.y = y;
  }
}

export function pointerUp(tools, x, y) {
  tools.game.mouse = null;
  tools.mouse = null;
  tools.downPos = null;
}

export function spawnShape(tools, x, y) {
  const game = tools.game;
  const material = tools.material || 'wood';
  let body;
  if (tools.shape === 'ball' || tools.tool === 'ball') {
    body = circleBody(x, y, 24, { material, label: 'spawn' });
  } else {
    body = boxBody(x, y, 56, 56, { material, label: 'spawn' });
  }
  addBody(game.world, body);
  return body;
}

export function spawnAt(game, x, y, shape, material) {
  const tools = createTools(game);
  tools.shape = shape || 'box';
  tools.material = material || 'wood';
  return spawnShape(tools, x, y);
}

export function clearLoose(game) {
  for (const b of [...game.world.bodies]) {
    if (!b.static && !b.essential) removeBody(game.world, b);
  }
  game.world.joints = game.world.joints.filter((j) => j.a.essential || j.b.essential || j.a.static || j.b.static);
}

export { detonate };
export { FIELD };
