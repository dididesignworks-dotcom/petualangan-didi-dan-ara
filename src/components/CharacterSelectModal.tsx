import React, { useState } from 'react';
import { Check, Lock, Shield, Unlock } from 'lucide-react';
import type { CharacterData, PlayerSlot, RoomData } from '../types';
import { CornerFiligree, GoldEmblem, OctagonAvatar } from './Ornaments';
import { resolveHeroPortraitUrl } from '../campaignAssets';
import { slotsOf } from '../../engine/slots.js';

/** Pahlawan siap pakai di demo bersama (sama dengan campaigns/heroPresets.js). */
const DEMO_HEROES = [
  { which: 'diduw', title: 'Diduw', sub: 'Paladin · Lv 3 · tangguh di depan' },
  { which: 'ara', title: 'Ara', sub: 'Rogue · Lv 3 · lincah dan mematikan' },
  { which: 'nimbus', title: 'Nimbus', sub: 'Wizard Evoker · Lv 3 · sihir jarak jauh' },
];

interface CharacterSelectModalProps {
  room: RoomData;
  characters: Record<PlayerSlot, CharacterData>;
  assetUrls: Record<string, string>;
  currentUid: string;
  deviceId: string;
  isRoomOwner: boolean;
  onClaimSlot: (slot: PlayerSlot) => Promise<void>;
  onForceReleaseSlot: (slot: PlayerSlot) => Promise<void>;
  /** Demo bersama: pilih pahlawan untuk slotmu. */
  onPickHero?: (which: string) => Promise<void>;
  onLeaveRoom: () => void;
}

export function CharacterSelectModal({
  room,
  characters,
  assetUrls,
  currentUid,
  deviceId,
  isRoomOwner,
  onClaimSlot,
  onForceReleaseSlot,
  onPickHero,
  onLeaveRoom,
}: CharacterSelectModalProps) {
  const slots = slotsOf(room);
  // Demo bersama: pemilik selalu K1, pemain ke-n memakai slot ke-n
  const mySlot: PlayerSlot | null =
    room.ownerId === currentUid ? 'K1' : slots[Math.max(0, (room.memberUids || []).indexOf(currentUid))] || null;
  const [pickingHero, setPickingHero] = useState<string | null>(null);
  const pickHero = async (which: string) => {
    if (!onPickHero) return;
    setErrMsg(null);
    setPickingHero(which);
    try {
      await onPickHero(which);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Gagal memilih pahlawan.');
    } finally {
      setPickingHero(null);
    }
  };
  const [claimingSlot, setClaimingSlot] = useState<PlayerSlot | null>(null);
  const [releasingSlot, setReleasingSlot] = useState<PlayerSlot | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleSelect = async (slot: PlayerSlot) => {
    setErrMsg(null);
    setClaimingSlot(slot);
    try {
      await onClaimSlot(slot);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Gagal memilih karakter.');
    } finally {
      setClaimingSlot(null);
    }
  };

  const handleForceRelease = async (slot: PlayerSlot) => {
    setErrMsg(null);
    setReleasingSlot(slot);
    try {
      await onForceReleaseSlot(slot);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Gagal melepas kunci karakter.');
    } finally {
      setReleasingSlot(null);
    }
  };

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 10,
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px 36px',
      }}
    >
      <div
        className="glass-panel"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 780,
          padding: '28px 22px 24px',
          border: '1px solid rgba(232, 207, 142, 0.4)',
          background:
            'radial-gradient(ellipse 70% 45% at 50% 0%, rgba(201,164,92,0.16), transparent 72%), rgba(16,13,10,0.95)',
        }}
      >
        <CornerFiligree />

        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <GoldEmblem size={42} />
          </div>
          <div className="font-cz" style={{ fontSize: 10.5, color: '#C9A45C', letterSpacing: '0.2em' }}>
            ROOM · {room.code} · {room.worldName.toUpperCase()}
          </div>
          <h1 className="font-deco gold-text" style={{ margin: '6px 0 6px', fontSize: 'clamp(22px, 5vw, 30px)' }}>
            PILIH KARAKTERMU
          </h1>
          <p className="font-lore" style={{ margin: 0, fontSize: 17, color: '#CFC4AE' }}>
            Pilih karakter yang ingin kamu mainkan. Karakter yang sudah dipilih akan otomatis{' '}
            <em style={{ color: '#E8CF8E' }}>terkunci</em> dan tidak bisa dipakai perangkat/akun lain.
          </p>
        </div>

        {errMsg && (
          <div
            role="alert"
            style={{
              marginBottom: 16,
              padding: '10px 14px',
              background: 'rgba(180, 52, 40, 0.18)',
              border: '1px solid rgba(226, 108, 86, 0.55)',
              color: '#FFD2C6',
              fontSize: 13,
              textAlign: 'center',
            }}
          >
            {errMsg}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 16,
          }}
        >
          {slots.map((slot) => {
            const ch = characters[slot];
            if (!ch && room.heroPick) {
              const mine = slot === mySlot;
              return (
                <div key={slot} className="hair-box" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <span className="font-cz" style={{ fontSize: 11, color: '#C9A45C', letterSpacing: '0.16em' }}>
                    PEMAIN {slot.slice(1)} · {mine ? 'PILIH PAHLAWANMU' : 'MENUNGGU'}
                  </span>
                  {mine ? (
                    DEMO_HEROES.map((h) => {
                      const takenBy = room.demoHeroes?.[h.which];
                      return (
                        <button
                          key={h.which}
                          type="button"
                          className="hair-box level-choice"
                          disabled={Boolean(takenBy) || pickingHero !== null}
                          onClick={() => void pickHero(h.which)}
                        >
                          <strong className="font-cz">{pickingHero === h.which ? 'MEMILIH…' : h.title}</strong>
                          <span className="font-lore">{takenBy ? `Sudah dipakai ${takenBy}` : h.sub}</span>
                        </button>
                      );
                    })
                  ) : (
                    <p className="font-lore" style={{ margin: 0, fontSize: 15.5, color: '#B7AA92' }}>
                      Belum ada pemain di slot ini. Bagikan kode <strong>{room.code}</strong> dan PIN room ke temanmu.
                    </p>
                  )}
                </div>
              );
            }
            const claim = room.claimedSlots?.[slot] || null;
            const isMine = Boolean(claim && claim.uid === currentUid && claim.deviceId === deviceId);
            const isLockedByOther = Boolean(claim && !isMine);
            const portraitUrl = resolveHeroPortraitUrl(ch, assetUrls, 'avatar');

            return (
              <div
                key={slot}
                className="hair-box"
                style={{
                  padding: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  borderColor: isMine
                    ? 'rgba(143, 209, 111, 0.65)'
                    : isLockedByOther
                      ? 'rgba(210, 85, 63, 0.45)'
                      : 'rgba(232, 207, 142, 0.36)',
                  background: isLockedByOther
                    ? 'rgba(20, 13, 12, 0.85)'
                    : 'radial-gradient(ellipse at 50% 0%, rgba(201,164,92,0.12), rgba(14,11,9,0.92) 72%)',
                  opacity: isLockedByOther ? 0.82 : 1,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className="font-cz" style={{ fontSize: 11, color: '#C9A45C', letterSpacing: '0.16em' }}>
                    {room.solo
                      ? 'PAHLAWAN · DEMO SOLO'
                      : room.heroPick
                        ? `PEMAIN ${slot.slice(1)}${slot === 'K1' ? ' · TUAN RUMAH' : ''}`
                        : slot === 'K1'
                          ? 'KARAKTER 1 · PEMIMPIN'
                          : 'KARAKTER 2 · PASANGAN'}
                  </span>
                  {isLockedByOther ? (
                    <span
                      className="font-cz"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        fontSize: 9.5,
                        background: 'rgba(210, 85, 63, 0.2)',
                        border: '1px solid rgba(210, 85, 63, 0.55)',
                        color: '#FFB09C',
                      }}
                    >
                      <Lock size={11} /> TERKUNCI
                    </span>
                  ) : isMine ? (
                    <span
                      className="font-cz"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        fontSize: 9.5,
                        background: 'rgba(143, 209, 111, 0.16)',
                        border: '1px solid rgba(143, 209, 111, 0.5)',
                        color: '#A9E68B',
                      }}
                    >
                      <Check size={11} /> DIPILIH OLEHMU
                    </span>
                  ) : (
                    <span
                      className="font-cz"
                      style={{
                        padding: '3px 8px',
                        fontSize: 9.5,
                        background: 'rgba(232, 207, 142, 0.14)',
                        border: '1px solid rgba(232, 207, 142, 0.42)',
                        color: '#FFF3C9',
                      }}
                    >
                      TERSEDIA
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <OctagonAvatar size={70} src={portraitUrl} fallback={slot} active={!isLockedByOther} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="font-deco gold-text" style={{ fontSize: 22, lineHeight: 1.15 }}>
                      {(ch?.name || `Karakter ${slot.slice(1)}`).toUpperCase()}
                    </div>
                    <div style={{ fontSize: 12.5, color: '#B7AA92', marginTop: 4 }}>
                      {ch ? `${ch.race} · ${ch.className} · Lv ${ch.level}` : 'Memuat data karakter…'}
                    </div>
                    {ch && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6, fontSize: 11.5, color: '#E8CF8E' }}>
                        <span>HP {ch.hp}/{ch.hpMax}</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Shield size={12} /> AC {ch.ac}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {ch?.background && (
                  <p
                    className="font-lore"
                    style={{
                      margin: 0,
                      fontSize: 15.5,
                      lineHeight: 1.4,
                      color: '#CFC5B1',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {ch.background}
                  </p>
                )}

                {isLockedByOther ? (
                  <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div
                      style={{
                        padding: '9px 10px',
                        background: 'rgba(210, 85, 63, 0.12)',
                        border: '1px solid rgba(210, 85, 63, 0.34)',
                        fontSize: 12,
                        color: '#E8B5A7',
                        textAlign: 'center',
                      }}
                    >
                      Sedang dimainkan oleh <strong>{claim?.displayName || 'perangkat lain'}</strong>
                    </div>
                    {isRoomOwner && (
                      <button
                        type="button"
                        disabled={releasingSlot === slot}
                        onClick={() => handleForceRelease(slot)}
                        className="font-cz"
                        style={{
                          padding: '6px 10px',
                          background: 'transparent',
                          border: '1px dashed rgba(232, 207, 142, 0.34)',
                          color: '#C9A45C',
                          fontSize: 10,
                          letterSpacing: '0.12em',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                        }}
                      >
                        <Unlock size={12} />
                        {releasingSlot === slot ? 'MELEPAS…' : 'LEPAS KUNCI (ADMIN)'}
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn-gold"
                    disabled={claimingSlot !== null || !ch || (room.heroPick && !isRoomOwner && slot !== mySlot)}
                    onClick={() => handleSelect(slot)}
                    style={{ width: '100%', minHeight: 46, marginTop: 'auto' }}
                  >
                    {claimingSlot === slot
                      ? 'MEMASUKI ROOM…'
                      : isMine
                        ? `LANJUT SEBAGAI ${(ch?.name || slot).toUpperCase()}`
                        : `MAINKAN ${(ch?.name || slot).toUpperCase()}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: 18, display: 'flex', justifyContent: 'center' }}>
          <button type="button" className="btn-outline" onClick={onLeaveRoom}>
            <span>← KEMBALI KE MENU</span>
          </button>
        </div>
      </div>
    </div>
  );
}
