import React, { useEffect, useRef } from 'react';
import { Track } from '../types';

interface WaveformDisplayProps {
  deckId: 'A' | 'B';
  track: Track | null;
  playing: boolean;
  elapsed: number;
  duration: number;
  bpm: number;
  color: string; // theme accent color
  hotCues: (number | null)[];
  loopActive: boolean;
  loopStart: number;
  loopEnd: number;
  onSeek: (ratio: number) => void;
}

export default function WaveformDisplay({
  deckId,
  track,
  playing,
  elapsed,
  duration,
  bpm,
  color,
  hotCues,
  loopActive,
  loopStart,
  loopEnd,
  onSeek,
}: WaveformDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Draw the waveform at 60fps when playing, or on state changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      
      // Clear canvas with deep dark background
      ctx.fillStyle = '#08090E';
      ctx.fillRect(0, 0, width, height);

      // Draw horizontal center gridline
      ctx.strokeStyle = '#141724';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      if (!track || !track.waveformData || track.waveformData.length === 0) {
        // Draw empty placeholder text
        ctx.fillStyle = '#4A5568';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('NO TRACK LOADED', width / 2, height / 2);
        return;
      }

      const data = track.waveformData;
      const currentRatio = duration > 0 ? elapsed / duration : 0;
      
      // Zoom factor: how many seconds are visible on screen
      // Let's display 10 seconds of track on screen
      const visibleSeconds = 12;
      const pixelsPerSecond = width / visibleSeconds;
      
      const centerIndex = width / 2; // vertical playhead in the center

      // 1. Draw Beatgrid Ticks
      const beatDuration = 60 / bpm;
      const firstVisibleBeat = Math.ceil((elapsed - visibleSeconds / 2) / beatDuration);
      const lastVisibleBeat = Math.floor((elapsed + visibleSeconds / 2) / beatDuration);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      
      for (let b = firstVisibleBeat; b <= lastVisibleBeat; b++) {
        const beatTime = b * beatDuration;
        const x = centerIndex + (beatTime - elapsed) * pixelsPerSecond;
        
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();

        // Label bar boundaries (every 4 beats)
        if (b % 4 === 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.font = '8px "JetBrains Mono", monospace';
          ctx.fillText(`BAR ${b / 4 + 1}`, x + 4, 10);
        }
      }
      ctx.setLineDash([]); // Reset line dash

      // 2. Draw Active Loop Overlay
      if (loopActive && loopStart < loopEnd) {
        const loopXStart = centerIndex + (loopStart - elapsed) * pixelsPerSecond;
        const loopXEnd = centerIndex + (loopEnd - elapsed) * pixelsPerSecond;
        
        ctx.fillStyle = `${color}18`; // transparent theme color
        ctx.strokeStyle = `${color}60`;
        ctx.lineWidth = 1.5;
        
        ctx.fillRect(loopXStart, 0, loopXEnd - loopXStart, height);
        
        ctx.beginPath();
        ctx.moveTo(loopXStart, 0);
        ctx.lineTo(loopXStart, height);
        ctx.moveTo(loopXEnd, 0);
        ctx.lineTo(loopXEnd, height);
        ctx.stroke();
      }

      // 3. Draw Waveform Peaks
      // We map the visible timeframe into indices of the data array
      const numSteps = width;
      ctx.fillStyle = color;
      
      for (let x = 0; x < numSteps; x++) {
        // Calculate the track time representing this horizontal pixel coordinate
        const offsetSeconds = (x - centerIndex) / pixelsPerSecond;
        const trackTime = elapsed + offsetSeconds;
        
        if (trackTime >= 0 && trackTime <= duration) {
          // Find corresponding index in waveformData
          const dataRatio = trackTime / duration;
          const dataIndex = Math.floor(dataRatio * data.length);
          const rawPeak = data[dataIndex] || 0;
          
          // Add some noise or scaling to make it look hyper-realistic and dynamic
          const waveHeight = rawPeak * (height * 0.78);
          const top = (height - waveHeight) / 2;
          
          // Color played part differently
          if (trackTime < elapsed) {
            ctx.fillStyle = '#4A5568'; // played color (greyish)
          } else {
            ctx.fillStyle = color; // unplayed color
          }
          
          ctx.fillRect(x, top, 1.5, waveHeight);
        }
      }

      // 4. Draw Hot Cues
      hotCues.forEach((cueTime, index) => {
        if (cueTime !== null) {
          const cueX = centerIndex + (cueTime - elapsed) * pixelsPerSecond;
          if (cueX >= 0 && cueX <= width) {
            // Draw cue line
            ctx.strokeStyle = '#00E676'; // vibrant neon green cue markers
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(cueX, 0);
            ctx.lineTo(cueX, height);
            ctx.stroke();

            // Label
            ctx.fillStyle = '#08090E';
            ctx.fillRect(cueX + 2, 4, 30, 10);
            ctx.strokeStyle = '#00E676';
            ctx.strokeRect(cueX + 2, 4, 30, 10);

            ctx.fillStyle = '#00E676';
            ctx.font = 'bold 8px "Space Grotesk", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`CUE ${index + 1}`, cueX + 17, 12);
          }
        }
      });

      // 5. Center Playhead Marker (Red needle)
      ctx.strokeStyle = '#FF1744';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerIndex, 0);
      ctx.lineTo(centerIndex, height);
      ctx.stroke();

      // Top & Bottom needle caps
      ctx.fillStyle = '#FF1744';
      ctx.beginPath();
      ctx.moveTo(centerIndex - 4, 0);
      ctx.lineTo(centerIndex + 4, 0);
      ctx.lineTo(centerIndex, 6);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(centerIndex - 4, height);
      ctx.lineTo(centerIndex + 4, height);
      ctx.lineTo(centerIndex, height - 6);
      ctx.closePath();
      ctx.fill();

      // Request next frame if playing
      if (playing) {
        animationId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [track, playing, elapsed, duration, bpm, color, hotCues, loopActive, loopStart, loopEnd]);

  // Click on waveform to scrub / seek
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!track || duration <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const centerIndex = canvas.width / 2;
    
    // Convert click distance from center to duration offset
    const visibleSeconds = 12;
    const pixelsPerSecond = canvas.width / visibleSeconds;
    
    const clickedSecondsOffset = (clickX - centerIndex) / pixelsPerSecond;
    const targetSeconds = elapsed + clickedSecondsOffset;
    
    // Trigger callback with ratio
    const targetRatio = Math.max(0, Math.min(1, targetSeconds / duration));
    onSeek(targetRatio);
  };

  return (
    <div className="relative w-full h-20 bg-[#08090E] rounded-xl border border-[#1A1E2F] overflow-hidden group" id={`waveform-display-${deckId}`}>
      {/* Title Tag */}
      <div className="absolute top-1 left-2 flex items-center gap-1 z-10 pointer-events-none text-[8px] font-mono text-gray-500 font-bold bg-[#08090E]/80 px-1 py-0.5 rounded">
        <span>GRID SYNC VIEW</span>
      </div>

      <canvas
        ref={canvasRef}
        width={680}
        height={80}
        onClick={handleCanvasClick}
        className="w-full h-full cursor-pointer opacity-90 hover:opacity-100 transition-opacity"
      />
    </div>
  );
}
