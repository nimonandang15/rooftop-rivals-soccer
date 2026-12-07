// Every sound the game makes is synthesised here with WebAudio: no audio files,
// no network, nothing to load. A kick is a falling sine, a whistle is a warbling
// square wave, a cheer is filtered noise swelling, a goal horn is a low brass-ish
// stack. All of it stays silent until the player first presses a key or clicks,
// because browsers only let sound start on a gesture.

/** Build the sound engine. It does nothing audible until unlock() runs on a gesture. */
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      const length = Math.floor(context.sampleRate * 1.2);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      return false;
    }
  }

  /** Call from a key or click handler: resumes the context browsers keep suspended. */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(options) {
    if (!ensure() || muted) return;
    const { type, from, to, seconds, gain, when = 0 } = options;
    const start = context.currentTime + when;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    if (to !== undefined) oscillator.frequency.exponentialRampToValueAtTime(Math.max(to, 1), start + seconds);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }

  function noise(options) {
    if (!ensure() || muted) return;
    const { seconds, gain, filterFrom, filterTo, when = 0 } = options;
    const start = context.currentTime + when;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFrom, start);
    if (filterTo !== undefined) filter.frequency.exponentialRampToValueAtTime(filterTo, start + seconds);
    filter.Q.value = 0.8;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.25, seconds * 0.3));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(master);
    source.start(start);
    source.stop(start + seconds + 0.05);
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** A boot's thump: a sine falling fast from 160 Hz to 55 Hz. */
    kick(power = 0.6) {
      tone({ type: 'sine', from: 160, to: 55, seconds: 0.12, gain: 0.25 + power * 0.45 });
    },
    /** A short pass tap, softer and higher than a kick. */
    pass() {
      tone({ type: 'sine', from: 220, to: 110, seconds: 0.08, gain: 0.3 });
    },
    /** The referee's whistle: two sharp blasts at 2350 Hz with a warble. */
    whistle(blasts = 1) {
      for (let i = 0; i < blasts; i += 1) {
        tone({ type: 'square', from: 2350, to: 2150, seconds: 0.28, gain: 0.12, when: i * 0.38 });
        tone({ type: 'square', from: 2470, to: 2280, seconds: 0.28, gain: 0.07, when: i * 0.38 });
      }
    },
    /** The crowd rising: noise swelling up through the midrange. */
    cheer(seconds = 2.2) {
      noise({ seconds, gain: 0.5, filterFrom: 500, filterTo: 1400 });
      noise({ seconds: seconds * 0.7, gain: 0.22, filterFrom: 1200, filterTo: 2400, when: 0.1 });
    },
    /** A goal horn: three low notes stacked, held for a second. */
    goalHorn() {
      tone({ type: 'sawtooth', from: 220, seconds: 1.0, gain: 0.16 });
      tone({ type: 'sawtooth', from: 277, seconds: 1.0, gain: 0.12 });
      tone({ type: 'sawtooth', from: 330, seconds: 1.0, gain: 0.1 });
    },
    /** The soft tick of a tackle connecting. */
    tackle() {
      noise({ seconds: 0.09, gain: 0.25, filterFrom: 900, filterTo: 300 });
    },
    /** The click of a menu moving. */
    click() {
      tone({ type: 'sine', from: 660, to: 520, seconds: 0.05, gain: 0.15 });
    },
  };
}
