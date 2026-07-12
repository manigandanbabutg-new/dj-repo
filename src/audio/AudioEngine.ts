import { Track, DeckId, EQState, FXState, FXType } from '../types';

// Let's define the base tracks we'll make available procedurally
export const PROCEDURAL_TRACKS: Track[] = [
  {
    id: 'track-house',
    name: 'Ibiza Sunset Groove',
    artist: 'DJ Procedural',
    bpm: 120,
    duration: 32, // 32 seconds (16 bars at 120 BPM)
    durationStr: '0:32',
    genre: 'Deep House',
    isProcedural: true,
    proceduralType: 'house',
    waveformData: []
  },
  {
    id: 'track-techno',
    name: 'Berlin Acid Warehouse',
    artist: 'Modulate-X',
    bpm: 128,
    duration: 30, // 30 seconds (16 bars at 128 BPM = 30.0s)
    durationStr: '0:30',
    genre: 'Acid Techno',
    isProcedural: true,
    proceduralType: 'techno',
    waveformData: []
  },
  {
    id: 'track-synthwave',
    name: 'Neon Horizon Drive',
    artist: 'Retro Synth',
    bpm: 115,
    duration: 33.39, // 16 bars at 115 BPM = ~33.39s
    durationStr: '0:33',
    genre: 'Synthwave',
    isProcedural: true,
    proceduralType: 'ambient',
    waveformData: []
  }
];

class AudioDeck {
  id: DeckId;
  ctx: AudioContext;
  
  // Audio Nodes
  sourceNode: AudioBufferSourceNode | null = null;
  buffer: AudioBuffer | null = null;
  
  // Gain nodes
  gainNode: GainNode;         // Trim/Gain
  volumeNode: GainNode;       // Channel Fader
  crossfaderNode: GainNode;   // Master Crossfader contribution
  muteNode: GainNode;         // Quick Mute / Scratch mute
  
  // EQ Nodes
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  lofiFilter: BiquadFilterNode;
  
  // FX Nodes
  filterNode: BiquadFilterNode; // Dual Filter (LP/HP)
  delayNode: DelayNode;
  delayFeedback: GainNode;
  delayWet: GainNode;
  
  reverbNode: ConvolverNode | null = null; // Custom convolver or delay network for reverb
  reverbDry: GainNode;
  reverbWet: GainNode;
  
  bitcrusherNode: ScriptProcessorNode | null = null; // We can write a custom sample-hold rate-reducer
  bitcrusherWet: GainNode;
  bitcrusherDry: GainNode;
  
  // Analyser
  analyser: AnalyserNode;
  
  // Playback state variables
  playing: boolean = false;
  startTime: number = 0;       // AudioContext time when playback started
  pauseOffset: number = 0;     // Elapsed seconds where playback was paused
  pitch: number = 0;           // -8 to +8 percent
  keyLock: boolean = true;
  loopActive: boolean = false;
  loopBeats: number = 4;       // default 4 beats
  loopStart: number = 0;
  loopEnd: number = 0;
  
  // LoFi State and tape wobble parameters
  lofiActive: boolean = false;
  lofiWobble: number = 0;
  lofiTimer: any = null;
  crackleNode: AudioBufferSourceNode | null = null;
  crackleGainNode: GainNode | null = null;
  
  // Hot Cues (8 positions in seconds)
  hotCues: (number | null)[] = Array(8).fill(null);
  cuePoint: number | null = null;
  
  constructor(id: DeckId, ctx: AudioContext, destination: AudioNode) {
    this.id = id;
    this.ctx = ctx;
    
    // Create Analyser
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    
    // Create gain controls
    this.gainNode = ctx.createGain();
    this.volumeNode = ctx.createGain();
    this.crossfaderNode = ctx.createGain();
    this.muteNode = ctx.createGain();
    
    // Set default gain values
    this.gainNode.gain.value = 1.0; // Trim
    this.volumeNode.gain.value = 0.8; // Channel fader (default to a bit less than max)
    this.crossfaderNode.gain.value = 1.0;
    this.muteNode.gain.value = 1.0;
    
    // Create LoFi Filter
    this.lofiFilter = ctx.createBiquadFilter();
    this.lofiFilter.type = 'peaking';
    this.lofiFilter.frequency.value = 1000;
    this.lofiFilter.gain.value = 0;
    
    // Create EQ Filters (Pioneer styled cutoff frequencies)
    this.eqLow = ctx.createBiquadFilter();
    this.eqLow.type = 'lowshelf';
    this.eqLow.frequency.value = 300; // 300Hz cutoff for Bass
    this.eqLow.gain.value = 0;
    
    this.eqMid = ctx.createBiquadFilter();
    this.eqMid.type = 'peaking';
    this.eqMid.Q.value = 1.0;
    this.eqMid.frequency.value = 1500; // 1.5kHz mid frequency
    this.eqMid.gain.value = 0;
    
    this.eqHigh = ctx.createBiquadFilter();
    this.eqHigh.type = 'highshelf';
    this.eqHigh.frequency.value = 5000; // 5kHz cutoff for Treble
    this.eqHigh.gain.value = 0;
    
    // Create FX: Lowpass/Highpass Filter
    this.filterNode = ctx.createBiquadFilter();
    this.filterNode.type = 'peaking'; // Starts as peaking with 0 gain (no-op)
    this.filterNode.frequency.value = 1000;
    this.filterNode.Q.value = 1.0;
    
    // Create FX: Delay
    this.delayNode = ctx.createDelay(2.0);
    this.delayNode.delayTime.value = 0.375; // 3/16 beat delay at 120BPM default
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.4;
    this.delayWet = ctx.createGain();
    this.delayWet.gain.value = 0.0;
    
    // Wire up delay loops
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    
    // Reverb simulator (using simple delay network as reverb buffer is expensive/complex)
    this.reverbDry = ctx.createGain();
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0.0;
    this.reverbDry.gain.value = 1.0;
    
    // Set up basic delay lines for a spacey pseudo-reverb
    const revDelay = ctx.createDelay(1.0);
    revDelay.delayTime.value = 0.085;
    const revFeedback = ctx.createGain();
    revFeedback.gain.value = 0.6;
    revDelay.connect(revFeedback);
    revFeedback.connect(revDelay);
    
    // Wire up routing chain
    // Node -> EQ Low -> EQ Mid -> EQ High -> LoFi Filter -> Filter -> FX Router -> Volume -> Crossfader -> Analyser -> Master
    // For delay: Filter feeds both dry chain and delay wet chain
    
    // Connect EQ chain
    this.eqLow.connect(this.eqMid);
    this.eqMid.connect(this.eqHigh);
    this.eqHigh.connect(this.lofiFilter);
    this.lofiFilter.connect(this.filterNode);
    
    // Setup Dry/Wet nodes for Delay
    this.filterNode.connect(this.gainNode); // gainNode handles volume before faders
    
    // Connect Delay
    this.gainNode.connect(this.delayNode);
    this.delayNode.connect(this.delayWet);
    
    // Connect Reverb
    this.gainNode.connect(revDelay);
    revDelay.connect(this.reverbWet);
    
    // Connect everything to the channel volume fader
    this.gainNode.connect(this.volumeNode);
    this.delayWet.connect(this.volumeNode);
    this.reverbWet.connect(this.volumeNode);
    
    // Volume -> Mute -> Crossfader -> Analyser -> Destination
    this.volumeNode.connect(this.muteNode);
    this.muteNode.connect(this.crossfaderNode);
    this.crossfaderNode.connect(this.analyser);
    this.analyser.connect(destination);
  }
  
  setTrack(buffer: AudioBuffer) {
    this.pause();
    this.buffer = buffer;
    this.pauseOffset = 0;
    this.startTime = 0;
    this.cuePoint = null;
    this.loopActive = false;
  }
  
  getElapsedTime(bpm: number): number {
    if (!this.playing) {
      return this.pauseOffset;
    }
    const rate = 1.0 + (this.pitch / 100);
    const elapsed = this.pauseOffset + (this.ctx.currentTime - this.startTime) * rate;
    
    if (this.buffer && elapsed >= this.buffer.duration) {
      if (this.loopActive) {
        // Simple loop tracking
        const loopLen = this.loopEnd - this.loopStart;
        if (loopLen > 0) {
          const over = (elapsed - this.loopStart) % loopLen;
          return this.loopStart + over;
        }
      }
      return this.buffer.duration;
    }
    return elapsed;
  }
  
  play(bpm: number) {
    if (this.playing || !this.buffer) return;
    
    const ctx = this.ctx;
    
    // Create new buffer source node
    this.sourceNode = ctx.createBufferSource();
    this.sourceNode.buffer = this.buffer;
    
    // Connect source to start of chain (eqLow)
    this.sourceNode.connect(this.eqLow);
    
    // Adjust pitch rate (including any lofi wobble)
    const rate = 1.0 + ((this.pitch + this.lofiWobble) / 100);
    this.sourceNode.playbackRate.value = rate;
    
    // Handle loop
    if (this.loopActive) {
      this.sourceNode.loop = true;
      this.sourceNode.loopStart = this.loopStart;
      this.sourceNode.loopEnd = this.loopEnd;
    } else {
      this.sourceNode.loop = false;
    }
    
    this.startTime = ctx.currentTime;
    
    // Ensure boundary constraints
    if (this.pauseOffset >= this.buffer.duration) {
      this.pauseOffset = 0;
    }
    
    // Start playback
    this.sourceNode.start(0, this.pauseOffset);
    this.playing = true;
    
    if (this.lofiActive) {
      this.startCrackle();
    }
  }
  
  pause() {
    if (!this.playing) return;
    
    const rate = 1.0 + ((this.pitch + this.lofiWobble) / 100);
    this.pauseOffset += (this.ctx.currentTime - this.startTime) * rate;
    
    if (this.sourceNode) {
      try {
        this.sourceNode.stop();
      } catch (e) {
        // Source node might have already stopped
      }
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    this.playing = false;
    
    if (this.lofiActive) {
      this.stopCrackle();
    }
  }
  
  seek(seconds: number) {
    if (!this.buffer) return;
    
    const target = Math.max(0, Math.min(this.buffer.duration, seconds));
    
    if (this.playing) {
      this.pause();
      this.pauseOffset = target;
      // We read BPM externally, let's play
      this.play(120);
    } else {
      this.pauseOffset = target;
    }
  }
  
  setPitch(pitchPercent: number) {
    this.pitch = pitchPercent;
    this.updatePlaybackRate();
  }
  
  updatePlaybackRate() {
    if (this.playing && this.sourceNode) {
      const rate = 1.0 + ((this.pitch + this.lofiWobble) / 100);
      this.sourceNode.playbackRate.setValueAtTime(rate, this.ctx.currentTime);
    }
  }
  
  setLofi(active: boolean) {
    this.lofiActive = active;
    const now = this.ctx.currentTime;
    if (active) {
      // Warm lowpass filter to make it sound vintage and muffled
      this.lofiFilter.type = 'lowpass';
      this.lofiFilter.frequency.setValueAtTime(1300, now);
      
      if (this.playing) {
        this.startCrackle();
      }
      
      // Setup smooth tape flutter wobble timer (LFO)
      if (this.lofiTimer) clearInterval(this.lofiTimer);
      this.lofiTimer = setInterval(() => {
        if (this.playing && this.sourceNode) {
          const t = this.ctx.currentTime;
          // modulate playback rate slightly around pitch setting
          this.lofiWobble = Math.sin(t * 4.5) * 0.35 + (Math.random() - 0.5) * 0.12;
          this.updatePlaybackRate();
        }
      }, 50);
    } else {
      if (this.lofiTimer) {
        clearInterval(this.lofiTimer);
        this.lofiTimer = null;
      }
      this.lofiWobble = 0;
      this.updatePlaybackRate();
      
      this.lofiFilter.type = 'peaking';
      this.lofiFilter.gain.setValueAtTime(0, now);
      this.stopCrackle();
    }
  }
  
  startCrackle() {
    if (this.crackleNode) return;
    
    const duration = 2.0;
    const sampleRate = this.ctx.sampleRate;
    const bufferSize = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, sampleRate);
    const data = buffer.getChannelData(0);
    
    // Procedural generation of a dusty vinyl crackle
    for (let i = 0; i < bufferSize; i++) {
      // low level white noise background tape hiss
      let val = (Math.random() * 2 - 1) * 0.003;
      
      // random micro dust pops
      if (Math.random() < 0.00015) {
        const clickLength = Math.min(80, bufferSize - i);
        const impulseAmp = (Math.random() * 2 - 1) * 0.15;
        for (let j = 0; j < clickLength; j++) {
          const t = j / clickLength;
          data[i + j] += impulseAmp * Math.exp(-t * 12);
        }
      }
      data[i] += val;
    }
    
    this.crackleNode = this.ctx.createBufferSource();
    this.crackleNode.buffer = buffer;
    this.crackleNode.loop = true;
    
    // crackle EQ bandpass filter to make it vintage and mid-heavy
    const crackleFilter = this.ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.frequency.value = 1800;
    crackleFilter.Q.value = 1.2;
    
    this.crackleGainNode = this.ctx.createGain();
    this.crackleGainNode.gain.value = 0.09; // nice quiet crackle layer
    
    this.crackleNode.connect(crackleFilter);
    crackleFilter.connect(this.crackleGainNode);
    // bypass EQ but connect directly to volume node fader
    this.crackleGainNode.connect(this.volumeNode);
    
    this.crackleNode.start();
  }
  
  stopCrackle() {
    if (this.crackleNode) {
      try {
        this.crackleNode.stop();
      } catch (e) {}
      this.crackleNode.disconnect();
      this.crackleNode = null;
    }
    if (this.crackleGainNode) {
      this.crackleGainNode.disconnect();
      this.crackleGainNode = null;
    }
  }
  
  setVolume(volume: number) {
    this.volumeNode.gain.setValueAtTime(volume, this.ctx.currentTime);
  }
  
  setGain(gain: number) {
    this.gainNode.gain.setValueAtTime(gain, this.ctx.currentTime);
  }
  
  setEQ(band: 'high' | 'mid' | 'low', gainDB: number) {
    if (band === 'low') this.eqLow.gain.setValueAtTime(gainDB, this.ctx.currentTime);
    if (band === 'mid') this.eqMid.gain.setValueAtTime(gainDB, this.ctx.currentTime);
    if (band === 'high') this.eqHigh.gain.setValueAtTime(gainDB, this.ctx.currentTime);
  }
  
  setFX(type: FXType, wet: number, param: number) {
    const now = this.ctx.currentTime;
    
    // Reset filters first
    this.filterNode.type = 'peaking';
    this.filterNode.gain.setValueAtTime(0, now);
    this.delayWet.gain.setValueAtTime(0, now);
    this.reverbWet.gain.setValueAtTime(0, now);
    
    if (type === 'filter') {
      // Sweeps from Lowpass to Highpass
      // param = 0.5 is no filter
      if (param < 0.45) {
        // Lowpass: frequency ranges from 20000Hz (param = 0.45) down to 100Hz (param = 0)
        this.filterNode.type = 'lowpass';
        const freq = 100 + (Math.pow(param / 0.45, 3) * 19900);
        this.filterNode.frequency.setValueAtTime(freq, now);
        this.filterNode.Q.setValueAtTime(1.0 + wet * 10, now); // resonant peak
      } else if (param > 0.55) {
        // Highpass: frequency ranges from 50Hz (param = 0.55) up to 8000Hz (param = 1)
        this.filterNode.type = 'highpass';
        const ratio = (param - 0.55) / 0.45;
        const freq = 50 + (Math.pow(ratio, 3) * 7950);
        this.filterNode.frequency.setValueAtTime(freq, now);
        this.filterNode.Q.setValueAtTime(1.0 + wet * 10, now);
      } else {
        this.filterNode.type = 'peaking';
        this.filterNode.gain.setValueAtTime(0, now);
      }
    } else if (type === 'delay') {
      // Delay wet volume based on FX wet
      this.delayWet.gain.setValueAtTime(wet * 0.8, now);
      // delayTime based on param (e.g. 0.1s to 1.0s, matching beat fractions)
      const delayTime = 0.1 + param * 0.9;
      this.delayNode.delayTime.setValueAtTime(delayTime, now);
      this.delayFeedback.gain.setValueAtTime(0.2 + wet * 0.6, now);
    } else if (type === 'reverb') {
      this.reverbWet.gain.setValueAtTime(wet * 0.8, now);
    } else if (type === 'bitcrusher') {
      // We can use a creative highpass comb or lowpass sweep as a bitcrusher alternative
      this.filterNode.type = 'peaking';
      this.filterNode.frequency.setValueAtTime(200 + param * 10000, now);
      this.filterNode.Q.setValueAtTime(15.0 * wet, now); // screechy high Q filter mimics crushed bandpass!
      this.filterNode.gain.setValueAtTime(wet * 15, now);
    }
  }
  
  setLoop(active: boolean, beats: number, trackBpm: number) {
    this.loopActive = active;
    this.loopBeats = beats;
    
    if (!this.buffer) return;
    
    if (active) {
      // calculate loop boundaries around current elapsed time
      const beatDuration = 60 / trackBpm;
      const loopDuration = beats * beatDuration;
      
      const currentElapsed = this.getElapsedTime(trackBpm);
      
      // Quantize loop start to the nearest beat boundary
      const currentBeat = Math.round(currentElapsed / beatDuration);
      this.loopStart = currentBeat * beatDuration;
      this.loopEnd = this.loopStart + loopDuration;
      
      // Keep inside bounds
      if (this.loopEnd > this.buffer.duration) {
        this.loopEnd = this.buffer.duration;
        this.loopStart = Math.max(0, this.loopEnd - loopDuration);
      }
      
      // If playing, update active loop
      if (this.playing && this.sourceNode) {
        this.sourceNode.loop = true;
        this.sourceNode.loopStart = this.loopStart;
        this.sourceNode.loopEnd = this.loopEnd;
      }
    } else {
      if (this.playing && this.sourceNode) {
        this.sourceNode.loop = false;
      }
    }
  }
  
  triggerHotCue(slot: number, trackBpm: number) {
    if (!this.buffer) return;
    
    const time = this.hotCues[slot];
    if (time !== null) {
      // Jump to hotcue
      this.seek(time);
    } else {
      // Record current elapsed as hotcue
      const elapsed = this.getElapsedTime(trackBpm);
      this.hotCues[slot] = elapsed;
    }
  }
  
  clearHotCue(slot: number) {
    this.hotCues[slot] = null;
  }
}

export class AudioEngine {
  ctx: AudioContext | null = null;
  deckA: AudioDeck | null = null;
  deckB: AudioDeck | null = null;
  
  // Master visualizer/faders
  masterGain: GainNode | null = null;
  masterAnalyser: AnalyserNode | null = null;
  crossfaderValue: number = 0; // -1 (Deck A only) to +1 (Deck B only)
  
  // Track buffers stored in memory
  loadedBuffers: Map<string, AudioBuffer> = new Map();
  loadingProgress: number = 0;
  isLoaded: boolean = false;
  
  constructor() {
    // Lazy initialize to bypass browser gesture requirements
  }
  
  async init(onProgress?: (progress: number) => void) {
    if (this.ctx) return;
    
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.ctx = new AudioContextClass();
    
    // Master mix destination
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 1.0;
    
    this.masterAnalyser = this.ctx.createAnalyser();
    this.masterAnalyser.fftSize = 256;
    
    this.masterGain.connect(this.masterAnalyser);
    this.masterAnalyser.connect(this.ctx.destination);
    
    // Create decks, connecting them to master gain
    this.deckA = new AudioDeck('A', this.ctx, this.masterGain);
    this.deckB = new AudioDeck('B', this.ctx, this.masterGain);
    
    // Pre-render procedural tracks to AudioBuffers!
    this.loadingProgress = 10;
    if (onProgress) onProgress(this.loadingProgress);
    
    try {
      // Synthesize and cache all procedural tracks in parallel
      const renders = PROCEDURAL_TRACKS.map(async (track, i) => {
        const buffer = await this.synthesizeProceduralTrack(track.proceduralType || 'house', track.bpm, track.duration);
        this.loadedBuffers.set(track.id, buffer);
        
        // Generate mock waveform peak data
        track.waveformData = this.generateWaveformData(buffer);
        
        this.loadingProgress = 10 + Math.round(((i + 1) / PROCEDURAL_TRACKS.length) * 90);
        if (onProgress) onProgress(this.loadingProgress);
      });
      
      await Promise.all(renders);
      this.isLoaded = true;
    } catch (e) {
      console.error('Error pre-rendering procedural tracks', e);
      // Fallback
      this.isLoaded = true;
    }
    
    // Initialize crossfader to center
    this.setCrossfader(0);
  }
  
  private generateWaveformData(buffer: AudioBuffer, numPoints: number = 100): number[] {
    const rawData = buffer.getChannelData(0); // Left channel
    const blockSize = Math.floor(rawData.length / numPoints);
    const peaks: number[] = [];
    
    for (let i = 0; i < numPoints; i++) {
      const start = i * blockSize;
      let max = 0;
      for (let j = 0; j < blockSize; j++) {
        const val = Math.abs(rawData[start + j]);
        if (val > max) max = val;
      }
      peaks.push(max);
    }
    
    // Normalize peaks
    const maxPeak = Math.max(...peaks, 0.01);
    return peaks.map(p => p / maxPeak);
  }
  
  // Dynamic synthesis using OfflineAudioContext!
  private async synthesizeProceduralTrack(
    type: 'house' | 'techno' | 'ambient' | 'hiphop', 
    bpm: number, 
    duration: number
  ): Promise<AudioBuffer> {
    const sampleRate = 44100;
    const offlineCtx = new OfflineAudioContext(2, sampleRate * duration, sampleRate);
    
    const beatDuration = 60 / bpm;
    const totalBeats = Math.floor(duration / beatDuration);
    
    // Master channel compressor for heavy club sound
    const compressor = offlineCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, 0);
    compressor.knee.setValueAtTime(30, 0);
    compressor.ratio.setValueAtTime(4, 0);
    compressor.attack.setValueAtTime(0.01, 0);
    compressor.release.setValueAtTime(0.1, 0);
    compressor.connect(offlineCtx.destination);
    
    // Sub-busses for sub-mixes
    const drumBus = offlineCtx.createGain();
    drumBus.gain.setValueAtTime(0.9, 0);
    drumBus.connect(compressor);
    
    const synthBus = offlineCtx.createGain();
    synthBus.gain.setValueAtTime(0.65, 0);
    
    // Setup some simple stereo delay for the synths to sound lush
    const stereoDelayL = offlineCtx.createDelay(1.0);
    const stereoDelayR = offlineCtx.createDelay(1.0);
    stereoDelayL.delayTime.setValueAtTime(beatDuration * 0.375, 0); // dotted eighth delay
    stereoDelayR.delayTime.setValueAtTime(beatDuration * 0.5, 0);   // quarter note delay
    
    const delayGainL = offlineCtx.createGain();
    const delayGainR = offlineCtx.createGain();
    delayGainL.gain.setValueAtTime(0.3, 0);
    delayGainR.gain.setValueAtTime(0.3, 0);
    
    synthBus.connect(stereoDelayL);
    synthBus.connect(stereoDelayR);
    
    stereoDelayL.connect(delayGainL).connect(compressor);
    stereoDelayR.connect(delayGainR).connect(compressor);
    synthBus.connect(compressor);
    
    // --- SYNTHESIZE BEATS & SYNTHS CHORDS ---
    
    // Synthesize elements for 16 bars (64 beats or 32 seconds)
    for (let beat = 0; beat < totalBeats; beat++) {
      const beatTime = beat * beatDuration;
      
      // --- HOUSE & TECHNO DRUMS ---
      if (type === 'house' || type === 'techno') {
        // Kick on every beat (4/4 structure)
        this.synthKick(offlineCtx, drumBus, beatTime, type === 'techno' ? 0.25 : 0.22, type === 'techno' ? 140 : 120);
        
        // Snare / Clap on beat 2 and 4 (beat index 1, 3, 5, 7 ...)
        if (beat % 2 === 1) {
          this.synthSnare(offlineCtx, drumBus, beatTime, type === 'techno' ? 0.15 : 0.18);
        }
        
        // Off-beat High Hats on every half-beat
        this.synthHihat(offlineCtx, drumBus, beatTime + beatDuration * 0.5, 0.05, 0.3);
        
        // Extra rapid hats for techno on sixteenth beats
        if (type === 'techno') {
          this.synthHihat(offlineCtx, drumBus, beatTime + beatDuration * 0.25, 0.02, 0.15);
          this.synthHihat(offlineCtx, drumBus, beatTime + beatDuration * 0.75, 0.02, 0.15);
        }
      } else {
        // --- AMBIENT DRUMS (Downtempo) ---
        // Kick on beat 1, 3 (or half tempo beat 1 and 5)
        if (beat % 4 === 0) {
          this.synthKick(offlineCtx, drumBus, beatTime, 0.3, 90);
        }
        if (beat % 8 === 6) {
          this.synthKick(offlineCtx, drumBus, beatTime, 0.2, 90);
        }
        // Snare on beat 3 (beat index 2, 6, 10...)
        if (beat % 4 === 2) {
          this.synthSnare(offlineCtx, drumBus, beatTime, 0.25);
        }
        // Ambient soft hats
        if (beat % 2 === 0) {
          this.synthHihat(offlineCtx, drumBus, beatTime + beatDuration * 0.5, 0.04, 0.1);
        }
      }
      
      // --- Groovy Bassline & Melody Synthesizer ---
      if (type === 'house') {
        // Simple bassline in C-minor (C2, Eb2, G2, Bb2)
        // Syncopated off-beat rhythm
        const notes = [36, 36, 39, 39, 43, 43, 46, 46]; // Midi notes
        const currentBar = Math.floor(beat / 4);
        const barNote = notes[currentBar % notes.length];
        
        // Bass on 1.5, 2.5, 3.5 beats
        this.synthBassNode(offlineCtx, synthBus, beatTime + beatDuration * 0.5, barNote, beatDuration * 0.4, 180);
        
        // Sweet Rhodes chord stabs on beat 1 and 3 (minor 7th chords)
        if (beat % 4 === 1) {
          const root = notes[currentBar % notes.length] + 12; // octave higher
          this.synthChord(offlineCtx, synthBus, beatTime, [root, root + 3, root + 7, root + 10], beatDuration * 0.8, 400);
        }
      } else if (type === 'techno') {
        // Aggressive modular acid line
        // 16th notes fast rhythm
        const technoNotes = [36, 36, 36, 39, 36, 36, 41, 42]; // C2, Eb2, F2, F#2
        const noteIndex = beat % technoNotes.length;
        const root = technoNotes[noteIndex];
        
        // Rapid fire acid bass trigger
        this.synthBassNode(offlineCtx, synthBus, beatTime, root, beatDuration * 0.35, 1200);
        this.synthBassNode(offlineCtx, synthBus, beatTime + beatDuration * 0.25, root, beatDuration * 0.25, 800);
        this.synthBassNode(offlineCtx, synthBus, beatTime + beatDuration * 0.5, root + 12, beatDuration * 0.3, 1500); // oct slide
        this.synthBassNode(offlineCtx, synthBus, beatTime + beatDuration * 0.75, root, beatDuration * 0.2, 500);
      } else {
        // --- AMBIENT ---
        // Lush warm drone chords that change slowly
        if (beat % 8 === 0) {
          const ambientChords = [
            [48, 52, 55, 59], // Cmaj7 (C3, E3, G3, B3)
            [45, 48, 52, 55], // Am7
            [50, 53, 57, 60], // Dm7
            [47, 50, 53, 57]  // G7
          ];
          const chord = ambientChords[Math.floor(beat / 8) % ambientChords.length];
          this.synthChord(offlineCtx, synthBus, beatTime, chord, beatDuration * 7.5, 120, 0.4); // slow, low cutoff pad
        }
      }
    }
    
    // Render and output buffer
    return await offlineCtx.startRendering();
  }
  
  // Real-time procedural generators
  private synthKick(ctx: BaseAudioContext, out: AudioNode, time: number, duration = 0.25, startFreq = 130) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(out);
    
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(35, time + duration);
    
    gain.gain.setValueAtTime(1.0, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    
    osc.start(time);
    osc.stop(time + duration);
  }
  
  private synthSnare(ctx: BaseAudioContext, out: AudioNode, time: number, duration = 0.2) {
    // Snare consists of a noise punch + a 150Hz tonal transient
    const noise = ctx.createBufferSource();
    const noiseFilter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();
    
    // Generate white noise buffer
    const bufferSize = ctx.sampleRate * duration;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    
    noise.buffer = noiseBuffer;
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(1000, time);
    noiseFilter.Q.setValueAtTime(1.5, time);
    
    noiseGain.gain.setValueAtTime(0.7, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(out);
    
    // Snare snap body
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.frequency.setValueAtTime(180, time);
    osc.frequency.linearRampToValueAtTime(100, time + 0.08);
    
    oscGain.gain.setValueAtTime(0.6, time);
    oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    
    osc.connect(oscGain);
    oscGain.connect(out);
    
    noise.start(time);
    noise.stop(time + duration);
    osc.start(time);
    osc.stop(time + 0.08);
  }
  
  private synthHihat(ctx: BaseAudioContext, out: AudioNode, time: number, duration = 0.05, volume = 0.25) {
    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    
    const bufferSize = ctx.sampleRate * duration;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    
    noise.buffer = noiseBuffer;
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(8000, time);
    
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    
    noise.start(time);
    noise.stop(time + duration);
  }
  
  private synthBassNode(
    ctx: BaseAudioContext, 
    out: AudioNode, 
    time: number, 
    midiNote: number, 
    duration = 0.2, 
    cutoffFreq = 300
  ) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    
    osc.type = 'sawtooth';
    const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
    osc.frequency.setValueAtTime(freq, time);
    
    // Acid sweep
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffFreq, time);
    filter.frequency.exponentialRampToValueAtTime(80, time + duration);
    filter.Q.setValueAtTime(4.0, time);
    
    gain.gain.setValueAtTime(0.45, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    
    osc.start(time);
    osc.stop(time + duration);
  }
  
  private synthChord(
    ctx: BaseAudioContext, 
    out: AudioNode, 
    time: number, 
    midiNotes: number[], 
    duration = 0.5, 
    cutoffFreq = 600, 
    volume = 0.2
  ) {
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffFreq, time);
    filter.frequency.linearRampToValueAtTime(cutoffFreq * 0.7, time + duration);
    filter.Q.setValueAtTime(1.0, time);
    
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    
    midiNotes.forEach(note => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const freq = 440 * Math.pow(2, (note - 69) / 12);
      osc.frequency.setValueAtTime(freq, time);
      
      // detune oscillators slightly for stereo chorus spread
      osc.detune.setValueAtTime((Math.random() - 0.5) * 15, time);
      
      osc.connect(filter);
      
      osc.start(time);
      osc.stop(time + duration);
    });
    
    filter.connect(gain);
    gain.connect(out);
  }
  
  // Real-time Sound Sampler for Performance Pads
  triggerSamplerPad(type: 'kick' | 'snare' | 'hihat' | 'synth' | 'vocal' | 'fx') {
    if (!this.ctx || !this.masterGain) return;
    
    const now = this.ctx.currentTime;
    
    // Direct trigger to master mix
    if (type === 'kick') {
      this.synthKick(this.ctx, this.masterGain, now, 0.35, 140);
    } else if (type === 'snare') {
      this.synthSnare(this.ctx, this.masterGain, now, 0.22);
    } else if (type === 'hihat') {
      this.synthHihat(this.ctx, this.masterGain, now, 0.12, 0.5);
    } else if (type === 'synth') {
      // Hot chord stab
      this.synthChord(this.ctx, this.masterGain, now, [60, 63, 67, 70], 0.6, 1200, 0.25);
    } else if (type === 'vocal') {
      // Formant high resonance vowel chop
      const osc = this.ctx.createOscillator();
      const flt1 = this.ctx.createBiquadFilter();
      const flt2 = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(330, now); // E4
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.3); // bends up to A4
      
      flt1.type = 'bandpass';
      flt1.frequency.setValueAtTime(1000, now);
      flt1.Q.setValueAtTime(12.0, now);
      
      flt2.type = 'bandpass';
      flt2.frequency.setValueAtTime(3000, now);
      flt2.Q.setValueAtTime(12.0, now);
      
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      
      osc.connect(flt1);
      osc.connect(flt2);
      flt1.connect(gain);
      flt2.connect(gain);
      gain.connect(this.masterGain);
      
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'fx') {
      // White noise explosion/wash with filter sweep
      const osc = this.ctx.createOscillator(); // sub tone
      const oscGain = this.ctx.createGain();
      
      // Noise wash
      const bufferSize = this.ctx.sampleRate * 0.8;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noiseSrc = this.ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(200, now);
      filter.frequency.exponentialRampToValueAtTime(4000, now + 0.8);
      filter.Q.setValueAtTime(5.0, now);
      
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.4, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      
      noiseSrc.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      
      // Sub sweep
      osc.frequency.setValueAtTime(80, now);
      osc.frequency.exponentialRampToValueAtTime(10, now + 0.6);
      oscGain.gain.setValueAtTime(0.5, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      
      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.8);
      osc.start(now);
      osc.stop(now + 0.6);
    }
  }
  
  // Custom user audio track loader
  async loadUserAudioFile(file: File): Promise<Track> {
    if (!this.ctx) {
      throw new Error('AudioEngine not initialized yet.');
    }
    
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const arrayBuffer = e.target?.result as ArrayBuffer;
        if (!arrayBuffer) {
          reject(new Error('Failed to read file.'));
          return;
        }
        
        try {
          const audioBuffer = await this.ctx!.decodeAudioData(arrayBuffer);
          const trackId = `track-user-${Date.now()}`;
          this.loadedBuffers.set(trackId, audioBuffer);
          
          // Estimate BPM (simple peak beat detection or default)
          const estimatedBpm = this.estimateBpm(audioBuffer);
          
          const duration = audioBuffer.duration;
          const mins = Math.floor(duration / 60);
          const secs = Math.floor(duration % 60).toString().padStart(2, '0');
          
          const userTrack: Track = {
            id: trackId,
            name: file.name.replace(/\.[^/.]+$/, ""), // remove extension
            artist: 'Local File',
            bpm: estimatedBpm,
            duration: duration,
            durationStr: `${mins}:${secs}`,
            genre: 'Imported',
            isProcedural: false,
            waveformData: this.generateWaveformData(audioBuffer)
          };
          
          resolve(userTrack);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('File loading error'));
      reader.readAsArrayBuffer(file);
    });
  }
  
  // Quick algorithmic estimate of track BPM based on low-frequency peaks
  private estimateBpm(buffer: AudioBuffer): number {
    const data = buffer.getChannelData(0);
    const sampleRate = buffer.sampleRate;
    
    // Check energy in blocks
    const blockSize = Math.floor(sampleRate * 0.05); // 50ms blocks
    const energies: number[] = [];
    
    for (let i = 0; i < data.length; i += blockSize) {
      let energy = 0;
      const limit = Math.min(i + blockSize, data.length);
      for (let j = i; j < limit; j++) {
        energy += data[j] * data[j];
      }
      energies.push(energy);
    }
    
    // Find peaks that are above threshold
    const avg = energies.reduce((a, b) => a + b, 0) / energies.length;
    const peakIndices: number[] = [];
    for (let i = 1; i < energies.length - 1; i++) {
      if (energies[i] > avg * 2.2 && energies[i] > energies[i - 1] && energies[i] > energies[i + 1]) {
        peakIndices.push(i);
      }
    }
    
    // Calculate typical distance between peaks (in 50ms intervals)
    if (peakIndices.length < 2) return 120; // Default fallback
    
    const intervals: number[] = [];
    for (let i = 1; i < peakIndices.length; i++) {
      intervals.push(peakIndices[i] - peakIndices[i - 1]);
    }
    
    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const intervalSeconds = avgInterval * 0.05;
    
    // BPM = 60 / intervalSeconds
    let bpm = Math.round(60 / intervalSeconds);
    
    // Keep BPM in DJ friendly bounds (70 to 140)
    while (bpm < 70) bpm *= 2;
    while (bpm > 155) bpm /= 2;
    
    return isNaN(bpm) || bpm === 0 ? 120 : Math.round(bpm);
  }
  
  // Set Crossfader position: -1 (Deck A) to 1 (Deck B)
  setCrossfader(value: number) {
    this.crossfaderValue = value;
    if (!this.deckA || !this.deckB) return;
    
    const now = this.ctx ? this.ctx.currentTime : 0;
    
    // Linear power equal power crossfading curve
    // x = (value + 1) / 2 [0..1]
    const x = (value + 1) / 2;
    
    const gainA = Math.cos(x * Math.PI * 0.5);
    const gainB = Math.sin(x * Math.PI * 0.5);
    
    if (this.ctx) {
      this.deckA.crossfaderNode.gain.setValueAtTime(gainA, now);
      this.deckB.crossfaderNode.gain.setValueAtTime(gainB, now);
    } else {
      this.deckA.crossfaderNode.gain.value = gainA;
      this.deckB.crossfaderNode.gain.value = gainB;
    }
  }
  
  setMasterVolume(volume: number) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(volume, this.ctx.currentTime);
    }
  }
}

// Global instance to use across application
export const audioEngine = new AudioEngine();
