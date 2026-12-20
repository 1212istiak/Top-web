// A hand-written "R" in cyan chalk. The stroke draws itself from the stem to
// the leg. With `loop`, it keeps writing and rubbing itself out (offline screen).
const R_PATH = "M28 132 L28 12 L58 12 C90 12 90 74 58 74 L28 74 M54 74 L86 132";

export function ChalkR({ className = "", loop = false }: { className?: string; loop?: boolean }) {
  return (
    <svg viewBox="-12 -8 124 156" className={`chalk-svg ${className}`} aria-hidden="true">
      <defs>
        <filter id="tvr-chalk" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.2" />
        </filter>
      </defs>
      <g filter="url(#tvr-chalk)" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={R_PATH} pathLength={1} className={`chalk-path ${loop ? "chalk-loop" : ""}`} stroke="#7ff0ff" strokeWidth="12" opacity="0.95" />
        <path d={R_PATH} pathLength={1} className={`chalk-path ${loop ? "chalk-loop" : ""}`} stroke="#ffffff" strokeWidth="3.6" opacity="0.65" />
      </g>
    </svg>
  );
}
