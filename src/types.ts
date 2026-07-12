export type DeckId = 'A' | 'B';

export interface Track {
  id: string;
  name: string;
  artist: string;
  bpm: number;
  duration: number; // in seconds
  durationStr: string;
  waveformData: number[]; // numbers between 0 and 1
  genre: string;
  isProcedural: boolean;
  proceduralType?: 'house' | 'techno' | 'ambient' | 'hiphop';
}

export interface EQState {
  high: number; // -12dB to +6dB
  mid: number;  // -12dB to +6dB
  low: number;  // -12dB to +6dB
}

export type FXType = 'none' | 'filter' | 'delay' | 'reverb' | 'bitcrusher';

export interface FXState {
  type: FXType;
  wet: number;    // 0 to 1
  param: number;  // 0 to 1
}

export interface DeckState {
  id: DeckId;
  playing: boolean;
  bpm: number;
  pitch: number; // -8 to +8 percent tempo change
  keyLock: boolean;
  elapsed: number; // in seconds
  cuePoint: number | null;
  activeLoop: {
    active: boolean;
    beats: number;
    start: number;
    end: number;
  } | null;
  hotCues: (number | null)[]; // 8 slots
  fx: FXState;
  eq: EQState;
  gain: number; // 0 to 1.5
  volume: number; // 0 to 1
  loadedTrack: Track | null;
  scratching: boolean;
  currentLevel: number; // Real-time VU meter level (0 to 1)
  isSync: boolean;
  lofiActive: boolean;
}

export interface SamplerPad {
  id: string;
  name: string;
  color: string;
  type: 'kick' | 'snare' | 'hihat' | 'synth' | 'vocal' | 'fx';
}
