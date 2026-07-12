import React, { useState, useEffect, useRef } from 'react';

interface KnobProps {
  label: string;
  min: number;
  max: number;
  value: number;
  defaultValue?: number;
  onChange: (value: number) => void;
  color?: string; // Hex or tailwind class color
  unit?: string;
  size?: number; // width & height in px
}

export default function Knob({
  label,
  min,
  max,
  value,
  defaultValue = 0,
  onChange,
  color = '#00F0FF',
  unit = '',
  size = 54,
}: KnobProps) {
  const [isDragging, setIsDragging] = useState(false);
  const startY = useRef(0);
  const startValue = useRef(0);
  const knobRef = useRef<HTMLDivElement>(null);

  // Convert current value to angle (range: -135deg to +135deg)
  const ratio = (value - min) / (max - min);
  const angle = -135 + ratio * 270;

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    startY.current = e.clientY;
    startValue.current = value;
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e: MouseEvent) => {
    const deltaY = startY.current - e.clientY; // drag up increases value
    const pixelRange = 150; // pixels to drag from min to max
    const valueRange = max - min;
    const deltaValue = (deltaY / pixelRange) * valueRange;
    
    let newValue = startValue.current + deltaValue;
    newValue = Math.max(min, Math.min(max, newValue));
    onChange(newValue);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  };

  // Clean up listeners on unmount
  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const handleDoubleClick = () => {
    onChange(defaultValue);
  };

  // Calculate SVG arc parameters
  const radius = 20;
  const strokeWidth = 3;
  const circumference = 2 * Math.PI * radius;
  // Arc starts at -135deg and spans 270deg, we display the active portion
  const strokeDasharray = circumference;
  const strokeDashoffset = circumference - (ratio * (270 / 360)) * circumference;

  return (
    <div className="flex flex-col items-center select-none" id={`knob-container-${label.toLowerCase().replace(/\s+/g, '-')}`}>
      {/* Knob Dial */}
      <div
        ref={knobRef}
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        className={`relative flex items-center justify-center rounded-full bg-panel-dark cursor-ns-resize transition-shadow ${
          isDragging ? 'shadow-inner' : 'hover:shadow-md'
        }`}
        style={{ width: size, height: size }}
        title={`${label}: ${value.toFixed(1)}${unit} (Drag up/down, Double-click to reset)`}
        id={`knob-dial-${label.toLowerCase().replace(/\s+/g, '-')}`}
      >
        {/* Background Arc Circle */}
        <svg
          className="absolute -rotate-90"
          style={{ width: size, height: size, transform: 'rotate(135deg)' }}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="#1D2130"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (90 / 360)} // Gap at bottom
            className="knob-radial-track"
          />
          {/* Active Value Arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="knob-radial-value"
            style={{
              transformOrigin: '50% 50%',
            }}
          />
        </svg>

        {/* Center Cap with Pointer Line */}
        <div
          className="w-8 h-8 rounded-full bg-gradient-to-b from-[#2E334D] to-[#12141E] border border-[#3E4566] flex items-center justify-center transition-transform"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          {/* Indicator Dot */}
          <div className="w-1 h-3 bg-white rounded-full -translate-y-[6px]" style={{ backgroundColor: color }} />
        </div>
      </div>

      {/* Label & Value Text */}
      <span className="text-[10px] font-medium text-gray-400 mt-1 uppercase tracking-wider font-display">
        {label}
      </span>
      <span className="text-[9px] font-mono text-gray-500 font-bold mt-0.5">
        {value > 0 ? `+${value.toFixed(1)}` : value.toFixed(1)}
        {unit}
      </span>
    </div>
  );
}
