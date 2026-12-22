import React, { useMemo, useRef, useState } from 'react';
import {
  CLASS_PRESETS,
  RACES,
  STAT_KEYS,
  totalPointsSpent,
  type CharacterData,
  type PlayerSlot,
  type StatBlock,
} from '../types';
import { GoldEmblem, RadarChart6, RuneCircleSvg } from './Ornaments';
import { compressImageFile } from '../utils/imageCompress';
import { apiFetch } from '../firebase';

interface CharacterCreatorProps {
  roomId: string;
  slot: PlayerSlot;
  character: CharacterData;
  portraitUrl?: string;
  onUploadAsset: (
    kind: 'portrait' | 'sheet',
    refId: string,
    dataUrl: string,
    label: string
  ) => Promise<string>;
  onSaveCharacter: (updated: CharacterData) => Promise<void>;
  onSkipToWorld: () => void;
  onBackToRoom?: () => void;
}

const TOTAL_POINT_BUDGET = 27;

export function CharacterCreator({
  roomId,
  slot,
  character,
  portraitUrl,
  onUploadAsset,
  onSaveCharacter,
  onSkipToWorld,
  onBackToRoom,
}: CharacterCreatorProps) {
  const [mode, setMode] = useState<'manual' | 'sheet'>('manual');
  const [selectedClass, setSelectedClass] = useState(character.className || 'Wizard');
  const [selectedRace, setSelectedRace] = useState(character.race || 'Manusia');
  const [name, setName] = useState(character.name || '');
  const [level, setLevel] = useState(character.level || 3);
  const [stats, setStats] = useState<StatBlock>(
    character.stats || { str: 8, dex: 13, con: 12, int: 15, wis: 12, cha: 10 }
  );
  const [hp, setHp] = useState(character.hp || 16);
  const [ac, setAc] = useState(character.ac || 12);
  const [speed, setSpeed] = useState(character.speed || '9 m');
  const [background, setBackground] = useState(character.background || '');
  const [personality, setPersonality] = useState(character.personality || '');
  const [equipmentNote, setEquipmentNote] = useState(character.equipmentNote || '');
  const [skillNames, setSkillNames] = useState<string[]>(
    character.skills?.map((s) => s.name) || ['Panah Sihir', 'Bola Api', 'Perisai Sihir', 'Sihir Tidur']
  );
  const [localPortrait, setLocalPortrait] = useState<string>(portraitUrl || '');
  const [portraitAssetId, setPortraitAssetId] = useState<string>(character.portraitAssetId || '');
  const [sheetPreview, setSheetPreview] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [aiParsedCount, setAiParsedCount] = useState<number>(14);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const portraitInputRef = useRef<HTMLInputElement>(null);
  const sheetInputRef = useRef<HTMLInputElement>(null);

  const clsPreset = useMemo(
    () => CLASS_PRESETS.find((c) => c.id === selectedClass) || CLASS_PRESETS[4],
    [selectedClass]
  );

  const pointsRemaining = Math.max(0, TOTAL_POINT_BUDGET - totalPointsSpent(stats));

  const handlePickClass = (clsId: string) => {
    const preset = CLASS_PRESETS.find((c) => c.id === clsId);
    if (!preset) return;
    setSelectedClass(preset.id);
    setStats({ ...preset.baseStats });
    setHp(preset.baseHp);
    setAc(preset.baseAc);
    setSkillNames(preset.defaultSkills.map((s) => s.name));
  };

  const adjustStat = (key: keyof StatBlock, delta: number) => {
    const nextVal = stats[key] + delta;
    if (nextVal < 8 || nextVal > 16) return;
    const candidate = { ...stats, [key]: nextVal };
    if (delta > 0 && totalPointsSpent(candidate) > TOTAL_POINT_BUDGET) return;
    setStats(candidate);
  };

  const handlePortraitChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressImageFile(file, 560, 0.84);
      setLocalPortrait(dataUrl);
      const id = await onUploadAsset('portrait', `portrait-${slot}`, dataUrl, `Potret ${slot}`);
      setPortraitAssetId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah potret.');
    }
  };

  const handleSheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setScanning(true);
    try {
      const dataUrl = await compressImageFile(file, 960, 0.8);
      setSheetPreview(dataUrl);
      await onUploadAsset('sheet', `sheet-${slot}`, dataUrl, file.name);
      const res = await apiFetch<{
        fieldsCount: number;
        parsed: {
          name: string;
          race: string;
          className: string;
          level: number;
          stats: StatBlock;
          hp: number;
          hpMax: number;
          ac: number;
          speed: string;
          background: string;
          personality: string;
          equipmentNote: string;
          skillNames?: string[];
          skills?: string[];
        };
      }>('/api/character/parse-sheet', {
        roomId,
        fileName: file.name,
        dataUrl,
      });

      const p = res.parsed;
      setName(p.name || 'Lyra Valen');
      setSelectedRace(p.race || 'Manusia');
      setSelectedClass(p.className || 'Wizard');
      setLevel(p.level || 3);
      if (p.stats) setStats(p.stats);
      setHp(p.hp || 16);
      setAc(p.ac || 12);
      setSpeed(p.speed || '9 m');
      setBackground(p.background || '');
      setPersonality(p.personality || '');
      setEquipmentNote(p.equipmentNote || '');
      setSkillNames(p.skillNames || p.skills || ['Panah Sihir', 'Bola Api', 'Perisai Sihir', 'Sihir Tidur']);
      setAiParsedCount(res.fieldsCount || 14);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca character sheet.');
    } finally {
      setScanning(false);
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    setError(null);
    try {
      const preset = CLASS_PRESETS.find((c) => c.id === selectedClass) || CLASS_PRESETS[4];
      const finalSkills =
        skillNames.length > 0
          ? skillNames.map((sn, i) => {
              const existing =
                preset.defaultSkills.find((ds) => ds.name.toLowerCase() === sn.toLowerCase()) ||
                character.skills.find((cs) => cs.name.toLowerCase() === sn.toLowerCase());
              if (existing) return existing;
              const accents: Array<'purple' | 'crimson' | 'blue' | 'gold'> = ['purple', 'crimson', 'blue', 'gold'];
              const icons = ['✦', '✹', '◈', '☾'];
              return {
                id: sn.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                name: sn,
                category: 'SKILL KARAKTER',
                info: 'Kemampuan khusus karakter',
                description: `Gunakan ${sn} saat petualangan berlangsung.`,
                icon: icons[i % icons.length],
                damage: '1d8',
                range: '18 m',
                uses: i < 2 ? -1 : 2,
                usesMax: i < 2 ? -1 : 2,
                accent: accents[i % accents.length],
              };
            })
          : preset.defaultSkills;

      await onSaveCharacter({
        ...character,
        slot,
        name: name.trim() || (slot === 'K1' ? 'Aria' : 'Lyra Valen'),
        race: selectedRace,
        className: selectedClass,
        level,
        stats,
        hp,
        hpMax: hp,
        ac,
        speed,
        portraitAssetId,
        background: background || clsPreset.desc,
        personality: personality || 'Pemberani, setia kawan',
        equipmentNote: equipmentNote || 'Perlengkapan petualang awal',
        skills: finalSkills,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan karakter.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'relative', zIndex: 5, minHeight: '100dvh' }}>
      {/* Top Header matching 1a & 1b */}
      <header className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <GoldEmblem size={34} />
          <h1 className="font-cz gold-text" style={{ margin: 0, fontSize: 18, letterSpacing: '0.14em' }}>
            BUAT KARAKTER · {slot}
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={mode === 'manual' ? 'btn-gold' : 'btn-outline'}
            style={{ minHeight: 38, padding: mode === 'manual' ? '0 20px' : 1 }}
            onClick={() => setMode('manual')}
          >
            {mode === 'manual' ? 'ISI MANUAL' : <span>ISI MANUAL</span>}
          </button>
          <button
            type="button"
            className={mode === 'sheet' ? 'btn-gold' : 'btn-outline'}
            style={{ minHeight: 38, padding: mode === 'sheet' ? '0 20px' : 1 }}
            onClick={() => setMode('sheet')}
          >
            {mode === 'sheet' ? '✦ UPLOAD CHARACTER SHEET' : <span>✦ UPLOAD CHARACTER SHEET</span>}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {onBackToRoom && (
            <button type="button" className="btn-outline" onClick={onBackToRoom}>
              <span>KEMBALI KE ROOM</span>
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="font-cz" style={{ fontSize: 11, color: '#A89C86' }}>
              LANGKAH
            </span>
            <span className="dia" />
            <span className="dia-hollow" />
          </div>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          style={{
            maxWidth: 1380,
            margin: '12px auto 0',
            padding: '10px 16px',
            background: 'rgba(130, 32, 24, 0.35)',
            border: '1px solid rgba(210, 85, 63, 0.65)',
            color: '#FFD2C6',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      <input
        ref={portraitInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={handlePortraitChange}
      />
      <input
        ref={sheetInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,application/pdf"
        style={{ display: 'none' }}
        onChange={handleSheetUpload}
      />

      {mode === 'manual' ? (
        /* SCREEN 1a: MANUAL */
        <div className="creator-grid">
          {/* Left: Classes + Races */}
          <aside style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div>
              <h2 className="orn-divider" style={{ marginBottom: 14 }}>
                KELAS
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {CLASS_PRESETS.map((c) => {
                  const active = c.id === selectedClass;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handlePickClass(c.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 14,
                        padding: '10px 12px',
                        border: 'none',
                        borderLeft: active ? '2px solid #FFF3C9' : '2px solid transparent',
                        background: active
                          ? 'linear-gradient(90deg, rgba(232,207,142,0.22), rgba(232,207,142,0))'
                          : 'transparent',
                        textAlign: 'left',
                      }}
                    >
                      <span
                        style={{
                          width: 34,
                          height: 34,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
                          background: active
                            ? 'linear-gradient(160deg, #FBEBB5, #B8913F)'
                            : 'rgba(232,207,142,0.12)',
                          color: active ? '#1A140C' : '#C9A45C',
                          fontSize: 15,
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {c.sym}
                      </span>
                      <span>
                        <span
                          className="font-cz"
                          style={{
                            display: 'block',
                            fontSize: 14,
                            fontWeight: 700,
                            color: active ? '#FFF3C9' : '#D2C7B4',
                          }}
                        >
                          {c.id}
                        </span>
                        <span
                          className="font-cz"
                          style={{ display: 'block', fontSize: 10, color: '#8F8470', marginTop: 2 }}
                        >
                          {c.sub}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 className="orn-divider" style={{ marginBottom: 14 }}>
                RAS
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {RACES.map((r) => {
                  const active = r === selectedRace;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelectedRace(r)}
                      className="font-cz"
                      style={{
                        minHeight: 38,
                        border: active
                          ? '1px solid #FFF3C9'
                          : '1px solid rgba(232, 207, 142, 0.28)',
                        background: active
                          ? 'linear-gradient(180deg, #FBEBB5, #B8913F)'
                          : '#17130F',
                        color: active ? '#1A140C' : '#E8CF8E',
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Center: Pedestal + Rune Circle + Portrait */}
          <section
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 520,
              padding: '20px 10px',
            }}
          >
            {/* Large background class watermark */}
            <div
              className="font-deco"
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 28,
                fontSize: 'clamp(56px, 8vw, 110px)',
                letterSpacing: '0.1em',
                color: 'rgba(232, 207, 142, 0.06)',
                pointerEvents: 'none',
                userSelect: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              {clsPreset.id.toUpperCase()}
            </div>

            <div
              style={{
                position: 'relative',
                width: 'min(420px, 85vw)',
                height: 'min(420px, 85vw)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <RuneCircleSvg size={420} opacity={0.34} />
              <div
                style={{
                  position: 'absolute',
                  inset: 28,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                }}
              >
                {localPortrait ? (
                  <img
                    src={localPortrait}
                    alt="Potret Karakter"
                    className="float-item"
                    style={{
                      maxWidth: '72%',
                      maxHeight: '88%',
                      objectFit: 'contain',
                      filter: 'drop-shadow(0 18px 24px rgba(0,0,0,0.75))',
                    }}
                  />
                ) : (
                  <div style={{ color: '#A89C86' }}>
                    <div className="font-cz" style={{ fontSize: 12, letterSpacing: '0.16em' }}>
                      ILUSTRASI KARAKTER
                    </div>
                    <div style={{ fontSize: 12, color: '#7D7260', marginTop: 4 }}>
                      (PNG transparan, 3:4)
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Glowing pedestal rings */}
            <div
              style={{
                width: 260,
                height: 36,
                borderRadius: '50%',
                border: '1px solid rgba(232, 207, 142, 0.4)',
                background:
                  'radial-gradient(ellipse at center, rgba(232, 207, 142, 0.25), transparent 70%)',
                marginTop: -12,
              }}
            />

            <button
              type="button"
              className="btn-outline"
              style={{ marginTop: 18 }}
              onClick={() => portraitInputRef.current?.click()}
            >
              <span>{localPortrait ? 'GANTI POTRET' : 'UPLOAD POTRET'}</span>
            </button>
          </section>

          {/* Right: Class Details, Radar Chart, Point-Buy, Name, CTA */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div className="font-cz" style={{ fontSize: 11, color: '#C9A45C', letterSpacing: '0.2em' }}>
                {clsPreset.sub}
              </div>
              <h2 className="font-deco gold-text" style={{ margin: '4px 0 8px', fontSize: 34 }}>
                {clsPreset.id.toUpperCase()}
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#A89C86' }}>
                <span>Kesulitan</span>
                <span style={{ color: '#E8CF8E', letterSpacing: 4 }}>
                  {'◆'.repeat(clsPreset.diff)}
                  <span style={{ opacity: 0.28 }}>{'◆'.repeat(5 - clsPreset.diff)}</span>
                </span>
              </div>
              <p className="font-lore" style={{ fontSize: 19, lineHeight: 1.4, color: '#DDD3BE', margin: '10px 0 4px' }}>
                {clsPreset.desc}
              </p>
            </div>

            <RadarChart6 stats={stats} />

            {/* 6 Stats Point-Buy */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 18px' }}>
              {STAT_KEYS.map(({ key, label }) => (
                <div
                  key={key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span className="font-cz" style={{ fontSize: 11, color: '#A89C86' }}>
                    {label}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      aria-label={`Kurangi ${label}`}
                      onClick={() => adjustStat(key, -1)}
                      style={{
                        width: 28,
                        height: 28,
                        background: '#17130F',
                        border: '1px solid rgba(232,207,142,0.32)',
                        color: '#E8CF8E',
                        fontSize: 15,
                      }}
                    >
                      −
                    </button>
                    <span
                      className="font-deco"
                      style={{ minWidth: 26, textAlign: 'center', fontSize: 16, color: '#FFF3C9' }}
                    >
                      {stats[key]}
                    </span>
                    <button
                      type="button"
                      aria-label={`Tambah ${label}`}
                      onClick={() => adjustStat(key, 1)}
                      style={{
                        width: 28,
                        height: 28,
                        background: '#17130F',
                        border: '1px solid rgba(232,207,142,0.32)',
                        color: '#E8CF8E',
                        fontSize: 15,
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 12, color: '#C9A45C' }}>
              Sisa poin: <strong style={{ color: '#FFF3C9' }}>{pointsRemaining}</strong>
            </div>

            <div>
              <label
                htmlFor="char-name-input"
                className="font-cz"
                style={{ display: 'block', fontSize: 11, color: '#A89C86', marginBottom: 6 }}
              >
                NAMA KARAKTER
              </label>
              <input
                id="char-name-input"
                className="gold-input"
                value={name}
                maxLength={50}
                onChange={(e) => setName(e.target.value)}
                placeholder="cth. Aria"
              />
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <button
                type="button"
                className="btn-gold"
                style={{ flex: 1, height: 50 }}
                disabled={saving}
                onClick={handleSubmit}
              >
                {saving ? 'MENYIMPAN...' : 'LANJUT'}
              </button>
              <button
                type="button"
                className="btn-outline"
                onClick={onSkipToWorld}
              >
                <span>LEWATI</span>
              </button>
            </div>
          </section>
        </div>
      ) : (
        /* SCREEN 1b: UPLOAD CHARACTER SHEET + AI */
        <div className="sheet-grid">
          {/* Left: Sheet dropzone with purple scanner beam */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 className="orn-divider">CHARACTER SHEET</h2>
            <div
              onClick={() => sheetInputRef.current?.click()}
              style={{
                position: 'relative',
                minHeight: 440,
                border: '1px solid rgba(232, 207, 142, 0.35)',
                background:
                  'radial-gradient(ellipse 80% 40% at 50% 25%, rgba(154,123,230,0.16), #120F0C 72%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                cursor: 'pointer',
              }}
            >
              {(scanning || !sheetPreview) && <div className="scan-beam" />}
              {sheetPreview && !sheetPreview.startsWith('data:application/pdf') ? (
                <img
                  src={sheetPreview}
                  alt="Preview Character Sheet"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <div style={{ textAlign: 'center', padding: 20 }}>
                  <div className="font-cz" style={{ fontSize: 13, color: '#D8CDB6' }}>
                    CHARACTER SHEET
                  </div>
                  <div style={{ fontSize: 12, color: '#8F8470', marginTop: 6 }}>
                    (foto / scan / PDF) — klik untuk upload
                  </div>
                </div>
              )}
            </div>

            <div
              style={{
                padding: '12px 14px',
                background: 'rgba(130, 96, 224, 0.14)',
                border: '1px solid rgba(180, 156, 240, 0.4)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 12,
              }}
            >
              <span style={{ color: '#D8C7FF', fontSize: 18 }}>✦</span>
              <div>
                <div style={{ color: '#EDE6D6', fontWeight: 600 }}>
                  {scanning ? 'AI sedang membaca character sheet…' : 'AI selesai membaca sheet'}
                </div>
                <div style={{ color: '#A89C86', marginTop: 2 }}>
                  {aiParsedCount} data terisi otomatis · cek sebelum lanjut
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn-outline"
              style={{ width: '100%' }}
              onClick={() => sheetInputRef.current?.click()}
            >
              <span>GANTI FILE</span>
            </button>
          </section>

          {/* Center: AI Parsed Editable Fields */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 className="orn-divider">HASIL BACAAN AI</h2>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1.2fr', gap: 10 }}>
              <div className="glass-panel" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>NAMA</span>
                  <span className="ai-badge">✦ AI</span>
                </div>
                <input
                  className="font-deco"
                  value={name || 'Lyra Valen'}
                  onChange={(e) => setName(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'transparent',
                    border: 'none',
                    color: '#FFF3C9',
                    fontSize: 18,
                    outline: 'none',
                  }}
                />
              </div>

              <div className="glass-panel" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>RAS</span>
                  <span className="ai-badge">✦ AI</span>
                </div>
                <select
                  value={selectedRace}
                  onChange={(e) => setSelectedRace(e.target.value)}
                  style={{ width: '100%', background: '#17130F', border: 'none', color: '#EDE6D6', fontSize: 14 }}
                >
                  {RACES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div className="glass-panel" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>KELAS</span>
                  <span className="ai-badge">✦ AI</span>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <select
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value)}
                    style={{ background: '#17130F', border: 'none', color: '#EDE6D6', fontSize: 14 }}
                  >
                    {CLASS_PRESETS.map((c) => (
                      <option key={c.id} value={c.id}>{c.id}</option>
                    ))}
                  </select>
                  <span style={{ color: '#C9A45C', fontSize: 13 }}>Lv {level}</span>
                </div>
              </div>
            </div>

            {/* 6 Stats row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8 }}>
              {STAT_KEYS.map(({ key, label }) => (
                <div
                  key={key}
                  className="glass-panel"
                  style={{ padding: '10px 6px', textAlign: 'center' }}
                >
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={stats[key]}
                    onChange={(e) =>
                      setStats({ ...stats, [key]: Math.max(1, Math.min(20, Number(e.target.value) || 10)) })
                    }
                    className="font-deco"
                    style={{
                      width: '100%',
                      textAlign: 'center',
                      background: 'transparent',
                      border: 'none',
                      color: '#FFF3C9',
                      fontSize: 20,
                      outline: 'none',
                    }}
                  />
                  <div className="font-cz" style={{ fontSize: 9, color: '#A89C86', marginTop: 2 }}>
                    {label}
                  </div>
                </div>
              ))}
            </div>

            {/* HP / AC / Speed */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <div className="glass-panel" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>HP</span>
                  <span className="ai-badge">✦ AI</span>
                </div>
                <input
                  type="number"
                  value={hp}
                  onChange={(e) => setHp(Math.max(1, Number(e.target.value) || 10))}
                  style={{ width: '100%', background: 'transparent', border: 'none', color: '#EDE6D6', fontSize: 16 }}
                />
              </div>
              <div className="glass-panel" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>ARMOR CLASS</span>
                  <span className="ai-badge">✦ AI</span>
                </div>
                <input
                  type="number"
                  value={ac}
                  onChange={(e) => setAc(Math.max(1, Number(e.target.value) || 10))}
                  style={{ width: '100%', background: 'transparent', border: 'none', color: '#EDE6D6', fontSize: 16 }}
                />
              </div>
              <div className="glass-panel" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>KECEPATAN</span>
                  <span className="ai-badge">✦ AI</span>
                </div>
                <input
                  value={speed}
                  onChange={(e) => setSpeed(e.target.value)}
                  style={{ width: '100%', background: 'transparent', border: 'none', color: '#EDE6D6', fontSize: 16 }}
                />
              </div>
            </div>

            {/* Background */}
            <div className="glass-panel" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>LATAR BELAKANG</span>
                <span className="ai-badge">✦ AI</span>
              </div>
              <textarea
                rows={2}
                value={background}
                onChange={(e) => setBackground(e.target.value)}
                className="font-lore"
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  color: '#EDE6D6',
                  fontSize: 17,
                  resize: 'vertical',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="glass-panel" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>KEPRIBADIAN</span>
                  <span className="ai-badge">✦ AI</span>
                </div>
                <input
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  style={{ width: '100%', background: 'transparent', border: 'none', color: '#EDE6D6', fontSize: 13 }}
                />
              </div>
              <div className="glass-panel" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>PERLENGKAPAN</span>
                  <span className="ai-badge">✦ AI</span>
                </div>
                <input
                  value={equipmentNote}
                  onChange={(e) => setEquipmentNote(e.target.value)}
                  style={{ width: '100%', background: 'transparent', border: 'none', color: '#EDE6D6', fontSize: 13 }}
                />
              </div>
            </div>

            {/* Skills chips */}
            <div className="glass-panel" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>SKILL &amp; MANTRA</span>
                <span className="ai-badge">✦ AI</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {skillNames.map((sk, idx) => {
                  const palette = [
                    { bg: 'rgba(130,96,224,0.22)', bd: 'rgba(180,156,240,0.45)', ic: '✦' },
                    { bg: 'rgba(190,74,48,0.22)', bd: 'rgba(232,120,88,0.45)', ic: '✹' },
                    { bg: 'rgba(72,128,184,0.22)', bd: 'rgba(128,180,232,0.45)', ic: '◈' },
                    { bg: 'rgba(180,144,72,0.22)', bd: 'rgba(232,207,142,0.45)', ic: '☾' },
                  ][idx % 4];
                  return (
                    <span
                      key={sk}
                      style={{
                        padding: '5px 10px',
                        fontSize: 12,
                        background: palette.bg,
                        border: `1px solid ${palette.bd}`,
                        color: '#EDE6D6',
                      }}
                    >
                      {palette.ic} {sk}
                    </span>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right: Portrait + Confirm */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 14, justifyContent: 'space-between' }}>
            <div>
              <h2 className="orn-divider" style={{ marginBottom: 12 }}>
                POTRET
              </h2>
              <div
                onClick={() => portraitInputRef.current?.click()}
                style={{
                  aspectRatio: '3 / 4',
                  border: '1px solid rgba(232, 207, 142, 0.5)',
                  background: '#17130F',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  cursor: 'pointer',
                }}
              >
                {localPortrait ? (
                  <img src={localPortrait} alt="Potret" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <span className="font-cz" style={{ fontSize: 12, color: '#A89C86', textAlign: 'center', padding: 12 }}>
                    POTRET KARAKTER
                  </span>
                )}
              </div>
              <p style={{ fontSize: 12, color: '#A89C86', textAlign: 'center', marginTop: 10, lineHeight: 1.5 }}>
                Klik data mana pun untuk mengubahnya kalau AI salah baca.
              </p>
            </div>

            <button
              type="button"
              className="btn-gold"
              style={{ width: '100%', height: 52 }}
              disabled={saving}
              onClick={handleSubmit}
            >
              {saving ? 'MENYIMPAN...' : 'KONFIRMASI & LANJUT'}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
