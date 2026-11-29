// Tumbleworks game state: four challenge scenes on one physics world,
// scoring, explosions, glass shattering and body recycling.
// The headless harness drives this module directly, so its public API is
// the contract: createGame, updateGame, launchWreckingBall, rollCrate,
// detonate, buildCart, resetChallenge, setChallenge, bodyCount.
import { FIELD, STEP } from './config.js';
import {
  addBody, addJoint, boxBody, circleBody, createWorld, pinJoint,
  removeBody, ropeJoint, stepWorld, weldJoint,
} from './physics.js';

export const CHALLENGES = {
  sandbox: { name: 'Sandbox', hint: 'Build with the toolbar, then smash it. Drag parts to move them.' },
  tower: { name: 'Tower Takedown', hint: 'Launch wrecking balls and knock down 70% of the tower.' },
  bridge: { name: 'Bridge the Gap', hint: 'Span the ravine and roll the crate to the flag.' },
  catapult: { name: 'Catapult', hint: 'Drop the metal weight on the arm and land the payload on the pad.' },
};

const MAX_DYNAMIC = 250;

export function createGame(challengeId, audio, particles) {
  const state = {
    world: createWorld(),
    challengeId: challengeId || 'sandbox',
    audio: audio || null,
    particles: particles || null,
    score: 0,
    won: false,
    ballsLeft: 3,
    crate: null,
    flag: null,
    payload: null,
    weight: null,
    pad: null,
    towerBlocks: [],
    castleBlocks: [],
    time: 0,
    shake: 0,
    mouse: null,
    paused: false,
    tool: 'grab',
    spawnMaterial: 'wood',
    spawnShape: 'box',
  };
  buildScene(state, state.challengeId);
  return state;
}

function ground(state) {
  const w = state.world;
  addBody(w, boxBody(640, FIELD.groundY + 40, 2200, 80, { static: true, material: 'stone', label: 'ground' }));
  addBody(w, boxBody(-60, 400, 80, 900, { static: true, material: 'stone', label: 'wall' }));
  addBody(w, boxBody(1340, 400, 80, 900, { static: true, material: 'stone', label: 'wall' }));
}

function buildSandbox(state) {
  const w = state.world;
  ground(state);
  // A stepped castle of 20 wooden blocks: rows of 6, 5, 4, 3, 2.
  const rows = [6, 5, 4, 3, 2];
  for (let r = 0; r < rows.length; r++) {
    const count = rows[r];
    const y = FIELD.groundY - 14 - r * 28;
    for (let i = 0; i < count; i++) {
      const x = 380 + (i - (count - 1) / 2) * 56;
      const block = boxBody(x, y, 56, 28, { material: 'wood', essential: true, label: 'castle' });
      addBody(w, block);
      state.castleBlocks.push(block);
    }
  }
  // A cart parked on the ground, a glass pane, TNT and a few loose balls.
  // The cart's wheels rest on the ground: wheel centres sit 38px below the
  // chassis centre, so the chassis sits 17px above the ground line.
  buildCart(w, 700, 593);
  addBody(w, boxBody(980, FIELD.groundY - 40, 90, 80, { material: 'glass', essential: true, label: 'pane' }));
  addBody(w, boxBody(1120, FIELD.groundY - 22, 44, 44, { material: 'tnt', essential: true, label: 'tnt' }));
  addBody(w, boxBody(560, FIELD.groundY - 30, 60, 60, { material: 'stone', essential: true, label: 'block' }));
  addBody(w, circleBody(150, FIELD.groundY - 24, 24, { material: 'wood', essential: true, label: 'ball' }));
  addBody(w, circleBody(1100, FIELD.groundY - 26, 26, { material: 'rubber', essential: true, label: 'ball' }));
}

function buildTower(state) {
  const w = state.world;
  ground(state);
  // A wall of 16 blocks, four columns by four rows, waiting to be knocked down.
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const block = boxBody(850 + c * 60, FIELD.groundY - 15 - r * 30, 60, 30,
        { material: 'wood', essential: true, label: 'tower' });
      block.homeX = block.x;
      block.homeY = block.y;
      addBody(w, block);
      state.towerBlocks.push(block);
    }
  }
  // A spare rubber ball past the tower, clear of the wrecking ball's path.
  addBody(w, circleBody(1150, FIELD.groundY - 24, 24, { material: 'rubber', essential: true, label: 'ball' }));
}

function buildBridge(state) {
  const w = state.world;
  // Two cliffs with a ravine between them; the floor of the ravine is deep.
  addBody(w, boxBody(280, 720, 560, 160, { static: true, material: 'stone', label: 'cliff' }));
  addBody(w, boxBody(1000, 720, 560, 160, { static: true, material: 'stone', label: 'cliff' }));
  addBody(w, boxBody(640, 790, 200, 40, { static: true, material: 'stone', label: 'pit' }));
  addBody(w, boxBody(-60, 400, 80, 900, { static: true, material: 'stone', label: 'wall' }));
  addBody(w, boxBody(1340, 400, 80, 900, { static: true, material: 'stone', label: 'wall' }));
  // The crate starts on the left cliff; the flag waits on the right one.
  state.crate = circleBody(420, 640 - 24, 24,
    { material: 'wood', friction: 0.2, essential: true, label: 'crate' });
  addBody(w, state.crate);
  state.flag = { x: 1010, y: 640 };
  // A tethered balloon drifts over the ravine for colour.
  const anchor = boxBody(300, 640, 10, 10, { static: true, ghost: true, label: 'anchor' });
  addBody(w, anchor);
  const balloon = circleBody(300, 420, 26, { material: 'balloon', essential: true, label: 'balloon' });
  addBody(w, balloon);
  addJoint(w, ropeJoint(anchor, balloon, { x: 0, y: 0 }, { x: 0, y: 0 }, 260));
  // A couple of spare planks and a ball on the left cliff.
  addBody(w, boxBody(200, 640 - 7, 120, 14, { material: 'wood', essential: true, label: 'plank' }));
  addBody(w, circleBody(120, 640 - 20, 20, { material: 'rubber', essential: true, label: 'ball' }));
}

function buildCatapult(state) {
  const w = state.world;
  ground(state);
  // Fulcrum post, a long wooden arm pinned at its centre, a launch lip
  // welded to the arm's left end, and a wide landing pad on the ground.
  // The post is a ghost: it holds the pin but never collides with the arm,
  // so no contact torque can tip the arm the wrong way; the renderer still
  // draws it (see drawGhost).
  const fulcrum = boxBody(560, 604, 24, 88, { static: true, ghost: true, material: 'stone', label: 'fulcrum' });
  fulcrum.drawGhost = true;
  addBody(w, fulcrum);
  // Rest post under the arm's left end: the payload's weight would
  // otherwise tip the arm until its left end grounds out, dropping the
  // payload into the pad before the player ever fires. The post holds
  // the arm at its rest angle and lifts clear as the arm swings up.
  // Its top sits at y=620, so a payload landing on it still counts.
  addBody(w, boxBody(466, 634, 36, 28, { static: true, material: 'stone', essential: true, label: 'stop' }));
  const arm = boxBody(560, 553, 220, 14, { material: 'wood', angle: -0.55, essential: true, label: 'arm' });
  addBody(w, arm);
  addJoint(w, pinJoint(fulcrum, arm, { x: 0, y: -51 }, { x: 0, y: 0 }));
  const lip = boxBody(466, 587, 16, 30, { material: 'wood', angle: -0.55, essential: true, label: 'lip' });
  addBody(w, lip);
  addJoint(w, weldJoint(arm, lip, { x: -104, y: -10 }, { x: -6, y: 10 }, { x: -92, y: -11 }, { x: 6, y: 10 }));
  // Second lip on the payload's other side: together the two lips form a
  // cup, so the payload cannot slide along the tilting arm and off the
  // wrong end — it rides the arm and is thrown up and to the left. The
  // cup is wider than the payload so nothing wedges.
  const lipR = boxBody(515, 556, 16, 30, { material: 'wood', angle: -0.55, essential: true, label: 'lipR' });
  addBody(w, lipR);
  addJoint(w, weldJoint(arm, lipR, { x: -48, y: -8 }, { x: -6, y: 12 }, { x: -32, y: -8 }, { x: 6, y: 12 }));
  // The payload is a box, not a ball: a round payload would roll along
  // the arm as it swings. It rests on the arm against the lip.
  state.payload = boxBody(480, 575, 28, 28, { material: 'wood', color: '#e8833a', essential: true, label: 'payload' });
  addBody(w, state.payload);
  state.weight = circleBody(700, FIELD.groundY - 22, 22, { material: 'metal', essential: true, label: 'weight' });
  addBody(w, state.weight);
  // Landing pad on the ground where the payload actually comes down: the
  // arm swings through and releases the payload up and over the fulcrum,
  // so it lands to the right (measured rest positions x=909..1109).
  state.pad = { x0: 850, x1: 1180, y: FIELD.groundY };
  // A spare ball and a stone block for the player to play with.
  addBody(w, circleBody(150, FIELD.groundY - 24, 24, { material: 'rubber', essential: true, label: 'ball' }));
  addBody(w, boxBody(1150, FIELD.groundY - 30, 60, 60, { material: 'stone', essential: true, label: 'block' }));
}

function buildScene(state, challengeId) {
  state.world.bodies.length = 0;
  state.world.joints.length = 0;
  state.world.time = 0;
  state.crate = null;
  state.flag = null;
  state.payload = null;
  state.weight = null;
  state.pad = null;
  state.towerBlocks = [];
  state.castleBlocks = [];
  state.mouse = null;
  state.challengeId = challengeId;
  if (challengeId === 'tower') buildTower(state);
  else if (challengeId === 'bridge') buildBridge(state);
  else if (challengeId === 'catapult') buildCatapult(state);
  else buildSandbox(state);
}

export function setChallenge(state, challengeId) {
  state.score = 0;
  state.won = false;
  state.ballsLeft = 3;
  buildScene(state, challengeId);
}

export function resetChallenge(state) {
  state.score = 0;
  state.won = false;
  state.ballsLeft = 3;
  buildScene(state, state.challengeId);
}

export function bodyCount(state) {
  return state.world.bodies.length;
}

// A cart: wooden chassis with two rubber wheels pinned at its corners, so
// the wheels stay attached while the cart rolls. The pins sit well below
// the chassis, so the wheel tops never touch the chassis bottom: a
// chassis-to-wheel contact would brake the wheels with its friction.
// Wheel centres sit 61px from the chassis centre.
export function buildCart(world, x, y) {
  const chassis = boxBody(x, y, 100, 26, { material: 'wood', essential: true, label: 'chassis' });
  addBody(world, chassis);
  const wheels = [];
  for (const side of [-1, 1]) {
    const wheel = circleBody(x + side * 48, y + 38, 17,
      { material: 'rubber', restitution: 0.1, essential: true, label: 'wheel' });
    addBody(world, wheel);
    addJoint(world, pinJoint(chassis, wheel, { x: side * 48, y: 38 }, { x: 0, y: 0 }));
    wheels.push(wheel);
  }
  return { chassis, wheels };
}

export function launchWreckingBall(state) {
  if (state.ballsLeft <= 0) return false;
  state.ballsLeft -= 1;
  // Launched on an arc so it arrives at the tower still airborne, at
  // second-row height, and meets the blocks face-on instead of rolling
  // into the bottom row's corner and bouncing back. Heavy and dead
  // (low restitution) so it plows through the tower instead of rebounding.
  const ball = circleBody(120, 480, 40, { material: 'metal', restitution: 0.05, label: 'wrecking' });
  ball.vx = 1000;
  ball.vy = -350;
  addBody(state.world, ball);
  if (state.audio) state.audio.launch();
  return true;
}

export function rollCrate(state) {
  if (!state.crate) return false;
  const crate = state.crate;
  crate.vx = 380;
  crate.vy = 0;
  crate.av = 380 / 24;
  crate.sleeping = false;
  crate.sleepTime = 0;
  return true;
}

export function detonate(state, x, y) {
  const world = state.world;
  const radius = 280;
  for (const b of [...world.bodies]) {
    if (b.static) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) continue;
    if (b.material === 'tnt' && dist < 50) {
      removeBody(world, b);
      continue;
    }
    const push = 1500 * (1 - dist / radius) + 200;
    const nx = dist > 1e-6 ? dx / dist : 1;
    const ny = dist > 1e-6 ? dy / dist : 0;
    b.vx += nx * push;
    b.vy += ny * push - 120;
    b.sleeping = false;
    b.sleepTime = 0;
    if (b.material === 'glass') b.impact = Math.max(b.impact, 600);
  }
  state.shake = 14;
  if (state.particles) state.particles.burst(x, y, '#ff7a3c');
  if (state.audio) state.audio.blast();
}

function shatterGlass(state, glass) {
  const world = state.world;
  removeBody(world, glass);
  for (let i = 0; i < 4; i++) {
    const shard = boxBody(
      glass.x + (Math.random() - 0.5) * 40,
      glass.y + (Math.random() - 0.5) * 30,
      22, 14,
      { material: 'glass', angle: Math.random() * Math.PI },
    );
    shard.shard = true;
    shard.vx = (Math.random() - 0.5) * 320;
    shard.vy = -120 - Math.random() * 160;
    shard.av = (Math.random() - 0.5) * 6;
    addBody(world, shard);
  }
  if (state.particles) state.particles.burst(glass.x, glass.y, '#bfe3ea');
  if (state.audio) state.audio.shatter();
}

function updateScore(state) {
  if (state.challengeId === 'tower' && state.towerBlocks.length > 0) {
    let fallen = 0;
    for (const b of state.towerBlocks) {
      const moved = Math.hypot(b.x - b.homeX, b.y - b.homeY);
      if (moved > 55 || Math.abs(b.angle) > 0.6) fallen++;
    }
    state.score = Math.round((100 * fallen) / state.towerBlocks.length);
    if (state.score >= 70 && !state.won) {
      state.won = true;
      if (state.audio) state.audio.win();
      if (state.particles) state.particles.spawn(940, 420, { count: 40, colors: ['#ffd23e', '#ff7a3c', '#7dd87d', '#6ab8ff'], speed: 500, life: 1.1 });
    }
  } else if (state.challengeId === 'bridge' && state.crate && state.flag) {
    if (!state.won && state.crate.x >= state.flag.x - 20) {
      state.won = true;
      if (state.audio) state.audio.win();
      if (state.particles) state.particles.spawn(state.flag.x, 560, { count: 40, colors: ['#ffd23e', '#ff7a3c', '#7dd87d', '#6ab8ff'], speed: 500, life: 1.1 });
    }
  } else if (state.challengeId === 'catapult' && state.payload && state.pad) {
    const p = state.payload;
    const speed = Math.hypot(p.vx, p.vy);
    if (!state.won && p.x >= state.pad.x0 && p.x <= state.pad.x1 && p.y > 600 && speed < 500) {
      state.won = true;
      if (state.audio) state.audio.win();
      if (state.particles) state.particles.spawn(p.x, p.y - 20, { count: 40, colors: ['#ffd23e', '#ff7a3c', '#7dd87d', '#6ab8ff'], speed: 500, life: 1.1 });
    }
  }
}

export function updateGame(state, dt) {
  const step = dt || STEP;
  state.time += step;
  if (state.paused) return;
  // The grab tool steers its body toward the pointer with a strong velocity
  // target, so dragging feels direct and a crate follows the pointer.
  const mouse = state.mouse;
  if (mouse && mouse.body) {
    const b = mouse.body;
    if (!state.world.bodies.includes(b)) {
      state.mouse = null;
    } else {
      b.sleeping = false;
      b.sleepTime = 0;
      const clamp = (v) => Math.max(-2600, Math.min(2600, v));
      b.vx = clamp((mouse.x - b.x) * 14);
      b.vy = clamp((mouse.y - b.y) * 14);
    }
  }
  stepWorld(state.world, step);
  // Glass shatters on a hard knock; TNT pops on a hard knock.
  for (const b of [...state.world.bodies]) {
    if (b.static) continue;
    if (b.material === 'glass' && !b.shard && b.impact > 250) shatterGlass(state, b);
    else if (b.material === 'tnt' && b.impact > 350) detonate(state, b.x, b.y);
  }
  updateScore(state);
  // Recycle the oldest loose bodies so a long session never grows without
  // bound; scene pieces are essential and are never recycled. The cap
  // counts every dynamic body, scene pieces included.
  const dyn = state.world.bodies.filter((b) => !b.static);
  if (dyn.length > MAX_DYNAMIC) {
    const loose = dyn.filter((b) => !b.essential);
    loose.sort((p, q) => (p.bornAt - q.bornAt) || (p.seq - q.seq));
    for (let i = 0; i < dyn.length - MAX_DYNAMIC && i < loose.length; i++) {
      removeBody(state.world, loose[i]);
    }
  }
  if (state.particles) state.particles.update(step);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - step * 30);
}
