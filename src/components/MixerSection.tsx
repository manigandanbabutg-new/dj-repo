import { useState, useEffect } from 'react';
import Knob from './Knob';
import VUMeter from './VUMeter';
import { Volume2, VolumeX, Headphones } from 'lucide-react';
import { DeckState } from '../types';

interface MixerSectionProps {
  deckA: DeckState;
  deckB: DeckState;
  onEQChange: (deckId: 'A' | 'B', band: 'high' | 'mid' | 'low', value: number) => void;
  onGainChange: (deckId: 'A' | 'B', value: number) => void;
  onVolumeChange: (deckId: 'A' | 'B', value: number) => void;
  onCrossfaderChange: (value: number) => void;
  crossfaderValue: number;
  masterVolume: number;
  onMasterVolumeChange: (value: number) => void;
}

export default function MixerSection({
  deckA,
  deckB,
  onEQChange,
  onGainChange,
  onVolumeChange,
  onCrossfaderChange,
  crossfaderValue,
  masterVolume,
  onMasterVolumeChange,
}: MixerSectionProps) {
  // Headphone cue monitoring states
  const [cueA, setCueA] = useState(true);
  const [cueB, setCueB] = useState(false);
  const [hpMix, setHpMix] = useState(0); // 0 (cue) to 1 (master)
  const [hpVolume, setHpVolume] = useState(0.5);

  // Master output level calculation
  // Let's compute master peak level based on Deck faders & crossfader.
  // This makes the master VU meter react realistically to faders and volume!
  const [masterLevel, setMasterLevel] = useState(0);

  useEffect(() => {
    // Crossfader gains
    const x = (crossfaderValue + 1) / 2;
    const xGainA = Math.cos(x * Math.PI * 0.5);
    const xGainB = Math.sin(x * Math.PI * 0.5);

    // Combine faders & gains
    const levelA = deckA.currentLevel * deckA.volume * deckA.gain * xGainA;
    const levelB = deckB.currentLevel * deckB.volume * deckB.gain * xGainB;
    
    // Master mix
    const mix = Math.max(levelA, levelB) * masterVolume;
    setMasterLevel(mix);
  }, [deckA.currentLevel, deckA.volume, deckA.gain, deckB.currentLevel, deckB.volume, deckB.gain, crossfaderValue, masterVolume]);

  return (
    <div className="flex flex-col w-96 bg-[#0F0F0F] border-x border-[#222222] p-5 h-full justify-between shadow-2xl" id="mixer-section-container">
      {/* 1. Mixer Header - Master Levels */}
      <div className="flex flex-col items-center bg-[#080808] p-3 rounded-2xl border border-[#222222] mb-4" id="mixer-header-levels">
        <span className="text-[10px] font-bold text-gray-500 tracking-widest uppercase mb-2 font-display">
          MASTER OUTPUT
        </span>
        
        <div className="flex items-center gap-6 h-28">
          {/* Headphone parameters */}
          <div className="flex flex-col justify-between h-full py-1">
            <Knob
              label="HP VOL"
              min={0}
              max={1}
              value={hpVolume}
              defaultValue={0.5}
              onChange={setHpVolume}
              color="#FFB300"
              size={36}
            />
            <Knob
              label="HP MIX"
              min={0}
              max={1}
              value={hpMix}
              defaultValue={0}
              onChange={setHpMix}
              color="#FFB300"
              size={36}
            />
          </div>

          {/* Master VU Ladder Columns (Dual Stereo columns) */}
          <div className="flex items-center gap-[4px] h-full py-1">
            <VUMeter level={masterLevel} segmentsCount={16} stereo />
            <div className="text-[9px] font-mono font-bold text-gray-500 select-none flex flex-col justify-between h-full py-1 pl-1">
              <span className="text-red-500">+6</span>
              <span className="text-brand-amber">0</span>
              <span className="text-brand-green">-12</span>
              <span className="text-gray-700">-24</span>
            </div>
          </div>

          {/* Master Volume Control */}
          <div className="flex flex-col justify-center items-center h-full">
            <Knob
              label="MASTER"
              min={0}
              max={1.2}
              value={masterVolume}
              defaultValue={1.0}
              onChange={onMasterVolumeChange}
              color="#00E676"
              size={48}
            />
          </div>
        </div>
      </div>

      {/* 2. Channel Strips (Deck A vs Deck B) */}
      <div className="grid grid-cols-2 gap-4 flex-grow mb-4" id="mixer-channel-strips">
        {/* === DECK A CHANNEL STRIP === */}
        <div className="flex flex-col items-center border-r border-[#222222] pr-2" id="mixer-channel-a">
          <div className="mb-2">
            <Knob
              label="TRIM A"
              min={0}
              max={1.5}
              value={deckA.gain}
              defaultValue={1.0}
              onChange={(v) => onGainChange('A', v)}
              color="#00F0FF"
              size={38}
            />
          </div>

          <div className="space-y-2.5 my-1">
            <Knob
              label="HI"
              min={-12}
              max={6}
              value={deckA.eq.high}
              defaultValue={0}
              onChange={(v) => onEQChange('A', 'high', v)}
              color="#00F0FF"
              unit="dB"
              size={36}
            />
            <Knob
              label="MID"
              min={-12}
              max={6}
              value={deckA.eq.mid}
              defaultValue={0}
              onChange={(v) => onEQChange('A', 'mid', v)}
              color="#00F0FF"
              unit="dB"
              size={36}
            />
            <Knob
              label="LOW"
              min={-12}
              max={6}
              value={deckA.eq.low}
              defaultValue={0}
              onChange={(v) => onEQChange('A', 'low', v)}
              color="#00F0FF"
              unit="dB"
              size={36}
            />
          </div>

          {/* Cue Headphone monitor A */}
          <button
            onClick={() => setCueA(!cueA)}
            className={`mt-3 px-2 py-1.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-all ${
              cueA
                ? 'bg-[#00F0FF]/10 text-[#00F0FF] border-[#00F0FF] glow-cyan'
                : 'bg-[#1a1a1a] text-gray-500 border-[#222222] hover:text-gray-300'
            }`}
            id="btn-cue-a"
          >
            <Headphones size={11} />
            CUE A
          </button>

          {/* Fader Track & VU Meter Row */}
          <div className="flex gap-3 items-center h-40 mt-3.5 w-full justify-center">
            {/* Channel VU Level meter */}
            <VUMeter level={deckA.currentLevel * deckA.gain} segmentsCount={14} className="h-32" />

            {/* Vertical Volume Fader */}
            <div className="relative h-32 w-8 flex justify-center bg-[#050505] border border-[#222222] rounded-full p-1 shadow-inner">
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={deckA.volume}
                onChange={(e) => onVolumeChange('A', parseFloat(e.target.value))}
                className="absolute inset-y-1 w-1.5 accent-[#00F0FF] appearance-none bg-gradient-to-b from-[#1a1a1a] to-[#080808] rounded-full outline-none cursor-pointer"
                style={{
                  writingMode: 'bt-lr', // Bottom-to-top orientation
                  WebkitAppearance: 'slider-vertical', // Standard Safari/Chrome vertical
                }}
                title="Channel Volume Fader A"
                id="fader-vol-a"
              />
              {/* Overlay realistic physical fader head cap */}
              <div
                className="absolute w-6 h-3.5 bg-gradient-to-b from-gray-400 via-gray-700 to-gray-950 border border-[#333333] rounded-sm pointer-events-none shadow-md flex flex-col justify-center items-center"
                style={{
                  bottom: `${deckA.volume * 84}%`,
                  transform: 'translateY(50%)',
                }}
              >
                {/* Horizontal white indicator line */}
                <div className="w-full h-[1.5px] bg-[#00F0FF] opacity-90" />
              </div>
            </div>
          </div>
        </div>

        {/* === DECK B CHANNEL STRIP === */}
        <div className="flex flex-col items-center pl-2" id="mixer-channel-b">
          <div className="mb-2">
            <Knob
              label="TRIM B"
              min={0}
              max={1.5}
              value={deckB.gain}
              defaultValue={1.0}
              onChange={(v) => onGainChange('B', v)}
              color="#FF007F"
              size={38}
            />
          </div>

          <div className="space-y-2.5 my-1">
            <Knob
              label="HI"
              min={-12}
              max={6}
              value={deckB.eq.high}
              defaultValue={0}
              onChange={(v) => onEQChange('B', 'high', v)}
              color="#FF007F"
              unit="dB"
              size={36}
            />
            <Knob
              label="MID"
              min={-12}
              max={6}
              value={deckB.eq.mid}
              defaultValue={0}
              onChange={(v) => onEQChange('B', 'mid', v)}
              color="#FF007F"
              unit="dB"
              size={36}
            />
            <Knob
              label="LOW"
              min={-12}
              max={6}
              value={deckB.eq.low}
              defaultValue={0}
              onChange={(v) => onEQChange('B', 'low', v)}
              color="#FF007F"
              unit="dB"
              size={36}
            />
          </div>

          {/* Cue Headphone monitor B */}
          <button
            onClick={() => setCueB(!cueB)}
            className={`mt-3 px-2 py-1.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-all ${
              cueB
                ? 'bg-[#FF007F]/10 text-[#FF007F] border-[#FF007F] glow-magenta'
                : 'bg-[#1a1a1a] text-gray-500 border-[#222222] hover:text-gray-300'
            }`}
            id="btn-cue-b"
          >
            <Headphones size={11} />
            CUE B
          </button>

          {/* Fader Track & VU Meter Row */}
          <div className="flex gap-3 items-center h-40 mt-3.5 w-full justify-center">
            {/* Channel VU Level meter */}
            <VUMeter level={deckB.currentLevel * deckB.gain} segmentsCount={14} className="h-32" />

            {/* Vertical Volume Fader */}
            <div className="relative h-32 w-8 flex justify-center bg-[#050505] border border-[#222222] rounded-full p-1 shadow-inner">
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={deckB.volume}
                onChange={(e) => onVolumeChange('B', parseFloat(e.target.value))}
                className="absolute inset-y-1 w-1.5 accent-[#FF007F] appearance-none bg-gradient-to-b from-[#1a1a1a] to-[#080808] rounded-full outline-none cursor-pointer"
                style={{
                  writingMode: 'bt-lr',
                  WebkitAppearance: 'slider-vertical',
                }}
                title="Channel Volume Fader B"
                id="fader-vol-b"
              />
              {/* Overlay realistic physical fader head cap */}
              <div
                className="absolute w-6 h-3.5 bg-gradient-to-b from-gray-400 via-gray-700 to-gray-950 border border-[#333333] rounded-sm pointer-events-none shadow-md flex flex-col justify-center items-center"
                style={{
                  bottom: `${deckB.volume * 84}%`,
                  transform: 'translateY(50%)',
                }}
              >
                {/* Horizontal white indicator line */}
                <div className="w-full h-[1.5px] bg-[#FF007F] opacity-90" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Bottom Mixer Section - Crossfader */}
      <div className="flex flex-col items-center bg-[#080808] p-3 rounded-2xl border border-[#222222]" id="mixer-crossfader-container">
        <div className="flex justify-between w-full text-[8px] font-bold text-gray-500 font-display px-2 mb-1">
          <span className="text-[#00F0FF]">DECK A</span>
          <span>CROSS FADER</span>
          <span className="text-[#FF007F]">DECK B</span>
        </div>

        {/* Realistic Horizontal Crossfader Slider */}
        <div className="relative w-full h-8 flex items-center bg-[#050505] border border-[#222222] rounded-xl px-1.5 py-1 shadow-inner">
          <input
            type="range"
            min="-1"
            max="1"
            step="0.01"
            value={crossfaderValue}
            onChange={(e) => onCrossfaderChange(parseFloat(e.target.value))}
            className="w-full h-1.5 accent-gray-500 appearance-none bg-[#111111] rounded-full outline-none cursor-pointer"
            title="Crossfader"
            id="fader-crossfader"
          />
          {/* Overlay realistic physical crossfader cap */}
          <div
            className="absolute w-3.5 h-6 bg-gradient-to-r from-gray-400 via-gray-700 to-gray-950 border border-[#333333] rounded-sm pointer-events-none shadow-md flex justify-center items-center"
            style={{
              left: `${((crossfaderValue + 1) / 2) * 88 + 3}%`,
              transform: 'translateX(0%)',
            }}
          >
            {/* Vertical indicator line */}
            <div className="h-full w-[1.5px] bg-white opacity-80" />
          </div>
        </div>
      </div>
    </div>
  );
}
