// WebAudio, all synthesised: no audio files, no network. The AudioContext is built only
// after the first user gesture (a click or key), and M mutes everything. Three layers, one
// file: a tiny synth (oscillator + noise), the four event sounds, and a quiet step-sequencer
// loop for music.
export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = 0;
  let nextNote = 0;
  let stepIndex = 0;

  // A slow, cheerful loop: C major pentatonic walk over a soft bass.
  const MELODY = [523, 587, 659, 784, 659, 587, 523, 440, 523, 659, 784, 880, 784, 659, 587, 523];
  const BASS = [131, 131, 165, 196, 131, 131, 175, 196, 131, 165, 196, 220, 196, 165, 131, 98];
  const STEP_SECONDS = 0.22;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.12;
      musicGain.connect(master);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, lowpass) {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  function playMusicStep() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    if (nextNote < now) nextNote = now + 0.05;
    while (nextNote < now + 0.3) {
      const i = stepIndex % 16;
      const t0 = nextNote;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = MELODY[i];
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.5, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + STEP_SECONDS);
      osc.connect(g);
      g.connect(musicGain);
      osc.start(t0);
      osc.stop(t0 + STEP_SECONDS);
      const bass = ctx.createOscillator();
      const bg = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.value = BASS[i];
      bg.gain.setValueAtTime(0, t0);
      bg.gain.linearRampToValueAtTime(0.6, t0 + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.001, t0 + STEP_SECONDS * 1.8);
      bass.connect(bg);
      bg.connect(musicGain);
      bass.start(t0);
      bass.stop(t0 + STEP_SECONDS * 2);
      nextNote += STEP_SECONDS;
      stepIndex += 1;
    }
  }

  return {
    /** Call on the first gesture; safe to call repeatedly. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    update(dt) {
      if (!ctx) return;
      musicTimer += dt;
      if (musicTimer > 0.1) {
        musicTimer = 0;
        playMusicStep();
      }
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    place() {
      if (!ensure()) return;
      tone(660, 0.08, 'square', 0.25);
      tone(880, 0.06, 'square', 0.15, 0.05);
    },
    break_() {
      if (!ensure()) return;
      noise(0.25, 0.5, 900);
      tone(160, 0.3, 'sine', 0.5, 0, 55);
    },
    win() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.4, i * 0.11));
    },
    fail() {
      if (!ensure()) return;
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'sawtooth', 0.18, i * 0.13));
    },
    click() {
      if (!ensure()) return;
      tone(1200, 0.04, 'square', 0.12);
    },
  };
}
