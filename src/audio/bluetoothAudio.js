class BluetoothSpeakerAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.isPlaying = false;
    this.trackId = 'lullaby';
    this.volume = 0.55;
    this.timer = null;
    this.step = 0;
    this.oceanNode = null;
    this.oceanFilter = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  playTone(freq, duration = 0.6, type = 'sine', gainPeak = 0.16) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  startOceanNoise() {
    this.stopOceanNoise();
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.18;
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const waveGain = this.ctx.createGain();
    waveGain.gain.value = 0.22;

    noise.connect(filter);
    filter.connect(waveGain);
    waveGain.connect(this.masterGain);

    noise.start();
    lfo.start();
    this.oceanNode = { noise, lfo };
    this.oceanFilter = filter;
  }

  stopOceanNoise() {
    if (this.oceanNode) {
      try {
        this.oceanNode.noise.stop();
        this.oceanNode.lfo.stop();
      } catch {
        // ignore already stopped
      }
      this.oceanNode = null;
    }
  }

  start(trackId = this.trackId) {
    this.stop();
    this.ensureContext();
    this.trackId = trackId;
    this.isPlaying = true;
    this.step = 0;

    // F major music box lullaby notes (Hz)
    const lullabyNotes = [
      349.23, 440.0, 523.25, 698.46, 587.33, 523.25, 440.0, 392.0,
      349.23, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 349.23,
    ];
    // C major pentatonic marimba playtime notes
    const playtimeNotes = [
      523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33,
      523.25, 587.33, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25,
    ];
    // Gentle ocean chords
    const oceanChords = [261.63, 329.63, 392.0, 493.88, 349.23, 440.0, 523.25, 392.0];

    if (trackId === 'ocean') {
      this.startOceanNoise();
    }

    const intervalMs = trackId === 'playtime' ? 280 : trackId === 'ocean' ? 900 : 480;

    const tick = () => {
      if (!this.isPlaying) return;
      if (trackId === 'lullaby') {
        const freq = lullabyNotes[this.step % lullabyNotes.length];
        this.playTone(freq, 0.9, 'sine', 0.14);
        this.playTone(freq * 2, 0.35, 'triangle', 0.03);
      } else if (trackId === 'playtime') {
        const freq = playtimeNotes[this.step % playtimeNotes.length];
        this.playTone(freq, 0.32, 'triangle', 0.15);
        if (this.step % 4 === 0) {
          this.playTone(freq / 2, 0.5, 'sine', 0.1);
        }
      } else {
        const freq = oceanChords[this.step % oceanChords.length];
        this.playTone(freq, 1.4, 'sine', 0.06);
      }
      this.step++;
    };

    tick();
    this.timer = window.setInterval(tick, intervalMs);
  }

  stop() {
    this.isPlaying = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.stopOceanNoise();
  }
}

export const bluetoothAudio = new BluetoothSpeakerAudio();
