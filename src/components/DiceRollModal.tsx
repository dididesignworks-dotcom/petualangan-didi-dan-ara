import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { PlayerSlot, RollRequest } from '../types';
import { playSfx } from '../utils/soundFx';
import { HexDie, RuneCircleSvg } from './Ornaments';

interface DiceRollResult {
  notation: string;
  dice: number[];
  kept: number;
  mod: number;
  total: number;
  mode: 'normal' | 'adv' | 'dis';
  isCrit: boolean;
  isFumble: boolean;
  outcome: string;
  note: string;
  check: string;
}

interface DiceRollModalProps {
  slot: PlayerSlot;
  characterName: string;
  initialNotation?: string;
  initialCheck?: string;
  pendingRequest?: RollRequest | null;
  onServerRoll: (opts: {
    notation: string;
    mode: 'normal' | 'adv' | 'dis';
    check: string;
    visibility: 'public' | 'secret';
    rollKind: 'player' | 'gm_request' | 'gm_public';
    publish: boolean;
  }) => Promise<DiceRollResult | null>;
  onClose: () => void;
}

export function DiceRollModal({
  slot,
  characterName,
  initialNotation = '1d20+3',
  initialCheck = 'Stealth',
  pendingRequest,
  onServerRoll,
  onClose,
}: DiceRollModalProps) {
  const [mode, setMode] = useState<'normal' | 'adv' | 'dis'>(pendingRequest?.mode || 'normal');
  const [notation, setNotation] = useState(pendingRequest?.notation || initialNotation);
  const [check, setCheck] = useState(pendingRequest?.check || initialCheck);
  const [rolling, setRolling] = useState(false);
  const [animTick, setAnimTick] = useState(0);
  const [lastResult, setLastResult] = useState<DiceRollResult | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleRoll = async (publish: boolean) => {
    setRolling(true);
    setFeedback(null);
    playSfx('dice');
    try {
      const res = await onServerRoll({
        notation,
        mode,
        check,
        visibility: 'public',
        rollKind: pendingRequest ? 'gm_request' : 'player',
        publish,
      });
      if (res) {
        setLastResult(res);
        setAnimTick((n) => n + 1);
        if (res.isCrit) {
          setTimeout(() => playSfx('crit'), 180);
        } else if (res.isFumble) {
          setTimeout(() => playSfx('fumble'), 180);
        }
        if (publish) {
          setFeedback('Hasil dadu terkirim — GM langsung melanjutkan cerita!');
        }
      }
    } finally {
      setRolling(false);
    }
  };

  const handleQuickDemoKind = async (kind: 'gm_public' | 'gm_secret') => {
    setRolling(true);
    setFeedback(null);
    playSfx('dice');
    try {
      await onServerRoll({
        notation: '1d20+4',
        mode: 'normal',
        check: kind === 'gm_secret' ? 'Roll Rahasia GM' : 'Serangan Monster',
        visibility: kind === 'gm_secret' ? 'secret' : 'public',
        rollKind: kind === 'gm_public' ? 'gm_public' : 'player',
        publish: true,
      });
      setFeedback(
        kind === 'gm_secret'
          ? 'GM melempar dadu secara rahasia… (tampil di chat)'
          : 'Roll GM terbuka tampil di chat!'
      );
    } finally {
      setRolling(false);
    }
  };

  const accent: 'gold' | 'crit' | 'fumble' = lastResult?.isCrit
    ? 'crit'
    : lastResult?.isFumble
      ? 'fumble'
      : 'gold';

  const glowBg =
    accent === 'crit'
      ? 'rgba(255,220,140,0.28)'
      : accent === 'fumble'
        ? 'rgba(200,60,40,0.26)'
        : 'rgba(214,170,90,0.18)';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      {/* Desktop Modal matching 5. Roll Dadu — PC.png */}
      <div
        className="desktop-flex glass-panel"
        style={{
          width: '100%',
          maxWidth: 1080,
          maxHeight: '92dvh',
          margin: 'auto',
          overflowY: 'auto',
          padding: '28px 34px',
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.35fr) 330px',
          gap: 28,
          alignItems: 'center',
          position: 'relative',
          background: `radial-gradient(ellipse 40% 50% at 36% 48%, ${glowBg}, transparent 70%), #080706`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Tutup popup dadu"
          onClick={onClose}
          style={{ position: 'absolute', top: 18, right: 20, background: 'none', border: 'none', color: '#E8CF8E' }}
        >
          <X size={22} />
        </button>

        {/* Left Main Roller */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 14 }}>
          <div className="font-cz" style={{ fontSize: 11, color: '#A89C86', letterSpacing: '0.2em' }}>
            {pendingRequest ? 'DIMINTA GAME MASTER' : 'LEMPARAN DADU'} · {characterName.toUpperCase()}
          </div>

          <h2 className="font-deco gold-text" style={{ margin: 0, fontSize: 34 }}>
            {check.toUpperCase()}
          </h2>

          {/* Normal / Advantage / Disadvantage */}
          <div style={{ display: 'flex', gap: 8 }}>
            {(
              [
                ['normal', 'NORMAL'],
                ['adv', 'ADVANTAGE'],
                ['dis', 'DISADVANTAGE'],
              ] as const
            ).map(([id, label]) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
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
                    color: active ? '#1A140C' : '#E8CF8E',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Giant Hex Die + Rune Ring */}
          <div
            style={{
              position: 'relative',
              width: 310,
              height: 280,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
            }}
          >
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <RuneCircleSvg
                size={290}
                color={accent === 'fumble' ? '#F08C6E' : '#E8CF8E'}
                opacity={0.34}
              />
            </div>

            {lastResult && lastResult.dice.length > 1 ? (
              lastResult.dice.map((val, idx) => {
                const isKept =
                  val === lastResult.kept &&
                  (idx === 0 || lastResult.dice[0] !== lastResult.kept);
                return (
                  <HexDie
                    key={idx}
                    value={val}
                    size={134}
                    accent={accent}
                    dimmed={!isKept}
                    animateKey={animTick}
                  />
                );
              })
            ) : (
              <HexDie
                value={lastResult ? lastResult.kept : '?'}
                size={188}
                accent={accent}
                animateKey={animTick}
              />
            )}
          </div>

          {/* Breakdown */}
          <div style={{ minHeight: 54 }}>
            {lastResult ? (
              <>
                <div className="font-cz" style={{ fontSize: 13, color: '#A89C86' }}>
                  DADU {lastResult.kept}
                  {lastResult.mod !== 0 ? ` ${lastResult.mod > 0 ? '+' : '−'} ${Math.abs(lastResult.mod)}` : ''} ={' '}
                  <span className="font-deco gold-text" style={{ fontSize: 32, verticalAlign: 'middle', marginLeft: 4 }}>
                    {lastResult.total}
                  </span>
                </div>
                <p
                  className="font-lore"
                  style={{
                    margin: '6px 0 0',
                    fontSize: 18,
                    fontStyle: 'italic',
                    color: lastResult.isCrit ? '#FFF3C9' : lastResult.isFumble ? '#F08C6E' : '#D8CDB6',
                  }}
                >
                  {lastResult.note}
                </p>
              </>
            ) : (
              <p className="font-lore" style={{ margin: '10px 0 0', fontSize: 18, fontStyle: 'italic', color: '#A89C86' }}>
                {pendingRequest?.prompt || `Siap melempar ${notation.toUpperCase()} untuk ${check}.`}
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: 12, width: '100%', maxWidth: 400, marginTop: 4 }}>
            <button
              type="button"
              className="btn-outline"
              style={{ flex: 1, height: 48 }}
              disabled={rolling}
              onClick={() => handleRoll(false)}
            >
              <span>{rolling ? 'MENGOCOK...' : 'COBA LEMPAR'}</span>
            </button>
            <button
              type="button"
              className="btn-gold"
              style={{ flex: 1, height: 48 }}
              disabled={rolling}
              onClick={async () => {
                await handleRoll(true);
                onClose();
              }}
            >
              {rolling ? 'MENGOCOK...' : 'LEMPAR & KIRIM KE GM'}
            </button>
          </div>

          {feedback && <div style={{ fontSize: 12, color: '#8FD16F' }}>{feedback}</div>}

          <div style={{ fontSize: 11, color: '#8F8470' }}>
            Angka diacak di server, tampil langsung di layar kalian berdua.
          </div>
        </div>

        {/* Right Panel: JENIS ROLL matching 5. Roll Dadu — PC.png */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 className="orn-divider">JENIS ROLL</h3>

          <div className="glass-panel" style={{ padding: '12px 14px' }}>
            <div className="font-cz" style={{ fontSize: 10, color: '#C9A45C', marginBottom: 6 }}>
              GM MINTA ROLL
            </div>
            <div style={{ fontSize: 13, color: '#DDD3BE', marginBottom: 10 }}>
              {pendingRequest ? pendingRequest.prompt : `${characterName}, lempar Perception.`}
            </div>
            <button
              type="button"
              className="btn-gold"
              style={{ minHeight: 34, padding: '0 18px', fontSize: 11 }}
              onClick={() => {
                setCheck(pendingRequest?.check || 'Perception');
                setNotation(pendingRequest?.notation || '1d20+2');
              }}
            >
              LEMPAR D20
            </button>
          </div>

          <div className="glass-panel" style={{ padding: '12px 14px' }}>
            <div className="font-cz" style={{ fontSize: 10, color: '#C9A45C', marginBottom: 6 }}>
              ROLL PEMAIN ({slot})
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['1d4', '1d6', '1d8', '1d10', '1d12', '1d20+3'].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setNotation(n);
                    setCheck(`Roll ${n.toUpperCase()}`);
                  }}
                  className="font-cz"
                  style={{
                    padding: '4px 8px',
                    fontSize: 10,
                    background: notation === n ? '#C9A45C' : '#1A1510',
                    color: notation === n ? '#1A140C' : '#E8CF8E',
                    border: '1px solid rgba(232,207,142,0.3)',
                  }}
                >
                  {n.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div
            className="glass-panel"
            style={{ padding: '12px 14px', boxShadow: '0 0 0 1px rgba(210,85,63,0.45)' }}
          >
            <div className="font-cz" style={{ fontSize: 10, color: '#E87A64', marginBottom: 6 }}>
              ROLL GM TERBUKA
            </div>
            <div style={{ fontSize: 12, color: '#DDD3BE', marginBottom: 8 }}>
              Serangan monster ke {characterName} (tampil di chat &amp; potong HP jika kena).
            </div>
            <button
              type="button"
              className="btn-outline"
              style={{ minHeight: 32 }}
              disabled={rolling}
              onClick={() => handleQuickDemoKind('gm_public')}
            >
              <span style={{ minHeight: 30, padding: '0 12px', fontSize: 10 }}>TES SERANGAN MONSTER</span>
            </button>
          </div>

          <div
            className="glass-panel"
            style={{ padding: '12px 14px', border: '1px dashed rgba(232,207,142,0.28)' }}
          >
            <div className="font-cz" style={{ fontSize: 10, color: '#A89C86', marginBottom: 6 }}>
              ROLL GM RAHASIA
            </div>
            <div style={{ fontSize: 12, fontStyle: 'italic', color: '#9F9179', marginBottom: 8 }}>
              “GM melempar dadu secara rahasia…”
            </div>
            <button
              type="button"
              className="btn-outline"
              style={{ minHeight: 32 }}
              disabled={rolling}
              onClick={() => handleQuickDemoKind('gm_secret')}
            >
              <span style={{ minHeight: 30, padding: '0 12px', fontSize: 10 }}>TES ROLL RAHASIA</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Mobile Bottom Sheet matching Roll Dadu — HP.png */}
      <div
        className="mobile-only glass-panel"
        style={{
          width: '100%',
          borderTopLeftRadius: 18,
          borderTopRightRadius: 18,
          padding: '14px 22px 28px',
          textAlign: 'center',
          background: `radial-gradient(ellipse 80% 45% at 50% 45%, ${glowBg}, transparent 70%), #110E0B`,
          borderTop: '1px solid rgba(232,207,142,0.4)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            width: 44,
            height: 4,
            borderRadius: 2,
            background: 'rgba(232,207,142,0.45)',
            margin: '0 auto 18px',
          }}
        />
        <div className="font-cz" style={{ fontSize: 11, color: '#A89C86', letterSpacing: '0.18em' }}>
          {pendingRequest ? 'GM MINTA KAMU LEMPAR' : 'LEMPAR DADU'}
        </div>
        <h2 className="font-deco gold-text" style={{ margin: '6px 0 10px', fontSize: 30 }}>
          {check.toUpperCase()}
        </h2>

        <div
          style={{
            position: 'relative',
            height: 230,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div style={{ position: 'absolute' }}>
            <RuneCircleSvg size={220} opacity={0.34} showStar={false} />
          </div>
          <HexDie value={lastResult ? lastResult.total : '?'} size={160} accent={accent} animateKey={animTick} />
        </div>

        {lastResult && (
          <div style={{ marginBottom: 12 }}>
            <span
              className="font-cz"
              style={{
                fontSize: 16,
                fontWeight: 700,
                color: lastResult.outcome === 'Gagal' || lastResult.isFumble ? '#F08C6E' : '#8FD16F',
              }}
            >
              {lastResult.outcome}
            </span>
            {feedback && (
              <div style={{ fontSize: 12, color: '#E8CF8E', marginTop: 4 }}>{feedback}</div>
            )}
          </div>
        )}

        <button
          type="button"
          className="btn-gold"
          style={{ width: '100%', height: 54, fontSize: 16 }}
          disabled={rolling}
          onClick={() => handleRoll(true)}
        >
          {rolling ? 'MENGOCOK & KIRIM KE GM...' : lastResult ? 'LEMPAR LAGI' : 'LEMPAR'}
        </button>

        <button
          type="button"
          onClick={onClose}
          className="font-cz"
          style={{
            marginTop: 14,
            background: 'none',
            border: 'none',
            color: '#A89C86',
            fontSize: 12,
            padding: 8,
          }}
        >
          KEMBALI KE CHAT
        </button>
      </div>
    </div>
  );
}
