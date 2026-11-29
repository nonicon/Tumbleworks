// Canvas rendering for Tumbleworks: sky, ground, materials with texture,
// joints, challenge markers, particles and the win banner. No images and
// no fonts are loaded; everything is drawn from the bodies themselves.
import { FIELD } from './config.js';
import { materialProps } from './config.js';

function bodyColor(body) {
  if (body.color) return body.color;
  return materialProps(body.material).color;
}

function bodyDark(body) {
  return materialProps(body.material).dark;
}

function hashRand(seed, n) {
  let v = seed * 2654435761 + n * 40503;
  v = (v ^ (v >> 13)) * 1274126177;
  return ((v ^ (v >> 16)) >>> 0) / 4294967295;
}

function drawBox(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  const hw = b.w / 2;
  const hh = b.h / 2;
  ctx.fillStyle = bodyColor(b);
  if (b.material === 'glass') ctx.globalAlpha = 0.55;
  ctx.fillRect(-hw, -hh, b.w, b.h);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = bodyDark(b);
  ctx.lineWidth = 2;
  ctx.strokeRect(-hw, -hh, b.w, b.h);
  if (b.material === 'wood') {
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, -hh / 3);
    ctx.lineTo(hw - 4, -hh / 3);
    ctx.moveTo(-hw + 4, hh / 3);
    ctx.lineTo(hw - 4, hh / 3);
    ctx.stroke();
  } else if (b.material === 'stone') {
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 0; i < 4; i++) {
      const px = -hw + 6 + hashRand(b.id, i) * (b.w - 12);
      const py = -hh + 6 + hashRand(b.id, i + 9) * (b.h - 12);
      ctx.fillRect(px, py, 3, 3);
    }
  } else if (b.material === 'glass') {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 8, hh - 6);
    ctx.lineTo(hw - 10, -hh + 6);
    ctx.stroke();
  } else if (b.material === 'metal') {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 5, -hh + 5);
    ctx.lineTo(hw - 5, -hh + 5);
    ctx.stroke();
  } else if (b.material === 'tnt') {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TNT', 0, 1);
  }
  ctx.restore();
}

function drawCircle(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  ctx.fillStyle = bodyColor(b);
  if (b.material === 'glass') ctx.globalAlpha = 0.55;
  if (b.material === 'balloon') ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, b.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = bodyDark(b);
  ctx.lineWidth = 2;
  ctx.stroke();
  if (b.material === 'wood' || b.label === 'crate') {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-b.r * 0.7, 0);
    ctx.lineTo(b.r * 0.7, 0);
    ctx.moveTo(0, -b.r * 0.7);
    ctx.lineTo(0, b.r * 0.7);
    ctx.stroke();
  } else if (b.material === 'rubber') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.6, 0, Math.PI * 2);
    ctx.stroke();
  } else if (b.material === 'metal') {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.material === 'balloon') {
    ctx.strokeStyle = '#5d626b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, b.r);
    ctx.quadraticCurveTo(b.r * 0.4, b.r + 26, 0, b.r + 52);
    ctx.stroke();
  }
  // A spoke shows spin at a glance.
  if (b.shape === 'circle' && b.material !== 'balloon') {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(b.r * 0.8, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function anchorWorld(body, local) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + local.x * c - local.y * s, y: body.y + local.x * s + local.y * c };
}

function drawJoints(ctx, game) {
  for (const j of game.world.joints) {
    const pa = anchorWorld(j.a, j.ax);
    const pb = anchorWorld(j.b, j.bx);
    if (j.type === 'rope') {
      ctx.strokeStyle = '#6b4a26';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2 + 6;
      ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
      ctx.stroke();
    } else if (j.type === 'spring') {
      ctx.strokeStyle = '#3a6ea5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      const segs = 8;
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const x = pa.x + (pb.x - pa.x) * t;
        const y = pa.y + (pb.y - pa.y) * t + (i % 2 === 0 ? 6 : -6);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    } else if (j.type === 'pin' || j.type === 'weld') {
      const pts = j.type === 'pin' ? [[pa, pb]] : j.pairs.map(([aa, bb]) => [anchorWorld(j.a, aa), anchorWorld(j.b, bb)]);
      for (const [p, q] of pts) {
        ctx.fillStyle = '#2f3338';
        ctx.beginPath();
        ctx.arc((p.x + q.x) / 2, (p.y + q.y) / 2, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }
}

function drawPadAndFlag(ctx, game) {
  if (game.pad) {
    const pad = game.pad;
    ctx.save();
    ctx.fillStyle = game.won ? 'rgba(125,216,125,0.35)' : 'rgba(255,210,62,0.28)';
    ctx.fillRect(pad.x0, pad.y - 6, pad.x1 - pad.x0, 6);
    ctx.strokeStyle = game.won ? '#4da34d' : '#d9a400';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(pad.x0, pad.y - 6, pad.x1 - pad.x0, 6);
    ctx.setLineDash([]);
    ctx.fillStyle = '#7a5b00';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LANDING PAD', (pad.x0 + pad.x1) / 2, pad.y - 14);
    ctx.restore();
  }
  if (game.flag) {
    const f = game.flag;
    ctx.save();
    ctx.strokeStyle = '#5d626b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(f.x, f.y - 64);
    ctx.stroke();
    ctx.fillStyle = game.won ? '#4da34d' : '#d84a4a';
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - 64);
    ctx.lineTo(f.x + 34, f.y - 54);
    ctx.lineTo(f.x, f.y - 44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function drawGame(ctx, game) {
  const W = FIELD.width;
  const H = FIELD.height;
  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.65, '#bfe3f5');
  sky.addColorStop(1, '#e8f4f8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Sun and drifting clouds.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const t = game.time || 0;
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + t * 12) % 1500) - 100;
    const cy = 70 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 44, cy + 8, 50, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#9ec98f';
  ctx.beginPath();
  ctx.moveTo(0, FIELD.groundY);
  ctx.quadraticCurveTo(320, FIELD.groundY - 90, 640, FIELD.groundY);
  ctx.quadraticCurveTo(960, FIELD.groundY - 70, 1280, FIELD.groundY);
  ctx.lineTo(1280, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  drawPadAndFlag(ctx, game);
  drawJoints(ctx, game);
  for (const b of game.world.bodies) {
    // Ghost bodies are invisible anchors, except ones flagged to draw
    // (the catapult fulcrum, which must not collide with the arm).
    if (b.ghost && !b.drawGhost) continue;
    if (b.shape === 'box') drawBox(ctx, b);
    else drawCircle(ctx, b);
  }
  // Grab line.
  if (game.mouse && game.mouse.body) {
    ctx.strokeStyle = 'rgba(47,51,56,0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(game.mouse.x, game.mouse.y);
    ctx.lineTo(game.mouse.body.x, game.mouse.body.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (game.particles) game.particles.draw(ctx);
  // Win banner.
  if (game.won) {
    ctx.save();
    ctx.fillStyle = 'rgba(20,60,20,0.82)';
    const bw = 460;
    ctx.fillRect((W - bw) / 2, 116, bw, 56);
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.strokeRect((W - bw) / 2, 116, bw, 56);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHALLENGE COMPLETE!', W / 2, 145);
    ctx.restore();
  }
}
