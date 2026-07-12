import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Play, 
  Pause, 
  RefreshCw, 
  Sliders, 
  Music, 
  HelpCircle, 
  Volume2, 
  VolumeX, 
  Radio, 
  Sparkles, 
  Upload, 
  Power,
  Tv,
  CheckCircle,
  FileAudio
} from 'lucide-react';
import { audioEngine, PROCEDURAL_TRACKS } from './audio/AudioEngine';
import DeckControl from './components/DeckControl';
import MixerSection from './components/MixerSection';
import SamplerConsole from './components/SamplerConsole';
import { DeckState, Track, FXType } from './types';

export default function App() {
  const [isSystemOn, setIsSystemOn] = useState(false);
  const [isEngineLoading, setIsEngineLoading] = useState(false);
  const [engineLoadProgress, setEngineLoadProgress] = useState(0);
  const [tracks, setTracks] = useState<Track[]>(PROCEDURAL_TRACKS);
  
  // Master control state
  const [masterVolume, setMasterVolume] = useState(1.0);
  const [crossfaderValue, setCrossfaderValue] = useState(0.0);
  const [showTutorial, setShowTutorial] = useState(false);
  
  // Real-time UTC clock for the dashboard
  const [utcTime, setUtcTime] = useState('');

  // Deck States
  const [deckA, setDeckA] = useState<DeckState>({
    id: 'A',
    playing: false,
    bpm: 120,
    pitch: 0,
    keyLock: true,
    elapsed: 0,
    cuePoint: null,
    activeLoop: null,
    hotCues: Array(8).fill(null),
    fx: { type: 'none', wet: 0.2, param: 0.5 },
    eq: { high: 0, mid: 0, low: 0 },
    gain: 1.0,
    volume: 0.8,
    loadedTrack: null,
    scratching: false,
    currentLevel: 0,
    isSync: false,
    lofiActive: false,
  });

  const [deckB, setDeckB] = useState<DeckState>({
    id: 'B',
    playing: false,
    bpm: 128,
    pitch: 0,
    keyLock: true,
    elapsed: 0,
    cuePoint: null,
    activeLoop: null,
    hotCues: Array(8).fill(null),
    fx: { type: 'none', wet: 0.2, param: 0.5 },
    eq: { high: 0, mid: 0, low: 0 },
    gain: 1.0,
    volume: 0.8,
    loadedTrack: null,
    scratching: false,
    currentLevel: 0,
    isSync: false,
    lofiActive: false,
  });

  // Drag and drop overlay state
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [targetDragDeck, setTargetDragDeck] = useState<'A' | 'B' | null>(null);

  // Time ticker effect
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setUtcTime(now.toISOString().replace('T', ' ').substring(0, 19) + ' UTC');
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Frame tick animation loop for real-time play elapsed times & VU peak levels
  useEffect(() => {
    if (!isSystemOn || !audioEngine.ctx) return;

    let animId: number;

    const getPeakLevel = (analyser: AnalyserNode | null): number => {
      if (!analyser) return 0;
      const dataArray = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(dataArray);
      let maxVal = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const val = Math.abs(dataArray[i] - 128); // 128 is center for 8-bit
        if (val > maxVal) maxVal = val;
      }
      return maxVal / 128; // value between 0 and 1
    };

    const tick = () => {
      // 1. Update Deck A progress & level
      if (audioEngine.deckA) {
        const elapsed = audioEngine.deckA.getElapsedTime(deckA.bpm);
        const level = getPeakLevel(audioEngine.deckA.analyser);
        
        // Loop bound guard: if track finished, reset play state
        let playing = audioEngine.deckA.playing;
        if (deckA.loadedTrack && elapsed >= deckA.loadedTrack.duration && !audioEngine.deckA.loopActive) {
          audioEngine.deckA.pause();
          playing = false;
        }

        setDeckA(prev => ({
          ...prev,
          elapsed,
          currentLevel: level,
          playing,
          hotCues: [...audioEngine.deckA!.hotCues]
        }));
      }

      // 2. Update Deck B progress & level
      if (audioEngine.deckB) {
        const elapsed = audioEngine.deckB.getElapsedTime(deckB.bpm);
        const level = getPeakLevel(audioEngine.deckB.analyser);
        
        let playing = audioEngine.deckB.playing;
        if (deckB.loadedTrack && elapsed >= deckB.loadedTrack.duration && !audioEngine.deckB.loopActive) {
          audioEngine.deckB.pause();
          playing = false;
        }

        setDeckB(prev => ({
          ...prev,
          elapsed,
          currentLevel: level,
          playing,
          hotCues: [...audioEngine.deckB!.hotCues]
        }));
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [isSystemOn, deckA.bpm, deckB.bpm, deckA.loadedTrack, deckB.loadedTrack]);

  // GLOBAL KEYBOARD SHORTCUTS
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Guard against typing in input/select/textarea fields
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (!isSystemOn) return;

      const key = e.key.toLowerCase();

      // --- DECK A CONTROLS (Q, W, E, R, 1, 2, 3, 4) ---
      if (key === 'q') {
        e.preventDefault();
        handlePlayToggle('A');
      } else if (key === 'w') {
        e.preventDefault();
        handleCueTrigger('A');
      } else if (key === 'e') {
        e.preventDefault();
        handleSyncToggle('A');
      } else if (key === 'r') {
        e.preventDefault();
        handleLofiToggle('A');
      } else if (key === '1') {
        e.preventDefault();
        handleHotCueTrigger('A', 0);
      } else if (key === '2') {
        e.preventDefault();
        handleHotCueTrigger('A', 1);
      } else if (key === '3') {
        e.preventDefault();
        handleHotCueTrigger('A', 2);
      } else if (key === '4') {
        e.preventDefault();
        handleHotCueTrigger('A', 3);
      }

      // --- DECK B CONTROLS (P, O, I, U, 7, 8, 9, 0) ---
      else if (key === 'p') {
        e.preventDefault();
        handlePlayToggle('B');
      } else if (key === 'o') {
        e.preventDefault();
        handleCueTrigger('B');
      } else if (key === 'i') {
        e.preventDefault();
        handleSyncToggle('B');
      } else if (key === 'u') {
        e.preventDefault();
        handleLofiToggle('B');
      } else if (key === '7') {
        e.preventDefault();
        handleHotCueTrigger('B', 0);
      } else if (key === '8') {
        e.preventDefault();
        handleHotCueTrigger('B', 1);
      } else if (key === '9') {
        e.preventDefault();
        handleHotCueTrigger('B', 2);
      } else if (key === '0') {
        e.preventDefault();
        handleHotCueTrigger('B', 3);
      }

      // --- SAMPLER PERFORMANCE PADS (Z, X, C, V, B, N, M, ,) ---
      else if (key === 'z') {
        e.preventDefault();
        handleTriggerSamplerPad('kick');
      } else if (key === 'x') {
        e.preventDefault();
        handleTriggerSamplerPad('snare');
      } else if (key === 'c') {
        e.preventDefault();
        handleTriggerSamplerPad('hihat');
      } else if (key === 'v') {
        e.preventDefault();
        handleTriggerSamplerPad('synth');
      } else if (key === 'b') {
        e.preventDefault();
        handleTriggerSamplerPad('vocal');
      } else if (key === 'n') {
        e.preventDefault();
        handleTriggerSamplerPad('fx');
      } else if (key === 'm') {
        e.preventDefault();
        handleTriggerSamplerPad('kick'); // secondary sub kick
      } else if (key === ',') {
        e.preventDefault();
        handleTriggerSamplerPad('fx'); // secondary laser crush
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSystemOn, deckA, deckB]);

  // Turn On/Power up the virtual console
  const handlePowerOn = async () => {
    setIsEngineLoading(true);
    setEngineLoadProgress(10);
    
    try {
      // Start context and pre-render synthesizers
      await audioEngine.init((progress) => {
        setEngineLoadProgress(progress);
      });
      
      // Load initial default tracks to each deck
      const defaultTrackA = tracks.find(t => t.id === 'track-house') || null;
      const defaultTrackB = tracks.find(t => t.id === 'track-techno') || null;

      if (defaultTrackA && audioEngine.deckA) {
        const buffer = audioEngine.loadedBuffers.get(defaultTrackA.id);
        if (buffer) {
          audioEngine.deckA.setTrack(buffer);
          setDeckA(prev => ({ ...prev, loadedTrack: defaultTrackA, bpm: defaultTrackA.bpm }));
        }
      }

      if (defaultTrackB && audioEngine.deckB) {
        const buffer = audioEngine.loadedBuffers.get(defaultTrackB.id);
        if (buffer) {
          audioEngine.deckB.setTrack(buffer);
          setDeckB(prev => ({ ...prev, loadedTrack: defaultTrackB, bpm: defaultTrackB.bpm }));
        }
      }

      setIsSystemOn(true);
    } catch (e) {
      console.error('Audio engine init failed', e);
    } finally {
      setIsEngineLoading(false);
    }
  };

  // LOAD TRACK TO DECK
  const handleLoadTrack = (deckId: 'A' | 'B', trackId: string) => {
    if (!isSystemOn) return;
    const track = tracks.find(t => t.id === trackId);
    if (!track) return;

    const buffer = audioEngine.loadedBuffers.get(trackId);
    if (!buffer) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.setTrack(buffer);
      setDeckA(prev => ({
        ...prev,
        loadedTrack: track,
        bpm: track.bpm,
        pitch: 0,
        elapsed: 0,
        activeLoop: null,
        hotCues: Array(8).fill(null)
      }));
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.setTrack(buffer);
      setDeckB(prev => ({
        ...prev,
        loadedTrack: track,
        bpm: track.bpm,
        pitch: 0,
        elapsed: 0,
        activeLoop: null,
        hotCues: Array(8).fill(null)
      }));
    }
  };

  // PLAY / PAUSE DECK
  const handlePlayToggle = (deckId: 'A' | 'B') => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA && deckA.loadedTrack) {
      if (deckA.playing) {
        audioEngine.deckA.pause();
      } else {
        audioEngine.deckA.play(deckA.bpm);
      }
    } else if (deckId === 'B' && audioEngine.deckB && deckB.loadedTrack) {
      if (deckB.playing) {
        audioEngine.deckB.pause();
      } else {
        audioEngine.deckB.play(deckB.bpm);
      }
    }
  };

  // HOLD CUE / TAP CUE
  const handleCueTrigger = (deckId: 'A' | 'B') => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      if (audioEngine.deckA.cuePoint !== null) {
        // Seek to cue point
        audioEngine.deckA.seek(audioEngine.deckA.cuePoint);
      } else {
        // Set cue point at current elapsed
        audioEngine.deckA.cuePoint = deckA.elapsed;
        setDeckA(prev => ({ ...prev, cuePoint: deckA.elapsed }));
      }
    } else if (deckId === 'B' && audioEngine.deckB) {
      if (audioEngine.deckB.cuePoint !== null) {
        audioEngine.deckB.seek(audioEngine.deckB.cuePoint);
      } else {
        audioEngine.deckB.cuePoint = deckB.elapsed;
        setDeckB(prev => ({ ...prev, cuePoint: deckB.elapsed }));
      }
    }
  };

  // SYNC BEATS
  const handleSyncToggle = (deckId: 'A' | 'B') => {
    if (!isSystemOn) return;

    if (deckId === 'A' && deckB.loadedTrack) {
      // Sync Deck A tempo to Deck B's active BPM
      const bActiveBpm = deckB.bpm * (1.0 + deckB.pitch / 100);
      const pitchOffset = ((bActiveBpm / deckA.bpm) - 1.0) * 100;
      
      if (pitchOffset >= -8 && pitchOffset <= 8) {
        audioEngine.deckA?.setPitch(pitchOffset);
        setDeckA(prev => ({ ...prev, pitch: pitchOffset, isSync: true }));
        setTimeout(() => setDeckA(prev => ({ ...prev, isSync: false })), 800);
      }
    } else if (deckId === 'B' && deckA.loadedTrack) {
      const aActiveBpm = deckA.bpm * (1.0 + deckA.pitch / 100);
      const pitchOffset = ((aActiveBpm / deckB.bpm) - 1.0) * 100;
      
      if (pitchOffset >= -8 && pitchOffset <= 8) {
        audioEngine.deckB?.setPitch(pitchOffset);
        setDeckB(prev => ({ ...prev, pitch: pitchOffset, isSync: true }));
        setTimeout(() => setDeckB(prev => ({ ...prev, isSync: false })), 800);
      }
    }
  };

  // KEY LOCK
  const handleKeyLockToggle = (deckId: 'A' | 'B') => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.keyLock = !deckA.keyLock;
      setDeckA(prev => ({ ...prev, keyLock: !prev.keyLock }));
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.keyLock = !deckB.keyLock;
      setDeckB(prev => ({ ...prev, keyLock: !prev.keyLock }));
    }
  };

  // PITCH / TEMPO SLIDER
  const handlePitchChange = (deckId: 'A' | 'B', pitch: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.setPitch(pitch);
      setDeckA(prev => ({ ...prev, pitch }));
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.setPitch(pitch);
      setDeckB(prev => ({ ...prev, pitch }));
    }
  };

  // NUDGE PLATER SPEED
  const handleNudge = (deckId: 'A' | 'B', amount: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      const oldPitch = deckA.pitch;
      audioEngine.deckA.setPitch(oldPitch + amount);
      setTimeout(() => audioEngine.deckA?.setPitch(oldPitch), 150);
    } else if (deckId === 'B' && audioEngine.deckB) {
      const oldPitch = deckB.pitch;
      audioEngine.deckB.setPitch(oldPitch + amount);
      setTimeout(() => audioEngine.deckB?.setPitch(oldPitch), 150);
    }
  };

  // SCRATCH VINYL PLATTER
  const handleScratch = (deckId: 'A' | 'B', timeDelta: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      const targetTime = deckA.elapsed + timeDelta;
      audioEngine.deckA.seek(targetTime);
      audioEngine.triggerSamplerPad('hihat'); // trigger metallic scratch sound
    } else if (deckId === 'B' && audioEngine.deckB) {
      const targetTime = deckB.elapsed + timeDelta;
      audioEngine.deckB.seek(targetTime);
      audioEngine.triggerSamplerPad('hihat');
    }
  };

  // SEEK POSITION
  const handleSeek = (deckId: 'A' | 'B', ratio: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA && deckA.loadedTrack) {
      audioEngine.deckA.seek(ratio * deckA.loadedTrack.duration);
    } else if (deckId === 'B' && audioEngine.deckB && deckB.loadedTrack) {
      audioEngine.deckB.seek(ratio * deckB.loadedTrack.duration);
    }
  };

  // HOT CUE TRIGGER
  const handleHotCueTrigger = (deckId: 'A' | 'B', slot: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.triggerHotCue(slot, deckA.bpm);
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.triggerHotCue(slot, deckB.bpm);
    }
  };

  // HOT CUE CLEAR
  const handleHotCueClear = (deckId: 'A' | 'B', slot: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.clearHotCue(slot);
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.clearHotCue(slot);
    }
  };

  // AUTO LOOP BEATS
  const handleLoopToggle = (deckId: 'A' | 'B', active: boolean, beats: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.setLoop(active, beats, deckA.bpm);
      setDeckA(prev => ({
        ...prev,
        activeLoop: active
          ? { active, beats, start: audioEngine.deckA!.loopStart, end: audioEngine.deckA!.loopEnd }
          : null
      }));
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.setLoop(active, beats, deckB.bpm);
      setDeckB(prev => ({
        ...prev,
        activeLoop: active
          ? { active, beats, start: audioEngine.deckB!.loopStart, end: audioEngine.deckB!.loopEnd }
          : null
      }));
    }
  };

  // LOFI VIBES TOGGLE
  const handleLofiToggle = (deckId: 'A' | 'B') => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      const nextState = !deckA.lofiActive;
      audioEngine.deckA.setLofi(nextState);
      setDeckA(prev => ({ ...prev, lofiActive: nextState }));
    } else if (deckId === 'B' && audioEngine.deckB) {
      const nextState = !deckB.lofiActive;
      audioEngine.deckB.setLofi(nextState);
      setDeckB(prev => ({ ...prev, lofiActive: nextState }));
    }
  };

  // CHANNEL MIXER - EQ CHANGE
  const handleEQChange = (deckId: 'A' | 'B', band: 'high' | 'mid' | 'low', value: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.setEQ(band, value);
      setDeckA(prev => ({ ...prev, eq: { ...prev.eq, [band]: value } }));
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.setEQ(band, value);
      setDeckB(prev => ({ ...prev, eq: { ...prev.eq, [band]: value } }));
    }
  };

  // CHANNEL MIXER - GAIN / TRIM CHANGE
  const handleGainChange = (deckId: 'A' | 'B', value: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.setGain(value);
      setDeckA(prev => ({ ...prev, gain: value }));
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.setGain(value);
      setDeckB(prev => ({ ...prev, gain: value }));
    }
  };

  // CHANNEL MIXER - CHANNEL FADER VOLUME CHANGE
  const handleVolumeChange = (deckId: 'A' | 'B', value: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.setVolume(value);
      setDeckA(prev => ({ ...prev, volume: value }));
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.setVolume(value);
      setDeckB(prev => ({ ...prev, volume: value }));
    }
  };

  // MIXER - CROSSFADER CHANGE
  const handleCrossfaderChange = (value: number) => {
    if (!isSystemOn) return;
    audioEngine.setCrossfader(value);
    setCrossfaderValue(value);
  };

  // MIXER - MASTER VOLUME CHANGE
  const handleMasterVolumeChange = (value: number) => {
    if (!isSystemOn) return;
    audioEngine.setMasterVolume(value);
    setMasterVolume(value);
  };

  // FX COMBINATOR CHANGE
  const handleFXChange = (deckId: 'A' | 'B', type: FXType, wet: number, param: number) => {
    if (!isSystemOn) return;

    if (deckId === 'A' && audioEngine.deckA) {
      audioEngine.deckA.setFX(type, wet, param);
      setDeckA(prev => ({ ...prev, fx: { type, wet, param } }));
    } else if (deckId === 'B' && audioEngine.deckB) {
      audioEngine.deckB.setFX(type, wet, param);
      setDeckB(prev => ({ ...prev, fx: { type, wet, param } }));
    }
  };

  // LIVE SAMPLER TRIGGER
  const handleTriggerSamplerPad = (type: 'kick' | 'snare' | 'hihat' | 'synth' | 'vocal' | 'fx') => {
    if (!isSystemOn) return;
    audioEngine.triggerSamplerPad(type);
  };

  // DRAG & DROP FILE IMPORT SYSTEM
  const handleDragOver = (e: React.DragEvent, deckId: 'A' | 'B') => {
    e.preventDefault();
    setIsDraggingFile(true);
    setTargetDragDeck(deckId);
  };

  const handleDragLeave = () => {
    setIsDraggingFile(false);
    setTargetDragDeck(null);
  };

  const handleDropFile = async (e: React.DragEvent, deckId: 'A' | 'B') => {
    e.preventDefault();
    setIsDraggingFile(false);
    setTargetDragDeck(null);

    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('audio/')) {
      await processUploadedFile(file, deckId);
    }
  };

  const processUploadedFile = async (file: File, deckId: 'A' | 'B') => {
    try {
      // Show dynamic spinner / loader in metadata
      if (deckId === 'A') {
        setDeckA(prev => ({ ...prev, loadedTrack: { id: 'temp', name: 'Decoding file...', artist: 'Please wait...', bpm: 120, duration: 0, durationStr: '0:00', genre: 'Processing', isProcedural: false, waveformData: [] } }));
      } else {
        setDeckB(prev => ({ ...prev, loadedTrack: { id: 'temp', name: 'Decoding file...', artist: 'Please wait...', bpm: 120, duration: 0, durationStr: '0:00', genre: 'Processing', isProcedural: false, waveformData: [] } }));
      }

      const importedTrack = await audioEngine.loadUserAudioFile(file);
      setTracks(prev => [...prev, importedTrack]);

      const buffer = audioEngine.loadedBuffers.get(importedTrack.id);
      if (buffer) {
        if (deckId === 'A' && audioEngine.deckA) {
          audioEngine.deckA.setTrack(buffer);
          audioEngine.deckA.play(importedTrack.bpm);
          setDeckA(prev => ({
            ...prev,
            loadedTrack: importedTrack,
            bpm: importedTrack.bpm,
            elapsed: 0,
            pitch: 0,
            playing: true
          }));
        } else if (deckId === 'B' && audioEngine.deckB) {
          audioEngine.deckB.setTrack(buffer);
          audioEngine.deckB.play(importedTrack.bpm);
          setDeckB(prev => ({
            ...prev,
            loadedTrack: importedTrack,
            bpm: importedTrack.bpm,
            elapsed: 0,
            pitch: 0,
            playing: true
          }));
        }
      }
    } catch (err) {
      console.error('File import error', err);
      alert('Could not decode audio. Please try another MP3 or WAV file.');
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#D1D1D1] flex flex-col justify-between p-4 selection:bg-cyan-500 selection:text-black">
      
      {/* 1. FUTURISTIC SYSTEM HEADER */}
      <header className="flex justify-between items-center bg-[#0A0A0A] border border-[#222222] rounded-2xl px-6 py-4 mb-4 shadow-[0_8px_24px_rgba(0,0,0,0.6)]" id="app-header">
        <div className="flex items-center gap-3">
          {/* ION Badge */}
          <div className="w-8 h-8 bg-cyan-500 rounded-sm flex items-center justify-center font-bold text-black text-xs shadow-[0_0_8px_rgba(34,211,238,0.5)]">
            ION
          </div>

          <div className="flex flex-col">
            <h1 className="text-[15px] font-black tracking-widest text-white uppercase font-display flex items-center gap-1.5">
              <span>DIGITAL DJ MIXER CONSOLE</span>
              <span className="text-[10px] bg-gradient-to-r from-cyan-400 to-pink-500 text-black px-1.5 py-0.2 rounded-md font-mono font-black shadow-md">
                PRO-V1
              </span>
            </h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[9px] font-mono text-cyan-400 uppercase tracking-widest font-bold">
                PRO-LINK: ACTIVE
              </span>
              <span className="text-gray-600">•</span>
              <span className="text-[9px] font-mono text-gray-500 uppercase tracking-wider font-bold">
                DSP Synthesis
              </span>
            </div>
          </div>
        </div>

        {/* Master indicators from Design HTML */}
        <div className="hidden md:flex items-center gap-8">
          <div className="text-center">
            <div className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">MASTER BPM</div>
            <div className="text-lg font-mono text-white leading-none font-bold">126.00</div>
          </div>
          <div className="text-center">
            <div className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">QUANTIZE</div>
            <div className="w-2.5 h-2.5 bg-red-600 rounded-full mx-auto mt-1 shadow-[0_0_8px_rgba(220,38,38,0.8)]"></div>
          </div>
        </div>

        {/* Dashboard status parameters */}
        <div className="flex items-center gap-6 text-[10px] font-mono text-gray-400 font-bold">
          <div className="flex flex-col text-right">
            <span className="text-gray-600 uppercase text-[8px]">LOCAL TIME</span>
            <span className="text-white flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-[#00E676] rounded-full inline-block shadow-[0_0_4px_#00E676]" />
              {utcTime}
            </span>
          </div>

          <div className="h-6 w-[1px] bg-[#222222]" />

          <button
            onClick={() => setShowTutorial(!showTutorial)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#222222] bg-[#111111] hover:text-white hover:bg-[#1a1a1a] transition-all text-gray-400 cursor-pointer text-[10px] uppercase"
            id="btn-tutorial-toggle"
          >
            <HelpCircle size={12} />
            MIXING MANUAL
          </button>
        </div>
      </header>

      {/* Manual / Mixing Tutorial Panel */}
      <AnimatePresence>
        {showTutorial && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="bg-[#0A0A0A] border border-[#222222] rounded-2xl p-5 mb-4 shadow-2xl relative"
            id="mixing-tutorial-panel"
          >
            <button
              onClick={() => setShowTutorial(false)}
              className="absolute top-4 right-4 text-gray-500 hover:text-white text-xs font-mono"
            >
              [CLOSE]
            </button>
            <h3 className="text-xs font-bold text-white uppercase tracking-wider font-display mb-3">
              Pro DJ Mixing Quick-Start Manual
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-[10px] text-gray-400 leading-relaxed font-sans">
              <div>
                <p className="font-bold text-white uppercase mb-1 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                  1. Load & Play
                </p>
                <p>Pick a procedurally-generated song from the drop-down menu on either Deck, then press the large green **PLAY** button. The tracks are fully synthesized in your browser!</p>
              </div>
              <div>
                <p className="font-bold text-white uppercase mb-1 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-pink-500" />
                  2. Crossfading
                </p>
                <p>Slide the horizontal **CROSS FADER** at the very bottom of the central mixer to fade smoothly between Deck A and Deck B. Use the vertical faders for fine adjustments.</p>
              </div>
              <div>
                <p className="font-bold text-white uppercase mb-1 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-amber" />
                  3. EQ & FX Sweeps
                </p>
                <p>Adjust HI, MID, and LOW dials to filter frequencies. Activate the **BEAT FX** (like Low/High Sweep or Space Reverb) and drag the PARAM dials for beautiful transitions.</p>
              </div>
              <div>
                <p className="font-bold text-white uppercase mb-1 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
                  4. Import Any Track
                </p>
                <p>Drag & Drop any local `.mp3` or `.wav` music files onto either Deck area! The app will automatically calculate its BPM, render the waveform, and let you mix it live!</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Console Area */}
      <div className="flex-grow flex flex-col justify-center" id="mixer-stage">
        <AnimatePresence mode="wait">
          {!isSystemOn ? (
            /* SYSTEM STANDBY LANDING SCREEN */
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="flex flex-col items-center justify-center bg-[#0A0A0A] border border-[#222222] rounded-3xl p-12 py-20 text-center shadow-[0_12px_40px_rgba(0,0,0,0.8)] max-w-4xl mx-auto my-6"
              id="system-power-screen"
            >
              <div className="w-20 h-20 rounded-full bg-cyan-500/10 flex items-center justify-center border-2 border-cyan-500/40 glow-cyan mb-6">
                <Power size={36} className="text-cyan-400 animate-pulse" />
              </div>

              <h2 className="text-xl font-bold font-display uppercase tracking-wider text-white">
                Initialize Pro Mixing Station
              </h2>
              <p className="text-[12px] text-gray-400 max-w-lg mt-3 leading-relaxed">
                Unlock the system to synthesize club house, industrial techno, and synthwave loops directly inside your browser. This will initialize the high-performance Web Audio API Context.
              </p>

              {/* Progress Bar when loading synthesizers */}
              {isEngineLoading ? (
                <div className="w-64 mt-8 flex flex-col items-center">
                  <div className="w-full h-1.5 bg-gray-900 rounded-full overflow-hidden border border-gray-800">
                    <div 
                      className="h-full bg-gradient-to-r from-cyan-400 to-pink-500 rounded-full transition-all duration-300" 
                      style={{ width: `${engineLoadProgress}%` }}
                    />
                  </div>
                  <span className="text-[9px] font-mono text-gray-500 uppercase mt-2.5 font-bold animate-pulse">
                    Rendering Procedural Sound Waveforms ({engineLoadProgress}%)
                  </span>
                </div>
              ) : (
                <button
                  onClick={handlePowerOn}
                  className="mt-8 px-8 py-3.5 bg-gradient-to-r from-cyan-400 via-blue-500 to-pink-500 hover:from-cyan-300 hover:to-pink-400 text-black font-black font-display tracking-widest text-[11px] rounded-2xl active:scale-95 transition-all shadow-xl hover:shadow-[0_0_25px_rgba(6,182,212,0.4)] uppercase cursor-pointer"
                  id="btn-power-init"
                >
                  Power Up Mixer
                </button>
              )}
            </motion.div>
          ) : (
            /* HARDWARE CONSOLE STAGE */
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col gap-5 items-center"
              id="active-hardware-console"
            >
              {/* TOP: Deck A - Mixer - Deck B */}
              <div className="flex gap-5 items-stretch w-full justify-center" id="main-decks-row">
                
                {/* DECK A COLUMN */}
                <div
                  onDragOver={(e) => handleDragOver(e, 'A')}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDropFile(e, 'A')}
                  className={`relative rounded-3xl transition-all ${
                    isDraggingFile && targetDragDeck === 'A' 
                      ? 'ring-4 ring-cyan-400 scale-[1.01]' 
                      : ''
                  }`}
                  id="dropzone-deck-a"
                >
                  {/* Drag Over Overlay */}
                  {isDraggingFile && targetDragDeck === 'A' && (
                    <div className="absolute inset-0 bg-[#0E1017]/95 rounded-3xl border-4 border-dashed border-cyan-400 flex flex-col items-center justify-center z-50 p-6 pointer-events-none animate-pulse">
                      <FileAudio size={48} className="text-[#00F0FF] mb-4" />
                      <span className="text-sm font-bold font-display uppercase tracking-wider text-[#00F0FF]">
                        DROP TO IMPORT TO DECK A
                      </span>
                      <span className="text-[10px] font-mono text-gray-400 mt-1">
                        MP3, WAV, FLAC, M4A, etc.
                      </span>
                    </div>
                  )}

                  <DeckControl
                    deck={deckA}
                    color="#00F0FF"
                    tracks={tracks}
                    onLoadTrack={(id) => handleLoadTrack('A', id)}
                    onFileUpload={(file) => processUploadedFile(file, 'A')}
                    onPlayToggle={() => handlePlayToggle('A')}
                    onCueTrigger={() => handleCueTrigger('A')}
                    onSyncToggle={() => handleSyncToggle('A')}
                    onKeyLockToggle={() => handleKeyLockToggle('A')}
                    onPitchChange={(p) => handlePitchChange('A', p)}
                    onNudge={(amt) => handleNudge('A', amt)}
                    onScratch={(amt) => handleScratch('A', amt)}
                    onSeek={(r) => handleSeek('A', r)}
                    onHotCueTrigger={(s) => handleHotCueTrigger('A', s)}
                    onHotCueClear={(s) => handleHotCueClear('A', s)}
                    onLoopToggle={(act, bts) => handleLoopToggle('A', act, bts)}
                    onFXChange={(t, w, p) => handleFXChange('A', t, w, p)}
                    onLofiToggle={() => handleLofiToggle('A')}
                  />
                </div>

                {/* CENTRAL MIXER COLUMN */}
                <MixerSection
                  deckA={deckA}
                  deckB={deckB}
                  onEQChange={handleEQChange}
                  onGainChange={handleGainChange}
                  onVolumeChange={handleVolumeChange}
                  onCrossfaderChange={handleCrossfaderChange}
                  crossfaderValue={crossfaderValue}
                  masterVolume={masterVolume}
                  onMasterVolumeChange={handleMasterVolumeChange}
                />

                {/* DECK B COLUMN */}
                <div
                  onDragOver={(e) => handleDragOver(e, 'B')}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDropFile(e, 'B')}
                  className={`relative rounded-3xl transition-all ${
                    isDraggingFile && targetDragDeck === 'B' 
                      ? 'ring-4 ring-pink-500 scale-[1.01]' 
                      : ''
                  }`}
                  id="dropzone-deck-b"
                >
                  {/* Drag Over Overlay */}
                  {isDraggingFile && targetDragDeck === 'B' && (
                    <div className="absolute inset-0 bg-[#0E1017]/95 rounded-3xl border-4 border-dashed border-pink-500 flex flex-col items-center justify-center z-50 p-6 pointer-events-none animate-pulse">
                      <FileAudio size={48} className="text-[#FF007F] mb-4" />
                      <span className="text-sm font-bold font-display uppercase tracking-wider text-[#FF007F]">
                        DROP TO IMPORT TO DECK B
                      </span>
                      <span className="text-[10px] font-mono text-gray-400 mt-1">
                        MP3, WAV, FLAC, M4A, etc.
                      </span>
                    </div>
                  )}

                  <DeckControl
                    deck={deckB}
                    color="#FF007F"
                    tracks={tracks}
                    onLoadTrack={(id) => handleLoadTrack('B', id)}
                    onFileUpload={(file) => processUploadedFile(file, 'B')}
                    onPlayToggle={() => handlePlayToggle('B')}
                    onCueTrigger={() => handleCueTrigger('B')}
                    onSyncToggle={() => handleSyncToggle('B')}
                    onKeyLockToggle={() => handleKeyLockToggle('B')}
                    onPitchChange={(p) => handlePitchChange('B', p)}
                    onNudge={(amt) => handleNudge('B', amt)}
                    onScratch={(amt) => handleScratch('B', amt)}
                    onSeek={(r) => handleSeek('B', r)}
                    onHotCueTrigger={(s) => handleHotCueTrigger('B', s)}
                    onHotCueClear={(s) => handleHotCueClear('B', s)}
                    onLoopToggle={(act, bts) => handleLoopToggle('B', act, bts)}
                    onFXChange={(t, w, p) => handleFXChange('B', t, w, p)}
                    onLofiToggle={() => handleLofiToggle('B')}
                  />
                </div>

              </div>

              {/* BOTTOM: Sampler pads and Master visualizer */}
              <div className="w-full max-w-7xl" id="bottom-sampler-row">
                <SamplerConsole
                  onTriggerPad={handleTriggerSamplerPad}
                  masterAnalyser={audioEngine.masterAnalyser}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* FOOTER */}
      <footer className="text-center text-[10px] font-mono text-gray-600 font-bold mt-6 select-none" id="app-footer">
        <p className="uppercase">
          Pro Mixer System Console • Standard Web Audio API DSP Synthesis • Low Latency Buffers
        </p>
      </footer>

    </div>
  );
}
