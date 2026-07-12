import React, { useState, useEffect, useRef } from 'react';
import { Disc, RotateCw, Key } from 'lucide-react';

interface JogWheelProps {
  deckId: 'A' | 'B';
  playing: boolean;
  loaded: boolean;
  bpm: number;
  pitch: number;
  keyLock: boolean;
  elapsed: number;
  duration: number;
  color: string; // Theme color (cyan or magenta)
  onNudge: (amount: number) => void;
  onScratch: (speed: number) => void;
  onSeek: (seconds: number) => void;
}

export default function JogWheel({
  deckId,
  playing,
  loaded,
  bpm,
  pitch,
  keyLock,
  elapsed,
  duration,
  color,
  onNudge,
  onScratch,
  onSeek,
}: JogWheelProps) {
  const [angle, setAngle] = useState(0);
  const [isScratching, setIsScratching] = useState(false);
  
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const prevAngle = useRef(0);
  const wheelRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  // Spin the jog wheel when playing
  useEffect(() => {
    const updateRotation = (timestamp: number) => {
      if (!lastTimeRef.current) {
        lastTimeRef.current = timestamp;
      }
      
      const delta = timestamp - lastTimeRef.current;
      lastTimeRef.current = timestamp;
      
      if (playing && !isScratching && loaded) {
        // Calculate rotational speed based on BPM and Pitch tempo adjustment
        // 33.3 RPM at standard pitch (100% speed) -> ~200 degrees per second
        const pitchMultiplier = 1.0 + pitch / 100;
        const degPerSec = 200 * pitchMultiplier;
        setAngle(prev => (prev + (degPerSec * delta) / 1000) % 360);
      }
      
      requestRef.current = requestAnimationFrame(updateRotation);
    };

    requestRef.current = requestAnimationFrame(updateRotation);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [playing, isScratching, loaded, pitch]);

  // Reset clock reference when playback state changes
  useEffect(() => {
    lastTimeRef.current = null;
  }, [playing]);

  // Handle Scratching (Touch / Drag)
  const getMouseAngle = (clientX: number, clientY: number) => {
    if (!wheelRef.current) return 0;
    const rect = wheelRef.current.getBoundingClientRect();
    const x = clientX - (rect.left + rect.width / 2);
    const y = clientY - (rect.top + rect.height / 2);
    return Math.atan2(y, x) * (180 / Math.PI);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!loaded) return;
    e.preventDefault();
    
    setIsScratching(true);
    const currentAngle = getMouseAngle(e.clientX, e.clientY);
    prevAngle.current = currentAngle;
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e: MouseEvent) => {
    const currentAngle = getMouseAngle(e.clientX, e.clientY);
    
    // Calculate angular delta (handle wrap-around -180 to 180)
    let delta = currentAngle - prevAngle.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    
    // Rotate the platter visually
    setAngle(prev => (prev + delta) % 360);
    prevAngle.current = currentAngle;
    
    // Scratch trigger
    // Convert angle delta to play position offset (approx. 10 deg = 0.1 second of scratching)
    const timeDelta = (delta / 360) * 1.8;
    onScratch(timeDelta);
  };

  const handleMouseUp = () => {
    setIsScratching(false);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  };

  // Nudge Buttons (speed up / slow down temporarily)
  const handleNudge = (direction: 'up' | 'down') => {
    const amount = direction === 'up' ? 0.05 : -0.05;
    onNudge(amount);
  };

  // Format time (MM:SS.CC)
  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '00:00.00';
    const minutes = Math.floor(secs / 60);
    const seconds = Math.floor(secs % 60);
    const centiseconds = Math.floor((secs % 1) * 100);
    return `${minutes.toString().padStart(2, '0')}:${seconds
      .toString()
      .padStart(2, '0')}.${centiseconds.toString().padStart(2, '0')}`;
  };

  const progressPercent = duration > 0 ? (elapsed / duration) * 100 : 0;
  const currentBpm = bpm * (1.0 + pitch / 100);

  return (
    <div className="flex flex-col items-center bg-panel-dark border border-[#1E2235] p-5 rounded-3xl glow-lg" id={`jogwheel-deck-${deckId}`}>
      {/* Platter Frame */}
      <div className="relative flex items-center justify-center">
        {/* Jog Outer Rim (Nudge Strip) */}
        <div
          ref={wheelRef}
          onMouseDown={handleMouseDown}
          className={`relative w-64 h-64 rounded-full bg-[#0F111A] border-4 border-[#242A42] flex items-center justify-center select-none cursor-grab active:cursor-grabbing ${
            isScratching ? 'shadow-[0_0_20px_rgba(255,255,255,0.05)]' : ''
          }`}
          style={{
            backgroundImage: `radial-gradient(circle, #1F243A 20%, #151928 60%, #0B0D15 100%)`,
          }}
          id={`jogwheel-platter-${deckId}`}
        >
          {/* Subtle Vinyl Grooves */}
          <div className="absolute inset-2 rounded-full border border-[#151928]/40 pointer-events-none" />
          <div className="absolute inset-6 rounded-full border border-[#1F243A]/30 pointer-events-none" />
          <div className="absolute inset-10 rounded-full border border-[#1F243A]/30 pointer-events-none" />
          <div className="absolute inset-14 rounded-full border border-[#151928]/40 pointer-events-none" />
          <div className="absolute inset-18 rounded-full border border-[#151928]/40 pointer-events-none" />

          {/* Platter Strobe Dots (spins) */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none opacity-40"
            style={{ transform: `rotate(${angle}deg)` }}
          >
            {/* Spinning Indicator Line (Vinyl Label Marker) */}
            <line
              x1="50%"
              y1="4%"
              x2="50%"
              y2="14%"
              stroke={color}
              strokeWidth="4"
              strokeLinecap="round"
            />
            {/* Radial vinyl grooves shine representation */}
            <path
              d="M 128 0 L 128 256 M 0 128 L 256 128"
              stroke="white"
              strokeWidth="0.5"
              strokeDasharray="4, 16"
              className="opacity-25"
            />
          </svg>

          {/* LED Ring (Borders reflecting playback speed) */}
          <div
            className="absolute inset-[15px] rounded-full pointer-events-none border-2 border-dashed opacity-75"
            style={{
              borderColor: color,
              transform: `rotate(${angle * 0.5}deg)`,
              animationDuration: playing ? '2s' : '0s',
            }}
          />

          {/* Center CDJ Display Console (Stationary inside the wheel) */}
          <div
            className="absolute w-32 h-32 rounded-full bg-black border-[3px] border-[#242A42] flex flex-col items-center justify-center p-2 text-center pointer-events-none select-none z-10"
            onMouseDown={(e) => e.stopPropagation()} // don't scratch on clicking center
          >
            {/* Deck Letter Indicator */}
            <div
              className="text-[11px] font-bold px-2 py-0.2 rounded-md font-display"
              style={{ backgroundColor: `${color}20`, color: color }}
            >
              DECK {deckId}
            </div>

            {/* Time Elapsed */}
            <div className="text-[13px] font-mono font-bold text-white mt-1.5 tracking-tight">
              {formatTime(elapsed)}
            </div>

            {/* Real-time calculated BPM */}
            <div className="text-[11px] font-mono text-gray-400 font-medium mt-0.5 flex items-center gap-1">
              <span className="text-[9px] text-gray-500 uppercase">BPM</span>
              <span className="text-white font-bold">{currentBpm.toFixed(1)}</span>
            </div>

            {/* Sync / Keylock Status LEDs */}
            <div className="flex gap-2 mt-1.5 text-[8px] font-bold font-display">
              <span
                className={`px-1 rounded flex items-center gap-0.5 ${
                  keyLock ? 'text-brand-green bg-brand-green/10' : 'text-gray-600 bg-gray-900'
                }`}
              >
                <Key size={6} />
                MT
              </span>
              <span
                className={`px-1 rounded flex items-center gap-0.5 ${
                  playing ? 'text-blue-400 bg-blue-500/10' : 'text-gray-600 bg-gray-900'
                }`}
              >
                <RotateCw size={6} className={playing ? 'animate-spin-slow' : ''} />
                PLAY
              </span>
            </div>

            {/* Circular Track Progress Arc */}
            <svg className="absolute inset-0 w-full h-full -rotate-90">
              <circle
                cx="64"
                cy="64"
                r="60"
                fill="transparent"
                stroke={color}
                strokeWidth="1.5"
                strokeDasharray={`${2 * Math.PI * 60}`}
                strokeDashoffset={`${2 * Math.PI * 60 * (1 - progressPercent / 100)}`}
                className="opacity-40"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Platter Pitch Bend / Nudge Controls */}
      <div className="flex justify-between items-center w-full mt-4 bg-[#0B0D15] p-1.5 rounded-xl border border-[#1C2033]" id={`jogwheel-nudge-${deckId}`}>
        <button
          onClick={() => handleNudge('down')}
          className="px-3.5 py-1 text-[11px] font-bold rounded-lg border border-[#2E334D] bg-[#141724] text-gray-400 hover:text-white hover:bg-[#1E2235] active:scale-95 transition-all font-mono"
          title="Pitch Bend Down"
          id={`btn-nudge-down-${deckId}`}
        >
          - BEND
        </button>
        <span className="text-[9px] font-display text-gray-500 uppercase tracking-wider font-bold">
          Pitch Bend
        </span>
        <button
          onClick={() => handleNudge('up')}
          className="px-3.5 py-1 text-[11px] font-bold rounded-lg border border-[#2E334D] bg-[#141724] text-gray-400 hover:text-white hover:bg-[#1E2235] active:scale-95 transition-all font-mono"
          title="Pitch Bend Up"
          id={`btn-nudge-up-${deckId}`}
        >
          + BEND
        </button>
      </div>
    </div>
  );
}
