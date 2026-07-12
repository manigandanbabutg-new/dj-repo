import { useEffect, useRef } from 'react';
import { Volume2, VolumeX, Music, Drum, Zap, RefreshCw, Radio } from 'lucide-react';
import { SamplerPad } from '../types';

interface SamplerConsoleProps {
  onTriggerPad: (type: 'kick' | 'snare' | 'hihat' | 'synth' | 'vocal' | 'fx') => void;
  masterAnalyser: AnalyserNode | null;
}

const SAMPLER_PADS: SamplerPad[] = [
  { id: 'pad-kick', name: 'SUB KICK', color: '#00F0FF', type: 'kick' },
  { id: 'pad-snare', name: 'SNARE SNAP', color: '#00F0FF', type: 'snare' },
  { id: 'pad-hihat', name: 'CYMBAL HAT', color: '#00F0FF', type: 'hihat' },
  { id: 'pad-chord', name: 'CHORD STAB', color: '#00E676', type: 'synth' },
  { id: 'pad-vocal', name: 'VOCAL CHOP', color: '#FF007F', type: 'vocal' },
  { id: 'pad-drop', name: 'NOISE SWEEP', color: '#FF007F', type: 'fx' },
  { id: 'pad-sub', name: 'SUB EXP', color: '#FFB300', type: 'kick' },
  { id: 'pad-laser', name: 'LASER CRUSH', color: '#FFB300', type: 'fx' },
];

export default function SamplerConsole({
  onTriggerPad,
  masterAnalyser,
}: SamplerConsoleProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Animate the master analyzer oscilloscope/frequency bar chart
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    const bufferLength = masterAnalyser ? masterAnalyser.frequencyBinCount : 64;
    const dataArray = new Uint8Array(bufferLength);

    const drawVisualizer = () => {
      const width = canvas.width;
      const height = canvas.height;

      // Deep space black background with micro-grid
      ctx.fillStyle = '#080808';
      ctx.fillRect(0, 0, width, height);

      // Draw subtle grid lines
      ctx.strokeStyle = '#161616';
      ctx.lineWidth = 1;
      for (let i = 0; i < width; i += 40) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, height);
        ctx.stroke();
      }
      for (let j = 0; j < height; j += 20) {
        ctx.beginPath();
        ctx.moveTo(0, j);
        ctx.lineTo(width, j);
        ctx.stroke();
      }

      if (masterAnalyser) {
        // Fetch real-time frequency data
        masterAnalyser.getByteFrequencyData(dataArray);

        // Draw frequency bars (spectrum)
        const barWidth = (width / bufferLength) * 1.5;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
          const barHeight = (dataArray[i] / 255) * height * 0.95;

          // Double color gradient depending on frequency bands
          // Low freq (bass) is blue/cyan, mid is green, high is magenta/pink
          let gradient = ctx.createLinearGradient(0, height, 0, height - barHeight);
          gradient.addColorStop(0, '#101321');
          gradient.addColorStop(0.4, '#00F0FF'); // Cyan
          gradient.addColorStop(0.8, '#00E676'); // Green
          gradient.addColorStop(1, '#FF007F');   // Magenta
          
          ctx.fillStyle = gradient;
          ctx.fillRect(x, height - barHeight, barWidth - 1.5, barHeight);

          x += barWidth;
        }

        // Draw an overlaid glowing waveform oscilloscope center line
        const timeData = new Uint8Array(bufferLength);
        masterAnalyser.getByteTimeDomainData(timeData);
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.shadowBlur = 4;
        ctx.shadowColor = 'white';
        ctx.beginPath();
        
        const sliceWidth = width / bufferLength;
        let timeX = 0;
        
        for (let i = 0; i < bufferLength; i++) {
          const v = timeData[i] / 128.0;
          const y = (v * height) / 2;
          
          if (i === 0) {
            ctx.moveTo(timeX, y);
          } else {
            ctx.lineTo(timeX, y);
          }
          timeX += sliceWidth;
        }
        ctx.stroke();
        ctx.shadowBlur = 0; // Reset shadow
      } else {
        // Draw static wave line when audio context is standby
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        for (let i = 0; i < width; i++) {
          const y = height / 2 + Math.sin(i * 0.05) * 4;
          ctx.lineTo(i, y);
        }
        ctx.stroke();

        ctx.fillStyle = '#4A5568';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('AUDIO CONSOLE BYPASS (CLICK PLAY/INIT)', width / 2, height / 2 + 18);
      }

      animId = requestAnimationFrame(drawVisualizer);
    };

    drawVisualizer();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [masterAnalyser]);

  return (
    <div className="flex bg-[#111111] border border-[#222222] p-5 rounded-3xl w-full gap-5 h-56 justify-between select-none shadow-[0_8px_24px_rgba(0,0,0,0.5)]" id="sampler-console-container">
      
      {/* Visualizer Canvas Box */}
      <div className="flex flex-col bg-[#080808] border border-[#222222] p-3 rounded-2xl flex-grow h-full justify-between" id="sampler-visualizer">
        <div className="flex justify-between items-center text-[9px] font-bold font-display text-gray-500 tracking-wider">
          <span className="flex items-center gap-1">
            <Radio size={11} className="text-[#00F0FF] animate-pulse" />
            MASTER SPECTROGRAM ANALYZER
          </span>
          <span className="text-[8px] font-mono font-bold text-gray-600">60 FPS REALTIME GRAPH</span>
        </div>

        <canvas
          ref={canvasRef}
          width={520}
          height={130}
          className="w-full h-28 rounded-lg overflow-hidden border border-[#161616]"
        />

        <div className="flex justify-between text-[8px] font-mono text-gray-600 font-bold px-1 select-none">
          <span>Sub Bass</span>
          <span>Mid range</span>
          <span>Presence</span>
          <span>Treble Brilliance</span>
        </div>
      </div>

      {/* Sampler Performance Pads */}
      <div className="flex flex-col bg-[#080808] border border-[#222222] p-3.5 rounded-2xl w-96 h-full justify-between" id="sampler-pads-container">
        <div className="flex justify-between items-center mb-1">
          <span className="text-[9px] font-bold text-gray-500 font-display tracking-widest uppercase flex items-center gap-1">
            <Drum size={11} className="text-[#FF007F]" />
            LIVE DRUM & FX SAMPLER
          </span>
          <span className="text-[7px] font-bold bg-[#FF007F]/10 text-[#FF007F] px-1 py-0.2 rounded font-mono">
            ZERO LATENCY
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 flex-grow mt-1.5">
          {SAMPLER_PADS.map((pad, index) => {
            const keys = ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ','];
            return (
              <button
                key={pad.id}
                onClick={() => onTriggerPad(pad.type)}
                className="group relative flex flex-col justify-center items-center rounded-xl border bg-[#1a1a1a] active:bg-[#252525] border-[#222222] transition-all hover:border-[#3a3a3a] cursor-pointer overflow-hidden p-2 active:scale-95 shadow-md hover:shadow-lg"
                title={`Tap to trigger ${pad.name}`}
                id={`btn-sampler-${pad.id}`}
              >
                {/* Keyboard shortcut key indicator */}
                <span className="absolute top-1 right-1.5 text-[7px] text-gray-600 font-mono scale-[0.8] pointer-events-none font-bold">
                  [{keys[index]}]
                </span>

                {/* LED glow accent dots */}
                <div
                  className="w-1.5 h-1.5 rounded-full mb-1 bg-opacity-70 group-active:scale-125 transition-transform"
                  style={{
                    backgroundColor: pad.color,
                    boxShadow: `0 0 8px ${pad.color}`,
                  }}
                />
                
                <span className="text-[8px] font-extrabold font-display text-gray-300 group-hover:text-white leading-tight text-center truncate w-full uppercase">
                  {pad.name}
                </span>
                
                {/* Highlight flash overlay on active press */}
                <div
                  className="absolute inset-0 bg-white opacity-0 group-active:opacity-10 transition-opacity pointer-events-none"
                  style={{ backgroundColor: pad.color }}
                />
              </button>
            );
          })}
        </div>
      </div>

    </div>
  );
}
