import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cellName, distance, moveOptions, pathTo, provokedBy, rangeCheck, teleportCells } from '../../engine/grid.js';
import {
  attackBonus,
  attackSkills,
  classifySkill,
  hasCunningAction,
  healNotation,
  itemHeal,
  itemIsBonus,
  skillRule,
  type SkillRule,
} from '../../engine/skills.js';
import { resolveHeroPortraitUrl, resolveMonsterImageUrl } from '../campaignAssets';
import type {
  CharacterData,
  CharacterSkill,
  CombatAction,
  CombatFoe,
  CombatFxEvent,
  CombatState,
  GridCell,
  PlayerSlot,
  RoomData,
  VoiceClip,
} from '../types';
import { playSfx, type SfxKind } from '../utils/soundFx';
import { OctagonAvatar } from './Ornaments';
import { VoiceAttachment, VoiceButton } from './VoiceNote';

/** Kondisi musuh dalam kata, supaya HP maksimalnya tetap rahasia. */
export function foeCondition(hp: number, hpMax: number): { label: string; color: string } {
  const ratio = hp / Math.max(1, hpMax);
  if (hp <= 0) return { label: 'TUMBANG', color: '#8F8470' };
  if (ratio > 0.99) return { label: 'SEGAR', color: '#8FD16F' };
  if (ratio > 0.6) return { label: 'LECET', color: '#D9D27A' };
  if (ratio > 0.3) return { label: 'TERLUKA', color: '#F0B06E' };
  return { label: 'SEKARAT', color: '#F08C6E' };
}

const FX_SOUND: Partial<Record<CombatFxEvent['kind'], SfxKind>> = { heal: 'heal', miss: 'send', block: 'send', hex: 'stunned' };
const FX_WORD: Partial<Record<CombatFxEvent['kind'], string>> = { miss: 'MELESET', block: 'BERTAHAN', hex: 'KENA EFEK' };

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
    playSfx(FX_SOUND[next.kind] || (next.crit ? 'crit' : 'slash'));
  }, [paused, current, queue]);

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => setCurrent(null), 1250);
    return () => window.clearTimeout(timer);
  }, [current]);

  return { fx: current, busy: Boolean(current) || queue.length > 0 };
}

export function DamageFloat({ fx }: { fx: CombatFxEvent | null }) {
  if (!fx) return null;
  const text = FX_WORD[fx.kind] || (fx.kind === 'heal' ? `+${fx.amount}` : `-${fx.amount}`);
  return (
    <span key={fx.id} className={`dmg-float is-${fx.kind} ${fx.crit ? 'is-crit' : ''}`} aria-hidden="true">
      {text}
    </span>
  );
}

const CALM_LABEL: Record<NonNullable<CombatFoe['calm']>, { label: string; color: string }> = {
  damai: { label: 'BERDAMAI', color: '#8FD16F' },
  kawan: { label: 'KAWAN', color: '#8FD16F' },
  kabur: { label: 'KABUR', color: '#A89C86' },
};

export function TurnOrderBar({
  combat,
  characters,
  assetUrls,
  activeSlot,
  onInspect,
}: {
  combat: CombatState;
  characters: Record<PlayerSlot, CharacterData>;
  assetUrls: Record<string, string>;
  activeSlot: PlayerSlot;
  /** Buka detail monster (stat dan skill). */
  onInspect: (monsterId: string) => void;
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
          const condition = foe ? (foe.calm ? CALM_LABEL[foe.calm] : foeCondition(foe.hp, foe.hpMax)) : null;
          const tags = [
            combat.effects.dodge.includes(entry.key as PlayerSlot) && 'BERTAHAN',
            combat.effects.help.includes(entry.key as PlayerSlot) && 'ADV',
            combat.effects.shaken.includes(entry.key as PlayerSlot) && 'GOYAH',
            combat.effects.rooted.includes(entry.key as PlayerSlot) && 'TERJERAT',
            combat.effects.sap[entry.key] && 'DIS',
            combat.effects.slow[entry.key] && 'LAMBAT',
          ].filter(Boolean);
          return (
            <li
              key={entry.key}
              className={`turn-chip ${isActive ? 'is-active' : ''} ${foe ? 'is-foe' : ''} ${down ? 'is-down' : ''}`}
              aria-current={isActive ? 'step' : undefined}
            >
              <OctagonAvatar
                size={40}
                src={foe ? resolveMonsterImageUrl(foe, assetUrls, 'token') : resolveHeroPortraitUrl(char, assetUrls, 'avatar')}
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
              {foe && (
                <button
                  type="button"
                  className="turn-inspect"
                  aria-label={`Lihat stat dan skill ${foe.name}`}
                  onClick={() => onInspect(foe.monsterId)}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export interface MovePlan {
  mode: 'move' | 'teleport';
  cell: GridCell;
  path: GridCell[];
  /** Nama musuh yang mendapat serangan kesempatan di jalur ini. */
  provoked: string[];
}

/** Pilihan pemain yang dipakai bersama oleh peta dan panel aksi: target, kotak tujuan, dan jangkauan. */
export function useBattle(
  room: RoomData,
  controllable: PlayerSlot[],
  onAction: (slot: PlayerSlot, action: CombatAction) => Promise<void>
) {
  const combat = room.combat?.pos ? room.combat : null;
  const [targetKey, setTargetKey] = useState<string | null>(null);
  const [plan, setPlan] = useState<MovePlan | null>(null);
  const [aim, setAim] = useState<CharacterSkill | null>(null);
  const [rangeOf, setRangeOf] = useState<{ skill: CharacterSkill; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entry = combat?.order[combat.turnIndex];
  const driver =
    combat?.phase === 'turn' && combat.turn && !room.pendingRollRequest && entry?.kind === 'player' && controllable.includes(entry.key as PlayerSlot)
      ? (entry.key as PlayerSlot)
      : null;
  const stateSig = combat ? JSON.stringify([combat.id, combat.round, combat.turnIndex, combat.phase, combat.turn, combat.pos]) : '';

  const clear = () => {
    setPlan(null);
    setAim(null);
    setRangeOf(null);
    setError(null);
  };
  useEffect(clear, [stateSig]);

  const options = useMemo(
    () => (combat?.turn && driver && !combat.turn.rooted && combat.turn.move > 0 ? moveOptions(combat, driver, combat.turn.move) : null),
    [stateSig, driver]
  );
  const cells = useMemo(
    () => (combat && driver && aim ? teleportCells(combat, driver, skillRule(aim).range?.[0]) : options?.cells || []),
    [options, aim]
  );

  const foes = (combat?.foes || []).filter((f) => f.hp > 0 && !f.calm);
  const viewer = driver || controllable[0];
  const gap = (f: CombatFoe) => (combat?.pos[viewer] && combat.pos[f.key] ? distance(combat.pos[viewer], combat.pos[f.key]) : 99);
  const target = foes.find((f) => f.key === targetKey) || [...foes].sort((a, b) => gap(a) - gap(b))[0] || null;

  const run = async (slot: PlayerSlot, action: CombatAction) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await onAction(slot, action);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aksi gagal. Coba lagi.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const pickCell = (cell: GridCell) => {
    if (!combat || !driver) return;
    setError(null);
    if (aim) {
      setPlan({ mode: 'teleport', cell, path: [], provoked: [] });
      return;
    }
    if (!options) return;
    const path = pathTo(options.reach, cell);
    setPlan({ mode: 'move', cell, path, provoked: provokedBy(combat, path).map((p) => p.foe.name) });
  };

  const confirmPlan = () => {
    if (!driver || !plan) return;
    const { x, y } = plan.cell;
    void run(driver, plan.mode === 'teleport' && aim ? { type: 'teleport', skillId: aim.id, x, y } : { type: 'move', x, y });
  };

  return {
    driver, plan, aim, rangeOf, cells, foes, target, busy, error,
    setTargetKey, setError, clear, run, pickCell, confirmPlan,
    startAim: (skill: CharacterSkill) => {
      clear();
      setAim(skill);
    },
    showRange: (skill: CharacterSkill | null, note?: string) => {
      clear();
      if (skill) setRangeOf({ skill, note: note || `Area merah: jangkauan ${skill.name}` });
    },
  };
}

export type Battle = ReturnType<typeof useBattle>;

const FULL_BOARD = 15;

function rangeText(rule: SkillRule): string {
  const [near = 0, far = near] = rule.range || [];
  if (!rule.range) return `${rule.reach} kotak`;
  if (near >= FULL_BOARD) return 'seluruh peta';
  const span = far > near ? `${near}–${Math.min(far, FULL_BOARD)}` : `${near}`;
  return rule.reach > 0 ? `${rule.reach} atau lempar ${span} kotak` : `${span} kotak`;
}

const Pip = ({ label, on, value }: { label: string; on: boolean; value?: string }) => (
  <span className={`turn-pip font-cz ${on ? 'is-on' : ''}`}>
    <span className="dia" aria-hidden="true" />
    {label}
    {value && <strong>{value}</strong>}
    <span className="sr-only">{on ? 'tersedia' : 'habis'}</span>
  </span>
);

interface CombatActionPanelProps {
  room: RoomData;
  combat: CombatState;
  characters: Record<PlayerSlot, CharacterData>;
  assetUrls: Record<string, string>;
  battle: Battle;
  activeSlot: PlayerSlot;
  isMobile: boolean;
  onInspect: (monsterId: string) => void;
  onTranscribe: (wav: string) => Promise<string>;
}

interface ActionButton {
  key: string;
  cost: 'action' | 'bonus';
  tone?: 'attack' | 'heal' | 'magic';
  title: string;
  note: string;
  /** Belum bisa dipakai, dan kenapa. Tetap bisa ditekan bila ada `onBlocked`. */
  blocked?: string;
  onBlocked?: () => void;
  onPress: () => void;
  preview?: CharacterSkill;
}

export function CombatActionPanel({
  room,
  combat,
  characters,
  assetUrls,
  battle,
  activeSlot,
  isMobile,
  onInspect,
  onTranscribe,
}: CombatActionPanelProps) {
  const { driver, foes, target, busy, error, run } = battle;
  const [tab, setTab] = useState<'action' | 'bonus'>('action');
  const [healChoice, setHealChoice] = useState<{ label: string; type: 'heal' | 'item'; id: string; rule: Pick<SkillRule, 'reach' | 'range'> } | null>(null);
  const [freeText, setFreeText] = useState<string | null>(null);
  const [voice, setVoice] = useState<VoiceClip | null>(null);

  const entry = combat.order[combat.turnIndex];
  const turnSig = `${combat.id}:${combat.round}:${combat.turnIndex}`;
  useEffect(() => {
    setHealChoice(null);
    setFreeText(null);
    setVoice(null);
    setTab('action');
  }, [turnSig]);
  // Aksi sudah terpakai: langsung tunjukkan yang masih bisa dilakukan
  useEffect(() => {
    setHealChoice(null);
    if (combat.turn && !combat.turn.action && combat.turn.bonus) setTab('bonus');
  }, [combat.turn?.action, combat.turn?.bonus]);

  const errorLine = error && (
    <div className="combat-error" role="alert">
      {error}
    </div>
  );

  if (combat.phase === 'victory' || combat.phase === 'defeat' || combat.phase === 'peace') {
    const banner = { victory: 'MENANG!', defeat: 'KALIAN TUMBANG…', peace: 'DAMAI TERCAPAI!' }[combat.phase];
    return (
      <div className="combat-panel is-waiting">
        <span className="font-cz combat-wait">
          {banner} {room.gmTyping ? 'GM MELANJUTKAN CERITA…' : ''}
        </span>
        {!room.gmTyping && (
          <button type="button" className="btn-gold combat-continue" disabled={busy} onClick={() => run(activeSlot, { type: 'finish' })}>
            LANJUTKAN CERITA
          </button>
        )}
        {errorLine}
      </div>
    );
  }

  const nameOf = (slot: string) => (characters[slot as PlayerSlot]?.name || slot).toUpperCase();
  const namesOf = (requests: object) => Object.keys(requests).map(nameOf).join(' & ');
  if (!driver || !combat.turn) {
    const waiting =
      combat.phase === 'initiative'
        ? `MENUNGGU INISIATIF ${namesOf(combat.initiativeRequests)}…`
        : combat.phase === 'save'
          ? `MENUNGGU ${namesOf(combat.saveRequests)} BERTAHAN…`
          : combat.phase === 'gm'
            ? 'GM SEDANG MENILAI AKSI…'
            : room.pendingRollRequest
              ? `${nameOf(room.pendingRollRequest.player)} SEDANG MELEMPAR DADU…`
              : `GILIRAN ${(entry?.name || '').toUpperCase()}…`;
    return (
      <div className="combat-panel is-waiting">
        <span className="font-cz combat-wait">{waiting}</span>
      </div>
    );
  }

  const slot = driver;
  const mate: PlayerSlot = slot === 'K1' ? 'K2' : 'K1';
  const char = characters[slot];
  const mateChar = characters[mate];
  if (!char) return null;
  const { turn } = combat;
  const mateDown = (mateChar?.hp ?? 1) <= 0;
  const mateGap = combat.pos[mate] ? distance(combat.pos[slot], combat.pos[mate]) : 99;
  const foeBeside = foes.some((f) => combat.pos[f.key] && distance(combat.pos[slot], combat.pos[f.key]) <= 1);
  const targetGap = target && combat.pos[target.key] ? distance(combat.pos[slot], combat.pos[target.key]) : 0;
  const isHurt = (c?: CharacterData) => Boolean(c && c.hp < c.hpMax);
  const anyoneHurt = isHurt(char) || isHurt(mateChar);

  if (freeText !== null) {
    const submit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!freeText.trim()) return;
      const ok = await run(slot, { type: 'free', text: freeText.trim(), targetKey: target?.key || '', ...(voice ? { voice } : {}) });
      if (ok) {
        setFreeText(null);
        setVoice(null);
      }
    };
    return (
      <form className="combat-panel" onSubmit={submit}>
        <div className="combat-head font-cz">AKSI BEBAS{target ? ` · KE ${target.name.toUpperCase()}` : ''}</div>
        <p className="combat-hint">
          Bujuk musuh berdamai, pakai lingkungan, atau trik lain. GM menentukan sulitnya.
        </p>
        <div className="voice-field">
          <textarea
            className="gold-input"
            autoFocus
            rows={3}
            value={freeText}
            maxLength={600}
            onChange={(e) => setFreeText(e.target.value)}
            placeholder="Contoh: Aku menurunkan pedang dan menawarinya Kue Bulan Madu. Mari berkawan."
          />
          <VoiceButton
            disabled={busy}
            onTranscribe={onTranscribe}
            onError={battle.setError}
            onResult={(text, clip) => {
              setVoice(clip);
              if (text) setFreeText((prev) => `${prev || ''} ${text}`.trim().slice(0, 600));
            }}
          />
        </div>
        {voice && <VoiceAttachment clip={voice} onRemove={() => setVoice(null)} />}
        <div className="combat-row">
          <button
            type="button"
            className="combat-btn"
            disabled={busy}
            onClick={() => {
              setFreeText(null);
              setVoice(null);
            }}
          >
            <strong>Batal</strong>
          </button>
          <button type="submit" className="combat-btn is-attack" disabled={busy || !freeText.trim()}>
            <strong>{busy ? 'GM menilai…' : 'Lakukan'}</strong>
          </button>
        </div>
        {errorLine}
      </form>
    );
  }

  if (healChoice) {
    const mateReach = rangeCheck(combat, slot, mate, healChoice.rule);
    return (
      <div className="combat-panel">
        <div className="combat-head font-cz">{healChoice.label.toUpperCase()} · PULIHKAN SIAPA?</div>
        <div className="combat-row">
          {([[slot, char], [mate, mateChar]] as [PlayerSlot, CharacterData | undefined][]).map(([s, c]) => {
            const far = s === mate && !mateReach.ok;
            return (
              <button
                key={s}
                type="button"
                className="combat-btn is-heal"
                disabled={busy || !isHurt(c) || far}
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
                <span>{far ? `Terlalu jauh (${mateReach.dist} kotak)` : `HP ${c?.hp ?? 0}/${c?.hpMax ?? 0}`}</span>
              </button>
            );
          })}
          <button type="button" className="combat-btn" disabled={busy} onClick={() => setHealChoice(null)}>
            <strong>Batal</strong>
          </button>
        </div>
        {errorLine}
      </div>
    );
  }

  const actions: ActionButton[] = [];

  const strike = (sk: CharacterSkill, offhand: boolean): ActionButton => {
    const rule = skillRule(sk);
    const bonus = attackBonus(char, sk);
    const check = target ? rangeCheck(combat, slot, target.key, rule) : null;
    const hampered = check?.ok && !check.melee && (check.long || foeBeside);
    return {
      key: offhand ? 'offhand' : sk.id,
      cost: offhand ? 'bonus' : 'action',
      tone: 'attack',
      title: offhand ? `${sk.icon} ${sk.name} (tangan kiri)` : `${sk.icon} ${sk.name}`,
      note: hampered
        ? `Disadvantage: ${check.long ? 'terlalu jauh' : 'musuh menempel'} · ${sk.damage}`
        : `D20${bonus >= 0 ? `+${bonus}` : bonus} · ${sk.damage}${sk.uses >= 0 ? ` · ${sk.uses}×` : ''} · ${rangeText(rule)}`,
      blocked: !target ? 'Tidak ada musuh' : sk.uses === 0 ? 'Sudah habis' : check?.ok ? undefined : check?.reason === 'terhalang' ? 'Terhalang rintangan' : `Butuh jarak ${rangeText(rule)}`,
      onBlocked: () =>
        battle.showRange(
          sk,
          !target || !check ? undefined : check.reason === 'terhalang' ? `${target.name} terhalang rintangan. Pindah dulu.` : `${target.name} masih di luar area merah (${check.dist} kotak).`
        ),
      onPress: () => target && run(slot, offhand ? { type: 'offhand', targetKey: target.key } : { type: 'attack', skillId: sk.id, targetKey: target.key }),
      preview: sk,
    };
  };

  attackSkills(char).forEach((sk) => actions.push(strike(sk, false)));
  const nick = turn.offhand ? char.skills.find((sk) => skillRule(sk).mastery === 'nick') : null;
  if (nick) actions.push(strike(nick, true));

  for (const sk of char.skills) {
    const role = classifySkill(sk);
    const rule = skillRule(sk);
    const left = sk.uses < 0 ? '' : ` · ${sk.uses}×`;
    if (role === 'heal') {
      actions.push({
        key: sk.id,
        cost: rule.cost,
        tone: 'heal',
        title: `${sk.icon} ${sk.name}`,
        note: healNotation(sk) ? `+${healNotation(sk)} HP${left}` : `Sisa ${sk.uses} HP untuk dibagikan`,
        blocked: sk.uses === 0 ? 'Sudah habis' : anyoneHurt ? undefined : 'HP semua penuh',
        onPress: () =>
          rule.selfOnly
            ? run(slot, { type: 'heal', skillId: sk.id, targetKey: slot })
            : setHealChoice({ label: sk.name, type: 'heal', id: sk.id, rule }),
      });
    } else if (role === 'teleport') {
      actions.push({
        key: sk.id,
        cost: rule.cost,
        tone: 'magic',
        title: `${sk.icon} ${sk.name}`,
        note: `Muncul hingga ${rule.range?.[0] ?? 6} kotak jauhnya${left}`,
        blocked: sk.uses === 0 ? 'Sudah habis' : undefined,
        onPress: () => battle.startAim(sk),
      });
    }
  }

  for (const it of room.items) {
    const heal = itemHeal(it);
    // sebagian item di daftar dunia belum ditemukan pemain
    const owned = it.equippedBy || [char, mateChar].some((c) => c?.inventoryIds?.includes(it.id));
    if (!heal || it.qty <= 0 || !owned) continue;
    actions.push({
      key: it.id,
      cost: itemIsBonus(it) ? 'bonus' : 'action',
      tone: 'heal',
      title: `✚ ${it.name}`,
      note: `${heal === 'full' ? 'HP penuh' : `+${heal} HP`} · ${it.qty}×`,
      blocked: anyoneHurt ? undefined : 'HP semua penuh',
      onPress: () => setHealChoice({ label: it.name, type: 'item', id: it.id, rule: { reach: 1 } }),
    });
  }

  actions.push(
    { key: 'free', cost: 'action', title: '✎ Aksi bebas', note: 'Bujuk musuh atau tulis idemu', onPress: () => setFreeText('') },
    mateDown
      ? {
          key: 'revive',
          cost: 'action',
          tone: 'heal',
          title: 'Bangunkan rekan',
          note: 'D20 Bijak, target 10',
          blocked: mateGap > 1 ? `Dekati dulu (${mateGap} kotak)` : undefined,
          onPress: () => run(slot, { type: 'revive' }),
        }
      : {
          key: 'help',
          cost: 'action',
          title: 'Bantu rekan',
          note: 'Serangannya Advantage',
          blocked: foeBeside ? undefined : 'Harus di sebelah musuh',
          onPress: () => run(slot, { type: 'help' }),
        },
    { key: 'dodge', cost: 'action', title: 'Bertahan', note: 'Musuh jadi Disadvantage', onPress: () => run(slot, { type: 'dodge' }) }
  );
  const legwork = (cost: 'action' | 'bonus'): ActionButton[] => [
    { key: `dash-${cost}`, cost, title: 'Lari', note: `Gerak +${turn.speed} kotak`, blocked: turn.rooted ? 'Kamu terjerat' : undefined, onPress: () => run(slot, { type: 'dash', bonus: cost === 'bonus' }) },
    { key: `disengage-${cost}`, cost, title: 'Mundur aman', note: 'Pergi tanpa dipukul', blocked: turn.disengaged ? 'Sudah aktif' : undefined, onPress: () => run(slot, { type: 'disengage', bonus: cost === 'bonus' }) },
  ];
  actions.push(...legwork('action'), ...(hasCunningAction(char) ? legwork('bonus') : []));

  const available = { action: turn.action, bonus: turn.bonus || Boolean(nick) };
  const renderButtons = (cost: 'action' | 'bonus') => {
    if (!available[cost]) return <p className="combat-hint">{cost === 'action' ? 'Aksi giliran ini sudah terpakai.' : 'Aksi bonus giliran ini sudah terpakai.'}</p>;
    // Tusukan tangan kiri gratis setelah serangan ringan, jadi tetap ada walau aksi bonus terpakai
    const list = actions.filter((a) => a.cost === cost && (cost === 'action' || turn.bonus || a.key === 'offhand'));
    if (list.length === 0) return <p className="combat-hint">Karakter ini belum punya aksi bonus.</p>;
    return (
      <div className="combat-grid">
        {list.map((a) => (
          <button
            key={a.key}
            type="button"
            className={`combat-btn ${a.tone ? `is-${a.tone}` : ''} ${a.blocked ? 'is-blocked' : ''}`}
            disabled={busy || Boolean(a.blocked && !(a.onBlocked && target))}
            onClick={a.blocked ? a.onBlocked : a.onPress}
            onPointerEnter={(e) => a.preview && e.pointerType === 'mouse' && !battle.plan && !battle.aim && battle.showRange(a.preview)}
            onPointerLeave={(e) => a.preview && e.pointerType === 'mouse' && !battle.plan && !battle.aim && battle.showRange(null)}
          >
            <strong>{a.title}</strong>
            <span>{a.blocked || a.note}</span>
          </button>
        ))}
      </div>
    );
  };

  const endButton = (
    <button type="button" className="combat-end font-cz" disabled={busy} onClick={() => run(slot, { type: 'end' })}>
      AKHIRI{isMobile ? '' : ' GILIRAN'}
    </button>
  );

  return (
    <div className="combat-panel is-turn">
      <div className="combat-head font-cz">
        <span>{slot === activeSlot ? 'GILIRANMU' : `GILIRAN ${char.name.toUpperCase()}`}</span>
        <span className="turn-pips">
          <Pip label="AKSI" on={turn.action} />
          <Pip label="BONUS" on={available.bonus} />
          <Pip label="GERAK" on={turn.move > 0} value={String(turn.move)} />
        </span>
      </div>

      {target && (
        <div className="combat-target-row">
          {foes.length > 1 ? (
            <div className="combat-targets" role="radiogroup" aria-label="Pilih target">
              {foes.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  role="radio"
                  aria-checked={f.key === target.key}
                  className={`combat-target ${f.key === target.key ? 'is-picked' : ''}`}
                  onClick={() => battle.setTargetKey(f.key)}
                >
                  {f.name}
                </button>
              ))}
            </div>
          ) : (
            <span className="combat-target-name">
              <img src={resolveMonsterImageUrl(target, assetUrls, 'token')} alt="" onError={(e) => (e.currentTarget.hidden = true)} />
              {target.name}
            </span>
          )}
          <button type="button" className="combat-target-info" onClick={() => onInspect(target.monsterId)}>
            {targetGap} kotak · {cellName(combat.pos[target.key])} <strong>Detail</strong>
          </button>
        </div>
      )}

      <div className="combat-tabs">
        {(['action', 'bonus'] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} className={`font-cz ${available[t] ? '' : 'is-spent'}`} onClick={() => setTab(t)}>
            {t === 'action' ? 'AKSI' : 'AKSI BONUS'}
          </button>
        ))}
        {isMobile && endButton}
      </div>
      <div className="combat-scroll">
        {errorLine}
        {renderButtons(tab)}
      </div>
      {!isMobile && endButton}
    </div>
  );
}
