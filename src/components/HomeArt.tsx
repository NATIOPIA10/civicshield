import type { IconName } from "./icons";
import { Icon } from "./icons";

const BUILDINGS = [
  { x: 20, w: 50, h: 120 }, { x: 80, w: 40, h: 170 }, { x: 130, w: 60, h: 100 }, { x: 200, w: 45, h: 210 },
  { x: 255, w: 70, h: 140 }, { x: 335, w: 50, h: 190 }, { x: 395, w: 65, h: 110 }, { x: 470, w: 45, h: 160 },
  { x: 525, w: 60, h: 230 }, { x: 595, w: 50, h: 130 }, { x: 655, w: 70, h: 180 }, { x: 735, w: 45, h: 100 },
];

/** A calm skyline for the hero, standing in for a photo. Purely decorative. */
export function HeroArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 800 300" preserveAspectRatio="xMaxYMax meet" className="pointer-events-none absolute bottom-0 right-0 hidden h-[78%] w-[62%] opacity-70 sm:block">
      <defs>
        <radialGradient id="hero-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#9bd0b9" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#9bd0b9" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="610" cy="80" r="110" fill="url(#hero-glow)" />
      {BUILDINGS.map((b, i) => (
        <g key={b.x}>
          <rect x={b.x} y={300 - b.h} width={b.w} height={b.h} fill={i % 2 ? "#0f6b57" : "#0c5a49"} />
          {Array.from({ length: Math.floor((b.h - 24) / 20) }).flatMap((_, r) =>
            Array.from({ length: Math.floor((b.w - 8) / 14) }).map((__, c) =>
              (i + r + c) % 3 === 0 ? null : (
                <rect key={`${r}-${c}`} x={b.x + 8 + c * 14} y={300 - b.h + 12 + r * 20} width="6" height="9" rx="1" fill="#9bd0b9" opacity="0.35" />
              )
            )
          )}
        </g>
      ))}
    </svg>
  );
}

const BUBBLES: { icon: IconName; spot: string }[] = [
  { icon: "bolt", spot: "left-[14%] top-[16%]" },
  { icon: "drop", spot: "right-[14%] top-[22%]" },
  { icon: "signal", spot: "left-[18%] bottom-[16%]" },
  { icon: "road", spot: "right-[16%] bottom-[14%]" },
];

/** A shield ringed by the four service categories, standing in for the mission photo. */
export function MissionArt() {
  return (
    <div aria-hidden="true" className="card-dark relative h-full min-h-72 w-full overflow-hidden">
      <div className="mission-photo absolute inset-0" />
      <div className="absolute left-1/2 top-1/2 h-[58%] w-[58%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15" />
      <div className="absolute left-1/2 top-1/2 h-[82%] w-[82%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10" />
      <svg viewBox="0 0 24 24" className="absolute left-1/2 top-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 drop-shadow-lg sm:h-40 sm:w-40">
        <path d="M12 2l9 3.4v7c0 5.4-3.9 8.8-9 9.6-5.1-.8-9-4.2-9-9.6v-7z" fill="#178060" />
        <path d="M8 12l3 3 5-6" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {BUBBLES.map((b) => (
        <span key={b.icon} className={`absolute grid h-14 w-14 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/20 backdrop-blur ${b.spot}`}>
          <Icon name={b.icon} className="h-7 w-7" />
        </span>
      ))}
    </div>
  );
}
