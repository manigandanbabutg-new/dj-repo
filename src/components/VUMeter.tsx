import { useState, useEffect, useRef } from 'react';

interface VUMeterProps {
  level: number; // Current amplitude level (0 to 1)
  segmentsCount?: number;
  className?: string;
  stereo?: boolean;
}

export default function VUMeter({
  level,
  segmentsCount = 14,
  className = '',
  stereo = false,
}: VUMeterProps) {
  const [peak, setPeak] = useState(0);
  const peakDecayRef = useRef<number | null>(null);

  // Peak hold logic
  useEffect(() => {
    if (level > peak) {
      setPeak(level);
      if (peakDecayRef.current) clearTimeout(peakDecayRef.current);
    } else {
      if (!peakDecayRef.current) {
        peakDecayRef.current = window.setTimeout(() => {
          setPeak(prev => Math.max(0, prev - 0.05));
          peakDecayRef.current = null;
        }, 120);
      }
    }
  }, [level, peak]);

  const renderMeterBar = (currentLevel: number, currentPeak: number) => {
    const litCount = Math.round(currentLevel * segmentsCount);
    const peakIndex = Math.round(currentPeak * segmentsCount) - 1;

    return (
      <div className="flex flex-col-reverse justify-between h-full w-2.5 bg-[#08090E] p-[2px] rounded-md border border-[#141724]">
        {Array.from({ length: segmentsCount }).map((_, index) => {
          const isLit = index < litCount;
          const isPeak = index === peakIndex;
          
          // Determine color based on index position
          // Lower 60% = green, middle 25% = amber, top 15% = red
          const ratio = index / segmentsCount;
          let ledColorClass = 'bg-brand-green';
          let ledGlowClass = 'glow-green';
          
          if (ratio >= 0.85) {
            ledColorClass = 'bg-red-500';
            ledGlowClass = 'shadow-[0_0_8px_rgba(239,68,68,0.5)]';
          } else if (ratio >= 0.6) {
            ledColorClass = 'bg-brand-amber';
            ledGlowClass = 'glow-amber';
          }

          return (
            <div
              key={index}
              className={`w-full h-[3px] rounded-[1px] transition-all duration-75 ${
                isLit
                  ? `${ledColorClass} ${ledGlowClass}`
                  : isPeak
                  ? `${ledColorClass} opacity-60 ${ledGlowClass}`
                  : 'bg-gray-900 opacity-20'
              }`}
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className={`flex items-center gap-[3px] h-full ${className}`} id="vu-meter-container">
      {renderMeterBar(level, peak)}
      {stereo && renderMeterBar(level * 0.95 + Math.random() * 0.05 * level, peak)}
    </div>
  );
}
