// Tiny procedural sound effects for Tumbleworks, built on WebAudio.
// In Node (headless tests) there is no AudioContext, so every call is a
// harmless no-op there. All sounds are synthesized; no audio files ship.
export function createAudio() {
  const api = {
    enabled: true,
    ctx: null,
    master: null,
    toggle() {
      api.enabled = !api.enabled;
      return api.enabled;
    },
    ensure() {
      if (typeof window === 'undefined' || !api.enabled) return false;
      try {
        if (!api.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return false;
          api.ctx = new AC();
          api.master = api.ctx.createGain();
          api.master.gain.value = 0.25;
          api.master.connect(api.ctx.destination);
        }
        if (api.ctx.state === 'suspended') void api.ctx.resume();
        return true;
      } catch {
        return false;
      }
    },
    tone(freq, dur, type, vol, slideTo) {
      if (!api.ensure()) return;
      try {
        const t = api.ctx.currentTime;
        const osc = api.ctx.createOscillator();
        const gain = api.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, t);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
        gain.gain.setValueAtTime(vol || 0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain);
        gain.connect(api.master);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      } catch {
        // Sound must never break the game.
      }
    },
    noise(dur, vol, lowpass) {
      if (!api.ensure()) return;
      try {
        const t = api.ctx.currentTime;
        const len = Math.max(1, Math.floor(api.ctx.sampleRate * dur));
        const buf = api.ctx.createBuffer(1, len, api.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = api.ctx.createBufferSource();
        src.buffer = buf;
        const filter = api.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = lowpass || 1200;
        const gain = api.ctx.createGain();
        gain.gain.setValueAtTime(vol || 0.4, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(api.master);
        src.start(t);
      } catch {
        // Sound must never break the game.
      }
    },
    click() { api.tone(660, 0.06, 'triangle', 0.3); },
    thud(strength) { api.tone(90, 0.12, 'sine', Math.min(0.8, 0.25 + strength * 0.4), 45); },
    crash() { api.noise(0.25, 0.5, 900); api.tone(70, 0.2, 'sawtooth', 0.25, 40); },
    pop() { api.tone(520, 0.09, 'sine', 0.4, 900); },
    blast() { api.noise(0.6, 0.8, 600); api.tone(55, 0.5, 'sine', 0.7, 28); },
    launch() { api.tone(300, 0.25, 'square', 0.25, 900); },
    win() {
      api.tone(523, 0.12, 'triangle', 0.4);
      setTimeout(() => api.tone(659, 0.12, 'triangle', 0.4), 110);
      setTimeout(() => api.tone(784, 0.22, 'triangle', 0.45), 220);
    },
    shatter() { api.noise(0.18, 0.45, 4000); api.tone(1400, 0.1, 'triangle', 0.2, 700); },
  };
  return api;
}
