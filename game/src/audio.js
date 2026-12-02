// Synthesised sound, no audio files: every effect is a few oscillators and a burst of filtered
// noise through the Web Audio API. The context is created on the first gesture only, and every
// call is a no-op until then, so the title screen and the screenshot scenes stay silent.

export function createAudio() {
  let context = null;
  let master = null;

  /** Create (or wake) the context. False while there is none: every effect then does nothing. */
  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0.14;
      master.connect(context.destination);
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  /** A tone that slides from one frequency to another. */
  function tone(from, to, duration, type, volume, delay = 0) {
    if (!ensure()) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  /** A burst of noise through a low-pass filter: explosions and hits. */
  function noise(duration, volume, cutoff, delay = 0) {
    if (!ensure()) return;
    const start = context.currentTime + delay;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  return {
    /** Call on a gesture: creates the context so later effects can sound. */
    unlock() {
      ensure();
    },
    shoot() {
      tone(920, 420, 0.07, 'square', 0.1);
    },
    explode() {
      noise(0.28, 0.32, 900);
      tone(180, 50, 0.25, 'triangle', 0.22);
    },
    pickup() {
      tone(660, 990, 0.09, 'sine', 0.18);
    },
    powerup() {
      tone(520, 780, 0.1, 'sine', 0.18);
      tone(780, 1170, 0.12, 'sine', 0.18, 0.09);
    },
    hit() {
      noise(0.25, 0.3, 700);
      tone(220, 55, 0.28, 'sawtooth', 0.22);
    },
    wave() {
      tone(300, 900, 0.35, 'sine', 0.14);
    },
    gameOver() {
      tone(392, 392, 0.16, 'triangle', 0.2);
      tone(311, 311, 0.16, 'triangle', 0.2, 0.16);
      tone(233, 180, 0.4, 'triangle', 0.2, 0.32);
    },
  };
}
