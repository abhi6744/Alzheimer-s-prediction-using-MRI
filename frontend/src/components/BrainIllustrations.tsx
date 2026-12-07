import { useState } from 'react';
import { motion } from 'framer-motion';

export const BrainLogoIcon = ({ className = 'w-6 h-6 text-blue-700' }: { className?: string }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M9.5 2A4.5 4.5 0 0 0 5 6.5a4.48 4.48 0 0 0 .5 2A4.5 4.5 0 0 0 3 12a4.5 4.5 0 0 0 2.5 4 4.5 4.5 0 0 0 4 4.5v-1.5" />
    <path d="M14.5 2A4.5 4.5 0 0 1 19 6.5a4.48 4.48 0 0 1-.5 2A4.5 4.5 0 0 1 21 12a4.5 4.5 0 0 1-2.5 4 4.5 4.5 0 0 1-4 4.5v-1.5" />
    <path d="M12 4v16" />
    <circle cx="9" cy="8.5" r="1" fill="currentColor" />
    <circle cx="15" cy="8.5" r="1" fill="currentColor" />
    <circle cx="8.5" cy="14" r="1" fill="currentColor" />
    <circle cx="15.5" cy="14" r="1" fill="currentColor" />
  </svg>
);

export const BrainWatermark = ({ className = 'w-32 h-32 text-blue-600/10' }: { className?: string }) => (
  <svg
    className={className}
    viewBox="0 0 120 120"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M58 18C42 14 26 24 22 40c-9 6-14 18-10 30 3 9 11 16 20 18 5 10 16 16 26 14V18z" />
    <path d="M62 18c16-4 32 6 36 22 9 6 14 18 10 30-3 9-11 16-20 18-5 10-16 16-26 14V18z" />
    <path d="M34 44c10-2 16 5 24 3" />
    <path d="M26 64c12 4 20-3 32 0" />
    <path d="M86 44c-10-2-16 5-24 3" />
    <path d="M94 64c-12 4-20-3-32 0" />
    <circle cx="38" cy="36" r="2.2" fill="currentColor" />
    <circle cx="82" cy="36" r="2.2" fill="currentColor" />
    <circle cx="44" cy="72" r="2.2" fill="currentColor" />
    <circle cx="76" cy="72" r="2.2" fill="currentColor" />
  </svg>
);

export const BrainHeroGraphic = () => {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [zoomed, setZoomed] = useState(false);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 12;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * -12;
    setTilt({ x: ny, y: nx });
  };

  return (
    <div
      className="relative w-full max-w-sm aspect-square flex items-center justify-center select-none cursor-pointer"
      onMouseMove={handleMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      onClick={() => setZoomed((z) => !z)}
      title="Move pointer to tilt · Click to zoom"
    >
      <div className="absolute w-64 h-64 rounded-full bg-blue-500/15 blur-3xl -top-2 right-2 pointer-events-none" />
      <div className="absolute w-56 h-56 rounded-full bg-teal-500/15 blur-3xl bottom-4 left-4 pointer-events-none" />

      <div className="absolute w-[300px] h-[300px] rounded-full border border-blue-500/15 pointer-events-none" />
      <div className="absolute w-[350px] h-[350px] rounded-full border border-dashed border-teal-500/20 pointer-events-none motion-safe:animate-[spin_70s_linear_infinite]" />

      <motion.div
        animate={{
          rotateX: tilt.x,
          rotateY: tilt.y,
          scale: zoomed ? 1.06 : 1,
          y: [0, -5, 0],
        }}
        transition={{
          y: { duration: 5, repeat: Infinity, ease: 'easeInOut' },
          rotateX: { type: 'spring', stiffness: 160, damping: 20 },
          rotateY: { type: 'spring', stiffness: 160, damping: 20 },
          scale: { type: 'spring', stiffness: 200, damping: 22 },
        }}
        className="w-full h-full flex items-center justify-center z-10"
      >
        <svg
          className="w-full h-full drop-shadow-[0_20px_40px_rgba(29,78,216,0.18)]"
          viewBox="0 0 420 420"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Anatomical brain illustration with neural network pathways"
        >
          <defs>
            <radialGradient id="nvCoreGlow" cx="50%" cy="46%" r="48%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="35%" stopColor="#bfdbfe" stopOpacity="0.6" />
              <stop offset="70%" stopColor="#14b8a6" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="nvBrainLobe" x1="80" y1="80" x2="340" y2="330" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0d9488" />
              <stop offset="50%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>
            <linearGradient id="nvBrainFill" x1="90" y1="90" x2="330" y2="320" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.22" />
              <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.30" />
            </linearGradient>
          </defs>

          <circle cx="210" cy="200" r="145" fill="url(#nvCoreGlow)" />

          <path
            d="M196 314 C194 338, 190 356, 186 372 L222 372 C218 354, 215 336, 214 314 Z"
            fill="url(#nvBrainFill)"
            stroke="url(#nvBrainLobe)"
            strokeWidth="2.5"
          />

          <g fill="url(#nvBrainFill)" stroke="url(#nvBrainLobe)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M204 94 C168 78, 126 92, 98 124 C70 156, 66 196, 76 228 C84 256, 102 276, 124 294 C146 312, 174 322, 198 320 C202 320, 204 316, 204 308 Z" />
            <path d="M216 94 C252 78, 294 92, 322 124 C350 156, 354 196, 344 228 C336 256, 318 276, 296 294 C274 312, 246 322, 222 320 C218 320, 216 316, 216 308 Z" />
          </g>

          <g stroke="#3b82f6" strokeWidth="2.1" strokeLinecap="round" opacity="0.65">
            <path d="M116 142 C142 135, 162 152, 186 144" />
            <path d="M90 186 C118 176, 140 198, 182 182" />
            <path d="M96 234 C126 226, 148 244, 188 228" />
            <path d="M124 274 C146 264, 168 278, 194 268" />
            <path d="M304 142 C278 135, 258 152, 234 144" />
            <path d="M330 186 C302 176, 280 198, 238 182" />
            <path d="M324 234 C294 226, 272 244, 232 228" />
            <path d="M296 274 C274 264, 252 278, 226 268" />
          </g>

          <g stroke="#0d9488" strokeWidth="1.5" opacity="0.7">
            <line x1="145" y1="148" x2="182" y2="178" />
            <line x1="182" y1="178" x2="152" y2="232" />
            <line x1="152" y1="232" x2="188" y2="268" />
            <line x1="275" y1="148" x2="238" y2="178" />
            <line x1="238" y1="178" x2="268" y2="232" />
            <line x1="268" y1="232" x2="232" y2="268" />
            <line x1="182" y1="178" x2="238" y2="178" strokeDasharray="4 4" />
          </g>

          <g fill="#0d9488">
            <circle cx="145" cy="148" r="4" />
            <circle cx="182" cy="178" r="4.5" />
            <circle cx="152" cy="232" r="4" />
            <circle cx="188" cy="268" r="3.5" />
            <circle cx="275" cy="148" r="4" />
            <circle cx="238" cy="178" r="4.5" />
            <circle cx="268" cy="232" r="4" />
            <circle cx="232" cy="268" r="3.5" />
          </g>
        </svg>
      </motion.div>
    </div>
  );
};
