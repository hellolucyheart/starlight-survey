// Synthesised sound, no audio files: a WebAudio graph built on the first user
// gesture. Thrust is looped filtered noise, scans blip, pickups tick, discoveries
// chime and the beacon win plays a short fanfare. Mute toggles everything.

export function createAudio() {
  let context = null;
  let master = null;
  let thrustGain = null;
  let thrustSource = null;
  let muted = false;
  let ready = false;

  function ensure() {
    if (ready) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);

      // Thrust: a noise buffer through a low-pass filter, gain follows thrust.
      const length = context.sampleRate;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
      thrustSource = context.createBufferSource();
      thrustSource.buffer = buffer;
      thrustSource.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      thrustGain = context.createGain();
      thrustGain.gain.value = 0;
      thrustSource.connect(filter);
      filter.connect(thrustGain);
      thrustGain.connect(master);
      thrustSource.start();
      ready = true;
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  /** Thrust hum follows the ship: 0 when coasting, 1 at full thrust. */
  function setThrust(level) {
    if (!ready) return;
    const target = muted ? 0 : level * 0.16;
    thrustGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
  }

  function tone(freqStart, freqEnd, duration, type, volume, when = 0) {
    if (!ready || muted) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function scanBlip() {
    tone(1180, 520, 0.22, 'sine', 0.22);
    tone(1560, 1560, 0.08, 'sine', 0.1, 0.05);
  }

  function pickupTick() {
    tone(880, 1320, 0.1, 'triangle', 0.2);
  }

  function hitThud() {
    tone(160, 60, 0.3, 'sawtooth', 0.3);
  }

  function discoveryChime() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, index) => tone(freq, freq, 0.5, 'sine', 0.18, index * 0.09));
  }

  function dockChime() {
    tone(392, 392, 0.18, 'sine', 0.15);
    tone(523.25, 523.25, 0.24, 'sine', 0.15, 0.12);
  }

  function winFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, index) => tone(freq, freq, 0.6, 'triangle', 0.2, index * 0.12));
  }

  function loseDrone() {
    tone(220, 55, 1.2, 'sawtooth', 0.18);
  }

  function setMuted(value) {
    muted = value;
    if (ready && master) master.gain.setTargetAtTime(muted ? 0 : 0.5, context.currentTime, 0.05);
    if (!muted) resume();
  }

  function isMuted() {
    return muted;
  }

  return {
    resume, setThrust, scanBlip, pickupTick, hitThud, discoveryChime,
    dockChime, winFanfare, loseDrone, setMuted, isMuted,
  };
}
