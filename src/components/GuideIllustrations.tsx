import React, { useState } from 'react';

export type GuideArtId =
  | 'barbarian'
  | 'bard'
  | 'cleric'
  | 'druid'
  | 'fighter'
  | 'monk'
  | 'paladin'
  | 'ranger'
  | 'rogue'
  | 'sorcerer'
  | 'warlock'
  | 'wizard'
  | 'dragonborn'
  | 'dwarf'
  | 'elf'
  | 'gnome'
  | 'goliath'
  | 'halfling'
  | 'human'
  | 'orc'
  | 'tiefling';

export const GUIDE_IMAGE_URLS: Record<GuideArtId, string> = {
  barbarian: '/guide/classes/kelas_barbarian.webp?v=2',
  bard: '/guide/classes/kelas_bard.webp',
  cleric: '/guide/classes/kelas_cleric.webp',
  druid: '/guide/classes/kelas_druid.webp',
  fighter: '/guide/classes/kelas_fighter.webp?v=2',
  monk: '/guide/classes/kelas_monk.webp',
  paladin: '/guide/classes/kelas_paladin.webp?v=3',
  ranger: '/guide/classes/kelas_ranger.webp',
  rogue: '/guide/classes/kelas_rogue.webp',
  sorcerer: '/guide/classes/kelas_sorcerer.webp',
  warlock: '/guide/classes/kelas_warlock.webp?v=2',
  wizard: '/guide/classes/kelas_wizard.webp?v=2',
  dragonborn: '/guide/species/spesies_dragonborn.webp',
  dwarf: '/guide/species/spesies_dwarf.webp',
  elf: '/guide/species/spesies_elf.webp',
  gnome: '/guide/species/spesies_gnome.webp?v=2',
  goliath: '/guide/species/spesies_goliath.webp?v=2',
  halfling: '/guide/species/spesies_halfling.webp',
  human: '/guide/species/spesies_human.webp',
  orc: '/guide/species/spesies_orc.webp',
  tiefling: '/guide/species/spesies_tiefling.webp',
};

interface ArtPalette {
  glow: string;
  glowSecondary: string;
  accent: string;
  hi: string;
  mid: string;
  lo: string;
}

const PALETTES: Record<GuideArtId, ArtPalette> = {
  barbarian: {
    glow: 'rgba(226, 98, 46, 0.42)',
    glowSecondary: 'rgba(232, 165, 74, 0.28)',
    accent: '#F59B56',
    hi: '#FFF1C8',
    mid: '#E09248',
    lo: '#8C381A',
  },
  bard: {
    glow: 'rgba(232, 184, 92, 0.4)',
    glowSecondary: 'rgba(216, 114, 152, 0.24)',
    accent: '#F7D288',
    hi: '#FFF6D8',
    mid: '#D9A755',
    lo: '#7B4E24',
  },
  cleric: {
    glow: 'rgba(255, 224, 138, 0.44)',
    glowSecondary: 'rgba(214, 172, 86, 0.25)',
    accent: '#FFEAA6',
    hi: '#FFFBE6',
    mid: '#E6C26D',
    lo: '#8F6A26',
  },
  druid: {
    glow: 'rgba(118, 196, 110, 0.36)',
    glowSecondary: 'rgba(212, 174, 92, 0.26)',
    accent: '#9FE08C',
    hi: '#F3FAD8',
    mid: '#B6C96E',
    lo: '#3B6334',
  },
  fighter: {
    glow: 'rgba(214, 168, 86, 0.38)',
    glowSecondary: 'rgba(180, 122, 66, 0.24)',
    accent: '#E8C580',
    hi: '#FFF3D1',
    mid: '#C99B50',
    lo: '#6A4C22',
  },
  monk: {
    glow: 'rgba(116, 196, 186, 0.36)',
    glowSecondary: 'rgba(232, 196, 114, 0.26)',
    accent: '#A4E2D8',
    hi: '#F4FFFC',
    mid: '#C7B67A',
    lo: '#3D6E68',
  },
  paladin: {
    glow: 'rgba(255, 212, 116, 0.46)',
    glowSecondary: 'rgba(218, 130, 62, 0.24)',
    accent: '#FFE394',
    hi: '#FFF9DF',
    mid: '#E5BB62',
    lo: '#8A5F1D',
  },
  ranger: {
    glow: 'rgba(134, 194, 108, 0.36)',
    glowSecondary: 'rgba(206, 158, 78, 0.26)',
    accent: '#B5DF8E',
    hi: '#F8F7D6',
    mid: '#BAAD62',
    lo: '#44612D',
  },
  rogue: {
    glow: 'rgba(154, 128, 218, 0.36)',
    glowSecondary: 'rgba(196, 184, 162, 0.22)',
    accent: '#CBB8F6',
    hi: '#F2ECFF',
    mid: '#A899BE',
    lo: '#4A3D6B',
  },
  sorcerer: {
    glow: 'rgba(232, 96, 86, 0.42)',
    glowSecondary: 'rgba(164, 102, 232, 0.3)',
    accent: '#FF9E8A',
    hi: '#FFF0D6',
    mid: '#E07E6A',
    lo: '#7B2B3E',
  },
  warlock: {
    glow: 'rgba(162, 98, 236, 0.42)',
    glowSecondary: 'rgba(214, 164, 86, 0.22)',
    accent: '#CFA6FF',
    hi: '#F7E9FF',
    mid: '#AD7CE0',
    lo: '#4E2478',
  },
  wizard: {
    glow: 'rgba(98, 162, 238, 0.4)',
    glowSecondary: 'rgba(232, 196, 112, 0.28)',
    accent: '#A8D2FF',
    hi: '#F4F8FF',
    mid: '#8FB2DF',
    lo: '#2F5288',
  },
  dragonborn: {
    glow: 'rgba(232, 112, 48, 0.44)',
    glowSecondary: 'rgba(244, 198, 92, 0.28)',
    accent: '#FFB566',
    hi: '#FFF2C8',
    mid: '#E08E42',
    lo: '#8A3316',
  },
  dwarf: {
    glow: 'rgba(222, 150, 68, 0.4)',
    glowSecondary: 'rgba(194, 92, 44, 0.26)',
    accent: '#F0BC78',
    hi: '#FFF0CE',
    mid: '#CC9249',
    lo: '#6D3F1A',
  },
  elf: {
    glow: 'rgba(156, 212, 178, 0.36)',
    glowSecondary: 'rgba(238, 208, 134, 0.28)',
    accent: '#D5F0D6',
    hi: '#FFFBE4',
    mid: '#C7C68E',
    lo: '#4C6B53',
  },
  gnome: {
    glow: 'rgba(232, 188, 86, 0.4)',
    glowSecondary: 'rgba(116, 186, 224, 0.26)',
    accent: '#F5D488',
    hi: '#FFF6D8',
    mid: '#D4A554',
    lo: '#685024',
  },
  goliath: {
    glow: 'rgba(148, 186, 220, 0.36)',
    glowSecondary: 'rgba(218, 188, 132, 0.22)',
    accent: '#C6DEF2',
    hi: '#F4F8FC',
    mid: '#9FB3C7',
    lo: '#43556B',
  },
  halfling: {
    glow: 'rgba(146, 208, 116, 0.38)',
    glowSecondary: 'rgba(242, 200, 108, 0.3)',
    accent: '#BBE69C',
    hi: '#FFF7D6',
    mid: '#C4C268',
    lo: '#4E6B32',
  },
  human: {
    glow: 'rgba(236, 192, 104, 0.42)',
    glowSecondary: 'rgba(208, 128, 66, 0.24)',
    accent: '#F5D68E',
    hi: '#FFF8DE',
    mid: '#D4A858',
    lo: '#7A5620',
  },
  orc: {
    glow: 'rgba(214, 112, 68, 0.4)',
    glowSecondary: 'rgba(142, 184, 96, 0.26)',
    accent: '#E8A476',
    hi: '#F7E7CA',
    mid: '#BD8656',
    lo: '#5B3A24',
  },
  tiefling: {
    glow: 'rgba(216, 78, 92, 0.44)',
    glowSecondary: 'rgba(162, 84, 212, 0.28)',
    accent: '#F79A9A',
    hi: '#FFE8D8',
    mid: '#D96D68',
    lo: '#6E1E2B',
  },
};

function MotifArtwork({
  id,
  gradId,
  accent,
  hi,
}: {
  id: GuideArtId;
  gradId: string;
  accent: string;
  hi: string;
}) {
  const fill = `url(#${gradId})`;

  switch (id) {
    case 'barbarian':
      return (
        <g>
          {/* Roaring flame backdrop */}
          <path
            d="M100 32 C112 52 134 62 126 94 C138 84 142 104 130 124 C122 138 112 146 100 156 C88 146 78 138 70 124 C58 104 62 84 74 94 C66 62 88 52 100 32Z"
            fill={accent}
            opacity="0.22"
          />
          {/* Double-headed runic battleaxe */}
          <rect x="95.5" y="42" width="9" height="118" rx="3" fill={fill} stroke="#1B130C" strokeWidth="1.5" />
          <path
            d="M95 62 C78 60 62 50 50 40 C42 64 42 94 50 116 C64 106 78 96 95 94 Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.5"
          />
          <path
            d="M105 62 C122 60 138 50 150 40 C158 64 158 94 150 116 C136 106 122 96 105 94 Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.5"
          />
          {/* Inner axe cutouts & rune marks */}
          <path d="M58 58 L72 78 L58 98" stroke="#1C140E" strokeWidth="2.4" fill="none" />
          <path d="M142 58 L128 78 L142 98" stroke="#1C140E" strokeWidth="2.4" fill="none" />
          <polygon points="100,28 109,46 100,54 91,46" fill={hi} />
          <polygon points="100,150 107,162 100,170 93,162" fill={fill} />
          <circle cx="100" cy="78" r="7" fill="#1C140E" stroke={hi} strokeWidth="1.8" />
        </g>
      );

    case 'bard':
      return (
        <g>
          {/* Floating musical ribbons */}
          <path
            d="M44 128 C64 104 136 108 156 76"
            stroke={accent}
            strokeWidth="1.6"
            fill="none"
            opacity="0.55"
          />
          <path
            d="M48 138 C72 118 128 122 152 92"
            stroke={hi}
            strokeWidth="1.1"
            fill="none"
            opacity="0.4"
          />
          {/* Golden lute body */}
          <path
            d="M100 84 C128 84 142 106 136 132 C131 152 116 164 100 164 C84 164 69 152 64 132 C58 106 72 84 100 84Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.6"
          />
          {/* Soundhole rosette */}
          <circle cx="100" cy="122" r="14" fill="#17120D" stroke={hi} strokeWidth="1.6" />
          <circle cx="100" cy="122" r="7" fill="none" stroke={accent} strokeWidth="1.2" strokeDasharray="2 2" />
          {/* Lute neck & tuning scroll */}
          <rect x="94.5" y="36" width="11" height="52" rx="2" fill={fill} stroke={hi} strokeWidth="1.2" />
          <path d="M90 38 C90 26 110 26 110 38" stroke={hi} strokeWidth="2.4" fill="none" />
          <circle cx="88" cy="44" r="2.6" fill={hi} />
          <circle cx="112" cy="44" r="2.6" fill={hi} />
          <circle cx="88" cy="52" r="2.6" fill={hi} />
          <circle cx="112" cy="52" r="2.6" fill={hi} />
          {/* Strings */}
          <line x1="98" y1="40" x2="96" y2="148" stroke={hi} strokeWidth="0.9" opacity="0.8" />
          <line x1="100" y1="40" x2="100" y2="148" stroke={hi} strokeWidth="0.9" opacity="0.8" />
          <line x1="102" y1="40" x2="104" y2="148" stroke={hi} strokeWidth="0.9" opacity="0.8" />
          <rect x="86" y="145" width="28" height="4" rx="2" fill="#17120D" />
          {/* Musical sparkles */}
          <path d="M138 56 L140 62 L146 64 L140 66 L138 72 L136 66 L130 64 L136 62Z" fill={hi} />
          <path d="M58 64 L59.5 68.5 L64 70 L59.5 71.5 L58 76 L56.5 71.5 L52 70 L56.5 68.5Z" fill={accent} />
        </g>
      );

    case 'cleric':
      return (
        <g>
          {/* Radiant Sunburst Rays */}
          {Array.from({ length: 12 }).map((_, i) => (
            <line
              key={i}
              x1="100"
              y1="92"
              x2="100"
              y2="34"
              stroke={i % 2 === 0 ? hi : accent}
              strokeWidth={i % 2 === 0 ? '2' : '1.2'}
              opacity={i % 2 === 0 ? '0.68' : '0.35'}
              transform={`rotate(${i * 30} 100 92)`}
            />
          ))}
          {/* Sacred Shield & Chalice Emblem */}
          <path
            d="M100 48 L138 64 L134 114 C132 136 116 152 100 162 C84 152 68 136 66 114 L62 64 Z"
            fill="#17120C"
            stroke={fill}
            strokeWidth="3"
          />
          <path
            d="M100 58 L128 70 L125 110 C123 128 112 141 100 149 C88 141 77 128 75 110 L72 70 Z"
            fill={fill}
            opacity="0.22"
          />
          {/* Radiant sun crest inside shield */}
          <circle cx="100" cy="94" r="18" fill={fill} stroke={hi} strokeWidth="2" />
          <polygon points="100,66 105,86 125,94 105,102 100,126 95,102 75,94 95,86" fill={hi} />
          <circle cx="100" cy="94" r="5" fill="#17120C" />
        </g>
      );

    case 'druid':
      return (
        <g>
          {/* Woodland antlers */}
          <path
            d="M92 102 C68 92 54 74 52 46 M62 72 C52 66 44 58 42 48 M70 84 C68 68 74 58 78 48"
            stroke={fill}
            strokeWidth="4.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M108 102 C132 92 146 74 148 46 M138 72 C148 66 156 58 158 48 M130 84 C132 68 126 58 122 48"
            stroke={fill}
            strokeWidth="4.2"
            strokeLinecap="round"
            fill="none"
          />
          {/* Crescent moon between antlers */}
          <path
            d="M100 44 A22 22 0 1 0 120 74 A17 17 0 1 1 100 44Z"
            fill={hi}
            opacity="0.9"
          />
          {/* Sacred spirit leaf / fox heart emblem */}
          <path
            d="M100 84 C122 100 126 130 100 162 C74 130 78 100 100 84Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.6"
          />
          <path d="M100 92 L100 154" stroke="#18140E" strokeWidth="2" />
          <path d="M100 112 L88 104 M100 124 L112 116 M100 136 L88 128" stroke="#18140E" strokeWidth="1.8" />
          {/* Firefly dots */}
          <circle cx="58" cy="116" r="2.8" fill={hi} />
          <circle cx="142" cy="114" r="2.4" fill={accent} />
          <circle cx="128" cy="52" r="2.2" fill={hi} />
        </g>
      );

    case 'fighter':
      return (
        <g>
          {/* Crossed Greatswords */}
          <g stroke={hi} strokeWidth="1.4">
            <path d="M56 44 L144 150 L138 156 L50 50 Z" fill={fill} />
            <path d="M144 44 L56 150 L62 156 L150 50 Z" fill={fill} />
            <line x1="122" y1="146" x2="152" y2="122" stroke={fill} strokeWidth="5" strokeLinecap="round" />
            <line x1="78" y1="146" x2="48" y2="122" stroke={fill} strokeWidth="5" strokeLinecap="round" />
          </g>
          {/* Central Heraldic Shield */}
          <path
            d="M100 52 L134 64 L130 112 C128 132 114 146 100 156 C86 146 72 132 70 112 L66 64 Z"
            fill="#18130E"
            stroke={fill}
            strokeWidth="3.2"
          />
          <path d="M100 58 L100 148" stroke={fill} strokeWidth="2" />
          <path d="M72 86 L128 86" stroke={fill} strokeWidth="2" />
          <polygon points="100,72 112,86 100,100 88,86" fill={fill} stroke={hi} strokeWidth="1.4" />
          {/* Crown atop shield */}
          <path d="M84 48 L90 36 L100 44 L110 36 L116 48 Z" fill={hi} />
        </g>
      );

    case 'monk':
      return (
        <g>
          {/* Swirling Chi Ring */}
          <circle cx="100" cy="100" r="52" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="34 12" />
          <circle cx="100" cy="100" r="42" fill="none" stroke={hi} strokeWidth="1.3" strokeDasharray="18 10" />
          {/* Stylized Golden Lotus */}
          <path
            d="M100 42 C116 64 118 92 100 116 C82 92 84 64 100 42Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.6"
          />
          <path
            d="M100 116 C116 96 138 86 150 94 C138 116 122 128 100 124Z"
            fill={fill}
            opacity="0.88"
            stroke={hi}
            strokeWidth="1.3"
          />
          <path
            d="M100 116 C84 96 62 86 50 94 C62 116 78 128 100 124Z"
            fill={fill}
            opacity="0.88"
            stroke={hi}
            strokeWidth="1.3"
          />
          <path
            d="M100 124 C118 126 134 134 142 146 C122 150 110 144 100 134 C90 144 78 150 58 146 C66 134 82 126 100 124Z"
            fill={fill}
            opacity="0.72"
          />
          {/* Inner Zen Diamond */}
          <polygon points="100,74 110,88 100,102 90,88" fill="#14110D" stroke={hi} strokeWidth="1.8" />
          <circle cx="100" cy="88" r="3.5" fill={hi} />
        </g>
      );

    case 'paladin':
      return (
        <g>
          {/* Angelic Wings */}
          <path
            d="M94 94 C74 88 54 72 40 52 C46 78 56 96 72 106 C56 102 48 96 42 88 C48 112 64 124 88 124 Z"
            fill={fill}
            opacity="0.85"
            stroke={hi}
            strokeWidth="1.2"
          />
          <path
            d="M106 94 C126 88 146 72 160 52 C154 78 144 96 128 106 C144 102 152 96 158 88 C152 112 136 124 112 124 Z"
            fill={fill}
            opacity="0.85"
            stroke={hi}
            strokeWidth="1.2"
          />
          {/* Radiant Halo */}
          <circle cx="100" cy="56" r="20" fill="none" stroke={hi} strokeWidth="2" opacity="0.85" />
          {/* Holy Greatsword */}
          <path d="M100 30 L108 54 L106 136 L100 146 L94 136 L92 54 Z" fill={hi} stroke="#1D150D" strokeWidth="1.4" />
          <line x1="100" y1="42" x2="100" y2="128" stroke="#9C7128" strokeWidth="1.6" />
          <path d="M74 126 L126 126 L118 134 L82 134 Z" fill={fill} stroke={hi} strokeWidth="1.3" />
          <rect x="96" y="134" width="8" height="22" fill={fill} />
          <polygon points="100,154 108,162 100,170 92,162" fill={hi} />
        </g>
      );

    case 'ranger':
      return (
        <g>
          {/* Mountain & Compass Backdrop */}
          <polygon points="48,142 78,94 102,126 124,88 152,142" fill={accent} opacity="0.16" />
          {/* Curved Recurve Bow */}
          <path
            d="M116 42 C72 56 58 84 58 100 C58 116 72 144 116 158"
            stroke={fill}
            strokeWidth="5.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M116 42 C76 58 64 84 64 100 C64 116 76 142 116 158"
            stroke={hi}
            strokeWidth="1.2"
            fill="none"
          />
          {/* Bowstring drawn back */}
          <polyline points="116,42 134,100 116,158" fill="none" stroke={hi} strokeWidth="1.4" opacity="0.85" />
          {/* Starlight Arrow */}
          <line x1="44" y1="100" x2="148" y2="100" stroke={hi} strokeWidth="2.8" />
          <polygon points="34,100 54,90 49,100 54,110" fill={hi} />
          {/* Feathers */}
          <path d="M132 100 L146 90 L154 90 L142 100 L154 110 L146 110 Z" fill={fill} stroke={hi} strokeWidth="1" />
          {/* Compass North Star */}
          <path d="M100 68 L103 77 L112 80 L103 83 L100 92 L97 83 L88 80 L97 77Z" fill={accent} opacity="0.85" />
        </g>
      );

    case 'rogue':
      return (
        <g>
          {/* Shadowed Crescent Cloak Hood */}
          <path
            d="M100 38 C126 42 142 66 138 106 C126 94 114 88 100 88 C86 88 74 94 62 106 C58 66 74 42 100 38Z"
            fill="#1D1724"
            stroke={accent}
            strokeWidth="1.6"
          />
          {/* Twin Crossed Curved Daggers */}
          <path
            d="M54 58 C78 76 114 104 140 144 L132 150 C108 118 82 94 50 66 Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.4"
          />
          <path
            d="M146 58 C122 76 86 104 60 144 L68 150 C92 118 118 94 150 66 Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.4"
          />
          {/* Ornate Skeleton Key in center */}
          <circle cx="100" cy="76" r="11" fill="#14101B" stroke={hi} strokeWidth="2.2" />
          <circle cx="100" cy="76" r="4" fill={hi} />
          <rect x="97.5" y="87" width="5" height="62" rx="2" fill={hi} />
          <path d="M102.5 130 L114 130 L114 136 L102.5 136 M102.5 141 L111 141 L111 146 L102.5 146" fill={hi} />
        </g>
      );

    case 'sorcerer':
      return (
        <g>
          {/* Primordial Vortex Rings */}
          <path
            d="M52 108 C50 66 84 44 118 52 C148 60 156 96 138 124 C122 148 84 156 64 138"
            fill="none"
            stroke={fill}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M148 92 C150 134 116 156 82 148 C52 140 44 104 62 76"
            fill="none"
            stroke={hi}
            strokeWidth="1.6"
            strokeDasharray="6 6"
          />
          {/* Faceted Arcane Crystal Core */}
          <polygon
            points="100,44 128,86 100,152 72,86"
            fill={fill}
            stroke={hi}
            strokeWidth="2"
          />
          <polygon points="100,44 114,86 100,152 86,86" fill={hi} opacity="0.32" />
          <line x1="72" y1="86" x2="128" y2="86" stroke={hi} strokeWidth="1.4" />
          {/* Crackling energy arcs */}
          <polyline points="56,64 68,72 62,82 74,88" fill="none" stroke={hi} strokeWidth="1.8" />
          <polyline points="144,126 132,118 138,108 126,102" fill="none" stroke={hi} strokeWidth="1.8" />
        </g>
      );

    case 'warlock':
      return (
        <g>
          {/* Eldritch Horned Crown / Pact Frame */}
          <path
            d="M66 134 C46 112 44 76 62 50 C58 76 68 96 84 106"
            fill={fill}
            opacity="0.72"
            stroke={hi}
            strokeWidth="1.4"
          />
          <path
            d="M134 134 C154 112 156 76 138 50 C142 76 132 96 116 106"
            fill={fill}
            opacity="0.72"
            stroke={hi}
            strokeWidth="1.4"
          />
          {/* All-Seeing Eclipsed Eye */}
          <path
            d="M44 100 C64 70 136 70 156 100 C136 130 64 130 44 100Z"
            fill="#160F22"
            stroke={fill}
            strokeWidth="3"
          />
          <circle cx="100" cy="100" r="22" fill={fill} stroke={hi} strokeWidth="1.8" />
          <ellipse cx="100" cy="100" rx="6" ry="18" fill="#120B1C" />
          <circle cx="96" cy="94" r="3.5" fill={hi} />
          {/* Pact Stars */}
          <polygon points="100,40 105,54 100,62 95,54" fill={hi} />
          <polygon points="100,138 106,154 100,164 94,154" fill={fill} />
        </g>
      );

    case 'wizard':
      return (
        <g>
          {/* Levitating Open Grimoire */}
          <path
            d="M46 108 C64 98 84 100 100 112 C116 100 136 98 154 108 L148 150 C130 140 114 142 100 154 C86 142 70 140 52 150 Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.8"
          />
          <line x1="100" y1="112" x2="100" y2="154" stroke="#181410" strokeWidth="2.4" />
          {/* Glowing Constellation Astrolabe above book */}
          <circle cx="100" cy="70" r="28" fill="none" stroke={accent} strokeWidth="1.6" />
          <ellipse cx="100" cy="70" rx="38" ry="12" fill="none" stroke={hi} strokeWidth="1.3" transform="rotate(-18 100 70)" />
          <ellipse cx="100" cy="70" rx="38" ry="12" fill="none" stroke={accent} strokeWidth="1.1" transform="rotate(18 100 70)" />
          <path d="M100 50 L105 65 L120 70 L105 75 L100 90 L95 75 L80 70 L95 65Z" fill={hi} />
          <circle cx="64" cy="64" r="2.6" fill={hi} />
          <circle cx="136" cy="62" r="2.6" fill={hi} />
        </g>
      );

    case 'dragonborn':
      return (
        <g>
          {/* Fierce Heraldic Dragon Profile Crest */}
          <path
            d="M66 56 L84 40 L94 58 L116 42 L124 62 C142 72 152 92 146 106 L124 106 L136 122 C122 134 106 140 88 158 C74 140 62 122 60 98 C58 80 60 66 66 56Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.8"
          />
          {/* Dragon horns */}
          <path d="M84 54 C70 38 56 34 44 38 C58 46 66 56 72 66" fill={hi} opacity="0.9" />
          <path d="M112 52 C122 36 138 30 152 34 C138 44 130 54 124 64" fill={hi} opacity="0.9" />
          {/* Glowing dragon eye & breath flame */}
          <polygon points="104,84 120,80 114,90" fill="#18100B" />
          <circle cx="112" cy="84" r="2.5" fill={hi} />
          <path
            d="M142 102 C156 96 164 106 156 118 C148 112 142 114 136 112Z"
            fill={hi}
            opacity="0.88"
          />
          {/* Scale chevrons */}
          <path d="M74 104 L88 112 L76 124" fill="none" stroke="#1E130B" strokeWidth="2.2" />
        </g>
      );

    case 'dwarf':
      return (
        <g>
          {/* Mountain Anvil Backdrop */}
          <path d="M56 146 L144 146 L132 132 L68 132 Z" fill={accent} opacity="0.35" />
          {/* Runic Forged Warhammer */}
          <rect x="94" y="64" width="12" height="94" rx="3" fill={fill} stroke="#1B130C" strokeWidth="1.5" />
          <polygon
            points="54,54 146,54 152,72 146,96 54,96 48,72"
            fill={fill}
            stroke={hi}
            strokeWidth="2"
          />
          {/* Braided Dwarven Knotwork & Runes */}
          <polygon points="100,62 114,75 100,88 86,75" fill="#1A120C" stroke={hi} strokeWidth="1.8" />
          <line x1="66" y1="62" x2="66" y2="88" stroke="#1A120C" strokeWidth="2.4" />
          <line x1="134" y1="62" x2="134" y2="88" stroke="#1A120C" strokeWidth="2.4" />
          {/* Crown of the Forge */}
          <path d="M78 52 L88 38 L100 46 L112 38 L122 52 Z" fill={hi} />
        </g>
      );

    case 'elf':
      return (
        <g>
          {/* Twin Crescent Moon Arch */}
          <path
            d="M100 38 A48 48 0 1 0 144 118 A38 38 0 1 1 100 38Z"
            fill={fill}
            opacity="0.35"
          />
          {/* Graceful Elven Tiara & Starlight Leaves */}
          <path
            d="M54 116 C62 76 80 54 100 40 C120 54 138 76 146 116 C128 106 114 104 100 112 C86 104 72 106 54 116Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.8"
          />
          <path
            d="M72 128 C84 118 92 118 100 128 C108 118 116 118 128 128 L100 162 Z"
            fill={fill}
            opacity="0.82"
            stroke={hi}
            strokeWidth="1.4"
          />
          {/* Central Elven Star */}
          <path d="M100 58 L105 76 L122 82 L105 88 L100 106 L95 88 L78 82 L95 76Z" fill={hi} />
          <circle cx="100" cy="82" r="4" fill="#191610" />
        </g>
      );

    case 'gnome':
      return (
        <g>
          {/* Clockwork Brass Gear */}
          <circle cx="100" cy="98" r="38" fill="none" stroke={fill} strokeWidth="9" strokeDasharray="12 8" />
          <circle cx="100" cy="98" r="28" fill="#18130E" stroke={hi} strokeWidth="2" />
          {/* Alchemical Illusion Crystal & Spectacles */}
          <circle cx="84" cy="98" r="14" fill="rgba(255,243,201,0.16)" stroke={hi} strokeWidth="2.2" />
          <circle cx="116" cy="98" r="14" fill="rgba(255,243,201,0.16)" stroke={hi} strokeWidth="2.2" />
          <line x1="98" y1="98" x2="102" y2="98" stroke={hi} strokeWidth="2.4" />
          {/* Sparkling Invention Crystal above */}
          <polygon points="100,36 114,56 100,72 86,56" fill={hi} stroke={fill} strokeWidth="1.6" />
          <circle cx="60" cy="56" r="3" fill={hi} />
          <circle cx="142" cy="136" r="3" fill={accent} />
        </g>
      );

    case 'goliath':
      return (
        <g>
          {/* Towering Mountain Peaks */}
          <polygon points="36,152 82,66 106,104 126,54 164,152" fill={fill} stroke={hi} strokeWidth="1.8" />
          <polygon points="82,66 94,88 74,92 66,84" fill={hi} opacity="0.82" />
          <polygon points="126,54 139,84 122,88 114,76" fill={hi} opacity="0.88" />
          {/* Giant Runic Monolith Pillar */}
          <polygon points="100,74 114,96 100,158 86,96" fill="#161412" stroke={hi} strokeWidth="2.2" />
          <polyline points="94,96 106,106 94,118 106,130" fill="none" stroke={hi} strokeWidth="2" />
          {/* Storm Cloud Crescent */}
          <path d="M62 46 Q100 28 138 46" fill="none" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );

    case 'halfling':
      return (
        <g>
          {/* Golden Four-Leaf Luck Clover */}
          <circle cx="84" cy="78" r="20" fill={fill} stroke={hi} strokeWidth="1.6" />
          <circle cx="116" cy="78" r="20" fill={fill} stroke={hi} strokeWidth="1.6" />
          <circle cx="84" cy="110" r="20" fill={fill} stroke={hi} strokeWidth="1.6" />
          <circle cx="116" cy="110" r="20" fill={fill} stroke={hi} strokeWidth="1.6" />
          <path d="M100 112 C100 136 92 152 80 162" stroke={fill} strokeWidth="5" strokeLinecap="round" fill="none" />
          {/* Lucky Center Star Lantern */}
          <polygon points="100,74 114,94 100,114 86,94" fill="#17140E" stroke={hi} strokeWidth="2" />
          <path d="M100 82 L103 91 L112 94 L103 97 L100 106 L97 97 L88 94 L97 91Z" fill={hi} />
          <circle cx="56" cy="54" r="2.5" fill={hi} />
          <circle cx="144" cy="54" r="2.5" fill={hi} />
        </g>
      );

    case 'human':
      return (
        <g>
          {/* Laurel Wreath */}
          <path
            d="M68 144 C46 124 44 82 68 58 M132 144 C154 124 156 82 132 58"
            fill="none"
            stroke={fill}
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeDasharray="10 6"
          />
          {/* Radiant Compass Crown & Ambition Torch */}
          <polygon
            points="100,34 110,82 152,96 110,110 100,160 90,110 48,96 90,82"
            fill={fill}
            stroke={hi}
            strokeWidth="1.8"
          />
          <circle cx="100" cy="96" r="16" fill="#18130D" stroke={hi} strokeWidth="2.2" />
          <circle cx="100" cy="96" r="6" fill={hi} />
          {/* Crown points */}
          <path d="M84 48 L92 38 L100 44 L108 38 L116 48" fill="none" stroke={hi} strokeWidth="2" />
        </g>
      );

    case 'orc':
      return (
        <g>
          {/* Tribal War-Shield & Lightning Crest */}
          <polygon
            points="100,40 144,68 136,134 100,162 64,134 56,68"
            fill="#1B140E"
            stroke={fill}
            strokeWidth="3.2"
          />
          {/* Iconic Bold Upward Tusks */}
          <path
            d="M74 134 C66 114 68 88 82 70 C82 94 84 112 92 126 Z"
            fill={hi}
            stroke={fill}
            strokeWidth="1.4"
          />
          <path
            d="M126 134 C134 114 132 88 118 70 C118 94 116 112 108 126 Z"
            fill={hi}
            stroke={fill}
            strokeWidth="1.4"
          />
          {/* Unyielding Lightning Bolt */}
          <polygon points="105,54 88,98 102,98 94,142 114,92 100,92" fill={fill} stroke={hi} strokeWidth="1.2" />
        </g>
      );

    case 'tiefling':
      return (
        <g>
          {/* Dramatic Sweeping Curved Horns */}
          <path
            d="M84 102 C60 88 46 66 56 38 C58 58 68 72 86 80 Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.6"
          />
          <path
            d="M116 102 C140 88 154 66 144 38 C142 58 132 72 114 80 Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.6"
          />
          {/* Infernal Crescent Halo & Diamond Flame */}
          <circle cx="100" cy="70" r="18" fill="none" stroke={hi} strokeWidth="1.6" opacity="0.75" />
          <path
            d="M100 54 C114 74 124 96 100 132 C76 96 86 74 100 54Z"
            fill={fill}
            stroke={hi}
            strokeWidth="1.8"
          />
          {/* Curled Pointed Tail Filigree */}
          <path
            d="M100 132 C100 148 122 152 132 140 C138 132 130 124 124 130"
            fill="none"
            stroke={hi}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <polygon points="122,126 132,126 128,136" fill={hi} />
        </g>
      );
  }
}

export function GuideIllustration({
  id,
  size = 'card',
}: {
  id: GuideArtId;
  size?: 'card' | 'hero';
}) {
  const [failedId, setFailedId] = useState<GuideArtId | null>(null);
  const palette = PALETTES[id];
  const gradId = `guide-grad-${id}-${size}`;
  const isHero = size === 'hero';
  const imgUrl = GUIDE_IMAGE_URLS[id];

  if (imgUrl && failedId !== id) {
    return (
      <div
        className={`guide-art-stage is-photo ${isHero ? 'is-hero' : ''}`}
        style={
          {
            '--art-glow': palette.glow,
            '--art-glow-2': palette.glowSecondary,
          } as React.CSSProperties
        }
        aria-hidden="true"
      >
        <img
          key={imgUrl}
          src={imgUrl}
          alt=""
          className="guide-art-photo"
          loading={isHero ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailedId(id)}
        />
        <div className="guide-art-vignette" />
      </div>
    );
  }

  return (
    <div
      className={`guide-art-stage ${isHero ? 'is-hero' : ''}`}
      style={
        {
          '--art-glow': palette.glow,
          '--art-glow-2': palette.glowSecondary,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 200 200"
        className="guide-art-svg"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gradId} x1="100" y1="28" x2="100" y2="170" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.hi} />
            <stop offset="48%" stopColor={palette.mid} />
            <stop offset="100%" stopColor={palette.lo} />
          </linearGradient>
        </defs>

        {/* Intricate Arcane Astrolabe Circle matching reference card */}
        <g className={isHero ? 'guide-art-ring-spin' : undefined} opacity="0.58">
          <circle cx="100" cy="100" r="82" stroke={palette.accent} strokeWidth="0.9" opacity="0.65" />
          <circle
            cx="100"
            cy="100"
            r="75"
            stroke={palette.hi}
            strokeWidth="1.2"
            strokeDasharray="2 5"
            opacity="0.55"
          />
          <circle cx="100" cy="100" r="64" stroke={palette.accent} strokeWidth="0.7" opacity="0.45" />
          <polygon points="100,20 170,140 30,140" stroke={palette.accent} strokeWidth="0.65" opacity="0.34" />
          <polygon points="100,180 30,60 170,60" stroke={palette.accent} strokeWidth="0.65" opacity="0.34" />
          {/* Cardinal diamond ticks */}
          <polygon points="100,14 103,18 100,22 97,18" fill={palette.hi} opacity="0.75" />
          <polygon points="100,178 103,182 100,186 97,182" fill={palette.hi} opacity="0.75" />
          <polygon points="14,100 18,97 22,100 18,103" fill={palette.hi} opacity="0.75" />
          <polygon points="178,100 182,97 186,100 182,103" fill={palette.hi} opacity="0.75" />
        </g>

        {/* Subtle Ember Dust */}
        <circle cx="38" cy="48" r="1.8" fill={palette.hi} opacity="0.65" />
        <circle cx="164" cy="54" r="1.5" fill={palette.accent} opacity="0.55" />
        <circle cx="42" cy="154" r="1.6" fill={palette.accent} opacity="0.6" />
        <circle cx="162" cy="148" r="2" fill={palette.hi} opacity="0.7" />

        {/* Central Bespoke Emblem Illustration */}
        <MotifArtwork id={id} gradId={gradId} accent={palette.accent} hi={palette.hi} />
      </svg>
    </div>
  );
}
