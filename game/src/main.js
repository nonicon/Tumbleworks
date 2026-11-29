// Tumbleworks browser entry: canvas loop, toolbar wiring, pointer input
// and screenshot staging (?shot=cover|bridge|vehicle|blast).
// Everything runs from local files; the game makes no network request.
import { FIELD, STEP } from './config.js';
import { createGame, updateGame, setChallenge, resetChallenge, launchWreckingBall, rollCrate, CHALLENGES } from './world.js';
import { createAudio } from './audio.js';
import { createParticles } from './particles.js';
import { createTools, setTool, pointerDown, pointerMove, pointerUp, clearLoose, TOOL_NAMES } from './tools.js';
import { stageShot } from './shots.js';
import { drawGame } from './render.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const dpr = Math.min(2, window.devicePixelRatio || 1);
canvas.width = FIELD.width * dpr;
canvas.height = FIELD.height * dpr;
canvas.style.aspectRatio = `${FIELD.width} / ${FIELD.height}`;

const audio = createAudio();
const particles = createParticles();
const game = createGame('sandbox', audio, particles);
const tools = createTools(game);

const $ = (id) => document.getElementById(id);
const hintEl = $('hint');
const statsEl = $('stats');
const scoreEl = $('score');
const helpEl = $('help');
const toastEl = $('toast');

let shotLabel = '';
if (shotName) {
  shotLabel = stageShot(game, shotName);
  document.title = `Tumbleworks — ${shotLabel}`;
  // Let the staged scene settle for a second and a half so the screenshot
  // catches bodies mid-motion instead of their spawn poses.
  for (let i = 0; i < 90; i++) updateGame(game, STEP);
  const caption = document.createElement('div');
  caption.id = 'shot-caption';
  caption.textContent = shotLabel;
  document.body.appendChild(caption);
}

function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

function refreshChrome() {
  const def = CHALLENGES[game.challengeId];
  $('challenge-name').textContent = def.name;
  hintEl.textContent = def.hint;
  document.querySelectorAll('[data-challenge]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.challenge === game.challengeId);
  });
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tools.tool);
  });
  document.querySelectorAll('[data-material]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.material === tools.material);
  });
  scoreEl.textContent = game.challengeId === 'tower'
    ? `Score ${game.score}%  •  Wrecking balls left: ${game.ballsLeft}`
    : game.challengeId === 'bridge'
      ? (game.won ? 'Crate delivered!' : 'Roll the crate to the flag')
      : game.challengeId === 'catapult'
        ? (game.won ? 'Payload on the pad!' : 'Drop the weight on the arm')
        : `${game.world.bodies.filter((b) => !b.static).length} moving parts`;
}

document.querySelectorAll('[data-challenge]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ensure();
    audio.click();
    setChallenge(game, btn.dataset.challenge);
    refreshChrome();
    toast(`${CHALLENGES[game.challengeId].name} — ${CHALLENGES[game.challengeId].hint}`);
  });
});

document.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ensure();
    audio.click();
    setTool(tools, btn.dataset.tool);
    refreshChrome();
  });
});

document.querySelectorAll('[data-material]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ensure();
    audio.click();
    tools.material = btn.dataset.material;
    game.spawnMaterial = btn.dataset.material;
    refreshChrome();
  });
});

$('btn-launch').addEventListener('click', () => {
  audio.ensure();
  if (launchWreckingBall(game)) toast('Wrecking ball away!');
  else toast('No wrecking balls left — reset the challenge.');
  refreshChrome();
});
$('btn-roll').addEventListener('click', () => {
  audio.ensure();
  if (rollCrate(game)) toast('Crate rolling!');
  refreshChrome();
});
$('btn-clear').addEventListener('click', () => {
  clearLoose(game);
  toast('Loose parts cleared.');
  refreshChrome();
});
$('btn-reset').addEventListener('click', () => {
  resetChallenge(game);
  toast('Challenge reset.');
  refreshChrome();
});
$('btn-pause').addEventListener('click', () => {
  game.paused = !game.paused;
  $('btn-pause').textContent = game.paused ? 'Resume' : 'Pause';
});
$('btn-sound').addEventListener('click', () => {
  const on = audio.toggle();
  $('btn-sound').textContent = on ? 'Sound: On' : 'Sound: Off';
});
$('btn-help').addEventListener('click', () => {
  helpEl.classList.toggle('open');
});

function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (FIELD.width / rect.width),
    y: (event.clientY - rect.top) * (FIELD.height / rect.height),
  };
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  audio.ensure();
  canvas.setPointerCapture(event.pointerId);
  const p = toLogical(event);
  pointerDown(tools, p.x, p.y);
  if (tools.tool === 'grab' && game.mouse) audio.click();
});
canvas.addEventListener('pointermove', (event) => {
  const p = toLogical(event);
  pointerMove(tools, p.x, p.y);
});
canvas.addEventListener('pointerup', (event) => {
  const p = toLogical(event);
  pointerUp(tools, p.x, p.y);
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  if (event.key === ' ') {
    event.preventDefault();
    game.paused = !game.paused;
    $('btn-pause').textContent = game.paused ? 'Resume' : 'Pause';
  } else if (event.key === '1') setChallenge(game, 'sandbox');
  else if (event.key === '2') setChallenge(game, 'tower');
  else if (event.key === '3') setChallenge(game, 'bridge');
  else if (event.key === '4') setChallenge(game, 'catapult');
  else if (event.key.toLowerCase() === 'g') setTool(tools, 'grab');
  else if (event.key.toLowerCase() === 'b') setTool(tools, 'box');
  else if (event.key.toLowerCase() === 't') setTool(tools, 'tnt');
  refreshChrome();
});

let last = performance.now();
let acc = 0;
let frames = 0;
let fpsTime = 0;
let fps = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    updateGame(game, STEP);
    acc -= STEP;
    steps++;
  }
  if (steps === 5) acc = 0;
  frames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fps = Math.round(frames / fpsTime);
    frames = 0;
    fpsTime = 0;
    statsEl.textContent = `${game.world.bodies.length} bodies • ${fps} fps • ${game.challengeId}`;
    refreshChrome();
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }
  drawGame(ctx, game);
  requestAnimationFrame(frame);
}

refreshChrome();
requestAnimationFrame(frame);
