import React, { useState } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import type { CharacterData, RoomData } from '../types';
import { resolveHeroPortraitUrl, resolveMonsterImageUrl, resolveNpcImageUrl } from '../campaignAssets';

interface WorldAssetsViewProps {
  room: RoomData;
  characters: Partial<Record<'K1' | 'K2' | 'K3', CharacterData>>;
  assetUrls: Record<string, string>;
  onClose: () => void;
  asModal?: boolean;
}

type AssetFilter = 'all' | 'map' | 'monster' | 'tokoh';

export function WorldAssetsView({
  room,
  characters,
  assetUrls,
  onClose,
  asModal = true,
}: WorldAssetsViewProps) {
  const [filter, setFilter] = useState<AssetFilter>('all');

  const cards: {
    id: string;
    group: 'map' | 'monster' | 'tokoh';
    title: string;
    subtitle: string;
    badge: string;
    imageUrl?: string;
    hidden?: boolean;
    crimson?: boolean;
  }[] = [
    {
      id: 'world-map',
      group: 'map',
      title: 'World Map',
      subtitle: `${room.locations.length} lokasi`,
      badge: 'WORLD MAP',
      imageUrl: room.worldMapAssetId ? assetUrls[room.worldMapAssetId] : undefined,
    },
    ...room.locations.map((l) => ({
      id: `loc-${l.id}`,
      group: 'map' as const,
      title: l.name,
      subtitle: l.type.charAt(0).toUpperCase() + l.type.slice(1),
      badge: 'MAP KECIL',
      imageUrl: l.localMapAssetId ? assetUrls[l.localMapAssetId] : undefined,
    })),
    ...room.monsters.map((m) => ({
      id: `mon-${m.id}`,
      group: 'monster' as const,
      title: m.revealed ? m.name : '???',
      subtitle: m.revealed ? 'Sudah ditemui' : 'Belum ditemui',
      badge: 'MONSTER',
      imageUrl: (m.revealed && resolveMonsterImageUrl(m, assetUrls)) || undefined,
      hidden: !m.revealed,
      crimson: m.revealed,
    })),
    ...(['K1', 'K2', 'K3'] as const).filter((slot) => slot !== 'K3' || characters.K3).map((slot) => {
      const c = characters[slot];
      return {
        id: `char-${slot}`,
        group: 'tokoh' as const,
        title: c?.name || `Karakter ${slot.slice(1)}`,
        subtitle: c?.className || 'Petualang',
        badge: 'TOKOH',
        imageUrl: resolveHeroPortraitUrl(c, assetUrls, 'avatar') || undefined,
      };
    }),
    ...(room.npcs || []).map((n) => ({
      id: `npc-${n.id}`,
      group: 'tokoh' as const,
      title: n.name,
      subtitle: n.role || 'NPC',
      badge: 'NPC',
      imageUrl: resolveNpcImageUrl(n, assetUrls) || undefined,
    })),
  ];

  const visibleCards = filter === 'all' ? cards : cards.filter((c) => c.group === filter);

  const inner = (
    <div
      className="glass-panel"
      style={{
        width: '100%',
        maxWidth: asModal ? 920 : '100%',
        maxHeight: asModal ? '90dvh' : undefined,
        minHeight: asModal ? undefined : '100dvh',
        overflowY: 'auto',
        padding: '18px 18px 28px',
        background:
          'radial-gradient(ellipse 90% 30% at 50% 0%, rgba(214,170,90,0.16), transparent 70%), #0D0B09',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            aria-label="Kembali"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#E8CF8E', padding: 4 }}
          >
            <ChevronLeft size={24} />
          </button>
          <h2 className="font-deco gold-text" style={{ margin: 0, fontSize: 24 }}>
            ASET DUNIA
          </h2>
        </div>
        {asModal && (
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#E8CF8E', padding: 4 }}
          >
            <X size={22} />
          </button>
        )}
      </div>

      {/* Filter hexagon tabs matching Aset Dunia — HP.png */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
        {(
          [
            ['all', 'SEMUA'],
            ['map', 'MAP'],
            ['monster', 'MONSTER'],
            ['tokoh', 'TOKOH'],
          ] as const
        ).map(([id, label]) => {
          const active = filter === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className="font-cz hex-clip-sm"
              style={{
                height: 36,
                padding: '0 18px',
                border: 'none',
                fontSize: 11,
                fontWeight: 700,
                background: active
                  ? 'linear-gradient(180deg, #FBEBB5, #B8913F)'
                  : 'rgba(232,207,142,0.12)',
                color: active ? '#1A140C' : '#C9A45C',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Responsive gallery grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
          gap: 14,
        }}
      >
        {visibleCards.map((card) => (
          <article key={card.id} style={{ textAlign: 'center' }}>
            <div
              style={{
                aspectRatio: '1 / 1',
                border: card.crimson
                  ? '1.5px solid #D2553F'
                  : '1px solid rgba(232, 207, 142, 0.35)',
                background: card.imageUrl
                  ? `#14100C url(${card.imageUrl}) center/cover no-repeat`
                  : card.crimson
                    ? 'radial-gradient(circle, rgba(160,44,32,0.28), #140D0B 78%)'
                    : 'radial-gradient(circle, #1F1A14, #100D0A 78%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 8,
              }}
            >
              {card.hidden ? (
                <svg width="46" height="62" viewBox="0 0 46 62" fill="none" aria-hidden="true">
                  <circle cx="23" cy="20" r="12" fill="rgba(232,207,142,0.15)" />
                  <path d="M12 54L17 28H29L34 54H12Z" fill="rgba(232,207,142,0.15)" />
                </svg>
              ) : !card.imageUrl ? (
                <span
                  className="font-cz"
                  style={{
                    fontSize: 11,
                    color: card.crimson ? '#E89B8C' : '#9F9179',
                  }}
                >
                  {card.badge}
                </span>
              ) : null}
            </div>
            <div className="font-cz" style={{ fontSize: 13, color: '#EDE6D6', fontWeight: 700 }}>
              {card.title}
            </div>
            <div style={{ fontSize: 11, color: '#8F8470', marginTop: 2 }}>{card.subtitle}</div>
          </article>
        ))}
      </div>
    </div>
  );

  if (!asModal) return inner;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      {inner}
    </div>
  );
}
