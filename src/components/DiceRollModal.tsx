import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { RollChoice, RollPayload, RollRequest } from '../types';
import { playSfx } from '../utils/soundFx';
import { HexDie, RuneCircleSvg } from './Ornaments';

const DICE = [4, 6, 8, 10, 12, 20];

function requiredSides(notation: string): number[] {
  return [...notation.matchAll(/d(\d+)/gi)].map((m) => Number(m[1]));
}

export function diceLabel(notation: string): string {
  return [...notation.matchAll(/(\d*)d(\d+)/gi)]
    .map((m) => `${m[1] && m[1] !== '1' ? m[1] : ''}D${m[2]}`)
    .join(' + ');
}

/** Baris dadu D4–D20: hanya dadu yang diminta GM yang menyala. */
export function DiceStrip({ notation, onRoll }: { notation: string; onRoll?: () => void }) {
  const needed = requiredSides(notation);
  const sides = [...new Set([...DICE, ...needed])].sort((a, b) => a - b);
  return (
    <div className="dice-strip">
      {sides.map((s) => {
        const active = needed.includes(s);
        return (
          <button
            key={s}
            type="button"
            className={`dice-chip font-cz ${active ? 'is-needed' : ''}`}
            disabled={!active || !onRoll}
            onClick={onRoll}
            aria-label={active ? `Lempar D${s}` : `D${s} tidak dibutuhkan`}
          >
            D{s}
          </button>
        );
      })}
    </div>
  );
}

const HEADLINE: Record<string, string> = {
  check: 'GM MEMINTA LEMPARAN',
  initiative: 'URUTAN GILIRAN',
  attack: 'LEMPARAN SERANGAN',
  damage: 'LEMPARAN DAMAGE',
  heal: 'LEMPARAN PEMULIHAN',
  hide: 'LEMPARAN BERSEMBUNYI',
  stabilize: 'LEMPARAN PERTOLONGAN',
  death: 'DADU PENYELAMAT',
  save: 'LEMPARAN BERTAHAN',
};

interface DiceRollModalProps {
  request: RollRequest;
  characterName: string;
  /** Hasil resmi dari server, dibaca dari chat realtime begitu tersedia. */
  result: RollPayload | null;
  /** Lemparan lanjutan untuk karakter yang sama, misalnya damage setelah serangan kena. */
  nextRequest: RollRequest | null;
  onRoll: (request: RollRequest, choice: RollChoice) => Promise<void>;
  onNext: (request: RollRequest) => void;
  onClose: () => void;
}

export function DiceRollModal({
  request,
  characterName,
  result,
  nextRequest,
  onRoll,
  onNext,
  onClose,
}: DiceRollModalProps) {
  const [rolling, setRolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [riderIds, setRiderIds] = useState<string[]>([]);
  const [spare, setSpare] = useState(false);

  useEffect(() => {
    setRolling(false);
    setError(null);
    setRiderIds([]);
    setSpare(false);
  }, [request.id]);

  // Hasil gagal ditahan: pemain memilih memakai Inspirasi Heroik atau tidak
  const held = result ? null : request.held || null;
  useEffect(() => {
    if (held) setRolling(false);
  }, [Boolean(held)]);

  useEffect(() => {
    if (!result) return;
    setRolling(false);
    if (result.isCrit) playSfx('crit');
    else if (result.isFumble) playSfx('fumble');
  }, [result?.requestId]);

  // Tidak ada lemparan lanjutan: kembali ke permainan setelah hasilnya sempat terbaca
  useEffect(() => {
    if (!result || nextRequest) return;
    const timer = window.setTimeout(onClose, 2400);
    return () => window.clearTimeout(timer);
  }, [result?.requestId, nextRequest?.id]);

  const handleRoll = async (decision?: RollChoice['decision']) => {
    if (rolling || result || (held && !decision)) return;
    setRolling(true);
    setError(null);
    playSfx('dice');
    try {
      await onRoll(request, { riderIds, spare, decision });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dadu gagal dilempar. Coba lagi.');
      setRolling(false);
    }
  };

  const accent = result?.isCrit ? 'crit' : result?.isFumble ? 'fumble' : 'gold';
  const failed = Boolean(result && (/gagal|meleset/i.test(result.outcome) || result.isFumble));
  const faces = held ? held.faces : result && result.mode !== 'normal' ? result.dice : [];
  const kept = held ? held.kept : result?.kept;

  return (
    <div className="modal-backdrop dice-backdrop" onClick={rolling ? undefined : onClose}>
      <div className="glass-panel dice-modal" role="dialog" aria-label={request.check} onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Tutup popup dadu" className="dice-close" onClick={onClose}>
          <X size={22} />
        </button>

        <div className="font-cz dice-kicker">
          {HEADLINE[request.kind || 'check']} · {characterName.toUpperCase()}
        </div>
        <h2 className="font-deco gold-text dice-title">{request.check.toUpperCase()}</h2>
        {request.purpose && request.purpose !== request.check && (
          <p className="font-lore dice-purpose">Untuk {request.purpose}</p>
        )}
        {request.mode !== 'normal' && (
          <div className="font-cz dice-mode">
            {request.mode === 'adv' ? 'ADVANTAGE · 2D20, AMBIL TERTINGGI' : 'DISADVANTAGE · 2D20, AMBIL TERENDAH'}
          </div>
        )}

        {request.why && <p className="dice-why">{request.why}</p>}

        <div className="dice-stage">
          <div className="dice-rune">
            <RuneCircleSvg size={230} color={accent === 'fumble' ? '#F08C6E' : '#E8CF8E'} opacity={0.34} />
          </div>
          {faces.length === 2 ? (
            faces.map((val, idx) => (
              <HexDie
                key={idx}
                value={val}
                size={112}
                accent={accent}
                dimmed={idx !== faces.indexOf(kept ?? 0)}
                animateKey={idx + 1}
              />
            ))
          ) : (
            <div className={rolling ? 'dice-shaking' : undefined}>
              <HexDie
                value={kept ?? (diceLabel(request.notation).length <= 4 ? diceLabel(request.notation) : '?')}
                size={164}
                accent={accent}
                animateKey={result ? 1 : 0}
              />
            </div>
          )}
        </div>

        {result ? (
          <div aria-live="polite">
            <div className="font-cz dice-math">
              {result.notation.toUpperCase()} · DADU {result.kept}
              {result.mod !== 0 ? ` ${result.mod > 0 ? '+' : '−'} ${Math.abs(result.mod)}` : ''} ={' '}
              <span className="font-deco gold-text">{result.total}</span>
            </div>
            <div className={`font-cz dice-outcome ${failed ? 'is-bad' : ''}`}>{result.outcome}</div>
          </div>
        ) : held ? (
          <div aria-live="polite">
            <div className="font-cz dice-math">
              {request.notation.toUpperCase()} = <span className="font-deco gold-text">{held.total}</span>
            </div>
            <div className="font-cz dice-outcome is-bad">{held.outcome}</div>
            <p className="dice-why">Kamu punya Inspirasi Heroik. Lempar ulang satu dadu?</p>
          </div>
        ) : (
          <>
            <DiceStrip notation={request.notation} onRoll={rolling ? undefined : () => void handleRoll()} />
            {(request.riders || []).map((r) => (
              <label key={r.id} className="dice-rider">
                <input
                  type="checkbox"
                  checked={riderIds.includes(r.id)}
                  disabled={rolling}
                  onChange={(e) =>
                    setRiderIds((prev) => (e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)))
                  }
                />
                <span>
                  Tambah {r.name} (+{r.notation}{r.type ? ` ${r.type}` : ''}){r.uses > 0 ? ` · sisa ${r.uses}` : ''}
                  {r.cost === 'bonus' ? ' · memakai aksi bonus' : ''}
                </span>
              </label>
            ))}
            {request.canSpare && (
              <label className="dice-rider">
                <input type="checkbox" checked={spare} disabled={rolling} onChange={(e) => setSpare(e.target.checked)} />
                <span>Lumpuhkan saja: bila ini pukulan terakhir, musuh pingsan dan tidak mati</span>
              </label>
            )}
          </>
        )}

        {error && <div className="dice-error">{error}</div>}

        {held ? (
          <div className="dice-choice">
            <button type="button" className="btn-gold dice-action" disabled={rolling} onClick={() => void handleRoll('reroll')}>
              ★ LEMPAR ULANG
            </button>
            <button type="button" className="btn-outline dice-action" disabled={rolling} onClick={() => void handleRoll('accept')}>
              <span>TERIMA</span>
            </button>
          </div>
        ) : !result ? (
          <button type="button" className="btn-gold dice-action" disabled={rolling} onClick={() => void handleRoll()}>
            {rolling ? 'MENGOCOK…' : `LEMPAR ${diceLabel(request.notation)}`}
          </button>
        ) : nextRequest ? (
          <button type="button" className="btn-gold dice-action" onClick={() => onNext(nextRequest)}>
            LANJUT · {diceLabel(nextRequest.notation)} {nextRequest.kind === 'damage' ? 'DAMAGE' : ''}
          </button>
        ) : (
          <button type="button" className="btn-outline dice-action" onClick={onClose}>
            <span>LANJUTKAN</span>
          </button>
        )}
      </div>
    </div>
  );
}
