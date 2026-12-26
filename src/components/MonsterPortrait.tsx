import React, { useEffect, useState } from 'react';
import { FAMILY_INFO, RANK_COLORS } from '../data/skillsAndTraits';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import { getMonsterPortrait } from '../three/portraitCache';
import { Size } from '../types/game';

interface MonsterPortraitProps {
  speciesId: string;
  size?: Size;
  badgeText?: string;
  badgeColor?: string;
  spAlert?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  className?: string;
}

export const MonsterPortrait: React.FC<MonsterPortraitProps> = ({
  speciesId,
  size = 'S',
  badgeText,
  badgeColor = 'bg-amber-400 text-slate-950',
  spAlert = false,
  dimmed = false,
  selected = false,
  className = 'w-14 h-14',
}) => {
  const sp = SPECIES_MAP[speciesId];
  const [src, setSrc] = useState<string>('');

  useEffect(() => {
    setSrc(getMonsterPortrait(speciesId));
  }, [speciesId]);

  if (!sp) return null;
  const fam = FAMILY_INFO[sp.family];

  return (
    <div
      className={`relative rounded-xl overflow-hidden shrink-0 border-2 transition ${
        selected
          ? 'border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.65)] bg-gradient-to-b from-sky-900/90 to-slate-950'
          : 'border-slate-600/90 bg-gradient-to-b from-slate-800/90 to-slate-950'
      } ${dimmed ? 'opacity-45 grayscale' : ''} ${className}`}
    >
      {/* Subtle radial glow in species primary color */}
      <div
        className="absolute inset-0 opacity-30"
        style={{
          background: `radial-gradient(circle at 50% 60%, ${sp.rig.primaryColor}, transparent 72%)`,
        }}
      />

      {src ? (
        <img
          src={src}
          alt={sp.name}
          className="relative z-10 w-full h-full object-contain scale-110 pointer-events-none"
          draggable={false}
        />
      ) : (
        <div className="relative z-10 w-full h-full flex items-center justify-center text-lg">
          {fam.icon}
        </div>
      )}

      {/* Top-Left Rank Gem */}
      <span
        className={`absolute top-0.5 left-0.5 z-20 px-1 py-[1px] text-[9px] leading-none rounded border ${RANK_COLORS[sp.rank]}`}
      >
        {sp.rank}
      </span>

      {/* Top-Right Size or Unspent SP dot */}
      {size === 'L' ? (
        <span className="absolute top-0.5 right-0.5 z-20 px-1 py-[1px] text-[9px] leading-none rounded bg-amber-400 text-slate-950 font-black">
          L
        </span>
      ) : spAlert ? (
        <span className="absolute top-1 right-1 z-20 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-slate-950 animate-pulse" />
      ) : null}

      {/* Bottom Role Badge (MAIN / SUB / Lv) */}
      {badgeText && (
        <span
          className={`absolute bottom-0 inset-x-0 z-20 text-center text-[9px] font-black leading-tight py-[1px] ${badgeColor}`}
        >
          {badgeText}
        </span>
      )}
    </div>
  );
};
