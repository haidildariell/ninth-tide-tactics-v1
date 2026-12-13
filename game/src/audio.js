'use strict';
/* The Ninth Tide — tiny WebAudio synth: no assets, no network. */
NT.audio = (function () {
  let ctx = null, master = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    return true;
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, freq, delay) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 900;
    const g = ctx.createGain(); g.gain.value = vol || 0.25;
    src.connect(f); f.connect(g); g.connect(master); src.start(t0);
  }
  return {
    get muted() { return muted; },
    toggle() { muted = !muted; return muted; },
    unlock() { ensure(); },
    click()  { tone(660, 0.06, 'triangle', 0.12); },
    select() { tone(520, 0.08, 'triangle', 0.14); tone(780, 0.09, 'triangle', 0.10, null, 0.05); },
    move()   { noise(0.16, 0.10, 600); tone(220, 0.14, 'sine', 0.08, 160); },
    attack() { noise(0.14, 0.28, 2400); tone(340, 0.16, 'sawtooth', 0.10, 90); },
    hit()    { noise(0.20, 0.32, 700); tone(130, 0.22, 'square', 0.14, 60); },
    miss()   { noise(0.12, 0.10, 3200); },
    heal()   { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.12, null, i * 0.08)); },
    shield() { tone(392, 0.25, 'triangle', 0.14); tone(587, 0.30, 'triangle', 0.10, null, 0.07); },
    tide()   { noise(1.1, 0.30, 420); tone(98, 1.1, 'sine', 0.20, 55); tone(147, 0.9, 'sine', 0.10, 73, 0.15); },
    boss()   { tone(65, 0.9, 'sawtooth', 0.16, 49); noise(0.8, 0.18, 300); },
    win()    { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.16, null, i * 0.13)); },
    lose()   { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.14, null, i * 0.16)); }
  };
})();
