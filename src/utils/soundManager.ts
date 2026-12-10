import type { RoomAmbienceMode } from '../v2/types';

interface VoiceOptions {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  delay?: number;
  attack?: number;
  duration: number;
  vol: number;
  filterFreq?: number;
  filterEndFreq?: number;
  filterQ?: number;
  detune?: number;
}

class SoundManager {
  ctx: AudioContext | null = null;
  masterGain: GainNode | null = null;
  compressor: DynamicsCompressorNode | null = null;
  isMuted: boolean = false;
  initialized: boolean = false;
  private lastClickAt: number = 0;
  private lastFeedbackAt: number = 0;
  private lastHotspotHoverAt: number = 0;
  private ambienceNodes: {
    mode: RoomAmbienceMode;
    gain: GainNode;
    filter: BiquadFilterNode;
    droneOsc: OscillatorNode;
    subOsc: OscillatorNode;
    lfoOsc: OscillatorNode;
    noiseSource: AudioBufferSourceNode;
  } | null = null;
  private pendingAmbienceMode: RoomAmbienceMode | null = null;
  private ambienceStabilization: number = 0;

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      this.ctx = new AudioContextClass();

      // Master chain: masterGain -> gentle compressor -> destination (prevents clipping & harshness)
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 0.34;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
      this.initialized = true;
    } catch (e) {
      console.error('Web Audio API not supported', e);
    }
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.34, this.ctx.currentTime, 0.015);
    }
    if (!muted && this.pendingAmbienceMode && !this.ambienceNodes) {
      this.startAmbience(this.pendingAmbienceMode);
    }
  }

  private getNowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private markFeedback() {
    this.lastFeedbackAt = this.getNowMs();
  }

  private ensureReady(allowInit = true): boolean {
    if (this.isMuted) return false;
    if (allowInit) {
      this.init();
    } else if (!this.initialized || !this.ctx || this.ctx.state !== 'running') {
      return false;
    }
    return Boolean(this.ctx && this.masterGain);
  }

  /**
   * Sample-accurate synthesized voice with smooth ADSR attack/decay & optional low-pass filter sweep.
   */
  private scheduleVoice({
    freq,
    endFreq,
    type = 'sine',
    delay = 0,
    attack = 0.008,
    duration,
    vol,
    filterFreq,
    filterEndFreq,
    filterQ = 0.8,
    detune = 0,
  }: VoiceOptions) {
    if (!this.ctx || !this.masterGain) return;
    try {
      const start = this.ctx.currentTime + delay;
      const end = start + duration;
      const safeAttack = Math.min(attack, duration * 0.4);

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), start);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), end);
      }
      if (detune !== 0) {
        osc.detune.setValueAtTime(detune, start);
      }

      if (filterFreq !== undefined) {
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.setValueAtTime(filterQ, start);
        filter.frequency.setValueAtTime(Math.max(40, filterFreq), start);
        if (filterEndFreq !== undefined) {
          filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterEndFreq), end);
        }
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }

      gain.connect(this.masterGain);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + safeAttack);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.start(start);
      osc.stop(end + 0.015);
    } catch {
      /* ignore audio errors */
    }
  }

  /**
   * Crystalline "aquatic glass" note: warm fundamental + delicate harmonic shimmer.
   */
  private scheduleCrystalNote(
    freq: number,
    delay: number,
    duration: number,
    vol: number,
    brightness = 0.22
  ) {
    this.scheduleVoice({
      freq,
      type: 'sine',
      delay,
      attack: 0.009,
      duration,
      vol,
    });
    // Soft triangle body for warmth
    this.scheduleVoice({
      freq,
      type: 'triangle',
      delay,
      attack: 0.01,
      duration: duration * 0.72,
      vol: vol * 0.35,
      filterFreq: Math.min(4800, freq * 3.2),
      filterEndFreq: Math.max(400, freq * 1.4),
      detune: 3,
    });
    // Subtle octave shimmer (short decay = glassy sparkle without harshness)
    if (brightness > 0 && freq * 2 < 7500) {
      this.scheduleVoice({
        freq: freq * 2,
        type: 'sine',
        delay,
        attack: 0.006,
        duration: duration * 0.45,
        vol: vol * brightness,
      });
    }
  }

  playTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    vol = 1,
    slideFreq?: number,
    allowInit = true
  ) {
    if (!this.ensureReady(allowInit)) return;
    this.scheduleVoice({
      freq,
      endFreq: slideFreq,
      type,
      duration,
      vol,
      attack: 0.006,
    });
  }

  playHover() {
    if (!this.ensureReady(false)) return;
    this.scheduleVoice({
      freq: 1100,
      type: 'sine',
      duration: 0.025,
      vol: 0.015,
      attack: 0.004,
    });
  }

  /**
   * Subtle, throttled point-and-click hotspot hover cue so interactive objects feel alive.
   */
  playHotspotHover() {
    const now = this.getNowMs();
    if (now - this.lastHotspotHoverAt < 140) return;
    this.lastHotspotHoverAt = now;
    if (!this.ensureReady(false)) return;
    this.scheduleVoice({
      freq: 880,
      endFreq: 1180,
      type: 'sine',
      duration: 0.036,
      vol: 0.022,
      attack: 0.006,
      filterFreq: 2400,
    });
  }

  /**
   * Crisp, understated tactile UI click (suppressed automatically if a richer feedback sound just fired).
   */
  playClick() {
    const now = this.getNowMs();
    if (now - this.lastClickAt < 40) return;
    if (now - this.lastFeedbackAt < 75) return;
    this.lastClickAt = now;
    if (!this.ensureReady(true)) return;

    this.scheduleVoice({
      freq: 760,
      endFreq: 320,
      type: 'triangle',
      duration: 0.03,
      vol: 0.13,
      attack: 0.003,
      filterFreq: 2000,
      filterEndFreq: 650,
    });
    this.scheduleVoice({
      freq: 520,
      endFreq: 240,
      type: 'sine',
      duration: 0.026,
      vol: 0.07,
      attack: 0.002,
    });
  }

  /**
   * Muted double mechanical latch cue when clicking a locked door or puzzle station.
   */
  playLocked() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;
    this.scheduleVoice({
      freq: 195,
      endFreq: 150,
      type: 'triangle',
      delay: 0,
      attack: 0.005,
      duration: 0.075,
      vol: 0.14,
      filterFreq: 520,
      filterEndFreq: 260,
    });
    this.scheduleVoice({
      freq: 155,
      endFreq: 120,
      type: 'triangle',
      delay: 0.08,
      attack: 0.005,
      duration: 0.095,
      vol: 0.13,
      filterFreq: 440,
      filterEndFreq: 210,
    });
  }

  /**
   * Confident, welcoming mission initialization chime.
   */
  playStart() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;

    // Warm low foundation pad
    this.scheduleVoice({
      freq: 130.81, // C3
      type: 'triangle',
      delay: 0,
      attack: 0.03,
      duration: 0.56,
      vol: 0.11,
      filterFreq: 420,
    });

    const notes = [392.0, 523.25, 659.25, 783.99]; // G4, C5, E5, G5
    notes.forEach((freq, i) => {
      const isLast = i === notes.length - 1;
      this.scheduleCrystalNote(freq, i * 0.07, isLast ? 0.44 : 0.22, isLast ? 0.18 : 0.14, 0.2);
    });
  }

  /**
   * Damped, smooth error feedback (no harsh raw sawtooth buzz).
   */
  playError() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;

    // First muted thud
    this.scheduleVoice({
      freq: 215,
      endFreq: 195,
      type: 'triangle',
      delay: 0,
      attack: 0.008,
      duration: 0.12,
      vol: 0.2,
      filterFreq: 620,
    });
    this.scheduleVoice({
      freq: 215,
      type: 'sawtooth',
      delay: 0,
      attack: 0.01,
      duration: 0.11,
      vol: 0.08,
      filterFreq: 520,
      filterEndFreq: 260,
    });

    // Second lower drop
    this.scheduleVoice({
      freq: 162,
      endFreq: 128,
      type: 'triangle',
      delay: 0.11,
      attack: 0.008,
      duration: 0.22,
      vol: 0.22,
      filterFreq: 520,
      filterEndFreq: 220,
    });
    this.scheduleVoice({
      freq: 162,
      endFreq: 128,
      type: 'sawtooth',
      delay: 0.11,
      attack: 0.01,
      duration: 0.2,
      vol: 0.08,
      filterFreq: 420,
      filterEndFreq: 190,
    });
  }

  /**
   * Crisp 2-note confirmation ping for intermediate sub-steps inside a level.
   */
  playStep() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;

    this.scheduleCrystalNote(523.25, 0, 0.14, 0.14, 0.16); // C5
    this.scheduleCrystalNote(783.99, 0.075, 0.24, 0.16, 0.22); // G5
  }

  /**
   * Full level completion / validation arpeggio.
   */
  playSuccess() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, i) => {
      const isLast = i === notes.length - 1;
      this.scheduleCrystalNote(freq, i * 0.08, isLast ? 0.52 : 0.24, isLast ? 0.19 : 0.15, isLast ? 0.26 : 0.18);
    });
    // Subtle warm harmonic sustain under the top note
    this.scheduleVoice({
      freq: 659.25, // E5
      type: 'sine',
      delay: 0.24,
      attack: 0.02,
      duration: 0.45,
      vol: 0.08,
    });
  }

  /**
   * Delicate crystalline water-droplet chime for glossary term discovery (+15 pts).
   */
  playDiscover() {
    if (!this.ensureReady(true)) return;

    // Gentle upward droplet transient
    this.scheduleVoice({
      freq: 740,
      endFreq: 783.99, // G5
      type: 'sine',
      delay: 0,
      attack: 0.006,
      duration: 0.13,
      vol: 0.13,
    });
    this.scheduleCrystalNote(1174.66, 0.065, 0.24, 0.12, 0.18); // D6
  }

  /**
   * Luminous "insight unlocked" chime when purchasing a hint.
   */
  playHintUnlock() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;

    // Open stacked fifths (D5 -> A5 -> E6) — bright, clear, "aha!" feeling
    this.scheduleCrystalNote(587.33, 0, 0.17, 0.14, 0.2); // D5
    this.scheduleCrystalNote(880.0, 0.068, 0.22, 0.16, 0.24); // A5
    this.scheduleCrystalNote(1318.51, 0.135, 0.34, 0.14, 0.22); // E6
  }

  /**
   * Warm, comforting vitality bloom when buying or restoring a heart/life.
   */
  playHeartRestore() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;

    // First gentle heartbeat swell (C4 + G4)
    this.scheduleVoice({
      freq: 261.63,
      type: 'sine',
      delay: 0,
      attack: 0.016,
      duration: 0.2,
      vol: 0.15,
    });
    this.scheduleVoice({
      freq: 392.0,
      type: 'triangle',
      delay: 0.01,
      attack: 0.016,
      duration: 0.19,
      vol: 0.11,
      filterFreq: 1100,
    });

    // Second warm bloom (E4 + C5 + soft G5 shimmer)
    this.scheduleVoice({
      freq: 329.63,
      type: 'sine',
      delay: 0.125,
      attack: 0.02,
      duration: 0.42,
      vol: 0.13,
    });
    this.scheduleCrystalNote(523.25, 0.125, 0.44, 0.16, 0.18); // C5
    this.scheduleVoice({
      freq: 783.99,
      type: 'sine',
      delay: 0.17,
      attack: 0.022,
      duration: 0.36,
      vol: 0.09,
    });
  }

  /**
   * Shimmering reward chord when unlocking a bonus badge or special access.
   */
  playBadgeUnlock() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;

    this.scheduleCrystalNote(392.0, 0, 0.18, 0.14, 0.16); // G4
    this.scheduleCrystalNote(493.88, 0.065, 0.2, 0.14, 0.18); // B4
    this.scheduleCrystalNote(587.33, 0.13, 0.22, 0.15, 0.2); // D5
    this.scheduleCrystalNote(783.99, 0.2, 0.5, 0.18, 0.26); // G5
    this.scheduleVoice({
      freq: 987.77, // B5 subtle sparkle
      type: 'sine',
      delay: 0.22,
      attack: 0.015,
      duration: 0.44,
      vol: 0.09,
    });
  }

  /**
   * Noble, uplifting victory fanfare played once when completing the entire mission (Outro).
   */
  playVictory() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;

    const melody = [
      { freq: 392.0, delay: 0.0, dur: 0.2 }, // G4
      { freq: 523.25, delay: 0.09, dur: 0.2 }, // C5
      { freq: 659.25, delay: 0.18, dur: 0.22 }, // E5
      { freq: 783.99, delay: 0.27, dur: 0.24 }, // G5
      { freq: 1046.5, delay: 0.38, dur: 0.85 }, // C6
    ];

    melody.forEach(({ freq, delay, dur }, i) => {
      const isFinal = i === melody.length - 1;
      this.scheduleCrystalNote(freq, delay, dur, isFinal ? 0.19 : 0.14, isFinal ? 0.28 : 0.18);
    });

    // Warm resolving chord swell under final note
    const chord = [
      { freq: 130.81, type: 'triangle' as OscillatorType, vol: 0.11, filterFreq: 460 }, // C3
      { freq: 392.0, type: 'sine' as OscillatorType, vol: 0.1 }, // G4
      { freq: 523.25, type: 'sine' as OscillatorType, vol: 0.11, detune: -4 }, // C5
      { freq: 659.25, type: 'sine' as OscillatorType, vol: 0.1, detune: 4 }, // E5
      { freq: 783.99, type: 'sine' as OscillatorType, vol: 0.09 }, // G5
    ];
    chord.forEach((v) => {
      this.scheduleVoice({
        freq: v.freq,
        type: v.type,
        delay: 0.38,
        attack: 0.035,
        duration: 1.05,
        vol: v.vol,
        filterFreq: v.filterFreq,
        detune: v.detune,
      });
    });
  }

  /**
   * Restrained descending firewall-lock / power-down sound on Game Over (0 lives).
   */
  playGameOver() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;

    const steps = [
      { freq: 329.63, delay: 0.0, dur: 0.22 }, // E4
      { freq: 261.63, delay: 0.16, dur: 0.24 }, // C4
      { freq: 196.0, delay: 0.32, dur: 0.34 }, // G3
    ];

    steps.forEach(({ freq, delay, dur }) => {
      this.scheduleVoice({
        freq,
        endFreq: freq * 0.96,
        type: 'triangle',
        delay,
        attack: 0.012,
        duration: dur,
        vol: 0.17,
        filterFreq: 850,
        filterEndFreq: 320,
      });
    });

    // Soft low power-down tail
    this.scheduleVoice({
      freq: 146.83, // D3
      endFreq: 87.31, // F2
      type: 'sine',
      delay: 0.36,
      attack: 0.02,
      duration: 0.45,
      vol: 0.18,
    });
  }

  /**
   * Soft tactile chime when inspecting a Point & Click hotspot or collecting a clue.
   */
  playInspect() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;
    this.scheduleCrystalNote(659.25, 0, 0.14, 0.11, 0.15); // E5
    this.scheduleCrystalNote(987.77, 0.055, 0.22, 0.1, 0.2); // B5
  }

  /**
   * Crisp magnetic slot-in click + bright confirmation ping when an item lands in the inventory dock.
   */
  playItemStow() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;
    this.scheduleVoice({
      freq: 560,
      endFreq: 310,
      type: 'triangle',
      delay: 0,
      attack: 0.004,
      duration: 0.04,
      vol: 0.11,
      filterFreq: 1600,
    });
    this.scheduleCrystalNote(783.99, 0.015, 0.15, 0.11, 0.18); // G5
    this.scheduleCrystalNote(1046.5, 0.07, 0.22, 0.11, 0.22); // C6
  }

  /**
   * Hydraulic release + emerald chime when unlocking the blast door to the next act.
   */
  playDoorUnlock() {
    this.markFeedback();
    if (!this.ensureReady(true)) return;
    this.scheduleVoice({
      freq: 92.5,
      endFreq: 138.59,
      type: 'triangle',
      delay: 0,
      attack: 0.025,
      duration: 0.42,
      vol: 0.16,
      filterFreq: 380,
      filterEndFreq: 840,
    });
    this.scheduleCrystalNote(523.25, 0.08, 0.22, 0.13, 0.18);
    this.scheduleCrystalNote(783.99, 0.18, 0.36, 0.15, 0.24);
    this.scheduleCrystalNote(1046.5, 0.28, 0.52, 0.16, 0.26);
  }

  /**
   * Subtle metallic slide + latch click when opening or closing an interactive desk drawer.
   */
  playDrawerSlide(opening: boolean) {
    this.markFeedback();
    if (!this.ensureReady(true)) return;
    // Soft metallic rail glide
    this.scheduleVoice({
      freq: opening ? 155 : 225,
      endFreq: opening ? 235 : 130,
      type: 'triangle',
      delay: 0,
      attack: 0.015,
      duration: 0.16,
      vol: 0.09,
      filterFreq: opening ? 520 : 680,
      filterEndFreq: opening ? 920 : 340,
    });
    // Crisp stop / latch click
    this.scheduleVoice({
      freq: opening ? 420 : 280,
      endFreq: opening ? 240 : 150,
      type: 'sine',
      delay: opening ? 0.12 : 0.13,
      attack: 0.004,
      duration: 0.045,
      vol: 0.1,
      filterFreq: 1400,
    });
  }

  private getAmbienceParams(mode: RoomAmbienceMode) {
    switch (mode) {
      case 'datacenter':
        return { baseCutoff: 280, maxCutoffAdd: 160, baseDrone: 78, droneSpan: 32, baseSub: 117, subSpan: 48, baseVol: 0.04, volSpan: 0.01 };
      case 'governance':
        return { baseCutoff: 320, maxCutoffAdd: 140, baseDrone: 98, droneSpan: 26, baseSub: 146.83, subSpan: 38, baseVol: 0.034, volSpan: 0.008 };
      case 'symbiose':
        return { baseCutoff: 420, maxCutoffAdd: 150, baseDrone: 130.81, droneSpan: 24, baseSub: 196.0, subSpan: 36, baseVol: 0.032, volSpan: 0.008 };
      case 'calm':
        return { baseCutoff: 360, maxCutoffAdd: 140, baseDrone: 110, droneSpan: 10, baseSub: 164.81, subSpan: 15, baseVol: 0.032, volSpan: 0.004 };
      case 'pumping':
      default:
        return { baseCutoff: 210, maxCutoffAdd: 190, baseDrone: 62, droneSpan: 48, baseSub: 92.5, subSpan: 72.3, baseVol: 0.042, volSpan: 0.01 };
    }
  }

  /**
   * Subtle procedural Web Audio room ambience tailored per room mode.
   */
  startAmbience(mode: RoomAmbienceMode = 'pumping') {
    this.pendingAmbienceMode = mode;
    if (this.isMuted) return;
    if (!this.ensureReady(false) || !this.ctx || !this.masterGain) return;
    if (this.ambienceNodes) {
      this.ambienceNodes.mode = mode;
      this.setAmbienceStabilization(mode === 'calm' ? 1 : this.ambienceStabilization);
      return;
    }

    try {
      const params = this.getAmbienceParams(mode);
      const now = this.ctx.currentTime;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(params.baseVol, now + 1.2);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(0.9, now);
      filter.frequency.setValueAtTime(params.baseCutoff, now);

      // Soft pink-ish noise buffer (2 seconds loop)
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.08) * 0.35;
      }
      const noiseSource = this.ctx.createBufferSource();
      noiseSource.buffer = buffer;
      noiseSource.loop = true;

      // Low industrial / aquatic hum oscillators
      const droneOsc = this.ctx.createOscillator();
      droneOsc.type = 'triangle';
      droneOsc.frequency.setValueAtTime(params.baseDrone, now);

      const droneGain = this.ctx.createGain();
      droneGain.gain.setValueAtTime(0.22, now);

      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(params.baseSub, now);

      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.14, now);

      // Slow breathing LFO on filter cutoff
      const lfoOsc = this.ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(0.18, now);
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.setValueAtTime(45, now);
      lfoOsc.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      noiseSource.connect(filter);
      droneOsc.connect(droneGain);
      droneGain.connect(filter);
      subOsc.connect(subGain);
      subGain.connect(filter);

      filter.connect(gain);
      gain.connect(this.masterGain);

      noiseSource.start(now);
      droneOsc.start(now);
      subOsc.start(now);
      lfoOsc.start(now);

      this.ambienceNodes = {
        mode,
        gain,
        filter,
        droneOsc,
        subOsc,
        lfoOsc,
        noiseSource,
      };
      this.setAmbienceStabilization(mode === 'calm' ? 1 : this.ambienceStabilization);
    } catch {
      /* ignore audio context errors */
    }
  }

  /**
   * Smoothly shifts room ambience from tense alert state (0) to calm stabilized flow (1).
   */
  setAmbienceStabilization(ratio: number) {
    const clamped = Math.max(0, Math.min(1, ratio));
    this.ambienceStabilization = clamped;
    if (!this.ambienceNodes || !this.ctx) return;
    try {
      const params = this.getAmbienceParams(this.ambienceNodes.mode);
      const now = this.ctx.currentTime;
      this.ambienceNodes.filter.frequency.setTargetAtTime(params.baseCutoff + clamped * params.maxCutoffAdd, now, 0.4);
      this.ambienceNodes.droneOsc.frequency.setTargetAtTime(params.baseDrone + clamped * params.droneSpan, now, 0.5);
      this.ambienceNodes.subOsc.frequency.setTargetAtTime(params.baseSub + clamped * params.subSpan, now, 0.5);
      this.ambienceNodes.gain.gain.setTargetAtTime(params.baseVol - clamped * params.volSpan, now, 0.4);
    } catch {
      /* ignore */
    }
  }

  stopAmbience(fadeMs = 650) {
    this.pendingAmbienceMode = null;
    const nodes = this.ambienceNodes;
    this.ambienceNodes = null;
    if (!nodes || !this.ctx) return;
    try {
      const safeFadeMs = Math.max(120, fadeMs);
      const timeConstant = Math.max(0.05, safeFadeMs / 3400);
      const now = this.ctx.currentTime;
      nodes.gain.gain.cancelScheduledValues(now);
      nodes.gain.gain.setTargetAtTime(0.0001, now, timeConstant);
      setTimeout(() => {
        try {
          nodes.noiseSource.stop();
          nodes.droneOsc.stop();
          nodes.subOsc.stop();
          nodes.lfoOsc.stop();
          nodes.gain.disconnect();
        } catch {
          /* ignore cleanup errors */
        }
      }, safeFadeMs + 140);
    } catch {
      /* ignore */
    }
  }

  /**
   * Ultra-delicate typewriter micro-blip for NAÏA's speech bubble.
   */
  playTyping() {
    if (!this.ensureReady(false)) return;
    const freq = 1050 + Math.random() * 280;
    this.scheduleVoice({
      freq,
      type: 'sine',
      duration: 0.016,
      vol: 0.012,
      attack: 0.004,
    });
  }
}

export const soundManager = new SoundManager();
