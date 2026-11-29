// Lightweight canvas particles for impacts, explosions and confetti.
// Pure data + update + draw; no DOM, no network, safe to use headless.
export function createParticles() {
  const list = [];
  return {
    list,
    spawn(x, y, opts = {}) {
      const count = opts.count || 12;
      const color = opts.color || '#ffcf5c';
      const speed = opts.speed || 320;
      const life = opts.life || 0.7;
      const size = opts.size || 4;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.3 + Math.random() * 0.7);
        list.push({
          x, y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - speed * 0.25,
          life: life * (0.6 + Math.random() * 0.6),
          maxLife: life,
          size: size * (0.6 + Math.random() * 0.8),
          color: opts.colors
            ? opts.colors[Math.floor(Math.random() * opts.colors.length)]
            : color,
          gravity: opts.gravity !== undefined ? opts.gravity : 900,
        });
      }
      if (list.length > 400) list.splice(0, list.length - 400);
    },
    burst(x, y, color) {
      this.spawn(x, y, { count: 26, color, speed: 420, life: 0.8, size: 5 });
    },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life -= dt;
        if (p.life <= 0) { list.splice(i, 1); continue; }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    },
    draw(ctx) {
      for (const p of list) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
    },
  };
}
