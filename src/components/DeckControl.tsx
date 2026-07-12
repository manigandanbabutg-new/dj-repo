import React, { useState, useRef } from 'react';
import JogWheel from './JogWheel';
import WaveformDisplay from './WaveformDisplay';
import Knob from './Knob';
import { Play, Pause, Disc, Upload, RefreshCw, Layers, Sparkles, Activity } from 'lucide-react';
import { DeckState, Track } from '../types';

interface DeckControlProps {
  deck: DeckState;
  color: string; // Theme color (cyan or magenta)
  tracks: Track[];
  onLoadTrack: (trackId: string) => void;
  onFileUpload: (file: File) => void;
  onPlayToggle: () => void;
  onCueTrigger: () => void;
  onSyncToggle: () => void;
  onKeyLockToggle: () => void;
  onPitchChange: (pitch: number) => void;
  onNudge: (amount: number) => void;
  onScratch: (amount: number) => void;
  onSeek: (ratio: number) => void;
  onHotCueTrigger: (slot: number) => void;
  onHotCueClear: (slot: number) => void;
  onLoopToggle: (active: boolean, beats: number) => void;
  onFXChange: (type: any, wet: number, param: number) => void;
  onLofiToggle: () => void;
}

export default function DeckControl({
  deck,
  color,
  tracks,
  onLoadTrack,
  onFileUpload,
  onPlayToggle,
  onCueTrigger,
  onSyncToggle,
  onKeyLockToggle,
  onPitchChange,
  onNudge,
  onScratch,
  onSeek,
  onHotCueTrigger,
  onHotCueClear,
  onLoopToggle,
  onFXChange,
  onLofiToggle,
}: DeckControlProps) {
  const [selectedFX, setSelectedFX] = useState<any>(deck.fx.type);
  const [fxWet, setFxWet] = useState(deck.fx.wet);
  const [fxParam, setFxParam] = useState(deck.fx.param);
  const [loopBeats, setLoopBeats] = useState(4);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFXTypeChange = (type: any) => {
    setSelectedFX(type);
    onFXChange(type, fxWet, fxParam);
  };

  const handleFXWetChange = (wet: number) => {
    setFxWet(wet);
    onFXChange(selectedFX, wet, fxParam);
  };

  const handleFXParamChange = (param: number) => {
    setFxParam(param);
    onFXChange(selectedFX, fxWet, param);
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileUpload(e.target.files[0]);
    }
  };

  const currentBpm = deck.loadedTrack ? deck.loadedTrack.bpm * (1 + deck.pitch / 100) : deck.bpm;

  return (
    <div className="flex flex-col gap-5 p-5 bg-[#111111] rounded-3xl border border-[#222222] w-[460px] select-none shadow-[0_8px_24px_rgba(0,0,0,0.5)]" id={`deck-control-${deck.id}`}>
      
      {/* 1. Deck Header - Track Loading & Metadata */}
      <div className="flex justify-between items-center bg-[#080808] p-3.5 rounded-2xl border border-[#222222]" id={`deck-header-${deck.id}`}>
        <div className="flex flex-col max-w-[200px]">
          {deck.loadedTrack ? (
            <>
              <span className="text-[14px] font-bold text-white truncate font-display">
                {deck.loadedTrack.name}
              </span>
              <span className="text-[11px] font-medium text-cyan-400 truncate mt-0.5">
                {deck.loadedTrack.artist} • <span className="font-mono text-[10px] text-gray-500">{deck.loadedTrack.genre}</span>
              </span>
            </>
          ) : (
            <>
              <span className="text-[13px] font-bold text-gray-500 font-display">
                DECK STANDBY
              </span>
              <span className="text-[10px] text-gray-600 font-mono">
                Load a track or audio file...
              </span>
            </>
          )}
        </div>

        <div className="flex gap-2">
          {/* Custom File Upload Button */}
          <button
            onClick={triggerFileSelect}
            className="flex items-center justify-center p-2 rounded-xl bg-[#1a1a1a] border border-[#222222] text-gray-400 hover:text-white hover:bg-[#252525] transition-all"
            title="Import Local MP3/WAV file"
            id={`btn-upload-${deck.id}`}
          >
            <Upload size={14} />
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="audio/*"
              className="hidden"
            />
          </button>

          {/* Track Selector Dropdown */}
          <select
            onChange={(e) => onLoadTrack(e.target.value)}
            value={deck.loadedTrack?.id || ''}
            className="text-[11px] font-bold bg-[#1a1a1a] border border-[#222222] text-gray-300 rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-[#333333] cursor-pointer"
            id={`select-track-${deck.id}`}
          >
            <option value="" disabled>-- LOAD LOOP --</option>
            {tracks.map((track) => (
              <option key={track.id} value={track.id}>
                {track.name} ({track.bpm} BPM)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 2. Scrolling Real-time Waveform Display */}
      <WaveformDisplay
        deckId={deck.id}
        track={deck.loadedTrack}
        playing={deck.playing}
        elapsed={deck.elapsed}
        duration={deck.loadedTrack?.duration || 0}
        bpm={deck.bpm}
        color={color}
        hotCues={deck.hotCues}
        loopActive={deck.activeLoop?.active || false}
        loopStart={deck.activeLoop?.start || 0}
        loopEnd={deck.activeLoop?.end || 0}
        onSeek={onSeek}
      />

      {/* 3. Transport Center - Jog Wheel & Pitch Control Row */}
      <div className="flex gap-4 items-center justify-between" id={`deck-transport-row-${deck.id}`}>
        
        {/* Play/Pause, Cue, Sync Buttons (Left Column next to Jog) */}
        <div className="flex flex-col gap-3 h-64 justify-between" id={`deck-side-buttons-${deck.id}`}>
          {/* PLAY / PAUSE */}
          <button
            onClick={onPlayToggle}
            className={`w-14 h-14 rounded-full flex items-center justify-center border-t-2 transition-all active:scale-95 shadow-lg relative ${
              deck.playing
                ? 'bg-[#0a2a0a] text-white border-green-500 shadow-[0_0_15px_rgba(34,197,94,0.4)]'
                : 'bg-[#1a1a1a] text-gray-400 border-[#222222] hover:text-white hover:bg-[#252525]'
            }`}
            title="Play / Pause"
            id={`btn-play-pause-${deck.id}`}
          >
            <span className="absolute -top-1 -right-1 bg-[#151515] text-gray-400 text-[8px] font-mono font-bold px-1 rounded border border-[#333] shadow-md z-10">
              {deck.id === 'A' ? 'Q' : 'P'}
            </span>
            {deck.playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} className="translate-x-0.5" fill="currentColor" />}
          </button>

          {/* CUE (Back to cue start/Mute) */}
          <button
            onMouseDown={onCueTrigger}
            className="w-14 h-14 rounded-full bg-[#1a1a1a] text-white border-t-2 border-orange-500 flex flex-col items-center justify-center font-bold text-[10px] tracking-wider active:scale-95 transition-all shadow-lg hover:bg-[#252525] glow-amber relative"
            title="Hold to play from CUE, click to set CUE"
            id={`btn-cue-trigger-${deck.id}`}
          >
            <span className="absolute -top-1 -right-1 bg-[#151515] text-gray-400 text-[8px] font-mono font-bold px-1 rounded border border-[#333] shadow-md z-10">
              {deck.id === 'A' ? 'W' : 'O'}
            </span>
            <span className="text-[11px] font-display font-black leading-none">CUE</span>
            <div className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-1" />
          </button>

          {/* SYNC */}
          <button
            onClick={onSyncToggle}
            className={`w-14 h-11 rounded-xl border text-[9px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 relative ${
              deck.isSync
                ? 'bg-[#00F0FF]/15 text-[#00F0FF] border-[#00F0FF] shadow-[0_0_8px_rgba(0,240,255,0.4)]'
                : 'bg-[#1a1a1a] text-gray-500 border-[#222222] hover:text-gray-300'
            }`}
            title="Sync Beatgrid with adjacent deck"
            id={`btn-sync-${deck.id}`}
          >
            <span className="absolute -top-1 -right-1 bg-[#151515] text-gray-400 text-[8px] font-mono font-bold px-1 rounded border border-[#333] shadow-md z-10">
              {deck.id === 'A' ? 'E' : 'I'}
            </span>
            <RefreshCw size={11} className={deck.isSync ? 'animate-spin' : ''} />
            SYNC
          </button>

          {/* LOFI VIBES TOGGLE */}
          <button
            onClick={onLofiToggle}
            className={`w-14 h-11 rounded-xl border text-[9px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 relative ${
              deck.lofiActive
                ? 'bg-amber-500/25 text-amber-400 border-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                : 'bg-[#1a1a1a] text-gray-500 border-[#222222] hover:text-amber-400/90'
            }`}
            title="Toggle LoFi Tape Wobble & Dust Crackle effect"
            id={`btn-lofi-${deck.id}`}
          >
            <span className="absolute -top-1 -right-1 bg-[#151515] text-gray-400 text-[8px] font-mono font-bold px-1 rounded border border-[#333] shadow-md z-10">
              {deck.id === 'A' ? 'R' : 'U'}
            </span>
            <Disc size={11} className={deck.lofiActive ? 'animate-spin' : ''} />
            LOFI
          </button>
        </div>

        {/* JogWheel Table */}
        <JogWheel
          deckId={deck.id}
          playing={deck.playing}
          loaded={!!deck.loadedTrack}
          bpm={deck.bpm}
          pitch={deck.pitch}
          keyLock={deck.keyLock}
          elapsed={deck.elapsed}
          duration={deck.loadedTrack?.duration || 0}
          color={color}
          onNudge={onNudge}
          onScratch={onScratch}
          onSeek={onSeek}
        />

        {/* Pitch / Tempo Fader Slider (Right side of Jog) */}
        <div className="flex flex-col items-center h-64 bg-[#080808] p-2.5 rounded-2xl border border-[#222222]" id={`pitch-fader-container-${deck.id}`}>
          {/* Master Tempo / Key Lock */}
          <button
            onClick={onKeyLockToggle}
            className={`px-1.5 py-1 text-[8px] font-black tracking-widest rounded-md border mb-3 transition-all ${
              deck.keyLock
                ? 'bg-green-500/20 text-green-400 border-green-500'
                : 'bg-[#1a1a1a] text-gray-500 border-[#222222]'
            }`}
            title="Key Lock / Master Tempo (Preserves musical key when changing tempo)"
            id={`btn-keylock-${deck.id}`}
          >
            KEY LOCK
          </button>

          <span className="text-[8px] font-mono text-gray-500 font-bold mb-1">+8%</span>

          {/* Vertical Tempo Slider */}
          <div className="relative h-32 w-6 flex justify-center bg-[#050505] border border-[#222222] rounded-full p-1 shadow-inner">
            <input
              type="range"
              min="-8"
              max="8"
              step="0.05"
              value={deck.pitch}
              onChange={(e) => onPitchChange(parseFloat(e.target.value))}
              className="absolute inset-y-1 w-1.5 accent-white appearance-none bg-gradient-to-b from-[#1a1a1a] to-[#080808] rounded-full outline-none cursor-pointer"
              style={{
                writingMode: 'bt-lr',
                WebkitAppearance: 'slider-vertical',
              }}
              title="Pitch Tempo Fader"
              id={`pitch-slider-${deck.id}`}
            />
            {/* Overlay pitch fader head cap */}
            <div
              className="absolute w-5 h-3 bg-gradient-to-b from-gray-400 via-gray-700 to-gray-900 border border-[#333333] rounded-sm pointer-events-none shadow-md"
              style={{
                bottom: `${((deck.pitch + 8) / 16) * 88 + 2}%`,
                transform: 'translateY(50%)',
              }}
            >
              <div className="w-full h-[1px] bg-red-500" />
            </div>
          </div>

          <span className="text-[8px] font-mono text-gray-500 font-bold mt-1">-8%</span>

          {/* Current Pitch Percent Readout */}
          <span className="text-[10px] font-mono text-white font-bold mt-3 bg-[#111111] px-1 py-0.5 rounded border border-[#222222]">
            {deck.pitch >= 0 ? `+${deck.pitch.toFixed(2)}%` : `${deck.pitch.toFixed(2)}%`}
          </span>
        </div>
      </div>

      {/* 4. Bottom Tab Controls: Hot Cues, Loops & FX Panel */}
      <div className="grid grid-cols-2 gap-3" id={`deck-bottom-panels-${deck.id}`}>
        
        {/* === HOT CUES (8 Colored LED Pads) === */}
        <div className="flex flex-col bg-[#080808] p-3 rounded-2xl border border-[#222222]" id={`deck-hotcues-${deck.id}`}>
          <div className="flex justify-between items-center mb-2">
            <span className="text-[9px] font-bold text-gray-500 font-display uppercase tracking-widest flex items-center gap-1">
              <Layers size={10} style={{ color }} />
              HOT CUE PADS
            </span>
            <span className="text-[8px] text-gray-600 font-mono font-bold">Shift+Click to clear</span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {deck.hotCues.map((cue, index) => {
              const isSet = cue !== null;
              return (
                <button
                  key={index}
                  onClick={(e) => {
                    if (e.shiftKey) {
                      onHotCueClear(index);
                    } else {
                      onHotCueTrigger(index);
                    }
                  }}
                  className={`h-9 rounded-lg border flex flex-col justify-center items-center text-[10px] font-extrabold font-mono transition-all active:scale-90 relative ${
                    isSet
                      ? `bg-opacity-20 text-white border-opacity-100`
                      : 'bg-[#111111] text-gray-600 border-[#222222] hover:text-gray-400 hover:border-gray-500'
                  }`}
                  style={{
                    backgroundColor: isSet ? `${color}1F` : undefined,
                    borderColor: isSet ? color : undefined,
                    boxShadow: isSet ? `0 0 8px ${color}35` : undefined,
                  }}
                  title={isSet ? `Jump to Cue ${index+1} (${cue.toFixed(2)}s)` : `Set Cue ${index+1} at current time`}
                  id={`btn-hotcue-${deck.id}-${index}`}
                >
                  {index < 4 && (
                    <span className="absolute top-0.5 left-1 text-[7px] text-gray-500 font-mono scale-[0.85] pointer-events-none">
                      [{deck.id === 'A' ? index + 1 : index === 3 ? 0 : index + 7}]
                    </span>
                  )}
                  <span>{index + 1}</span>
                  <span className="text-[6px] text-gray-500 uppercase mt-0.2">
                    {isSet ? 'SET' : 'EMPTY'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* === AUTO-LOOP BAR SELECTOR === */}
        <div className="flex flex-col bg-[#080808] p-3 rounded-2xl border border-[#222222]" id={`deck-autoloop-${deck.id}`}>
          <div className="flex justify-between items-center mb-2">
            <span className="text-[9px] font-bold text-gray-500 font-display uppercase tracking-widest flex items-center gap-1">
              <RefreshCw size={10} style={{ color }} />
              BEAT LOOP
            </span>
            <span
              className={`w-2 h-2 rounded-full ${
                deck.activeLoop?.active ? 'bg-green-500 animate-pulse' : 'bg-[#1a1a1a]'
              }`}
            />
          </div>

          <div className="flex gap-1 mb-2">
            {[1, 2, 4, 8].map((beats) => (
              <button
                key={beats}
                onClick={() => setLoopBeats(beats)}
                className={`flex-1 py-1 text-[10px] font-mono font-bold rounded border ${
                  loopBeats === beats
                    ? 'bg-white/10 text-white border-gray-400'
                    : 'bg-[#111111] text-gray-500 border-[#222222] hover:text-gray-300'
                }`}
                id={`btn-beats-val-${deck.id}-${beats}`}
              >
                {beats}B
              </button>
            ))}
          </div>

          {/* Loop Enable/Disable togglers */}
          <div className="flex gap-1.5">
            <button
              onClick={() => onLoopToggle(true, loopBeats)}
              className={`flex-1 py-1 text-[9px] font-bold rounded-lg border transition-all ${
                deck.activeLoop?.active
                  ? 'bg-green-500/20 text-green-400 border-green-500 glow-green'
                  : 'bg-[#111111] text-gray-400 border-[#222222] hover:text-white'
              }`}
              id={`btn-loop-on-${deck.id}`}
            >
              LOOP ON
            </button>
            <button
              onClick={() => onLoopToggle(false, loopBeats)}
              className="flex-1 py-1 text-[9px] font-bold rounded-lg border bg-[#111111] text-gray-400 border-[#222222] hover:text-white"
              id={`btn-loop-off-${deck.id}`}
            >
              EXIT
            </button>
          </div>
        </div>
      </div>

      {/* 5. Channel FX Console (Filters & Delay Network) */}
      <div className="bg-[#080808] p-3.5 rounded-2xl border border-[#222222]" id={`deck-fx-panel-${deck.id}`}>
        <div className="flex justify-between items-center mb-3">
          <span className="text-[9px] font-bold text-gray-500 font-display uppercase tracking-widest flex items-center gap-1">
            <Sparkles size={11} style={{ color }} />
            BEAT FX MODULATOR
          </span>
          <span className="text-[10px] font-mono text-cyan-400 uppercase font-black tracking-wider">
            {selectedFX === 'none' ? 'BYPASS' : `${selectedFX} ACTIVE`}
          </span>
        </div>

        <div className="flex justify-between items-center gap-4">
          {/* FX Selector */}
          <div className="flex flex-col gap-1 w-28">
            <span className="text-[8px] font-display text-gray-500 font-bold uppercase">FX SELECT</span>
            <select
              value={selectedFX}
              onChange={(e) => handleFXTypeChange(e.target.value)}
              className="text-[10px] font-bold bg-[#1a1a1a] border border-[#222222] text-gray-300 rounded-lg p-1 px-1.5 focus:outline-none focus:border-[#333333] cursor-pointer"
              id={`select-fx-type-${deck.id}`}
            >
              <option value="none">Bypass FX</option>
              <option value="filter">Low/High Sweep</option>
              <option value="delay">Analog Delay</option>
              <option value="reverb">Space Reverb</option>
              <option value="bitcrusher">Laser Crusher</option>
            </select>
          </div>

          {/* Dials Dry/Wet and Parameter */}
          <div className="flex gap-6">
            <Knob
              label="WET/DRY"
              min={0}
              max={1}
              value={fxWet}
              onChange={handleFXWetChange}
              color={color}
              size={36}
            />
            <Knob
              label="PARAM"
              min={0}
              max={1}
              value={fxParam}
              defaultValue={0.5}
              onChange={handleFXParamChange}
              color={color}
              size={36}
            />
          </div>
        </div>
      </div>

    </div>
  );
}
