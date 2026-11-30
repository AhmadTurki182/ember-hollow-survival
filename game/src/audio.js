// Ember Hollow — all sound is synthesised with WebAudio oscillators, so the
// game needs no audio files at all. Sounds start only after the first user
// gesture (the browser's autoplay rule), and every effect is a short envelope
// on a cheap oscillator, so nothing here allocates a buffer.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** Call from any user gesture so the context is allowed to start. */
  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // Sound is garnish: a failed note never stops the game.
    }
  }

  function noiseBurst(dur, vol, lowFreq) {
    if (!ensure() || muted) return;
    try {
      const now = ctx.currentTime;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(now);
    } catch {
      // See tone(): sound never stops the game.
    }
  }

  return {
    unlock,
    chop() { noiseBurst(0.12, 0.5, 900); tone(180, 0.08, 'triangle', 0.25, 90); },
    gather() { tone(520, 0.1, 'sine', 0.3, 760); },
    hit() { noiseBurst(0.15, 0.6, 500); tone(110, 0.18, 'sawtooth', 0.3, 55); },
    wolfDie() { tone(300, 0.4, 'sawtooth', 0.3, 60); },
    build() { tone(240, 0.12, 'square', 0.2, 320); tone(360, 0.14, 'square', 0.18, 480); },
    eat() { tone(420, 0.09, 'sine', 0.3, 600); tone(560, 0.09, 'sine', 0.25, 700); },
    craft() { tone(660, 0.1, 'triangle', 0.25, 880); },
    night() { tone(98, 1.2, 'sine', 0.35, 65); tone(147, 1.0, 'sine', 0.2, 98); },
    howl() { tone(620, 0.9, 'sine', 0.22, 880); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.3), i * 140)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.3), i * 160)); },
    click() { tone(700, 0.05, 'square', 0.15); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() { return muted; },
  };
}
