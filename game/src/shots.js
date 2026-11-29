// Screenshot staging for Tumbleworks: each named shot arranges the game
// into a readable, dramatic frame and returns a one-line caption.
// The browser calls this when the page opens with ?shot=<name>; the
// headless harness calls it to prove each scene stages without errors.
import { addBody, boxBody, circleBody } from './physics.js';
import { FIELD } from './config.js';
import {
  buildCart, detonate, launchWreckingBall, rollCrate, setChallenge,
} from './world.js';

export function stageShot(game, shot) {
  if (shot === 'bridge') return stageBridgeShot(game);
  if (shot === 'vehicle') return stageVehicleShot(game);
  if (shot === 'blast') return stageBlastShot(game);
  return stageCoverShot(game);
}

function stageCoverShot(game) {
  // Sandbox castle, a cart mid-roll and a wrecking ball on its way in.
  setChallenge(game, 'sandbox');
  const cart = buildCart(game.world, 300, 560);
  cart.chassis.vx = 260;
  for (const wheel of cart.wheels) wheel.vx = 260;
  const ball = circleBody(150, 300, 34, { material: 'metal', label: 'wrecking' });
  ball.vx = 700;
  ball.vy = -80;
  addBody(game.world, ball);
  const flyer = circleBody(700, 300, 22, { material: 'rubber', label: 'ball' });
  flyer.vx = -260;
  flyer.vy = -320;
  addBody(game.world, flyer);
  return 'Tumbleworks — the castle stands as the wrecking ball swings in';
}

function stageBridgeShot(game) {
  setChallenge(game, 'bridge');
  addBody(game.world, boxBody(710, FIELD.groundY - 8, 420, 14, { material: 'wood', label: 'plank' }));
  rollCrate(game);
  return 'Bridge the Gap — the crate rolls across the plank toward the flag';
}

function stageVehicleShot(game) {
  setChallenge(game, 'sandbox');
  const cart = buildCart(game.world, 420, 560);
  cart.chassis.vx = 300;
  for (const wheel of cart.wheels) wheel.vx = 300;
  const ramp = boxBody(950, FIELD.groundY - 40, 200, 16, { material: 'wood', angle: -0.35, label: 'ramp' });
  addBody(game.world, ramp);
  const ball = circleBody(180, 260, 26, { material: 'rubber', label: 'ball' });
  ball.vx = 300;
  addBody(game.world, ball);
  return 'Tumbleworks — a cart with pinned wheels rolls down the ramp';
}

function stageBlastShot(game) {
  setChallenge(game, 'tower');
  launchWreckingBall(game);
  const tnt = boxBody(700, FIELD.groundY - 22, 44, 44, { material: 'tnt', label: 'tnt' });
  addBody(game.world, tnt);
  detonate(game, 700, FIELD.groundY - 60);
  return 'Tower Takedown — TNT blasts as the wrecking ball smashes the tower';
}
