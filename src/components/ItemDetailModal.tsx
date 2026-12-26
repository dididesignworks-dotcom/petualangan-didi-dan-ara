import React, { useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import type { ItemData } from '../types';
import { resolveItemImageUrl } from '../campaignAssets';
import { CornerFiligree, ItemGlyph, RuneCircleSvg } from './Ornaments';

interface ItemDetailModalProps {
  items: ItemData[];
  selectedItem: ItemData;
  assetUrls: Record<string, string>;
  /** Terisi bila item ini ada di tas pasangan: boleh dilihat, tidak bisa dipakai. */
  ownerName: string;
  mateName: string;
  /** Rekan yang bisa diberi (demo 3 pemain punya dua rekan). */
  mates?: { slot: string; name: string }[];
  canGive: boolean;
  closeLabel?: string;
  onSelectItem: (item: ItemData) => void;
  onUseItem: (item: ItemData) => void;
  onGiveItem: (item: ItemData, qty: number, to?: string) => Promise<void>;
  onClose: () => void;
}

export function ItemDetailModal({
  items,
  selectedItem,
  assetUrls,
  ownerName,
  mateName,
  mates = [],
  canGive,
  closeLabel = 'TUTUP',
  onSelectItem,
  onUseItem,
  onGiveItem,
  onClose,
}: ItemDetailModalProps) {
  const owned = Number(items.find((it) => it.id === selectedItem.id)?.qty ?? selectedItem.qty);
  const [giving, setGiving] = useState(0);
  const [busy, setBusy] = useState(false);
  const [giveTo, setGiveTo] = useState(mates[0]?.slot || '');
  useEffect(() => setGiving(0), [selectedItem.id]);
  const receiver = mates.find((m) => m.slot === giveTo)?.name || mateName;
  const hasStats = !/uang/i.test(selectedItem.category) && [selectedItem.stats.damageBar, selectedItem.stats.attackBar, selectedItem.stats.rangeBar].some((v) => v > 0);
  const imgUrl = resolveItemImageUrl(selectedItem, assetUrls);
  const rarityLabel =
    selectedItem.rarity === 'langka'
      ? 'LANGKA'
      : selectedItem.rarity === 'jarang'
        ? 'JARANG'
        : 'UMUM';

  const give = async () => {
    setBusy(true);
    await onGiveItem(selectedItem, giving, giveTo || undefined);
    setBusy(false);
  };

  const actionBar = giving ? (
    <div className="item-give">
      <p>
        Beri <strong>{selectedItem.shortName || selectedItem.name}</strong> ke {receiver}?
      </p>
      {mates.length > 1 && (
        <div className="item-actions">
          {mates.map((m) => (
            <button
              key={m.slot}
              type="button"
              className={giveTo === m.slot ? 'btn-gold' : 'btn-outline'}
              aria-pressed={giveTo === m.slot}
              onClick={() => setGiveTo(m.slot)}
            >
              <span>{m.name}</span>
            </button>
          ))}
        </div>
      )}
      {owned > 1 && (
        <div className="item-count">
          <button type="button" aria-label="Kurangi jumlah" disabled={giving <= 1} onClick={() => setGiving(giving - 1)}>
            −
          </button>
          <strong>
            {giving} dari {owned}
          </strong>
          <button type="button" aria-label="Tambah jumlah" disabled={giving >= owned} onClick={() => setGiving(giving + 1)}>
            +
          </button>
        </div>
      )}
      <div className="item-actions">
        <button type="button" className="btn-outline" disabled={busy} onClick={() => setGiving(0)}>
          <span>BATAL</span>
        </button>
        <button type="button" className="btn-gold" disabled={busy} onClick={() => void give()}>
          {busy ? 'MEMBERI…' : 'BERI'}
        </button>
      </div>
    </div>
  ) : (
    <div className="item-actions">
      <button type="button" className="btn-outline" onClick={onClose}>
        <span>{closeLabel}</span>
      </button>
      {!ownerName && canGive && (
        <button type="button" className="btn-outline" onClick={() => setGiving(1)}>
          <span>BERI</span>
        </button>
      )}
      {!ownerName && (
        <button type="button" className="btn-gold" onClick={() => onUseItem(selectedItem)}>
          PAKAI
        </button>
      )}
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="glass-panel"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 1120,
          maxHeight: '94dvh',
          margin: 'auto',
          padding: 0,
          overflowY: 'auto',
          overflowX: 'hidden',
          background:
            'radial-gradient(ellipse 55% 60% at 44% 52%, rgba(214,170,90,0.2), transparent 68%), #0B0907',
          border: '1px solid rgba(232, 207, 142, 0.34)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <CornerFiligree />

        {/* Desktop Layout: Tas Strip + Dominant Artwork Spotlight + Info */}
        <div className="item-modal-desktop">
          {/* Left Tas Strip with Real Item Illustrations */}
          <aside
            style={{
              borderRight: '1px solid rgba(232, 207, 142, 0.16)',
              padding: '20px 12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
              maxHeight: '88dvh',
              overflowY: 'auto',
            }}
          >
            <span className="font-cz" style={{ fontSize: 10, color: '#A89C86', letterSpacing: '0.18em' }}>
              {ownerName ? 'TASNYA' : 'TASMU'}
            </span>
            {items.map((it) => {
              const active = it.id === selectedItem.id;
              const thumbUrl = resolveItemImageUrl(it, assetUrls);
              return (
                <button
                  key={it.id}
                  type="button"
                  title={it.name}
                  onClick={() => onSelectItem(it)}
                  className={`inv-slot rarity-${it.rarity}`}
                  style={{
                    width: 64,
                    height: 64,
                    padding: 4,
                    flexShrink: 0,
                    boxShadow: active ? '0 0 0 1.5px #FFF3C9, 0 0 18px rgba(232,207,142,0.52)' : undefined,
                  }}
                >
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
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
                </button>
              );
            })}
          </aside>

          {/* Center Dominant Spotlight Pedestal */}
          <div
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px 18px 42px',
              borderRight: '1px solid rgba(232, 207, 142, 0.14)',
              overflow: 'hidden',
            }}
          >
            <div
              className="font-deco"
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 8,
                left: 20,
                fontSize: 150,
                color: 'rgba(232,207,142,0.055)',
                lineHeight: 1,
                pointerEvents: 'none',
              }}
            >
              I
            </div>

            <div
              style={{
                position: 'relative',
                width: '100%',
                maxWidth: 440,
                height: 440,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* Centered rotating rune circle */}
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
                <RuneCircleSvg size={400} opacity={0.36} />
              </div>

              {/* Spotlight cone */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  bottom: 26,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 280,
                  height: 340,
                  background:
                    'linear-gradient(180deg, rgba(232,207,142,0.03), rgba(232,207,142,0.22) 86%, rgba(255,243,201,0.42))',
                  clipPath: 'polygon(12% 0%, 88% 0%, 74% 100%, 26% 100%)',
                  pointerEvents: 'none',
                }}
              />

              {/* Dominant floating item illustration */}
              <div className="float-item" style={{ position: 'relative', zIndex: 2, textAlign: 'center', marginBottom: 14 }}>
                {imgUrl ? (
                  <img
                    src={imgUrl}
                    alt={selectedItem.name}
                    style={{
                      width: 'min(360px, 86%)',
                      height: 360,
                      objectFit: 'contain',
                      filter: 'drop-shadow(0 22px 32px rgba(0,0,0,0.88)) drop-shadow(0 0 26px rgba(232,207,142,0.26))',
                    }}
                  />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    <div style={{ color: '#E8CF8E', opacity: 0.95 }}>
                      <ItemGlyph icon={selectedItem.icon} size={86} />
                    </div>
                  </div>
                )}
              </div>

              {/* Pedestal ring */}
              <div
                style={{
                  position: 'absolute',
                  bottom: 10,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 310,
                  height: 44,
                  borderRadius: '50%',
                  border: '1px solid rgba(232, 207, 142, 0.58)',
                  background: 'radial-gradient(ellipse at center, rgba(255,243,201,0.36), transparent 72%)',
                  pointerEvents: 'none',
                }}
              />
            </div>

            <div
              className="font-cz"
              style={{
                position: 'absolute',
                left: 24,
                bottom: 16,
                fontSize: 11,
                color: '#8F8470',
                letterSpacing: '0.26em',
              }}
            >
              {selectedItem.latinName}
            </div>
          </div>

          {/* Right Info Column */}
          <div style={{ padding: '24px 30px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span
                    className="font-cz hex-clip-sm"
                    style={{
                      padding: '5px 16px',
                      fontSize: 10,
                      fontWeight: 700,
                      background:
                        selectedItem.rarity === 'jarang'
                          ? 'linear-gradient(180deg, #D5C2FF, #9A7BE6)'
                          : 'linear-gradient(180deg, #FBEBB5, #B8913F)',
                      color: '#1A140C',
                    }}
                  >
                    {rarityLabel}
                  </span>
                  <span style={{ color: '#E8CF8E', fontSize: 13, letterSpacing: 2 }}>
                    {'★'.repeat(selectedItem.stars)}
                    <span style={{ opacity: 0.25 }}>{'★'.repeat(5 - selectedItem.stars)}</span>
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Tutup detail item"
                  onClick={onClose}
                  style={{ background: 'none', border: 'none', color: '#E8CF8E', padding: 6 }}
                >
                  <X size={20} />
                </button>
              </div>

              <div>
                <h2 className="font-deco gold-text" style={{ margin: 0, fontSize: 26 }}>
                  {selectedItem.name.toUpperCase()}
                </h2>
                <div className="font-cz" style={{ fontSize: 10, color: '#A89C86', marginTop: 4, letterSpacing: '0.16em' }}>
                  {selectedItem.category}
                  {owned > 1 ? ` · ${owned} BUAH` : ''}
                  {ownerName ? ` · TAS ${ownerName.toUpperCase()}` : ''}
                </div>
              </div>

              <p className="font-lore" style={{ margin: 0, fontSize: 17, fontStyle: 'italic', lineHeight: 1.45, color: '#DED4BF' }}>
                “{selectedItem.lore}”
              </p>

              {hasStats && <h3 className="orn-divider">STATS</h3>}

              {hasStats && <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#A89C86' }}>Damage</span>
                    <strong>{selectedItem.stats.damage}</strong>
                  </div>
                  <div className="quest-track" style={{ marginTop: 5 }}>
                    <div className="quest-fill" style={{ width: `${selectedItem.stats.damageBar}%` }} />
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#A89C86' }}>Bonus serang</span>
                    <span>
                      <strong>{selectedItem.stats.attackBonus}</strong>{' '}
                      {selectedItem.stats.attackDelta && (
                        <span style={{ color: '#8FD16F', fontSize: 12 }}>▲{selectedItem.stats.attackDelta.replace('+', '')}</span>
                      )}
                    </span>
                  </div>
                  <div className="quest-track" style={{ marginTop: 5 }}>
                    <div className="quest-fill" style={{ width: `${selectedItem.stats.attackBar}%` }} />
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#A89C86' }}>Jarak</span>
                    <strong>{selectedItem.stats.range}</strong>
                  </div>
                  <div className="quest-track" style={{ marginTop: 5 }}>
                    <div className="quest-fill" style={{ width: `${selectedItem.stats.rangeBar}%` }} />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 2 }}>
                  <span style={{ color: '#A89C86' }}>Properti</span>
                  <span>{selectedItem.stats.properties}</span>
                </div>
              </div>}

              <h3 className="orn-divider">EFEK KHUSUS</h3>

              <div
                className="hair-box"
                style={{ padding: '11px 14px', display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, lineHeight: 1.45 }}
              >
                <Eye size={18} color="#E8CF8E" style={{ flexShrink: 0 }} />
                <span>{selectedItem.effect}</span>
              </div>
            </div>

            {actionBar}
          </div>
        </div>

        {/* Mobile Layout: Dominant Full-Color Item Showcase + Safe Non-Clipped Action Bar */}
        <div
          className="mobile-only-flex"
          style={{
            padding: '12px 18px 22px',
            flexDirection: 'column',
            gap: 12,
            textAlign: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              className="font-cz hex-clip-sm"
              style={{
                padding: '4px 14px',
                fontSize: 9.5,
                fontWeight: 700,
                background:
                  selectedItem.rarity === 'jarang'
                    ? 'linear-gradient(180deg, #D5C2FF, #9A7BE6)'
                    : 'linear-gradient(180deg, #FBEBB5, #B8913F)',
                color: '#1A140C',
              }}
            >
              {rarityLabel}
            </span>
            <button
              type="button"
              aria-label="Tutup"
              onClick={onClose}
              style={{ background: 'none', border: 'none', color: '#E8CF8E', padding: 6 }}
            >
              <X size={24} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                position: 'relative',
                width: 'min(86vw, 330px)',
                height: 'min(42dvh, 315px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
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
                <RuneCircleSvg size={285} opacity={0.34} />
              </div>
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  bottom: 18,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 220,
                  height: 240,
                  background: 'linear-gradient(180deg, rgba(232,207,142,0.04), rgba(232,207,142,0.28))',
                  clipPath: 'polygon(12% 0%, 88% 0%, 74% 100%, 26% 100%)',
                  pointerEvents: 'none',
                }}
              />
              <div className="float-item" style={{ position: 'relative', zIndex: 2, marginBottom: 8 }}>
                {imgUrl ? (
                  <img
                    src={imgUrl}
                    alt={selectedItem.name}
                    style={{
                      width: 'min(74vw, 275px)',
                      height: 'min(36dvh, 275px)',
                      objectFit: 'contain',
                      filter: 'drop-shadow(0 18px 26px rgba(0,0,0,0.88)) drop-shadow(0 0 22px rgba(232,207,142,0.28))',
                    }}
                  />
                ) : (
                  <div style={{ color: '#E8CF8E' }}>
                    <ItemGlyph icon={selectedItem.icon} size={74} />
                  </div>
                )}
              </div>
              <div
                style={{
                  position: 'absolute',
                  bottom: 6,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 240,
                  height: 32,
                  borderRadius: '50%',
                  border: '1px solid rgba(232,207,142,0.58)',
                  background: 'radial-gradient(ellipse at center, rgba(255,243,201,0.36), transparent 72%)',
                  pointerEvents: 'none',
                }}
              />
            </div>

            <div style={{ color: '#E8CF8E', fontSize: 14, letterSpacing: 3 }}>
              {'★'.repeat(selectedItem.stars)}
              <span style={{ opacity: 0.25 }}>{'★'.repeat(5 - selectedItem.stars)}</span>
            </div>

            <h2 className="font-deco gold-text" style={{ margin: 0, fontSize: 23, lineHeight: 1.15 }}>
              {selectedItem.name.toUpperCase()}
            </h2>

            {hasStats && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, width: '100%', marginTop: 2 }}>
              {[
                { val: selectedItem.stats.damageShort, lbl: 'Damage' },
                { val: selectedItem.stats.attackBonus, lbl: 'Akurasi' },
                { val: selectedItem.stats.rangeShort, lbl: 'Jarak' },
              ].map((t) => (
                <div key={t.lbl} className="hair-box" style={{ padding: '10px 6px' }}>
                  <div className="font-deco gold-text" style={{ fontSize: 17 }}>
                    {t.val}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#A89C86', marginTop: 3 }}>{t.lbl}</div>
                </div>
              ))}
            </div>}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12.5, color: '#DDD3BE', marginTop: 2 }}>
              <Eye size={15} color="#E8CF8E" style={{ flexShrink: 0 }} />
              <span>{selectedItem.effectShort || selectedItem.effect}</span>
            </div>
          </div>

          {actionBar}
        </div>
      </div>
    </div>
  );
}

