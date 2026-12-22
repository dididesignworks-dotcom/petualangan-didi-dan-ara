import React, { useEffect, useState } from 'react';
import { bagOf } from '../../engine/items.js';
import { resolveItemImageUrl } from '../campaignAssets';
import type { CharacterData, ItemData, PlayerSlot } from '../types';
import { ItemGlyph } from './Ornaments';

const MIN_SLOTS = 8;

/** Tas per karakter. Tas pasangan boleh dilihat, tapi isinya tidak bisa dipakai. */
export function BagPanel({
  items,
  characters,
  activeSlot,
  assetUrls,
  large,
  onOpen,
}: {
  items: ItemData[];
  characters: Record<PlayerSlot, CharacterData>;
  activeSlot: PlayerSlot;
  assetUrls: Record<string, string>;
  /** Kartu besar dengan nama, untuk layar HP. */
  large?: boolean;
  onOpen: (item: ItemData) => void;
}) {
  const mate: PlayerSlot = activeSlot === 'K1' ? 'K2' : 'K1';
  const [owner, setOwner] = useState<PlayerSlot>(activeSlot);
  useEffect(() => setOwner(activeSlot), [activeSlot]);

  const bag = bagOf(items, owner);
  const blanks = large ? 0 : Math.max(0, (bag.length > MIN_SLOTS ? Math.ceil(bag.length / 4) * 4 : MIN_SLOTS) - bag.length);
  const mateName = characters[mate]?.name || mate;

  return (
    <div className={`bag ${large ? 'is-large' : ''}`}>
      <div className="bag-tabs" role="tablist" aria-label="Pemilik tas">
        {([activeSlot, mate] as const).map((slot) => (
          <button key={slot} type="button" role="tab" aria-selected={owner === slot} className="font-cz" onClick={() => setOwner(slot)}>
            <span>{slot === activeSlot ? 'MILIKKU' : mateName.toUpperCase()}</span>
            <small>{bagOf(items, slot).length}</small>
          </button>
        ))}
      </div>

      {bag.length === 0 ? (
        <p className="bag-empty">{owner === activeSlot ? 'Tasmu masih kosong.' : 'Tasnya masih kosong.'}</p>
      ) : (
        <div className="bag-grid">
          {bag.map((it) => {
            const art = resolveItemImageUrl(it, assetUrls);
            return (
              <button key={it.id} type="button" title={it.name} className={`inv-slot rarity-${it.rarity}`} onClick={() => onOpen(it)}>
                <span className="bag-art">{art ? <img src={art} alt={large ? '' : it.name} /> : <ItemGlyph icon={it.icon} size={large ? 46 : 24} />}</span>
                {large && <span className="bag-name font-cz">{it.shortName || it.name}</span>}
                {it.qty > 1 && <span className="bag-qty">{it.qty}</span>}
              </button>
            );
          })}
          {Array.from({ length: blanks }, (_, i) => (
            <div key={`kosong-${i}`} className="inv-slot empty-slot" />
          ))}
        </div>
      )}
      {owner === mate && <p className="bag-note">Tas pasanganmu, hanya bisa dilihat.</p>}
    </div>
  );
}
