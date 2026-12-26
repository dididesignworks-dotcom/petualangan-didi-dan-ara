import React, { useEffect, useMemo, useRef, useState } from 'react';
import { canHide, cellName, distance, moveOptions, pathTo, provokedBy, rangeCheck, teleportCells } from '../../engine/grid.js';
import { bagOf } from '../../engine/items.js';
import { CONDITIONS, STAT_NAME } from '../../engine/rules.js';
import {
  attackBonus,
  attackSkills,
  classifySkill,
  hasCunningAction,
  healNotation,
  itemHeal,
  itemIsBonus,
  itemTempHp,
  skillDc,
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
  FreeGoal,
  GridCell,
  PlayerSlot,
  RoomData,
  VoiceClip,
} from '../types';
import { playSfx, type SfxKind } from '../utils/soundFx';
import { OctagonAvatar } from './Ornaments';
import { CombatHelpButton } from './CombatHelp';
import { hpText } from './SheetRules';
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
  lumpuh: { label: 'PINGSAN', color: '#A89C86' },
};

/** Pertarungan yang sedang berjalan dengan aturan terbaru; versi lama ditutup server saat room dibuka. */
export const currentCombat = (room: RoomData): CombatState | null => (room.combat?.rules === 3 ? room.combat : null);

/** Kondisi dan efek yang sedang menempel pada seorang petarung. */
export function statusTags(combat: CombatState, key: string): string[] {
  const { effects } = combat;
  const slot = key as PlayerSlot;
  return [
    ...Object.keys(combat.conditions[key] || {}).map((id) => CONDITIONS[id]?.name),
    effects.dodge.includes(slot) && 'Bertahan',
    effects.help.includes(slot) && 'Dibantu',
    effects.rage.includes(slot) && 'Amarah',
    effects.ready[slot] && 'Siaga',
    effects.inspired.includes(slot) && 'Inspirasi',
    effects.sap[key] && 'Goyah',
    effects.slow[key] && 'Lambat',
    Object.values(effects.mark).some((m) => m?.foe === key) && 'Ditandai',
  ].filter((tag): tag is string => Boolean(tag));
}

/** Tiga keberhasilan atau tiga kegagalan menentukan nasib yang pingsan. */
function DeathDots({ combat, slot }: { combat: CombatState; slot: PlayerSlot }) {
  const death = combat.death[slot];
  if (!death) return null;
  if (death.out) return <>TUMBANG</>;
  if (death.stable) return <>STABIL</>;
  return (
    <span className="death-dots" aria-label={`Dadu penyelamat: ${death.ok} berhasil, ${death.fail} gagal`}>
      {[0, 1, 2].map((i) => <i key={`o${i}`} className={i < death.ok ? 'is-ok' : ''} />)}
      {[0, 1, 2].map((i) => <i key={`x${i}`} className={i < death.fail ? 'is-fail' : ''} />)}
    </span>
  );
}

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
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {combat.phase === 'initiative' ? 'LEMPAR INISIATIF' : `RONDE ${combat.round}`}
          <CombatHelpButton />
        </span>
      </div>
      <ol className="turn-list" ref={listRef}>
        {combat.order.map((entry) => {
          const isActive = entry.key === activeKey;
          const foe = entry.kind === 'foe' ? combat.foes.find((f) => f.key === entry.key) : null;
          const char = entry.kind === 'player' ? characters[entry.key as PlayerSlot] : null;
          const down = foe ? foe.hp <= 0 : (char?.hp ?? 1) <= 0;
          const condition = foe ? (foe.calm ? CALM_LABEL[foe.calm] : foeCondition(foe.hp, foe.hpMax)) : null;
          const tags = statusTags(combat, entry.key);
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
                {condition ? condition.label : !char ? '' : down ? <DeathDots combat={combat} slot={char.slot} /> : `HP ${hpText(char)}`}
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
  /** Jatah gerak yang terpakai; medan sulit memakai dua. */
  cost: number;
  /** Nama musuh yang mendapat serangan kesempatan di jalur ini. */
  provoked: string[];
}

/** Pilihan pemain yang dipakai bersama oleh peta dan panel aksi: target, kotak tujuan, dan jangkauan. */
export function useBattle(
  room: RoomData,
  controllable: PlayerSlot[],
  onAction: (slot: PlayerSlot, action: CombatAction) => Promise<void>
) {
  const combat = currentCombat(room);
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
      setPlan({ mode: 'teleport', cell, path: [], cost: 0, provoked: [] });
      return;
    }
    if (!options) return;
    const path = pathTo(options.reach, cell);
    setPlan({ mode: 'move', cell, path, cost: options.cells.find((c) => c.x === cell.x && c.y === cell.y)?.cost ?? 0, provoked: provokedBy(combat, path).map((p) => p.foe.name) });
  };

  const confirmPlan = () => {
    if (!driver || !plan) return;
    const { x, y } = plan.cell;
    void run(driver, plan.mode === 'teleport' && aim ? { type: 'teleport', skillId: aim.id, x, y } : { type: 'move', x, y });
  };

  return {
    driver, controllable, plan, aim, rangeOf, cells, foes, target, busy, error,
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
  cost: 'action' | 'bonus' | 'free';
  tone?: 'attack' | 'heal' | 'magic';
  title: string;
  note: string;
  /** Belum bisa dipakai, dan kenapa. Tetap bisa ditekan bila ada `onBlocked`. */
  blocked?: string;
  onBlocked?: () => void;
  onPress: () => void;
  preview?: CharacterSkill;
}

/** Pertanyaan lanjutan: pulihkan siapa, atau serangan mana yang disiapkan. */
interface Chooser {
  title: string;
  options: { key: string; label: string; note: string; disabled?: boolean; tone: 'heal' | 'attack'; action: CombatAction }[];
}

const TALK_GOALS: { id: FreeGoal; label: string; note: string }[] = [
  { id: 'bicara', label: 'Bicara saja', note: 'Gratis, tanpa dadu. Cari tahu apa yang diinginkan musuh.' },
  { id: 'damai', label: 'Ajak damai', note: 'Memakai aksi. D20, target 15, Disadvantage. Minta rekanmu Bantu dulu supaya lebih mudah.' },
  { id: 'kawan', label: 'Ajak berkawan', note: 'Memakai aksi. D20, target 15, Disadvantage. Minta rekanmu Bantu dulu supaya lebih mudah.' },
  { id: 'kabur', label: 'Gertak', note: 'Memakai aksi. D20 Intimidasi, target 15, Disadvantage. Musuh mundur bila berhasil.' },
];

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
  const { driver, foes, target, busy, error, run, controllable } = battle;
  const [tab, setTab] = useState<'action' | 'bonus'>('action');
  const [chooser, setChooser] = useState<Chooser | null>(null);
  const [freeText, setFreeText] = useState<string | null>(null);
  const [goal, setGoal] = useState<FreeGoal>('aksi');
  const [voice, setVoice] = useState<VoiceClip | null>(null);

  const entry = combat.order[combat.turnIndex];
  const turnSig = `${combat.id}:${combat.round}:${combat.turnIndex}`;
  useEffect(() => {
    setChooser(null);
    setFreeText(null);
    setVoice(null);
    setTab('action');
  }, [turnSig]);
  // Aksi sudah terpakai: langsung tunjukkan yang masih bisa dilakukan
  useEffect(() => {
    setChooser(null);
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

  const { react } = combat;
  if (combat.phase === 'react' && react && controllable.includes(react.slot)) {
    const foe = combat.foes.find((f) => f.key === react.foeKey);
    const skill = attackSkills(characters[react.slot]).find((sk) => sk.id === react.skillId);
    return (
      <div className="combat-panel is-react" role="alertdialog" aria-label="Pakai reaksi?">
        <div className="combat-head font-cz">
          <span>REAKSI{react.slot === activeSlot ? '' : ` · ${nameOf(react.slot)}`}</span>
        </div>
        <p className="combat-hint">{foe?.name || 'Musuh'} pergi dari sebelahmu. Pukul dia sekarang?</p>
        <div className="combat-row">
          <button type="button" className="combat-btn is-attack" disabled={busy} onClick={() => run(react.slot, { type: 'react', accept: true })}>
            <strong>Pukul!</strong>
            <span>{skill?.name || 'Serangan'} · memakai reaksi</span>
          </button>
          <button type="button" className="combat-btn" disabled={busy} onClick={() => run(react.slot, { type: 'react', accept: false })}>
            <strong>Biarkan</strong>
            <span>Reaksi disimpan</span>
          </button>
        </div>
        {errorLine}
      </div>
    );
  }

  if (!driver || !combat.turn) {
    const waiting =
      combat.phase === 'initiative'
        ? `MENUNGGU INISIATIF ${namesOf(combat.initiativeRequests)}…`
        : combat.phase === 'save'
          ? `MENUNGGU ${namesOf(combat.saveRequests)} BERTAHAN…`
          : combat.phase === 'react' && react
            ? `${nameOf(react.slot)} MEMILIH REAKSI…`
            : room.pendingRollRequest
              ? `${nameOf(room.pendingRollRequest.player)} SEDANG MELEMPAR DADU…`
              : combat.phase === 'gm'
                ? 'GM SEDANG MENILAI AKSI…'
                : `GILIRAN ${(entry?.name || '').toUpperCase()}…`;
    return (
      <div className="combat-panel is-waiting">
        <span className="font-cz combat-wait">{waiting}</span>
      </div>
    );
  }

  const slot = driver;
  // Rekan di arena (sampai dua di demo 3 pemain). Rekan pingsan terdekat didahulukan untuk distabilkan.
  const mates = (['K1', 'K2', 'K3'] as PlayerSlot[]).filter((s) => s !== slot && characters[s] && combat.pos[s]);
  const gapTo = (s: PlayerSlot) => (combat.pos[s] && combat.pos[slot] ? distance(combat.pos[slot], combat.pos[s]) : 99);
  const downedMate = mates.filter((s) => (characters[s]?.hp ?? 1) <= 0).sort((a, b) => gapTo(a) - gapTo(b))[0];
  const mate: PlayerSlot = downedMate || mates[0] || (slot === 'K1' ? 'K2' : 'K1');
  const char = characters[slot];
  const mateChar = characters[mate];
  if (!char) return null;
  const { turn } = combat;
  const mateDown = (mateChar?.hp ?? 1) <= 0;
  const mateDeath = combat.death[mate];
  const mateGap = combat.pos[mate] ? distance(combat.pos[slot], combat.pos[mate]) : 99;
  const foeBeside = foes.some((f) => combat.pos[f.key] && distance(combat.pos[slot], combat.pos[f.key]) <= 1);
  const targetGap = target && combat.pos[target.key] ? distance(combat.pos[slot], combat.pos[target.key]) : 0;
  const isHurt = (c?: CharacterData) => Boolean(c && c.hp < c.hpMax);
  const anyoneHurt = isHurt(char) || mates.some((s) => isHurt(characters[s]));

  if (freeText !== null) {
    const talking = goal !== 'aksi';
    const picked = TALK_GOALS.find((g) => g.id === goal);
    const submit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!freeText.trim()) return;
      const ok = await run(slot, { type: 'free', text: freeText.trim(), targetKey: target?.key || '', goal, ...(voice ? { voice } : {}) });
      if (ok) {
        setFreeText(null);
        setVoice(null);
      }
    };
    return (
      <form className="combat-panel" onSubmit={submit}>
        <div className="combat-head font-cz">
          {talking ? 'BICARA' : 'AKSI BEBAS'}
          {target ? ` · KE ${target.name.toUpperCase()}` : ''}
        </div>
        {talking && (
          <div className="combat-targets combat-goals" role="radiogroup" aria-label="Maksud ucapanmu">
            {TALK_GOALS.map((g) => (
              <button
                key={g.id}
                type="button"
                role="radio"
                aria-checked={goal === g.id}
                disabled={g.id !== 'bicara' && !turn.action}
                className={`combat-target ${goal === g.id ? 'is-picked' : ''}`}
                onClick={() => setGoal(g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}
        <p className="combat-hint">{picked?.note || 'Pakai lingkungan, jebakan, atau trik lain. GM menentukan dadunya bila perlu.'}</p>
        <div className="voice-field">
          <textarea
            className="gold-input"
            autoFocus
            rows={2}
            value={freeText}
            maxLength={600}
            onChange={(e) => setFreeText(e.target.value)}
            placeholder={talking ? 'Contoh: Kami tidak mau menyakitimu. Apa yang kamu jaga di sini?' : 'Contoh: Aku menendang obor ke semak kering.'}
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
            <strong>{busy ? 'Menunggu…' : talking ? 'Ucapkan' : 'Lakukan'}</strong>
          </button>
        </div>
        {errorLine}
      </form>
    );
  }

  if (chooser) {
    return (
      <div className="combat-panel">
        <div className="combat-head font-cz">{chooser.title.toUpperCase()}</div>
        <div className="combat-row">
          {chooser.options.map((o) => (
            <button key={o.key} type="button" className={`combat-btn is-${o.tone}`} disabled={busy || o.disabled} onClick={() => run(slot, o.action)}>
              <strong>{o.label}</strong>
              <span>{o.note}</span>
            </button>
          ))}
          <button type="button" className="combat-btn" disabled={busy} onClick={() => setChooser(null)}>
            <strong>Batal</strong>
          </button>
        </div>
        {errorLine}
      </div>
    );
  }

  const actions: ActionButton[] = [];
  const usesLeft = (sk: CharacterSkill) => (sk.uses < 0 ? '' : ` · ${sk.uses}×`);

  /** Kenapa skill ini belum bisa mengenai target, atau undefined bila bisa. */
  const outOfReach = (sk: CharacterSkill) => {
    const rule = skillRule(sk);
    if (!target) return { why: 'Tidak ada musuh' };
    if (sk.uses === 0) return { why: 'Sudah habis' };
    const check = rangeCheck(combat, slot, target.key, rule);
    if (check.ok) return { check };
    const walled = check.reason === 'terhalang';
    return {
      check,
      why: walled ? 'Terhalang rintangan' : `Butuh jarak ${rangeText(rule)}`,
      show: () =>
        battle.showRange(sk, walled ? `${target.name} terhalang rintangan. Pindah dulu.` : `${target.name} masih di luar area merah (${check.dist} kotak).`),
    };
  };

  const strike = (sk: CharacterSkill, offhand = false): ActionButton => {
    const rule = skillRule(sk);
    const bonus = attackBonus(char, sk);
    const { check, why, show } = outOfReach(sk);
    const worry = [
      check?.ok && !check.melee && check.long && 'terlalu jauh',
      check?.ok && !check.melee && foeBeside && 'musuh menempel',
    ].filter(Boolean);
    const extras = `${check?.ok && check.cover ? ` · musuh terlindung +${check.cover}` : ''}`;
    return {
      key: offhand ? 'offhand' : sk.id,
      cost: offhand ? 'free' : rule.cost,
      tone: 'attack',
      title: offhand ? `${sk.icon} ${sk.name} (tangan kiri)` : `${sk.icon} ${sk.name}`,
      note: worry.length
        ? `Disadvantage: ${worry.join(', ')}${extras}`
        : `${rule.autoHit ? 'Pasti kena' : `D20${bonus >= 0 ? `+${bonus}` : bonus}`} · ${sk.damage} ${rule.type}${usesLeft(sk)}${extras || ` · ${rangeText(rule)}`}`,
      blocked: why,
      onBlocked: show,
      onPress: () => target && run(slot, offhand ? { type: 'offhand', targetKey: target.key } : { type: 'attack', skillId: sk.id, targetKey: target.key }),
      preview: sk,
    };
  };

  const askHeal = (title: string, rule: Pick<SkillRule, 'reach' | 'range'>, makeAction: (s: PlayerSlot) => CombatAction, anyone = false) => {
    setChooser({
      title: `${title} · untuk siapa?`,
      options: ([slot, ...(mates.length ? mates : [mate])] as PlayerSlot[]).map((s) => {
        const c = characters[s];
        const reach = s === slot ? null : rangeCheck(combat, slot, s, rule);
        const far = Boolean(reach && !reach.ok);
        return {
          key: s,
          label: s === slot ? 'Diri sendiri' : c?.name || s,
          note: far ? `Terlalu jauh (${reach?.dist} kotak)` : c ? `HP ${hpText(c)}` : '',
          disabled: !c || far || (!anyone && !isHurt(c)) || Boolean(combat.death[s]?.out),
          tone: 'heal',
          action: makeAction(s),
        };
      }),
    });
  };

  attackSkills(char).forEach((sk) => actions.push(strike(sk)));
  const nick = turn.offhand ? char.skills.find((sk) => skillRule(sk).mastery === 'nick') : null;
  if (nick) actions.push(strike(nick, true));

  for (const sk of char.skills) {
    const role = classifySkill(sk);
    const rule = skillRule(sk);
    const title = `${sk.icon} ${sk.name}`;
    const spent = sk.uses === 0 ? 'Sudah habis' : undefined;
    if (role === 'attack' && rule.cost === 'bonus') actions.push(strike(sk));
    else if (role === 'save') {
      const { why, show } = outOfReach(sk);
      actions.push({
        key: sk.id,
        cost: rule.cost,
        tone: 'magic',
        title,
        note: `Musuh uji ${STAT_NAME[rule.save || 'dex']}, target ${skillDc(char, sk)} · ${sk.damage} ${rule.type}${rule.area ? ' · area' : ''}${usesLeft(sk)}`,
        blocked: why,
        onBlocked: show,
        onPress: () => target && run(slot, { type: 'cast', skillId: sk.id, targetKey: target.key }),
        preview: sk,
      });
    } else if (role === 'heal') {
      actions.push({
        key: sk.id,
        cost: rule.cost,
        tone: 'heal',
        title,
        note: healNotation(sk) ? `+${healNotation(sk)} HP${usesLeft(sk)}` : `Sisa ${sk.uses} HP untuk dibagikan`,
        blocked: spent || (rule.selfOnly ? (isHurt(char) ? undefined : 'HP-mu penuh') : anyoneHurt ? undefined : 'HP semua penuh'),
        onPress: () =>
          rule.selfOnly
            ? run(slot, { type: 'heal', skillId: sk.id, targetKey: slot })
            : askHeal(sk.name, rule, (s) => ({ type: 'heal', skillId: sk.id, targetKey: s })),
      });
    } else if (role === 'teleport') {
      actions.push({
        key: sk.id,
        cost: rule.cost,
        tone: 'magic',
        title,
        note: `Muncul hingga ${rule.range?.[0] ?? 6} kotak jauhnya${usesLeft(sk)}`,
        blocked: spent,
        onPress: () => battle.startAim(sk),
      });
    } else if (role === 'surge') {
      actions.push({
        key: sk.id,
        cost: 'free',
        tone: 'magic',
        title,
        note: `Dapat satu aksi lagi${usesLeft(sk)}`,
        blocked: spent || (turn.action ? 'Aksimu masih ada' : undefined),
        onPress: () => run(slot, { type: 'buff', skillId: sk.id, targetKey: '' }),
      });
    } else if (['rage', 'mark', 'inspire', 'innate', 'ward', 'adrenaline'].includes(role)) {
      const active =
        (role === 'rage' && combat.effects.rage.includes(slot)) ||
        (role === 'innate' && combat.effects.innate.includes(slot)) ||
        (role === 'inspire' && combat.effects.inspired.includes(mate)) ||
        (role === 'mark' && Boolean(target) && combat.effects.mark[slot]?.foe === target?.key);
      const aimed: { why?: string; show?: () => void } = role === 'mark' ? outOfReach(sk) : {};
      actions.push({
        key: sk.id,
        cost: rule.cost,
        tone: 'magic',
        title,
        note: `${sk.info.replace(/^Aksi bonus\s*·\s*/i, '')}${usesLeft(sk)}`,
        blocked: active ? 'Sudah aktif' : aimed.why || spent || (role === 'inspire' && mateDown ? 'Rekanmu pingsan' : undefined),
        onBlocked: active ? undefined : aimed.show,
        onPress: () => run(slot, { type: 'buff', skillId: sk.id, targetKey: target?.key || '' }),
      });
    }
  }

  for (const it of bagOf(room.items, slot)) {
    const heal = itemHeal(it);
    const temp = itemTempHp(it);
    if (!heal && !temp) continue;
    actions.push({
      key: it.id,
      cost: itemIsBonus(it, char) ? 'bonus' : 'action',
      tone: 'heal',
      title: `✚ ${it.name}`,
      note: `${heal === 'full' ? 'HP penuh' : heal ? `+${heal} HP` : `+${temp} HP sementara`} · ${it.qty}×`,
      blocked: heal && !anyoneHurt ? 'HP semua penuh' : undefined,
      onPress: () => askHeal(it.name, { reach: 1 }, (s) => ({ type: 'item', itemId: it.id, targetKey: s }), !heal),
    });
  }

  const openText = (next: FreeGoal) => {
    setGoal(next);
    setFreeText('');
  };
  if (foes.length > 0) {
    actions.push({ key: 'talk', cost: 'free', title: '❝ Bicara & bujuk', note: 'Tanya, ajak damai, atau gertak', onPress: () => openText('bicara') });
  }
  actions.push({ key: 'free', cost: 'action', title: '✎ Aksi bebas', note: 'Tulis idemu sendiri', onPress: () => openText('aksi') });

  if (mateDown) {
    actions.push({
      key: 'stabilize',
      cost: 'action',
      tone: 'heal',
      title: 'Stabilkan rekan',
      note: 'D20 Pengobatan, target 10',
      blocked: mateDeath?.out ? 'Bangun setelah tarung selesai' : mateDeath?.stable ? 'Sudah stabil, pulihkan HP-nya' : mateGap > 1 ? `Dekati dulu (${mateGap} kotak)` : undefined,
      onPress: () => run(slot, { type: 'stabilize', targetKey: mate }),
    });
  } else if (mateChar) {
    actions.push({
      key: 'help',
      cost: 'action',
      title: 'Bantu rekan',
      note: foeBeside ? 'Serangan atau bujukannya Advantage' : 'Bujukan rekan lebih mudah',
      onPress: () => run(slot, { type: 'help' }),
    });
  }
  const readyOptions = attackSkills(char).filter((sk) => sk.uses !== 0);
  actions.push(
    { key: 'dodge', cost: 'action', title: 'Bertahan', note: 'Musuh Disadvantage, menghindar Advantage', blocked: turn.rooted ? 'Kamu terjerat' : undefined, onPress: () => run(slot, { type: 'dodge' }) },
    {
      key: 'ready',
      cost: 'action',
      title: 'Siaga',
      note: 'Serang otomatis saat musuh mendekat',
      blocked: combat.reactions[slot] ? undefined : 'Reaksi sudah terpakai',
      onPress: () =>
        setChooser({
          title: 'Siaga · serangan apa?',
          options: readyOptions.map((sk) => ({ key: sk.id, label: sk.name, note: rangeText(skillRule(sk)), tone: 'attack', action: { type: 'ready', skillId: sk.id } })),
        }),
    }
  );
  const legwork = (cost: 'action' | 'bonus'): ActionButton[] => {
    const bonus = cost === 'bonus';
    const hidden = Boolean(combat.conditions[slot]?.tersembunyi);
    return [
      { key: `hide-${cost}`, cost, title: 'Sembunyi', note: 'D20 Menyelinap, target 15', blocked: hidden ? 'Sudah tersembunyi' : canHide(combat, slot) ? undefined : 'Butuh semak atau balik dinding', onPress: () => run(slot, { type: 'hide', bonus }) },
      { key: `dash-${cost}`, cost, title: 'Lari', note: `Gerak +${turn.speed} kotak`, blocked: turn.rooted ? 'Kamu terjerat' : undefined, onPress: () => run(slot, { type: 'dash', bonus }) },
      { key: `disengage-${cost}`, cost, title: 'Mundur aman', note: 'Pergi tanpa dipukul', blocked: turn.disengaged ? 'Sudah aktif' : undefined, onPress: () => run(slot, { type: 'disengage', bonus }) },
    ];
  };
  actions.push(...legwork('action'), ...(hasCunningAction(char) ? legwork('bonus') : []));

  const extraLeft = !turn.action && (turn.extra || 0) > 0;
  const available = { action: turn.action || extraLeft, bonus: turn.bonus || Boolean(nick) };
  const renderButtons = (column: 'action' | 'bonus') => {
    // Bicara selalu gratis di kolom aksi; tusukan tangan kiri gratis di kolom bonus
    const list = actions.filter((a) => {
      if (a.cost === 'free') return (a.key === 'offhand') === (column === 'bonus');
      return a.cost === column && (turn[column] || (column === 'action' && extraLeft && a.tone === 'attack'));
    });
    const spentNote = column === 'action' ? (extraLeft ? 'Serangan Ekstra: masih ada 1 serangan lagi.' : 'Aksi giliran ini sudah terpakai.') : turn.bonus ? 'Karakter ini belum punya aksi bonus.' : 'Aksi bonus sudah terpakai.';
    return (
      <>
        {(list.length === 0 || (column === 'action' && !turn.action)) && <p className="combat-hint">{spentNote}</p>}
        <div className="combat-grid">
          {list.map((a) => (
            <button
              key={a.key}
              type="button"
              className={`combat-btn ${a.tone ? `is-${a.tone}` : ''} ${a.blocked ? 'is-blocked' : ''}`}
              disabled={busy || Boolean(a.blocked && !a.onBlocked)}
              onClick={a.blocked ? a.onBlocked : a.onPress}
              onPointerEnter={(e) => a.preview && e.pointerType === 'mouse' && !battle.plan && !battle.aim && battle.showRange(a.preview)}
              onPointerLeave={(e) => a.preview && e.pointerType === 'mouse' && !battle.plan && !battle.aim && battle.showRange(null)}
            >
              <strong>{a.title}</strong>
              <span>{a.blocked || a.note}</span>
            </button>
          ))}
        </div>
      </>
    );
  };

  const endButton = (
    <button type="button" className="combat-end font-cz" disabled={busy} onClick={() => run(slot, { type: 'end' })}>
      AKHIRI{isMobile ? '' : ' GILIRAN'}
    </button>
  );
  const pips = (
    <span className="turn-pips">
      <Pip label="AKSI" on={available.action} />
      <Pip label="BONUS" on={available.bonus} />
      <Pip label="REAKSI" on={Boolean(combat.reactions[slot])} />
      <Pip label="GERAK" on={turn.move > 0} value={String(turn.move)} />
    </span>
  );
  const targetRow = target && (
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
  );
  const title = slot === activeSlot ? 'GILIRANMU' : `GILIRAN ${char.name.toUpperCase()}`;

  if (!isMobile) {
    return (
      <div className="combat-panel is-turn is-wide">
        <div className="combat-head font-cz">
          <span>{title}</span>
          {pips}
          {endButton}
        </div>
        {targetRow}
        <div className="combat-scroll">
          {errorLine}
          <div className="combat-columns">
            <section aria-label="Aksi">
              <h3 className="font-cz">AKSI</h3>
              {renderButtons('action')}
            </section>
            <section aria-label="Aksi bonus">
              <h3 className="font-cz">AKSI BONUS</h3>
              {renderButtons('bonus')}
            </section>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="combat-panel is-turn">
      <div className="combat-head font-cz">
        <span>{title}</span>
        {pips}
      </div>
      {targetRow}
      <div className="combat-tabs">
        {(['action', 'bonus'] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} className={`font-cz ${available[t] ? '' : 'is-spent'}`} onClick={() => setTab(t)}>
            {t === 'action' ? 'AKSI' : 'AKSI BONUS'}
          </button>
        ))}
        {endButton}
      </div>
      <div className="combat-scroll">
        {errorLine}
        {renderButtons(tab)}
      </div>
    </div>
  );
}
