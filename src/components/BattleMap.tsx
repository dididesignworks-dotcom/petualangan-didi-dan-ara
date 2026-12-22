import React, { useEffect, useRef } from 'react';
import { cellName, distance, GRID_COLS, GRID_ROWS, hasSight, isThicket, isWalkable } from '../../engine/grid.js';
import { skillRule } from '../../engine/skills.js';
import { terrainFor } from '../../engine/terrain.js';
import { resolveHeroPortraitUrl, resolveMonsterImageUrl } from '../campaignAssets';
import type { CharacterData, CombatFxEvent, CombatState, GridCell, PlayerSlot } from '../types';
import { DamageFloat, foeCondition, statusTags, type Battle } from './CombatPanel';

const COLS = Array.from({ length: GRID_COLS }, (_, i) => i);
const ROWS = Array.from({ length: GRID_ROWS }, (_, i) => i);
const GRID_PATH = [
  ...COLS.slice(1).map((x) => `M${x} 0V${GRID_ROWS}`),
  ...ROWS.slice(1).map((y) => `M0 ${y}H${GRID_COLS}`),
].join('');

const middle = (cell: GridCell): React.CSSProperties => ({
  left: `${((cell.x + 0.5) / GRID_COLS) * 100}%`,
  top: `${((cell.y + 0.5) / GRID_ROWS) * 100}%`,
});

const TILE_CLASS: Record<string, string> = { ':': 'is-rough', '%': 'is-thicket', o: 'is-low', '#': 'is-wall', '~': 'is-water' };
/** Tanda kecil di sudut kotak supaya gambar petanya tetap terlihat. */
const TILE_MARK: Record<string, string> = { ':': 'M.1 .9l.16-.16M.3 .9l.16-.16', '%': 'M.1 .92l.09-.24.09 .24M.26 .92l.09-.24.09 .24' };

/** Garis kotak dan koordinat A–P / 1–9. Saat bertarung, medan, dinding, dan air ikut ditandai. */
export function MapGrid({ locationId, battle }: { locationId: string; battle?: boolean }) {
  const { rows, walls } = terrainFor(locationId);
  return (
    <div className={`map-grid ${battle ? 'is-battle' : ''}`} aria-hidden="true">
      <svg viewBox={`0 0 ${GRID_COLS} ${GRID_ROWS}`} preserveAspectRatio="none">
        {battle &&
          rows.flatMap((row, y) =>
            [...row].map((t, x) =>
              t === '.' ? null : (
                <g key={`${x},${y}`} transform={`translate(${x} ${y})`}>
                  <rect className={TILE_CLASS[t]} width={1} height={1} />
                  {TILE_MARK[t] && <path className="tile-mark" d={TILE_MARK[t]} />}
                </g>
              )
            )
          )}
        <path className="map-grid-lines" d={GRID_PATH} />
        {battle &&
          [...walls].map((w) => {
            const [x, y] = w.slice(1).split(',').map(Number);
            return <path key={w} className="map-grid-edge" d={w[0] === 'v' ? `M${x + 1} ${y}v1` : `M${x} ${y + 1}h1`} />;
          })}
      </svg>
      {COLS.map((x) => (
        <span key={`c${x}`} className="map-coord is-col" style={{ left: `${((x + 0.5) / GRID_COLS) * 100}%` }}>
          {String.fromCharCode(65 + x)}
        </span>
      ))}
      {ROWS.map((y) => (
        <span key={`r${y}`} className="map-coord is-row" style={{ top: `${((y + 0.5) / GRID_ROWS) * 100}%` }}>
          {y + 1}
        </span>
      ))}
    </div>
  );
}

/** Papan tarung di atas peta: kotak yang bisa dituju, jangkauan serang, dan semua petarung. */
export function BattleLayer({
  combat,
  characters,
  assetUrls,
  battle,
  fx,
}: {
  combat: CombatState;
  characters: Record<PlayerSlot, CharacterData>;
  assetUrls: Record<string, string>;
  battle: Battle;
  fx: CombatFxEvent | null;
}) {
  // Musuh yang tumbang sudah tidak punya posisi; kotak terakhirnya diingat untuk angka damage pukulan penghabisan
  const lastSeen = useRef<{ id: string; pos: Record<string, GridCell> }>({ id: '', pos: {} });
  if (lastSeen.current.id !== combat.id) lastSeen.current = { id: combat.id, pos: {} };
  Object.assign(lastSeen.current.pos, combat.pos);

  const { driver, plan, aim, rangeOf, cells, target } = battle;
  const from = driver ? combat.pos[driver] : null;
  const rule = rangeOf ? skillRule(rangeOf.skill) : null;
  const strikeRange = rule ? Math.max(rule.reach || 0, rule.range?.[1] || 0) : 0;
  const activeKey = combat.phase === 'initiative' ? null : combat.order[combat.turnIndex]?.key;

  return (
    <>
      <MapGrid locationId={combat.locationId} battle />
      <svg className="battle-svg" viewBox={`0 0 ${GRID_COLS} ${GRID_ROWS}`} preserveAspectRatio="none" aria-hidden="true">
        {from &&
          strikeRange > 0 &&
          ROWS.flatMap((y) =>
            COLS.map((x) => {
              const dist = distance(from, { x, y });
              if (dist === 0 || dist > strikeRange || !isWalkable(combat.locationId, { x, y }) || !hasSight(combat.locationId, from, { x, y })) return null;
              return <rect key={`${x},${y}`} className="is-strike" x={x} y={y} width={1} height={1} />;
            })
          )}
        {plan && plan.path.length > 1 && (
          <polyline className="battle-path" points={plan.path.map((c) => `${c.x + 0.5},${c.y + 0.5}`).join(' ')} />
        )}
      </svg>

      {!rangeOf &&
        cells.map((c) => {
          const picked = plan?.cell.x === c.x && plan.cell.y === c.y;
          return (
            <button
              key={`${c.x},${c.y}`}
              type="button"
              className={`battle-cell ${aim ? 'is-aim' : ''} ${picked ? 'is-picked' : ''}`}
              style={{ left: `${(c.x / GRID_COLS) * 100}%`, top: `${(c.y / GRID_ROWS) * 100}%` }}
              aria-label={`${aim ? 'Muncul di' : 'Pindah ke'} ${cellName(c)}`}
              aria-pressed={picked}
              disabled={battle.busy}
              onClick={() => (picked ? battle.confirmPlan() : battle.pickCell(c))}
            >
              {picked ? cellName(c) : ''}
            </button>
          );
        })}

      {combat.order.map((entry) => {
        const isFoe = entry.kind === 'foe';
        const foe = isFoe ? combat.foes.find((f) => f.key === entry.key) : null;
        const char = isFoe ? null : characters[entry.key as PlayerSlot];
        const hit = fx?.key === entry.key ? fx : null;
        const at = combat.pos[entry.key] || (hit ? lastSeen.current.pos[entry.key] : null);
        if (!at || (isFoe && !foe)) return null;

        const src = foe ? resolveMonsterImageUrl(foe, assetUrls, 'token') : resolveHeroPortraitUrl(char, assetUrls, 'avatar');
        const down = foe ? foe.hp <= 0 : (char?.hp ?? 1) <= 0;
        const condition = foe ? foeCondition(foe.hp, foe.hpMax) : null;
        const number = foe?.name.match(/\s(\d+)$/)?.[1];
        const tags = statusTags(combat, entry.key);
        const look = [
          'fighter',
          foe ? (foe.calm ? 'is-calm' : 'is-foe') : 'is-hero',
          entry.key === activeKey && 'is-active',
          down && 'is-down',
          foe && target?.key === foe.key && driver && 'is-target',
          tags.includes('Tersembunyi') && 'is-hidden',
        ]
          .filter(Boolean)
          .join(' ');
        const body = (
          <>
            <span className="fighter-face">{src ? <img src={src} alt="" draggable={false} /> : entry.name.charAt(0)}</span>
            {number && <span className="fighter-num">{number}</span>}
            {foe ? (
              <span className="fighter-mark" style={{ background: foe.calm ? '#8FD16F' : condition?.color }} />
            ) : (
              <span className="fighter-hp">
                <span style={{ width: `${Math.max(0, Math.min(100, ((char?.hp ?? 0) / Math.max(1, char?.hpMax ?? 1)) * 100))}%` }} />
              </span>
            )}
            <DamageFloat fx={hit} />
          </>
        );
        return foe && !foe.calm && !down ? (
          <button
            key={entry.key}
            type="button"
            className={look}
            style={middle(at)}
            title={[foe.name, condition?.label.toLowerCase(), cellName(at), ...tags].join(' · ')}
            aria-label={`Pilih target ${foe.name} di ${cellName(at)}, kondisi ${condition?.label.toLowerCase()}`}
            onClick={() => battle.setTargetKey(foe.key)}
          >
            {body}
          </button>
        ) : (
          <div key={entry.key} className={look} style={middle(at)} title={[entry.name, cellName(at), ...tags].join(' · ')}>
            {body}
          </div>
        );
      })}
    </>
  );
}

/** Peta yang bisa digeser di HP; selalu menengah ke karakter yang sedang beraksi. */
export function BattleScroll({ combat, focusKey, children }: { combat: CombatState; focusKey: string | null; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const cell = focusKey ? combat.pos[focusKey] : null;
  useEffect(() => {
    const box = ref.current;
    if (!box || !cell) return;
    box.scrollTo({ left: ((cell.x + 0.5) / GRID_COLS) * box.scrollWidth - box.clientWidth / 2, behavior: 'smooth' });
  }, [focusKey, cell?.x, cell?.y]);
  return (
    <div className="battle-scroll" ref={ref}>
      {children}
    </div>
  );
}

/** Bilah di bawah peta: petunjuk gerak, lalu konfirmasi begitu satu kotak dipilih. */
export function MoveBar({ combat, battle }: { combat: CombatState; battle: Battle }) {
  const { driver, plan, aim, rangeOf } = battle;
  if (!driver || !combat.turn) return null;
  const { move, rooted } = combat.turn;

  if (plan) {
    return (
      <div className="move-bar is-plan" role="status">
        <div className="move-bar-text">
          <strong className="font-cz">
            {plan.mode === 'teleport' ? `MUNCUL DI ${cellName(plan.cell)}` : `KE ${cellName(plan.cell)} · ${plan.cost} JATAH GERAK`}
          </strong>
          {isThicket(combat.locationId, plan.cell) && <span>Semak lebat: bisa dipakai bersembunyi</span>}
          {plan.provoked.length > 0 && <span className="is-warn">{plan.provoked.join(' & ')} bisa memukulmu saat pergi</span>}
        </div>
        <button type="button" className="move-bar-cancel" disabled={battle.busy} onClick={battle.clear}>
          Batal
        </button>
        <button type="button" className="btn-gold move-bar-go" disabled={battle.busy} onClick={battle.confirmPlan}>
          {plan.mode === 'teleport' ? 'LOMPAT' : 'PINDAH'}
        </button>
      </div>
    );
  }
  return (
    <div className="move-bar" role="status">
      <div className="move-bar-text">
        <span>
          {rangeOf
            ? rangeOf.note
            : aim
              ? `Pilih kotak ungu untuk ${aim.name}`
              : rooted
                ? 'Kamu terjerat, tidak bisa bergerak di giliran ini'
                : move > 0
                  ? `Ketuk kotak emas untuk bergerak · sisa ${move}`
                  : 'Jatah gerak habis'}
        </span>
      </div>
      {(aim || rangeOf) && (
        <button type="button" className="move-bar-cancel" onClick={battle.clear}>
          {aim ? 'Batal' : 'Tutup'}
        </button>
      )}
    </div>
  );
}
