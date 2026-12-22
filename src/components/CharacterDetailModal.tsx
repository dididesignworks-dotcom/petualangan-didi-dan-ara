import React from 'react';
import { Footprints, Shield, X } from 'lucide-react';
import {
  STAT_KEYS,
  statModifier,
  type CharacterData,
  type CharacterSkill,
  type ItemData,
  type PlayerSlot,
} from '../types';
import { resolveHeroPortraitUrl, resolveItemImageUrl } from '../campaignAssets';
import {
  CornerFiligree,
  ItemGlyph,
  OctagonAvatar,
  RadarChart6,
  RuneCircleSvg,
} from './Ornaments';

interface CharacterDetailModalProps {
  characters: Record<PlayerSlot, CharacterData>;
  items: ItemData[];
  selectedSlot: PlayerSlot;
  activeSlot: PlayerSlot;
  activeTurn: PlayerSlot;
  canSwitchSlot: boolean;
  canEditSlot: (slot: PlayerSlot) => boolean;
  assetUrls: Record<string, string>;
  onSelectSlot: (slot: PlayerSlot) => void;
  onControlSlot: (slot: PlayerSlot) => void;
  onEditCharacter: (slot: PlayerSlot) => void;
  onOpenSkill: (skill: CharacterSkill) => void;
  onOpenItem: (item: ItemData) => void;
  onClose: () => void;
}

interface EquipSlotDef {
  id: string;
  label: string;
  placeholderIcon: string;
  item: ItemData | null;
}

export function CharacterDetailModal({
  characters,
  items,
  selectedSlot,
  activeSlot,
  activeTurn,
  canSwitchSlot,
  canEditSlot,
  assetUrls,
  onSelectSlot,
  onControlSlot,
  onEditCharacter,
  onOpenSkill,
  onOpenItem,
  onClose,
}: CharacterDetailModalProps) {
  const ch = characters[selectedSlot];
  if (!ch) return null;

  const portraitUrl = resolveHeroPortraitUrl(ch, assetUrls, 'full');
  const hpPct = Math.max(0, Math.min(100, (ch.hp / Math.max(1, ch.hpMax)) * 100));
  const isTurn = activeTurn === selectedSlot;
  const isControlled = activeSlot === selectedSlot;
  const editable = canEditSlot(selectedSlot);

  // Map character's equipped / carried items into 6 classic MMORPG paper-doll slots
  const ownedItems = items.filter(
    (it) => it.equippedBy === selectedSlot || ch.inventoryIds?.includes(it.id)
  );
  const findSlotItem = (
    matchFn: (it: ItemData) => boolean,
    preferEquipped = true
  ): ItemData | null => {
    if (preferEquipped) {
      const exact = items.find((it) => it.equippedBy === selectedSlot && matchFn(it));
      if (exact) return exact;
    }
    return ownedItems.find(matchFn) || null;
  };

  const leftEquipSlots: EquipSlotDef[] = [
    {
      id: 'weapon',
      label: 'SENJATA',
      placeholderIcon: 'bow',
      item: findSlotItem((it) => /senjata/i.test(it.category) || it.icon === 'bow' || it.icon === 'sword' || it.icon === 'staff'),
    },
    {
      id: 'sub',
      label: 'AMUNISI',
      placeholderIcon: 'arrows',
      item: findSlotItem((it) => /amunisi/i.test(it.category) || it.icon === 'arrows'),
    },
    {
      id: 'armor',
      label: 'ZIRAH',
      placeholderIcon: 'shield',
      item: findSlotItem((it) => /zirah|armor|jubah/i.test(it.category)),
    },
  ];

  const rightEquipSlots: EquipSlotDef[] = [
    {
      id: 'ring',
      label: 'AKSESORI',
      placeholderIcon: 'ring',
      item: findSlotItem((it) => /aksesori|cincin/i.test(it.category) || it.icon === 'ring'),
    },
    {
      id: 'potion',
      label: 'RAMUAN',
      placeholderIcon: 'potion',
      item: findSlotItem((it) => /konsumsi|ramuan/i.test(it.category) || it.icon === 'potion', false),
    },
    {
      id: 'relic',
      label: 'RELIK',
      placeholderIcon: 'relic',
      item: findSlotItem((it) => /relik|jimat/i.test(it.category)),
    },
  ];

  const renderEquipSlot = (slotDef: EquipSlotDef) => {
    const it = slotDef.item;
    const itemImg = it ? resolveItemImageUrl(it, assetUrls) : '';
    return (
      <div
        key={slotDef.id}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 5,
          width: 72,
        }}
      >
        {it ? (
          <button
            type="button"
            title={`${it.name} — klik untuk detail item`}
            onClick={() => onOpenItem(it)}
            className={`inv-slot rarity-${it.rarity}`}
            style={{ width: 66, height: 66, padding: 4 }}
          >
            {itemImg ? (
              <img
                src={itemImg}
                alt={it.name}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.75))',
                }}
              />
            ) : (
              <ItemGlyph icon={it.icon} size={26} />
            )}
            {it.qty > 1 && (
              <span
                style={{
                  position: 'absolute',
                  right: 4,
                  bottom: 2,
                  fontSize: 10,
                  fontWeight: 700,
                  color: '#FFF',
                  textShadow: '0 1px 2px #000',
                }}
              >
                {it.qty}
              </span>
            )}
          </button>
        ) : (
          <div
            className="inv-slot empty-slot"
            title={`${slotDef.label} kosong`}
            style={{ width: 64, height: 64, opacity: 0.45 }}
          >
            <ItemGlyph icon={slotDef.placeholderIcon} size={20} />
          </div>
        )}
        <span
          className="font-cz"
          style={{
            fontSize: 8.5,
            letterSpacing: '0.12em',
            color: it ? '#E8CF8E' : '#7C705E',
            textAlign: 'center',
          }}
        >
          {slotDef.label}
        </span>
      </div>
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="glass-panel"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 1180,
          maxHeight: '92dvh',
          margin: 'auto',
          padding: 0,
          overflowY: 'auto',
          overflowX: 'hidden',
          background:
            'radial-gradient(ellipse 42% 58% at 34% 52%, rgba(214,170,90,0.16), transparent 68%), #0B0907',
          border: '1px solid rgba(232, 207, 142, 0.34)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <CornerFiligree />

        <div className="char-modal-desktop">
          {/* Far-Left Party Switcher Rail */}
          <aside
            className="desktop-flex"
            style={{
              borderRight: '1px solid rgba(232, 207, 142, 0.16)',
              padding: '22px 10px',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 14,
            }}
          >
            <span className="font-cz" style={{ fontSize: 10, color: '#A89C86', letterSpacing: '0.16em' }}>
              PARTY
            </span>
            {(['K1', 'K2'] as const).map((sl) => {
              const member = characters[sl];
              if (!member) return null;
              const isSelected = sl === selectedSlot;
              return (
                <button
                  key={sl}
                  type="button"
                  onClick={() => onSelectSlot(sl)}
                  title={member.name}
                  style={{
                    background: isSelected ? 'rgba(232,207,142,0.16)' : 'transparent',
                    border: isSelected
                      ? '1px solid rgba(255,243,201,0.65)'
                      : '1px solid rgba(232,207,142,0.2)',
                    padding: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 5,
                    width: 68,
                  }}
                >
                  <OctagonAvatar
                    size={46}
                    src={resolveHeroPortraitUrl(member, assetUrls, 'avatar')}
                    fallback={sl}
                    active={isSelected}
                  />
                  <span
                    className="font-cz"
                    style={{
                      fontSize: 9,
                      color: isSelected ? '#FFF3C9' : '#A89C86',
                    }}
                  >
                    {sl}
                  </span>
                </button>
              );
            })}
          </aside>

          {/* LEFT STAGE: Pure Full-Body Hero + Flanking Equipped Item Slots */}
          <div
            style={{
              position: 'relative',
              padding: '24px 20px 26px',
              borderRight: '1px solid rgba(232, 207, 142, 0.14)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 590,
              overflow: 'hidden',
            }}
          >
            {/* Large Class Watermark */}
            <div
              className="font-deco"
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 18,
                left: '50%',
                transform: 'translateX(-50%)',
                fontSize: 84,
                color: 'rgba(232,207,142,0.055)',
                letterSpacing: '0.1em',
                whiteSpace: 'nowrap',
                pointerEvents: 'none',
                userSelect: 'none',
              }}
            >
              {ch.className.toUpperCase()}
            </div>

            {/* Subtle top label */}
            <div style={{ position: 'relative', zIndex: 3, textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <span className="font-cz" style={{ fontSize: 10, color: '#C9A45C', letterSpacing: '0.18em' }}>
                  {ch.race.toUpperCase()} · {ch.className.toUpperCase()} · LV {ch.level}
                </span>
                {isTurn && (
                  <span
                    className="font-cz"
                    style={{
                      fontSize: 9,
                      padding: '2px 7px',
                      background: 'rgba(232,207,142,0.18)',
                      border: '1px solid rgba(232,207,142,0.55)',
                      color: '#FFF3C9',
                    }}
                  >
                    GILIRANMU
                  </span>
                )}
              </div>
              <h2 className="font-deco gold-text" style={{ margin: '4px 0 0', fontSize: 28 }}>
                {ch.name.toUpperCase()}
              </h2>
            </div>

            {/* Paper-Doll Stage: Left Equip Slots | Full-Body Hero | Right Equip Slots */}
            <div
              style={{
                position: 'relative',
                width: '100%',
                flex: 1,
                display: 'grid',
                gridTemplateColumns: '76px minmax(0, 1fr) 76px',
                alignItems: 'center',
                gap: 8,
                marginTop: 8,
              }}
            >
              {/* Left 3 Equipped Items */}
              <div style={{ position: 'relative', zIndex: 4, display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
                {leftEquipSlots.map(renderEquipSlot)}
              </div>

              {/* Center Full-Body Hero on Glowing Pedestal */}
              <div
                style={{
                  position: 'relative',
                  height: 440,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {/* Rotating Rune Circle */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                  }}
                >
                  <RuneCircleSvg size={340} opacity={0.3} />
                </div>

                {/* Soft vertical spotlight from pedestal */}
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    bottom: 24,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: 210,
                    height: 330,
                    background:
                      'linear-gradient(180deg, rgba(232,207,142,0.02), rgba(232,207,142,0.16) 86%, rgba(255,243,201,0.34))',
                    clipPath: 'polygon(14% 0%, 86% 0%, 74% 100%, 26% 100%)',
                    pointerEvents: 'none',
                  }}
                />

                {/* Full-body Hero Image or Silhouette Frame */}
                {portraitUrl ? (
                  <img
                    src={portraitUrl}
                    alt={ch.name}
                    className="float-item"
                    style={{
                      position: 'relative',
                      zIndex: 3,
                      maxWidth: '92%',
                      maxHeight: 390,
                      objectFit: 'contain',
                      filter: 'drop-shadow(0 20px 26px rgba(0,0,0,0.85))',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 3,
                      width: 196,
                      height: 310,
                      border: '1px dashed rgba(232,207,142,0.32)',
                      background: 'radial-gradient(ellipse at 50% 35%, rgba(232,207,142,0.08), rgba(14,11,9,0.55) 75%)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 12,
                      padding: 16,
                      textAlign: 'center',
                    }}
                  >
                    <svg width="78" height="146" viewBox="0 0 80 150" fill="none" aria-hidden="true" style={{ opacity: 0.35 }}>
                      <circle cx="40" cy="24" r="14" stroke="#E8CF8E" strokeWidth="1.5" />
                      <path d="M18 58C18 46 28 42 40 42C52 42 62 46 62 58L68 106L55 106L52 146H28L25 106L12 106L18 58Z" stroke="#E8CF8E" strokeWidth="1.5" />
                    </svg>
                    <div className="font-cz" style={{ fontSize: 10, color: '#C9A45C', letterSpacing: '0.14em' }}>
                      HERO FULL BODY
                    </div>
                    <div style={{ fontSize: 11, color: '#8F8470' }}>
                      Upload potret 3:4 di Ubah Karakter
                    </div>
                  </div>
                )}

                {/* Glowing Pedestal Base */}
                <div
                  style={{
                    position: 'absolute',
                    bottom: 8,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: 240,
                    height: 36,
                    borderRadius: '50%',
                    border: '1px solid rgba(232,207,142,0.55)',
                    background: 'radial-gradient(ellipse at center, rgba(255,243,201,0.32), transparent 72%)',
                    pointerEvents: 'none',
                  }}
                />
              </div>

              {/* Right 3 Equipped Items */}
              <div style={{ position: 'relative', zIndex: 4, display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
                {rightEquipSlots.map(renderEquipSlot)}
              </div>
            </div>

            <div style={{ position: 'relative', zIndex: 3, fontSize: 11, color: '#8F8470', marginTop: 6 }}>
              Klik slot item terpasang untuk melihat detail
            </div>
          </div>

          {/* RIGHT COLUMN: HP/AC + STATS & RADAR + SKILLS + LORE + ACTIONS */}
          <div style={{ padding: '22px 26px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Top Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="font-cz" style={{ fontSize: 11, color: '#C9A45C', letterSpacing: '0.18em' }}>
                  STATUS &amp; ATRIBUT · {selectedSlot}
                </span>
                <button
                  type="button"
                  aria-label="Tutup detail karakter"
                  onClick={onClose}
                  style={{ background: 'none', border: 'none', color: '#E8CF8E', padding: 6 }}
                >
                  <X size={20} />
                </button>
              </div>

              {/* Combat Vitals Strip: HP bar + AC + Speed + Status */}
              <div className="hair-box" style={{ padding: '12px 14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, color: '#DDD3BE' }}>
                    HP <strong style={{ color: '#FFF3C9', fontSize: 15 }}>{ch.hp}</strong> / {ch.hpMax}
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 14, fontSize: 12, color: '#DDD3BE' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Shield size={13} color="#E8CF8E" /> AC <strong>{ch.ac}</strong>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Footprints size={13} color="#E8CF8E" /> {ch.speed || '9 m'}
                    </span>
                    {ch.status && (
                      <span className="font-cz" style={{ fontSize: 10, color: '#E8CF8E' }}>
                        · {ch.status.toUpperCase()}
                      </span>
                    )}
                  </div>
                </div>
                <div className="hp-track" style={{ height: 8 }}>
                  <div className="hp-fill" style={{ width: `${hpPct}%` }} />
                </div>
              </div>

              {/* STATS (Radar Chart + 6 Stat Tiles side-by-side) */}
              <div>
                <h3 className="orn-divider" style={{ marginBottom: 10 }}>
                  STATS
                </h3>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '172px minmax(0, 1fr)',
                    gap: 14,
                    alignItems: 'center',
                  }}
                >
                  <RadarChart6 stats={ch.stats} size={172} />
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {STAT_KEYS.map(({ key, label }) => {
                      const val = ch.stats[key];
                      const mod = statModifier(val);
                      return (
                        <div
                          key={key}
                          className="hair-box"
                          style={{ padding: '9px 6px', textAlign: 'center' }}
                        >
                          <div className="font-cz" style={{ fontSize: 9, color: '#A89C86' }}>
                            {label}
                          </div>
                          <div className="font-deco gold-text" style={{ fontSize: 20, marginTop: 2 }}>
                            {val}
                          </div>
                          <div style={{ fontSize: 11, color: mod >= 0 ? '#8FD16F' : '#F08C6E' }}>
                            {mod >= 0 ? `+${mod}` : mod}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* SKILL & MANTRA (2-col compact grid) */}
              <div>
                <h3 className="orn-divider" style={{ marginBottom: 10 }}>
                  SKILL &amp; MANTRA
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {(ch.skills || []).map((sk) => {
                    const bg =
                      sk.accent === 'purple'
                        ? 'radial-gradient(circle, #6042B4, #241845)'
                        : sk.accent === 'crimson'
                          ? 'radial-gradient(circle, #BA442A, #3A150E)'
                          : sk.accent === 'blue'
                            ? 'radial-gradient(circle, #356CA3, #15253A)'
                            : 'radial-gradient(circle, #8B7340, #2A2316)';
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        className="hair-box"
                        onClick={() => onOpenSkill(sk)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '8px 10px',
                          textAlign: 'left',
                          color: '#EDE6D6',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span
                            style={{
                              width: 28,
                              height: 28,
                              flexShrink: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
                              background: bg,
                              color: '#FFF3C9',
                              fontSize: 13,
                            }}
                          >
                            {sk.icon}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {sk.name}
                            </div>
                            <div style={{ fontSize: 10.5, color: '#A89C86', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {sk.damage}
                            </div>
                          </div>
                        </div>
                        <span style={{ fontSize: 11, color: '#E8CF8E', flexShrink: 0 }}>
                          {sk.uses < 0 ? '∞' : `${sk.uses}/${sk.usesMax}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PROFIL (Latar Belakang & Kepribadian) */}
              <div>
                <h3 className="orn-divider" style={{ marginBottom: 8 }}>
                  LATAR BELAKANG &amp; KEPRIBADIAN
                </h3>
                <p className="font-lore" style={{ margin: '0 0 6px', fontSize: 16, lineHeight: 1.45, color: '#E2D8C4' }}>
                  {ch.background || 'Belum ada catatan latar belakang karakter.'}
                </p>
                {ch.personality && (
                  <div style={{ fontSize: 12, color: '#A89C86' }}>
                    <strong className="font-cz" style={{ fontSize: 10, color: '#C9A45C' }}>SIFAT: </strong>
                    {ch.personality}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 4 }}>
              <button type="button" className="btn-outline" style={{ flex: 1, height: 46 }} onClick={onClose}>
                <span>TUTUP</span>
              </button>
              {canSwitchSlot && !isControlled && (
                <button
                  type="button"
                  className="btn-outline"
                  style={{ flex: 1, height: 46 }}
                  onClick={() => {
                    onControlSlot(selectedSlot);
                    onClose();
                  }}
                >
                  <span>KENDALIKAN {selectedSlot}</span>
                </button>
              )}
              {editable && (
                <button
                  type="button"
                  className="btn-gold"
                  style={{ flex: 1, height: 46 }}
                  onClick={() => {
                    onEditCharacter(selectedSlot);
                    onClose();
                  }}
                >
                  UBAH KARAKTER
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
