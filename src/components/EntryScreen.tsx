import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Trash2, Users } from 'lucide-react';
import { GoldEmblem, RuneCircleSvg } from './Ornaments';
import { BeginnerTutorial } from './BeginnerTutorial';
import { CharacterSpeciesGuide } from './CharacterSpeciesGuide';
import type { RoomData } from '../types';
import { getStandaloneBrowserUrl } from '../firebase';
import { useBackHandler } from '../utils/backNavigation';

/** Pahlawan untuk demo solo: karakter lama bawaan, karakter dari room lain, atau dibuat baru (PC). */
export type DemoHero =
  | { from: 'preset'; which: 'diduw' | 'ara' | 'nimbus' | 'paladin' | 'rogue' }
  | { from: 'room'; roomId: string; slot: 'K1' | 'K2' }
  | { from: 'new' };

interface EntryScreenProps {
  user: User | null;
  rooms: RoomData[];
  busy: boolean;
  error: string | null;
  needsExternalBrowser: boolean;
  tutorialCompleted: boolean;
  onTutorialComplete: () => void;
  onJoinRoom: (code: string, pin: string) => Promise<void>;
  onCreateRoom: (worldName: string, pin: string, seedDemo: boolean, players: 1 | 2) => Promise<void>;
  onCreateDemo: (hero: DemoHero, keyFromRoomId: string, players: number, pin: string) => Promise<void>;
  onOpenExistingRoom: (roomId: string) => void;
  onDeleteRoom: (roomId: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function EntryScreen({
  user,
  rooms,
  busy,
  error,
  needsExternalBrowser,
  tutorialCompleted,
  onTutorialComplete,
  onJoinRoom,
  onCreateRoom,
  onCreateDemo,
  onOpenExistingRoom,
  onDeleteRoom,
  onSignOut,
}: EntryScreenProps) {
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [guideMode, setGuideMode] = useState<'none' | 'tutorial' | 'characters'>('none');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createSeed, setCreateSeed] = useState(false);
  const [players, setPlayers] = useState<1 | 2>(2);
  const [worldName, setWorldName] = useState('Misteri Lentera Lembah Senja');
  const [newPin, setNewPin] = useState('1234');
  const [roomToDelete, setRoomToDelete] = useState<RoomData | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [demoPick, setDemoPick] = useState<string>('');
  const [demoPlayers, setDemoPlayers] = useState<1 | 2 | 3>(1);
  const [demoPin, setDemoPin] = useState('1234');
  const roomCodeInputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(showDemo, () => !busy && setShowDemo(false), 30);

  const startDemo = async () => {
    const [, which] = (demoPick || 'preset:diduw').split(':');
    const hero: DemoHero = { from: 'preset', which: which === 'ara' || which === 'nimbus' ? which : 'diduw' };
    // Kunci Gemini disalin dari room asal, atau dari room milikmu yang sudah tersambung ke Gemini
    const keyRoom = rooms.find((r) => r.ownerId === user?.uid && r.geminiConnected)?.id || '';
    await onCreateDemo(hero, keyRoom, demoPlayers, demoPin.trim() || '1234');
    setShowDemo(false);
  };

  // Hardware/browser Back button for guides and modals on Menu Utama
  useBackHandler(
    guideMode !== 'none',
    () => {
      setGuideMode('none');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    10
  );
  useBackHandler(showCreateModal, () => setShowCreateModal(false), 30);
  useBackHandler(
    Boolean(roomToDelete),
    () => {
      if (!deleting) setRoomToDelete(null);
    },
    30
  );

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !pin.trim()) return;
    await onJoinRoom(code.trim().toUpperCase(), pin.trim());
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateRoom(worldName.trim() || 'Misteri Lentera Lembah Senja', newPin.trim() || '1234', createSeed, players);
    setShowCreateModal(false);
  };

  if (guideMode === 'tutorial') {
    return (
      <BeginnerTutorial
        onComplete={onTutorialComplete}
        onOpenCharacters={() => {
          setGuideMode('characters');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onBack={(focusInput) => {
          setGuideMode('none');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (focusInput) {
            window.setTimeout(() => {
              roomCodeInputRef.current?.focus();
            }, 220);
          }
        }}
      />
    );
  }

  if (guideMode === 'characters') {
    return (
      <CharacterSpeciesGuide
        onBack={() => {
          setGuideMode('none');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

  return (
    <main
      style={{
        position: 'relative',
        zIndex: 5,
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '28px 20px 44px',
        overflow: 'hidden',
      }}
    >
      {/* Subtle background rune circle */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -52%)',
          pointerEvents: 'none',
        }}
      >
        <RuneCircleSvg size={540} opacity={0.14} />
      </div>

      {/* Top right user status if signed in */}
      {user && (
        <div
          style={{
            position: 'fixed',
            top: 14,
            right: 16,
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '6px 12px',
            background: 'rgba(20, 16, 12, 0.85)',
            border: '1px solid rgba(232, 207, 142, 0.25)',
            fontSize: 12,
          }}
        >
          <span style={{ color: '#C9A45C' }}>{user.displayName || user.email}</span>
          <button
            type="button"
            onClick={onSignOut}
            style={{
              background: 'none',
              border: 'none',
              color: '#A89C86',
              textDecoration: 'underline',
              fontSize: 11,
              padding: 0,
            }}
          >
            Keluar
          </button>
        </div>
      )}

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 420,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 16,
        }}
      >
        {/* Atmospheric crest header matching Masuk — HP.png */}
        <p
          className="font-cz"
          style={{
            margin: '0 0 8px',
            fontSize: 11,
            letterSpacing: '0.26em',
            color: '#9F9179',
          }}
        >
          PETUALANGAN DND BERDUA
        </p>

        <GoldEmblem size={48} />

        <div>
          <h1
            className="font-deco gold-text"
            style={{
              margin: '4px 0 4px',
              fontSize: 'clamp(24px, 6.2vw, 34px)',
              lineHeight: 1.18,
              letterSpacing: '0.05em',
            }}
          >
            PETUALANGAN DIDI DAN ARA
          </h1>
          <p
            className="font-lore"
            style={{
              margin: 0,
              fontSize: 17,
              color: '#B6AA94',
              fontStyle: 'italic',
            }}
          >
            Cerita interaktif bersama Game Master
          </p>
        </div>

        {/* Beginner Guides Stack right before Masuk Room */}
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            id="open-beginner-tutorial-btn"
            type="button"
            className={`tut-entry-card ${tutorialCompleted ? 'is-done' : ''}`}
            onClick={() => {
              setGuideMode('tutorial');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <div className="tut-icon-ring" aria-hidden="true">
              {tutorialCompleted ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8FD16F" strokeWidth="2.4">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" stroke="#FFF3C9" strokeWidth="1.6" />
                  <polygon points="12,6.5 17.5,15.5 6.5,15.5" stroke="#E8CF8E" strokeWidth="1.2" />
                </svg>
              )}
            </div>
            <div className="tut-entry-text">
              <div className="tut-entry-kicker">
                {tutorialCompleted ? '✓ Panduan Selesai' : 'Baru Pertama Main D&D?'}
              </div>
              <div className="tut-entry-title">
                {tutorialCompleted ? 'Siap Masuk Room!' : 'Pelajari Cara Main · 2 Menit'}
              </div>
              <div className="tut-entry-sub">
                {tutorialCompleted
                  ? 'Ketuk jika ingin mengulang cara main'
                  : 'Simpel, interaktif, tanpa hafal aturan'}
              </div>
            </div>
            <span className="tut-arrow" aria-hidden="true">
              →
            </span>
          </button>

          <button
            id="open-character-species-guide-btn"
            type="button"
            className="tut-entry-card guide-entry-card"
            onClick={() => {
              setGuideMode('characters');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <div className="tut-icon-ring" aria-hidden="true" style={{ color: '#FFF3C9' }}>
              <Users size={20} strokeWidth={1.7} />
            </div>
            <div className="tut-entry-text">
              <div className="tut-entry-kicker">Kenalan Dengan Tokoh</div>
              <div className="tut-entry-title">Pengenalan Karakter &amp; Spesies</div>
              <div className="tut-entry-sub">12 Kelas &amp; 9 Spesies — sederhana &amp; mudah dimengerti</div>
            </div>
            <span className="tut-arrow" aria-hidden="true">
              →
            </span>
          </button>
        </div>

        <form
          onSubmit={handleJoin}
          style={{
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            marginTop: 4,
          }}
        >
          <div className="orn-divider" style={{ marginBottom: 2 }}>
            MASUK KE ROOM
          </div>

          <input
            ref={roomCodeInputRef}
            id="room-code-input"
            className="gold-input font-cz"
            placeholder="KODE ROOM"
            aria-label="Kode room"
            value={code}
            maxLength={10}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            style={{ textAlign: 'center', letterSpacing: '0.22em', height: 54 }}
          />
          <input
            id="room-pin-input"
            className="gold-input font-cz"
            type="password"
            inputMode="numeric"
            placeholder="PIN"
            aria-label="PIN room"
            value={pin}
            maxLength={6}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            style={{ textAlign: 'center', letterSpacing: '0.32em', height: 54 }}
          />

          {error && (
            <div
              role="alert"
              style={{
                padding: '10px 14px',
                background: 'rgba(130, 32, 24, 0.32)',
                border: '1px solid rgba(210, 85, 63, 0.65)',
                color: '#FFD2C6',
                fontSize: 13,
                lineHeight: 1.45,
              }}
            >
              {error}
              {needsExternalBrowser && (
                <div style={{ marginTop: 8 }}>
                  <a
                    href={getStandaloneBrowserUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: '#FFF3C9', fontWeight: 600 }}
                  >
                    Open in Browser to Sign In
                  </a>
                </div>
              )}
            </div>
          )}

          <button
            id="join-room-btn"
            type="submit"
            className="btn-gold"
            disabled={busy || !code.trim() || !pin.trim()}
            style={{ width: '100%', height: 54, marginTop: 10, fontSize: 15 }}
          >
            {busy ? 'MEMBUKA GERBANG...' : 'MASUK'}
          </button>
        </form>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            width: '100%',
            marginTop: 6,
          }}
        >
          <button
            id="open-create-room-btn"
            type="button"
            onClick={() => {
              setCreateSeed(false);
              setShowCreateModal(true);
            }}
            disabled={busy}
            className="font-cz"
            style={{
              background: 'none',
              border: 'none',
              color: '#D7C6A3',
              fontSize: 13,
              letterSpacing: '0.18em',
              padding: '8px 14px',
            }}
          >
            BUAT ROOM BARU
          </button>

          <button
            id="start-demo-adventure-btn"
            type="button"
            onClick={() => {
              setWorldName('Misteri Lentera Lembah Senja');
              setCreateSeed(true);
              setShowCreateModal(true);
            }}
            disabled={busy}
            className="btn-outline"
            style={{ width: '100%' }}
          >
            <span>✦ MULAI: MISTERI LENTERA LEMBAH SENJA</span>
          </button>

          <button id="start-demo-solo-btn" type="button" onClick={() => setShowDemo(true)} disabled={busy} className="btn-outline" style={{ width: '100%' }}>
            <span>✦ DEMO SOLO 1 SESI: LONCENG DANAU CERMIN</span>
          </button>

          {!user && (
            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#8F8470', lineHeight: 1.45 }}>
              Kamu akan diminta masuk dengan akun Google saat membuka atau membuat room.
            </p>
          )}
        </div>

        {/* Saved Rooms List when signed in */}
        {user && rooms.length > 0 && (
          <section
            className="glass-panel"
            style={{ width: '100%', padding: 16, marginTop: 14, textAlign: 'left' }}
          >
            <h2 className="orn-divider" style={{ marginBottom: 12 }}>
              ROOM KAMU
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {rooms.map((r) => {
                const isOwner = r.ownerId === user.uid;
                return (
                  <div
                    key={r.id}
                    className="hair-box"
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 8px 6px 12px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenExistingRoom(r.id)}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '4px 4px 4px 0',
                        background: 'none',
                        border: 'none',
                        textAlign: 'left',
                        color: '#EDE6D6',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="font-cz" style={{ fontSize: 13, color: '#FFF3C9', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.worldName}
                        </div>
                        <div style={{ fontSize: 12, color: '#A89C86', marginTop: 2 }}>
                          Kode: <strong style={{ color: '#E8CF8E' }}>{r.code}</strong> · Bab {r.chapter}: {r.chapterTitle}
                        </div>
                      </div>
                      <span className="font-cz" style={{ fontSize: 11, color: '#C9A45C', flexShrink: 0 }}>
                        LANJUT →
                      </span>
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        aria-label={`Hapus room ${r.worldName}`}
                        title="Hapus room ini"
                        onClick={() => setRoomToDelete(r)}
                        style={{
                          width: 34,
                          height: 34,
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: 'rgba(130, 32, 24, 0.22)',
                          border: '1px solid rgba(210, 85, 63, 0.45)',
                          color: '#F08C6E',
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Delete Room Confirmation Modal */}
      {showDemo && (
        <div className="modal-backdrop" onClick={() => !busy && setShowDemo(false)}>
          <div
            className="glass-panel"
            style={{ width: '100%', maxWidth: 480, margin: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 12, border: '1px solid rgba(232, 207, 142, 0.45)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="orn-divider">DEMO · LONCENG DANAU CERMIN</h3>
            <p className="font-lore" style={{ margin: 0, fontSize: 16, lineHeight: 1.45, color: '#CFC3AA' }}>
              Cerita pendek satu sesi (± 60 menit) untuk 1–3 pemain Lv 3: dialog NPC, teka-teki, pertarungan, naik level, bos penjaga, dan layar tamat. Bisa dimainkan di PC maupun HP.
            </p>
            <div className="font-cz" style={{ fontSize: 10, letterSpacing: '0.16em', color: '#C9A45C' }}>JUMLAH PEMAIN</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {([1, 2, 3] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`hair-box level-choice ${demoPlayers === n ? 'is-picked' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setDemoPlayers(n)}
                >
                  <strong className="font-cz">{n} PEMAIN</strong>
                  <span className="font-lore">{n === 1 ? 'Solo' : n === 2 ? 'Musuh lebih kuat' : 'Musuh paling kuat'}</span>
                </button>
              ))}
            </div>
            {demoPlayers > 1 && (
              <>
                <p className="font-lore" style={{ margin: 0, fontSize: 15, color: '#B7AA92' }}>
                  Temanmu masuk lewat <strong>Gabung Room</strong> dengan kode room dan PIN ini, lalu memilih pahlawan yang belum dipakai. Semua pemain boleh mengirim aksi ke GM.
                </p>
                <label className="font-cz" style={{ fontSize: 10, letterSpacing: '0.16em', color: '#C9A45C' }}>
                  PIN ROOM (4–6 ANGKA)
                </label>
                <input
                  className="gold-input font-cz"
                  inputMode="numeric"
                  value={demoPin}
                  maxLength={6}
                  onChange={(e) => setDemoPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="1234"
                  style={{ letterSpacing: '0.25em' }}
                />
              </>
            )}
            <div className="font-cz" style={{ fontSize: 10, letterSpacing: '0.16em', color: '#C9A45C' }}>
              {demoPlayers > 1 ? 'PAHLAWANMU' : 'PILIH PAHLAWAN'}
            </div>
            {[
              ['preset:diduw', 'Diduw', 'Paladin · Lv 3 · tangguh di depan'],
              ['preset:ara', 'Ara', 'Rogue · Lv 3 · lincah dan mematikan'],
              ['preset:nimbus', 'Nimbus', 'Wizard Evoker · Lv 3 · sihir jarak jauh'],
            ].map(([id, title, sub]) => (
              <button
                key={id}
                type="button"
                className={`hair-box level-choice ${(demoPick || 'preset:diduw') === id ? 'is-picked' : ''}`}
                onClick={() => setDemoPick(id)}
              >
                <strong className="font-cz">{title}</strong>
                <span className="font-lore">{sub}</span>
              </button>
            ))}
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button type="button" className="btn-outline" style={{ flex: 1 }} disabled={busy} onClick={() => setShowDemo(false)}>
                <span>BATAL</span>
              </button>
              <button type="button" className="btn-gold" style={{ flex: 1, height: 44 }} disabled={busy} onClick={startDemo}>
                {busy ? 'MENYIAPKAN...' : 'MULAI DEMO'}
              </button>
            </div>
          </div>
        </div>
      )}

      {roomToDelete && (
        <div className="modal-backdrop" onClick={() => !deleting && setRoomToDelete(null)}>
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: 420,
              margin: 'auto',
              padding: 24,
              border: '1px solid rgba(210, 85, 63, 0.55)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="orn-divider" style={{ marginBottom: 14, color: '#F08C6E' }}>
              HAPUS ROOM?
            </h2>
            <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.55, color: '#DDD3BE' }}>
              Yakin ingin menghapus room <strong style={{ color: '#FFF3C9' }}>{roomToDelete.worldName}</strong> (Kode:{' '}
              <strong style={{ color: '#E8CF8E' }}>{roomToDelete.code}</strong>)? Semua riwayat chat, karakter, peta, dan aset di room ini akan dihapus permanen.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn-outline"
                style={{ flex: 1 }}
                disabled={deleting}
                onClick={() => setRoomToDelete(null)}
              >
                <span>BATAL</span>
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await onDeleteRoom(roomToDelete.id);
                    setRoomToDelete(null);
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="font-cz hex-clip"
                style={{
                  flex: 1,
                  minHeight: 44,
                  border: 'none',
                  background: 'linear-gradient(180deg, #E26B54, #9E2A1E)',
                  color: '#FFF7F2',
                  fontWeight: 700,
                  fontSize: 12,
                  letterSpacing: '0.14em',
                }}
              >
                {deleting ? 'MENGHAPUS...' : 'HAPUS ROOM'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Room Modal */}
      {showCreateModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div
            className="glass-panel"
            style={{ width: '100%', maxWidth: 420, margin: 'auto', padding: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="orn-divider" style={{ marginBottom: 18 }}>
              {createSeed ? 'MISTERI LENTERA LEMBAH SENJA' : 'BUAT ROOM BARU'}
            </h2>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label className="font-cz" style={{ display: 'block', fontSize: 11, color: '#C9A45C', marginBottom: 6 }}>
                  NAMA DUNIA
                </label>
                <input
                  className="gold-input"
                  value={worldName}
                  maxLength={60}
                  onChange={(e) => setWorldName(e.target.value)}
                  placeholder="cth. Lembah Kabut"
                />
              </div>
              <div>
                <label className="font-cz" style={{ display: 'block', fontSize: 11, color: '#C9A45C', marginBottom: 6 }}>
                  JUMLAH PEMAIN
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {([1, 2] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`hair-box level-choice ${players === n ? 'is-picked' : ''}`}
                      style={{ flex: 1 }}
                      onClick={() => setPlayers(n)}
                    >
                      <strong className="font-cz">{n === 1 ? '1 PEMAIN' : '2 PEMAIN'}</strong>
                      <span className="font-lore">{n === 1 ? 'Main sendiri (solo)' : 'Berdua bersama pasangan'}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="font-cz" style={{ display: 'block', fontSize: 11, color: '#C9A45C', marginBottom: 6 }}>
                  {players === 1 ? 'PIN ROOM (4–6 ANGKA)' : 'PIN ROOM (4–6 ANGKA UNTUK PASANGANMU)'}
                </label>
                <input
                  className="gold-input font-cz"
                  inputMode="numeric"
                  value={newPin}
                  maxLength={6}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="1234"
                  style={{ letterSpacing: '0.25em' }}
                />
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ flex: 1 }}
                  onClick={() => setShowCreateModal(false)}
                >
                  <span>BATAL</span>
                </button>
                <button type="submit" className="btn-gold" style={{ flex: 1 }} disabled={busy}>
                  {busy ? 'MEMBUAT...' : 'BUAT ROOM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
