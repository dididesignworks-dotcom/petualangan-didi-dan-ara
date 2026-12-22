import React, { useEffect, useRef, useState } from 'react';
import { attackBonus, attackSkills, classifySkill, healNotation, itemHeal } from '../../engine/skills.js';
import { resolveHeroPortraitUrl } from '../campaignAssets';
import type {
  CharacterData,
  CombatAction,
  CombatFxEvent,
  CombatState,
  PlayerSlot,
  RoomData,
} from '../types';
import { playSfx } from '../utils/soundFx';
import { OctagonAvatar } from './Ornaments';

/** Kondisi musuh dalam kata, supaya HP maksimalnya tetap rahasia. */
export function foeCondition(hp: number, hpMax: number): { label: string; color: string } {
  const ratio = hp / Math.max(1, hpMax);
  if (hp <= 0) return { label: 'TUMBANG', color: '#8F8470' };
  if (ratio > 0.99) return { label: 'SEGAR', color: '#8FD16F' };
  if (ratio > 0.6) return { label: 'LECET', color: '#D9D27A' };
  if (ratio > 0.3) return { label: 'TERLUKA', color: '#F0B06E' };
  return { label: 'SEKARAT', color: '#F08C6E' };
}

/**
 * Putar angka damage satu per satu. Antrean ditahan selama popup dadu terbuka
 * supaya angkanya tidak lewat di balik popup.
 */
export function useCombatFx(
  batch: RoomData['combatFx'],
  paused: boolean
): { fx: CombatFxEvent | null; busy: boolean } {
  const [current, setCurrent] = useState<CombatFxEvent | null>(null);
  const [queue, setQueue] = useState<CombatFxEvent[]>([]);
  const seenRef = useRef<string | null>(batch?.id || null);

  useEffect(() => {
    if (!batch?.id || seenRef.current === batch.id) return;
    seenRef.current = batch.id;
    setQueue((prev) => [...prev, ...batch.events]);
  }, [batch?.id]);

  useEffect(() => {
    if (paused || current || queue.length === 0) return;
    const [next, ...rest] = queue;
    setQueue(rest);
    setCurrent(next);
    playSfx(next.kind === 'heal' ? 'heal' : next.kind === 'miss' ? 'send' : next.crit ? 'crit' : 'slash');
  }, [paused, current, queue]);

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => setCurrent(null), 1250);
    return () => window.clearTimeout(timer);
  }, [current]);

  return { fx: current, busy: Boolean(current) || queue.length > 0 };
}

export function DamageFloat({ fx, size = 'md' }: { fx: CombatFxEvent | null; size?: 'md' | 'lg' }) {
  if (!fx) return null;
  const text = fx.kind === 'miss' ? 'MELESET' : fx.kind === 'heal' ? `+${fx.amount}` : `-${fx.amount}`;
  return (
    <span key={fx.id} className={`dmg-float is-${fx.kind} is-${size} ${fx.crit ? 'is-crit' : ''}`} aria-hidden="true">
      {text}
    </span>
  );
}

export function TurnOrderBar({
  combat,
  characters,
  assetUrls,
  activeSlot,
  fx,
}: {
  combat: CombatState;
  characters: Record<PlayerSlot, CharacterData>;
  assetUrls: Record<string, string>;
  activeSlot: PlayerSlot;
  fx: CombatFxEvent | null;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const activeKey = combat.phase === 'initiative' ? null : combat.order[combat.turnIndex]?.key;

  useEffect(() => {
    // Geser hanya daftar ini, jangan ikut menggulung halaman
    const list = listRef.current;
    const chip = list?.querySelector<HTMLElement>('.is-active');
    if (list && chip) list.scrollTo({ left: chip.offsetLeft - (list.clientWidth - chip.clientWidth) / 2, behavior: 'smooth' });
  }, [activeKey]);

  return (
    <div className="turn-bar" aria-label="Urutan giliran">
      <div className="turn-bar-head font-cz">
        <span>URUTAN GILIRAN</span>
        <span>{combat.phase === 'initiative' ? 'LEMPAR INISIATIF' : `RONDE ${combat.round}`}</span>
      </div>
      <ol className="turn-list" ref={listRef}>
        {combat.order.map((entry) => {
          const isActive = entry.key === activeKey;
          const foe = entry.kind === 'foe' ? combat.foes.find((f) => f.key === entry.key) : null;
          const char = entry.kind === 'player' ? characters[entry.key as PlayerSlot] : null;
          const down = foe ? foe.hp <= 0 : (char?.hp ?? 1) <= 0;
          const condition = foe ? foeCondition(foe.hp, foe.hpMax) : null;
          const tags = [
            combat.effects.dodge.includes(entry.key as PlayerSlot) && 'BERTAHAN',
            combat.effects.help.includes(entry.key as PlayerSlot) && 'ADV',
            combat.effects.sap[entry.key] && 'DIS',
          ].filter(Boolean);
          return (
            <li
              key={entry.key}
              className={`turn-chip ${isActive ? 'is-active' : ''} ${foe ? 'is-foe' : ''} ${down ? 'is-down' : ''}`}
              aria-current={isActive ? 'step' : undefined}
            >
              <OctagonAvatar
                size={40}
                src={
                  foe
                    ? foe.imageAssetId
                      ? assetUrls[foe.imageAssetId]
                      : undefined
                    : resolveHeroPortraitUrl(char, assetUrls, 'avatar')
                }
                fallback={foe ? foe.name.charAt(0) : entry.key}
                active={isActive}
              />
              <span className="turn-init font-cz" title="Inisiatif">
                {entry.init ?? '?'}
              </span>
              <span className="turn-name">
                {entry.name}
                {entry.key === activeSlot ? ' (kamu)' : ''}
              </span>
              <span className="turn-state font-cz" style={{ color: condition?.color || (down ? '#F08C6E' : '#DDD3BE') }}>
                {condition ? condition.label : down ? 'PINGSAN' : `HP ${char?.hp}/${char?.hpMax}`}
              </span>
              {tags.length > 0 && <span className="turn-tags font-cz">{tags.join(' · ')}</span>}
              {fx?.key === entry.key && <DamageFloat fx={fx} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface CombatActionPanelProps {
  room: RoomData;
  combat: CombatState;
  characters: Record<PlayerSlot, CharacterData>;
  /** Karakter yang boleh digerakkan perangkat ini. */
  controllable: PlayerSlot[];
  activeSlot: PlayerSlot;
  onAction: (slot: PlayerSlot, action: CombatAction) => Promise<void>;
}

export function CombatActionPanel({
  room,
  combat,
  characters,
  controllable,
  activeSlot,
  onAction,
}: CombatActionPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [targetKey, setTargetKey] = useState<string | null>(null);
  const [healChoice, setHealChoice] = useState<{ label: string; type: 'heal' | 'item'; id: string } | null>(null);
  const [freeText, setFreeText] = useState<string | null>(null);

  const entry = combat.order[combat.turnIndex];
  const turnSig = `${combat.id}:${combat.round}:${combat.turnIndex}`;
  useEffect(() => {
    setHealChoice(null);
    setFreeText(null);
    setError(null);
  }, [turnSig]);

  const run = async (slot: PlayerSlot, action: CombatAction) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onAction(slot, action);
      setHealChoice(null);
      setFreeText(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aksi gagal. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const ended = combat.phase === 'victory' || combat.phase === 'defeat';
  if (ended) {
    return (
      <div className="combat-panel is-waiting">
        <span className="font-cz combat-wait">
          {combat.phase === 'victory' ? 'MENANG! ' : 'KALIAN TUMBANG… '}
          {room.gmTyping ? 'GM MELANJUTKAN CERITA…' : ''}
        </span>
        {!room.gmTyping && (
          <button type="button" className="btn-gold combat-continue" disabled={busy} onClick={() => run(activeSlot, { type: 'finish' })}>
            LANJUTKAN CERITA
          </button>
        )}
        {error && <div className="combat-error">{error}</div>}
      </div>
    );
  }

  const waiting =
    combat.phase === 'initiative'
      ? `MENUNGGU INISIATIF ${Object.keys(combat.initiativeRequests)
          .map((s) => characters[s as PlayerSlot]?.name || s)
          .join(' & ')
          .toUpperCase()}…`
      : combat.phase === 'gm' && room.gmTyping
        ? 'GM SEDANG MENILAI AKSI…'
        : room.pendingRollRequest
          ? `${(characters[room.pendingRollRequest.player]?.name || room.pendingRollRequest.player).toUpperCase()} SEDANG MELEMPAR DADU…`
          : entry?.kind !== 'player' || !controllable.includes(entry.key as PlayerSlot)
            ? `GILIRAN ${(entry?.name || '').toUpperCase()}…`
            : null;
  if (waiting) {
    return (
      <div className="combat-panel is-waiting">
        <span className="font-cz combat-wait">{waiting}</span>
      </div>
    );
  }

  const slot = entry.key as PlayerSlot;
  const mate: PlayerSlot = slot === 'K1' ? 'K2' : 'K1';
  const char = characters[slot];
  const mateChar = characters[mate];
  if (!char) return null;
  const mateDown = (mateChar?.hp ?? 1) <= 0;

  const foes = combat.foes.filter((f) => f.hp > 0);
  const target = foes.find((f) => f.key === targetKey) || foes[0];
  const heals = char.skills.filter((sk) => classifySkill(sk) === 'heal');
  const healItems = room.items.filter(
    (it) =>
      itemHeal(it) &&
      it.qty > 0 &&
      // sebagian item di daftar dunia belum ditemukan pemain
      (it.equippedBy || [char, mateChar].some((c) => c?.inventoryIds?.includes(it.id)))
  );
  const isHurt = (c?: CharacterData) => Boolean(c && c.hp < c.hpMax);
  const anyoneHurt = isHurt(char) || isHurt(mateChar);

  if (freeText !== null) {
    return (
      <form
        className="combat-panel"
        onSubmit={(e) => {
          e.preventDefault();
          if (freeText.trim()) run(slot, { type: 'free', text: freeText.trim() });
        }}
      >
        <div className="combat-head font-cz">AKSI BEBAS · GM AKAN MENILAI</div>
        <input
          className="gold-input"
          autoFocus
          value={freeText}
          maxLength={600}
          onChange={(e) => setFreeText(e.target.value)}
          placeholder="Contoh: menenangkannya dengan Kue Bulan Madu"
        />
        <div className="combat-row">
          <button type="button" className="combat-btn" disabled={busy} onClick={() => setFreeText(null)}>
            <strong>Batal</strong>
          </button>
          <button type="submit" className="combat-btn is-attack" disabled={busy || !freeText.trim()}>
            <strong>{busy ? 'GM menilai…' : 'Coba lakukan'}</strong>
          </button>
        </div>
        {error && <div className="combat-error">{error}</div>}
      </form>
    );
  }

  if (healChoice) {
    const options: [PlayerSlot, CharacterData | undefined][] = [
      [slot, char],
      [mate, mateChar],
    ];
    return (
      <div className="combat-panel">
        <div className="combat-head font-cz">{healChoice.label.toUpperCase()} · PULIHKAN SIAPA?</div>
        <div className="combat-row">
          {options.map(([s, c]) => (
            <button
              key={s}
              type="button"
              className="combat-btn is-heal"
              disabled={busy || !isHurt(c)}
              onClick={() =>
                run(
                  slot,
                  healChoice.type === 'heal'
                    ? { type: 'heal', skillId: healChoice.id, targetKey: s }
                    : { type: 'item', itemId: healChoice.id, targetKey: s }
                )
              }
            >
              <strong>{s === slot ? 'Diri sendiri' : c?.name || s}</strong>
              <span>
                HP {c?.hp ?? 0}/{c?.hpMax ?? 0}
              </span>
            </button>
          ))}
          <button type="button" className="combat-btn" disabled={busy} onClick={() => setHealChoice(null)}>
            <strong>Batal</strong>
          </button>
        </div>
        {error && <div className="combat-error">{error}</div>}
      </div>
    );
  }

  return (
    <div className="combat-panel">
      <div className="combat-head font-cz">
        {slot === activeSlot ? 'GILIRANMU' : `GILIRAN ${char.name.toUpperCase()}`} · PILIH AKSI
      </div>
      {foes.length > 1 && (
        <div className="combat-targets" role="radiogroup" aria-label="Pilih target">
          {foes.map((f) => (
            <button
              key={f.key}
              type="button"
              role="radio"
              aria-checked={f.key === target?.key}
              className={`combat-target ${f.key === target?.key ? 'is-picked' : ''}`}
              onClick={() => setTargetKey(f.key)}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      <div className="combat-grid">
        {attackSkills(char).map((sk) => {
          const bonus = attackBonus(char, sk);
          return (
            <button
              key={sk.id}
              type="button"
              className="combat-btn is-attack"
              disabled={busy || sk.uses === 0 || !target}
              onClick={() => target && run(slot, { type: 'attack', skillId: sk.id, targetKey: target.key })}
            >
              <strong>
                {sk.icon} {sk.name}
              </strong>
              <span>
                D20{bonus >= 0 ? `+${bonus}` : bonus} · {sk.damage}
                {sk.uses >= 0 ? ` · ${sk.uses}×` : ''}
              </span>
            </button>
          );
        })}
        {heals.map((sk) => (
          <button
            key={sk.id}
            type="button"
            className="combat-btn is-heal"
            disabled={busy || sk.uses === 0 || !anyoneHurt}
            onClick={() => setHealChoice({ label: sk.name, type: 'heal', id: sk.id })}
          >
            <strong>
              {sk.icon} {sk.name}
            </strong>
            <span>{healNotation(sk) ? `+${healNotation(sk)} HP · ${sk.uses < 0 ? '∞' : `${sk.uses}×`}` : `Kolam ${sk.uses} HP`}</span>
          </button>
        ))}
        {healItems.map((it) => (
          <button
            key={it.id}
            type="button"
            className="combat-btn is-heal"
            disabled={busy || !anyoneHurt}
            onClick={() => setHealChoice({ label: it.name, type: 'item', id: it.id })}
          >
            <strong>✚ {it.name}</strong>
            <span>
              {itemHeal(it) === 'full' ? 'HP penuh' : `+${itemHeal(it)} HP`} · {it.qty}×
            </span>
          </button>
        ))}
        {mateDown ? (
          <button type="button" className="combat-btn is-heal" disabled={busy} onClick={() => run(slot, { type: 'revive' })}>
            <strong>Bangunkan rekan</strong>
            <span>D20 · Bijak, target 10</span>
          </button>
        ) : (
          <button type="button" className="combat-btn" disabled={busy} onClick={() => run(slot, { type: 'help' })}>
            <strong>Bantu rekan</strong>
            <span>Serangannya Advantage</span>
          </button>
        )}
        <button type="button" className="combat-btn" disabled={busy} onClick={() => run(slot, { type: 'dodge' })}>
          <strong>Bertahan</strong>
          <span>Musuh Disadvantage</span>
        </button>
        <button type="button" className="combat-btn" disabled={busy} onClick={() => setFreeText('')}>
          <strong>Aksi bebas</strong>
          <span>Tulis idemu sendiri</span>
        </button>
        <button type="button" className="combat-btn" disabled={busy} onClick={() => run(slot, { type: 'end' })}>
          <strong>Akhiri giliran</strong>
          <span>Lewati tanpa aksi</span>
        </button>
      </div>
      {error && <div className="combat-error">{error}</div>}
    </div>
  );
}
