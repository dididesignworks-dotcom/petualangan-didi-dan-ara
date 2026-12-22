import React from 'react';
import { STAT_KEYS, type StatBlock } from '../types';

export function GoldEmblem({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="emblemGold" x1="0" y1="0" x2="40" y2="40">
          <stop offset="0%" stopColor="#FFF3C9" />
          <stop offset="50%" stopColor="#C9A45C" />
          <stop offset="100%" stopColor="#7A5A26" />
        </linearGradient>
      </defs>
      <polygon points="20,2 38,20 20,38 2,20" stroke="url(#emblemGold)" strokeWidth="1.4" fill="rgba(26,20,14,0.8)" />
      <polygon points="20,8 32,20 20,32 8,20" stroke="url(#emblemGold)" strokeWidth="1" fill="none" opacity="0.8" />
      <circle cx="20" cy="20" r="2.6" fill="#FFF3C9" />
    </svg>
  );
}

export function CornerFiligree() {
  const corner = (style: React.CSSProperties, flipX = 1, flipY = 1) => (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        zIndex: 6,
        transform: `scale(${flipX}, ${flipY})`,
        ...style,
      }}
    >
      <path d="M1 22V6C1 3.2 3.2 1 6 1H22" stroke="#E8CF8E" strokeWidth="1.2" opacity="0.8" />
      <circle cx="6.5" cy="6.5" r="1.8" fill="#FFF3C9" opacity="0.85" />
    </svg>
  );

  return (
    <>
      {corner({ top: 6, left: 6 }, 1, 1)}
      {corner({ top: 6, right: 6 }, -1, 1)}
      {corner({ bottom: 6, left: 6 }, 1, -1)}
      {corner({ bottom: 6, right: 6 }, -1, -1)}
    </>
  );
}

export function RuneCircleSvg({
  size = 360,
  color = '#E8CF8E',
  opacity = 0.28,
  showStar = true,
  className = 'spin-slow',
}: {
  size?: number;
  color?: string;
  opacity?: number;
  showStar?: boolean;
  className?: string;
}) {
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 400 400"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ opacity, pointerEvents: 'none' }}
    >
      <circle cx="200" cy="200" r="190" stroke={color} strokeWidth="0.9" />
      <circle cx="200" cy="200" r="172" stroke={color} strokeWidth="0.6" strokeDasharray="2 7" />
      <circle cx="200" cy="200" r="142" stroke={color} strokeWidth="0.8" opacity="0.7" />
      {ticks.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const x1 = 200 + Math.cos(rad) * 176;
        const y1 = 200 + Math.sin(rad) * 176;
        const x2 = 200 + Math.cos(rad) * 184;
        const y2 = 200 + Math.sin(rad) * 184;
        return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="1" opacity="0.65" />;
      })}
      {showStar && (
        <>
          <polygon
            points="200,14 361,293 39,293"
            stroke={color}
            strokeWidth="0.8"
            opacity="0.55"
          />
          <polygon
            points="200,386 361,107 39,107"
            stroke={color}
            strokeWidth="0.8"
            opacity="0.45"
          />
        </>
      )}
    </svg>
  );
}

export function OctagonAvatar({
  size = 50,
  src,
  fallback,
  active = false,
}: {
  size?: number;
  src?: string;
  fallback: string;
  active?: boolean;
}) {
  return (
    <div
      className={`oct-frame ${active ? 'active-turn' : ''}`}
      style={{ width: size, height: size }}
    >
      <div className="oct-inner">
        {src ? (
          <img src={src} alt={fallback} />
        ) : (
          <span className="font-cz" style={{ fontSize: Math.max(10, Math.round(size * 0.24)), color: '#C9A45C' }}>
            {fallback}
          </span>
        )}
      </div>
    </div>
  );
}

export function HexDie({
  value,
  size = 170,
  accent = 'gold',
  dimmed = false,
  animateKey = 0,
}: {
  value: string | number;
  size?: number;
  accent?: 'gold' | 'crit' | 'fumble';
  dimmed?: boolean;
  animateKey?: number;
}) {
  const stroke =
    accent === 'crit'
      ? '#FFF3C9'
      : accent === 'fumble'
        ? '#E86A50'
        : '#E8CF8E';
  const glow =
    accent === 'crit'
      ? 'drop-shadow(0 0 28px rgba(255,235,160,0.85))'
      : accent === 'fumble'
        ? 'drop-shadow(0 0 24px rgba(220,70,50,0.75))'
        : 'drop-shadow(0 0 20px rgba(232,207,142,0.45))';

  return (
    <div
      key={animateKey}
      className="dice-pop"
      style={{
        position: 'relative',
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: dimmed ? 0.35 : 1,
        filter: dimmed ? 'none' : glow,
      }}
    >
      <svg width={size} height={size} viewBox="0 0 180 180" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`dieBg-${accent}`} x1="90" y1="10" x2="90" y2="170">
            <stop offset="0%" stopColor={accent === 'fumble' ? '#3B1612' : '#2D2418'} />
            <stop offset="100%" stopColor="#120E0A" />
          </linearGradient>
        </defs>
        <polygon
          points="90,10 162,50 162,130 90,170 18,130 18,50"
          fill={`url(#dieBg-${accent})`}
          stroke={stroke}
          strokeWidth="3"
        />
        <polygon
          points="90,34 136,120 44,120"
          fill="rgba(13,11,9,0.55)"
          stroke={stroke}
          strokeWidth="1.6"
        />
        <line x1="90" y1="10" x2="90" y2="34" stroke={stroke} strokeWidth="1.2" opacity="0.7" />
        <line x1="162" y1="50" x2="90" y2="34" stroke={stroke} strokeWidth="1.2" opacity="0.7" />
        <line x1="18" y1="50" x2="90" y2="34" stroke={stroke} strokeWidth="1.2" opacity="0.7" />
        <line x1="162" y1="130" x2="136" y2="120" stroke={stroke} strokeWidth="1.2" opacity="0.7" />
        <line x1="18" y1="130" x2="44" y2="120" stroke={stroke} strokeWidth="1.2" opacity="0.7" />
        <line x1="90" y1="170" x2="136" y2="120" stroke={stroke} strokeWidth="1.2" opacity="0.7" />
        <line x1="90" y1="170" x2="44" y2="120" stroke={stroke} strokeWidth="1.2" opacity="0.7" />
      </svg>
      <span
        className="font-deco gold-text"
        style={{
          position: 'absolute',
          fontSize: Math.round(size * 0.25),
          fontWeight: 900,
          marginTop: Math.round(size * 0.04),
          color: accent === 'fumble' ? '#F08C6E' : undefined,
        }}
      >
        {value}
      </span>
    </div>
  );
}

export function ItemGlyph({ icon, size = 26 }: { icon: string; size?: number }) {
  switch (icon) {
    case 'bow':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M8 6C17 9 23 15 26 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="8" y1="6" x2="26" y2="24" stroke="currentColor" strokeWidth="1" opacity="0.65" />
        </svg>
      );
    case 'arrows':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <line x1="8" y1="24" x2="24" y2="8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <polyline points="17,8 24,8 24,15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points="8,19 8,24 13,24" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'potion':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M13 6H19V11L24 20C25 22.5 23.4 26 20.5 26H11.5C8.6 26 7 22.5 8 20L13 11V6Z" stroke="currentColor" strokeWidth="2" fill="rgba(154,123,230,0.22)" />
          <line x1="12" y1="6" x2="20" y2="6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'ring':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="8" stroke="currentColor" strokeWidth="2" />
          <circle cx="16" cy="16" r="3.5" stroke="currentColor" strokeWidth="1.4" opacity="0.8" />
        </svg>
      );
    case 'shield':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 5L25 8.5V15.5C25 21 21.2 25.2 16 27C10.8 25.2 7 21 7 15.5V8.5L16 5Z" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <polygon points="16,5 27,16 16,27 5,16" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
  }
}

export function RadarChart6({ stats, size = 200 }: { stats: StatBlock; size?: number }) {
  const angles = [-90, -30, 30, 90, 150, 210];
  const ordered = [stats.str, stats.dex, stats.con, stats.int, stats.wis, stats.cha];
  const toPoint = (score: number, idx: number, maxR = 62) => {
    const norm = Math.max(0.2, Math.min(1, (score - 6) / 12));
    const r = norm * maxR;
    const rad = (angles[idx] * Math.PI) / 180;
    return `${(100 + Math.cos(rad) * r).toFixed(1)},${(100 + Math.sin(rad) * r).toFixed(1)}`;
  };
  const ringPoly = (ratio: number) =>
    angles
      .map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return `${(100 + Math.cos(rad) * 62 * ratio).toFixed(1)},${(100 + Math.sin(rad) * 62 * ratio).toFixed(1)}`;
      })
      .join(' ');

  return (
    <svg width={size} height={size} viewBox="0 0 200 200" style={{ display: 'block', margin: '0 auto', flexShrink: 0 }}>
      {[1, 0.66, 0.33].map((r) => (
        <polygon key={r} points={ringPoly(r)} fill="none" stroke="rgba(232,207,142,0.22)" strokeWidth="1" />
      ))}
      {angles.map((deg, idx) => {
        const rad = (deg * Math.PI) / 180;
        const x2 = 100 + Math.cos(rad) * 62;
        const y2 = 100 + Math.sin(rad) * 62;
        const lx = 100 + Math.cos(rad) * 80;
        const ly = 100 + Math.sin(rad) * 80 + 3;
        return (
          <g key={deg}>
            <line x1="100" y1="100" x2={x2} y2={y2} stroke="rgba(232,207,142,0.18)" strokeWidth="1" />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              fill="#C9A45C"
              fontSize="9"
              fontFamily="Cinzel, serif"
              fontWeight="600"
              letterSpacing="0.08em"
            >
              {STAT_KEYS[idx].label}
            </text>
          </g>
        );
      })}
      <polygon
        points={ordered.map((v, i) => toPoint(v, i)).join(' ')}
        fill="rgba(232,207,142,0.25)"
        stroke="#FFF3C9"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function AtmosphericLayers() {
  const embers = [
    { left: '8%', size: 2.5, delay: '0s', dur: '11s' },
    { left: '22%', size: 3, delay: '2.5s', dur: '13s' },
    { left: '38%', size: 2, delay: '5s', dur: '9.5s' },
    { left: '54%', size: 3, delay: '1.2s', dur: '12s' },
    { left: '71%', size: 2.5, delay: '4s', dur: '10.5s' },
    { left: '86%', size: 2, delay: '6.2s', dur: '14s' },
  ];
  return (
    <>
      <svg className="noise-layer" aria-hidden="true">
        <filter id="arangNoise">
          <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#arangNoise)" />
      </svg>
      <div className="ember-layer" aria-hidden="true">
        {embers.map((e, i) => (
          <span
            key={i}
            className="ember-dot"
            style={{
              left: e.left,
              width: e.size,
              height: e.size,
              animationDelay: e.delay,
              animationDuration: e.dur,
            }}
          />
        ))}
      </div>
    </>
  );
}
