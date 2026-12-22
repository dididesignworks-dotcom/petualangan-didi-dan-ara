import React, { useMemo, useRef, useState } from 'react';
import {
  buildHero,
  classById,
  CLASSES,
  finalStats,
  POINT_BUDGET,
  pointsSpent,
  skillPicks,
  SPECIES,
  speciesById,
  suggestSkills,
} from '../../engine/heroes.js';
import { DAMAGE_TYPES, SKILLS, STAT_NAME } from '../../engine/rules.js';
import { heroArtUrl } from '../campaignAssets';
import { STAT_KEYS, statModifier, type CharacterData, type HeroDraft, type PlayerSlot, type StatBlock } from '../types';
import { compressImageFile } from '../utils/imageCompress';
import { GoldEmblem, RuneCircleSvg } from './Ornaments';
import { SheetImport } from './SheetImport';

export type UploadAsset = (kind: 'portrait' | 'sheet', refId: string, dataUrl: string, label: string) => Promise<string>;

interface CharacterCreatorProps {
  roomId: string;
  slot: PlayerSlot;
  character: CharacterData;
  portraitUrl?: string;
  onUploadAsset: UploadAsset;
  /** Simpan profil (nama, potret, cerita) tanpa mengubah angka dan skill. */
  onSaveCharacter: (updated: CharacterData) => Promise<void>;
  onCreateHero: (slot: PlayerSlot, draft: HeroDraft) => Promise<void>;
  onSkipToWorld: () => void;
  onBackToRoom?: () => void;
}

type Mode = 'new' | 'profile' | 'sheet';
type StatKey = keyof StatBlock;

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export function CharacterCreator(props: CharacterCreatorProps) {
  const { slot, character, onBackToRoom, onSkipToWorld } = props;
  // Karakter yang sudah jadi dibuka di mode profil supaya tidak tergantikan tanpa sengaja
  const isPlaceholder = !character.name || /^(karakter \d|bima|laras)$/i.test(character.name.trim());
  const [mode, setMode] = useState<Mode>(isPlaceholder ? 'new' : 'profile');
  const [error, setError] = useState<string | null>(null);

  const tabs: [Mode, string][] = [
    ...(isPlaceholder ? [] : [['profile', 'UBAH PROFIL'] as [Mode, string]]),
    ['new', 'KARAKTER BARU'],
    ['sheet', 'UPLOAD CHARACTER SHEET'],
  ];

  return (
    <div className="creator">
      <header className="top-bar">
        <div className="creator-title">
          <GoldEmblem size={34} />
          <h1 className="font-cz gold-text">BUAT KARAKTER · {slot}</h1>
        </div>
        <div className="creator-tabs" role="tablist">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={mode === id} className="font-cz" onClick={() => setMode(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="creator-title">
          <button type="button" className="btn-outline" onClick={onSkipToWorld}>
            <span>LEWATI</span>
          </button>
          {onBackToRoom && (
            <button type="button" className="btn-outline" onClick={onBackToRoom}>
              <span>KEMBALI KE ROOM</span>
            </button>
          )}
        </div>
      </header>

      {error && (
        <div role="alert" className="room-notice creator-error">
          {error}
        </div>
      )}

      {mode === 'new' && <HeroBuilder {...props} replaces={isPlaceholder ? '' : character.name} onError={setError} />}
      {mode === 'profile' && <ProfileEditor {...props} onError={setError} />}
      {mode === 'sheet' && <SheetImport {...props} onError={setError} />}
    </div>
  );
}

/** Unggah potret sendiri; mengembalikan pratinjau dan id asetnya. */
export function usePortraitUpload(slot: PlayerSlot, onUploadAsset: UploadAsset, onError: (text: string | null) => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [custom, setCustom] = useState<{ id: string; url: string } | null>(null);
  const onChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onError(null);
    try {
      const url = await compressImageFile(file, 560, 0.84);
      const id = await onUploadAsset('portrait', `portrait-${slot}`, url, `Potret ${slot}`);
      setCustom({ id, url });
    } catch (err) {
      onError(errorText(err, 'Gagal mengunggah potret.'));
    }
  };
  const input = <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onChange} />;
  return { custom, setCustom, input, pick: () => inputRef.current?.click() };
}

function HeroBuilder({
  slot,
  replaces,
  onUploadAsset,
  onCreateHero,
  onError,
}: CharacterCreatorProps & { replaces: string; onError: (text: string | null) => void }) {
  const [classId, setClassId] = useState(CLASSES[0].id);
  const [speciesId, setSpeciesId] = useState('Manusia');
  const cls = classById(classId)!;
  const species = speciesById(speciesId)!;
  const [base, setBase] = useState<StatBlock>(cls.stats);
  const [boost, setBoost] = useState<StatKey[]>(cls.boost);
  const [skillIds, setSkillIds] = useState<string[]>(suggestSkills(cls, species));
  const [name, setName] = useState('');
  const [background, setBackground] = useState('');
  const [art, setArt] = useState<'kelas' | 'spesies'>('kelas');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const { custom, setCustom, input, pick } = usePortraitUpload(slot, onUploadAsset, onError);

  const limit = skillPicks(cls, species);
  const chosen = skillIds.filter((id) => id !== species.bonusSkill).slice(0, limit);
  const left = POINT_BUDGET - pointsSpent(base);
  const stats = finalStats(base, boost);
  const hero = useMemo(
    () => buildHero({ classId, speciesId, baseStats: base, boost, skillIds: chosen }),
    [classId, speciesId, base, boost, chosen.join()]
  );
  const portraitAssetId = custom?.id || (art === 'kelas' ? `kelas-${cls.art}` : `spesies-${species.art}`);

  const pickClass = (id: string) => {
    const next = classById(id)!;
    setClassId(id);
    setBase(next.stats);
    setBoost(next.boost);
    setSkillIds(suggestSkills(next, species));
    setArt('kelas');
    setCustom(null);
  };
  const pickSpecies = (id: string) => {
    setSpeciesId(id);
    setSkillIds(suggestSkills(cls, speciesById(id)));
  };
  const adjust = (key: StatKey, delta: number) => {
    const next = { ...base, [key]: base[key] + delta };
    if (next[key] >= 8 && next[key] <= 15 && pointsSpent(next) <= POINT_BUDGET) setBase(next);
  };
  /** Bonus +2 dan +1 selalu jatuh ke dua stat berbeda; memilih stat yang sama menukarnya. */
  const giveBoost = (rank: 0 | 1, key: StatKey) =>
    setBoost((prev) => (prev[1 - rank] === key ? [prev[1], prev[0]] : rank === 0 ? [key, prev[1]] : [prev[0], key]));
  const toggleSkill = (id: string) =>
    setSkillIds(chosen.includes(id) ? chosen.filter((x) => x !== id) : chosen.length < limit ? [...chosen, id] : chosen);

  const submit = async () => {
    if (replaces && !confirming) {
      setConfirming(true);
      return;
    }
    setSaving(true);
    onError(null);
    try {
      await onCreateHero(slot, {
        name: name.trim() || cls.id,
        portraitAssetId,
        background: background.trim() || `${cls.desc}`,
        personality: '',
        build: { classId, speciesId, baseStats: base, boost, skillIds: chosen },
      });
    } catch (err) {
      onError(errorText(err, 'Gagal membuat karakter.'));
      setSaving(false);
      setConfirming(false);
    }
  };

  return (
    <div className="creator-grid">
      {input}
      <aside className="creator-side">
        <section>
          <h2 className="orn-divider">KELAS · {CLASSES.length}</h2>
          <div className="pick-grid is-class" role="radiogroup" aria-label="Kelas">
            {CLASSES.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={c.id === classId} className="pick-card" onClick={() => pickClass(c.id)}>
                <img src={heroArtUrl(`kelas-${c.art}`, 'avatar')} alt="" loading="lazy" />
                <span>
                  <strong className="font-cz">{c.id}</strong>
                  <small>{c.sub.toLowerCase()}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
        <section>
          <h2 className="orn-divider">SPESIES · {SPECIES.length}</h2>
          <div className="pick-grid is-species" role="radiogroup" aria-label="Spesies">
            {SPECIES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={s.id === speciesId}
                className="pick-card is-tall"
                title={s.desc}
                onClick={() => pickSpecies(s.id)}
              >
                <img src={heroArtUrl(`spesies-${s.art}`, 'avatar')} alt="" loading="lazy" />
                <strong className="font-cz">{s.name}</strong>
              </button>
            ))}
          </div>
        </section>
      </aside>

      <section className="creator-hero">
        <div className="creator-watermark font-deco" aria-hidden="true">
          {cls.id.toUpperCase()}
        </div>
        <div className="creator-stage">
          <div className="creator-rune">
            <RuneCircleSvg size={420} opacity={0.3} />
          </div>
          <div className="hero-glow" aria-hidden="true" />
          <img src={custom?.url || heroArtUrl(portraitAssetId)} alt={`Potret ${cls.id} ${species.name}`} />
        </div>
        <div className="creator-art-row">
          {(['kelas', 'spesies'] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={!custom && art === k}
              className="combat-target"
              onClick={() => {
                setArt(k);
                setCustom(null);
              }}
            >
              Gambar {k}
            </button>
          ))}
          <button type="button" aria-pressed={Boolean(custom)} className="combat-target" onClick={pick}>
            Unggah sendiri
          </button>
        </div>

        <h2 className="font-deco gold-text creator-name">
          {cls.id.toUpperCase()} {species.name.toUpperCase()}
        </h2>
        <p className="font-lore creator-lore">{cls.desc}</p>
        <div className="creator-vitals">
          <span>
            HP <strong>{hero.hpMax}</strong>
          </span>
          <span>
            AC <strong>{hero.ac}</strong>
          </span>
          <span>
            Gerak <strong>{Math.round(species.speed / 5)} kotak</strong>
          </span>
          <span>
            Sulit <strong className="creator-diff">{'◆'.repeat(cls.diff)}</strong>
          </span>
        </div>
        <p className="creator-note">
          {cls.armor}. Bekal: {cls.gear.map(([label]) => label).join(', ')}.
          {hero.resist.length > 0 && ` Tahan damage ${hero.resist.map((r) => DAMAGE_TYPES[r]).join(', ')}.`}
        </p>

        <h2 className="orn-divider">KEMAMPUAN AWAL</h2>
        <ul className="creator-kit">
          {hero.skills.map((sk) => (
            <li key={sk.id}>
              <strong>
                {sk.icon} {sk.name}
              </strong>
              <span>{sk.info}</span>
            </li>
          ))}
          {hero.traits.map((t) => (
            <li key={t.id}>
              <strong>{t.name}</strong>
              <span>{t.desc}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="creator-form">
        <div>
          <h2 className="orn-divider">STAT</h2>
          <p className="creator-note">
            Sisa poin <strong>{left}</strong> dari {POINT_BUDGET}. Pilih satu stat untuk +2 dan satu untuk +1.
          </p>
          <div className="stat-rows">
            {STAT_KEYS.map(({ key, label }) => (
              <div key={key} className="stat-row">
                <span className="font-cz">
                  {label}
                  {cls.saves.includes(key) && <small title="Dadu bertahan terlatih">bertahan</small>}
                </span>
                <button type="button" aria-label={`Kurangi ${label}`} disabled={base[key] <= 8} onClick={() => adjust(key, -1)}>
                  −
                </button>
                <span className="stat-base">{base[key]}</span>
                <button
                  type="button"
                  aria-label={`Tambah ${label}`}
                  disabled={base[key] >= 15 || pointsSpent({ ...base, [key]: base[key] + 1 }) > POINT_BUDGET}
                  onClick={() => adjust(key, 1)}
                >
                  +
                </button>
                {([0, 1] as const).map((rank) => (
                  <button
                    key={rank}
                    type="button"
                    aria-pressed={boost[rank] === key}
                    aria-label={`Bonus +${2 - rank} untuk ${label}`}
                    className="stat-boost"
                    onClick={() => giveBoost(rank, key)}
                  >
                    +{2 - rank}
                  </button>
                ))}
                <strong className="stat-final">
                  {stats[key]} <small>{signed(statModifier(stats[key]))}</small>
                </strong>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h2 className="orn-divider">
            KEAHLIAN · {chosen.length}/{limit}
          </h2>
          <div className="skill-picks">
            {SKILLS.map((sk) => {
              const innate = sk.id === species.bonusSkill;
              const on = innate || chosen.includes(sk.id);
              const expert = hero.expertise.includes(sk.id);
              return (
                <button
                  key={sk.id}
                  type="button"
                  aria-pressed={on}
                  disabled={innate || (!on && chosen.length >= limit)}
                  title={`${STAT_NAME[sk.stat]}. ${sk.desc}`}
                  onClick={() => toggleSkill(sk.id)}
                >
                  {sk.name}
                  {expert ? ' ◆' : ''}
                </button>
              );
            })}
          </div>
          {cls.expert && <p className="creator-note">◆ = mahir, bonusnya dua kali. Dua keahlian pertama yang kamu pilih.</p>}
        </div>

        <div className="creator-fields">
          <label>
            <span className="font-cz">NAMA KARAKTER</span>
            <input className="gold-input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} placeholder="cth. Aria" />
          </label>
          <label>
            <span className="font-cz">LATAR BELAKANG</span>
            <textarea
              className="gold-input"
              rows={2}
              value={background}
              maxLength={600}
              onChange={(e) => setBackground(e.target.value)}
              placeholder="Dari mana asalnya, dan apa yang dicarinya?"
            />
          </label>
        </div>

        <div className="creator-submit">
          {confirming && (
            <p className="creator-note is-warn">
              {replaces} akan diganti, termasuk skill dan perlengkapan awalnya. Barang temuan tetap di tas.
            </p>
          )}
          <button type="button" className="btn-gold" disabled={saving} onClick={() => void submit()}>
            {saving ? 'MENYIMPAN…' : confirming ? 'YA, GANTI KARAKTER' : 'BUAT KARAKTER'}
          </button>
          {confirming && !saving && (
            <button type="button" className="btn-outline" onClick={() => setConfirming(false)}>
              <span>BATAL</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function ProfileEditor({
  slot,
  character,
  portraitUrl,
  onUploadAsset,
  onSaveCharacter,
  onError,
}: CharacterCreatorProps & { onError: (text: string | null) => void }) {
  const [name, setName] = useState(character.name);
  const [background, setBackground] = useState(character.background);
  const [personality, setPersonality] = useState(character.personality);
  const [saving, setSaving] = useState(false);
  const { custom, input, pick } = usePortraitUpload(slot, onUploadAsset, onError);
  const image = custom?.url || portraitUrl;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError(null);
    try {
      await onSaveCharacter({
        ...character,
        name: name.trim() || character.name,
        background: background.trim(),
        personality: personality.trim(),
        portraitAssetId: custom?.id || character.portraitAssetId,
      });
    } catch (err) {
      onError(errorText(err, 'Gagal menyimpan karakter.'));
      setSaving(false);
    }
  };

  return (
    <form className="creator-profile" onSubmit={submit}>
      {input}
      <div className="creator-stage">
        <div className="creator-rune">
          <RuneCircleSvg size={380} opacity={0.3} />
        </div>
        <div className="hero-glow" aria-hidden="true" />
        {image && <img src={image} alt={character.name} />}
      </div>
      <div className="creator-fields">
        <p className="creator-note">
          {character.race} · {character.className} · Level {character.level}. Stat, skill, dan isi tas tidak berubah di sini.
        </p>
        <label>
          <span className="font-cz">NAMA KARAKTER</span>
          <input className="gold-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span className="font-cz">LATAR BELAKANG</span>
          <textarea className="gold-input" rows={6} value={background} maxLength={2000} onChange={(e) => setBackground(e.target.value)} />
        </label>
        <label>
          <span className="font-cz">SIFAT</span>
          <textarea className="gold-input" rows={2} value={personality} maxLength={600} onChange={(e) => setPersonality(e.target.value)} />
        </label>
        <div className="creator-submit">
          <button type="submit" className="btn-gold" disabled={saving}>
            {saving ? 'MENYIMPAN…' : 'SIMPAN PROFIL'}
          </button>
          <button type="button" className="btn-outline" onClick={pick}>
            <span>GANTI POTRET</span>
          </button>
        </div>
      </div>
    </form>
  );
}
