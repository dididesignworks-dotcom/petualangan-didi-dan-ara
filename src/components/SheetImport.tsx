import React, { useRef, useState } from 'react';
import { buildHero, classById, CLASSES, SPECIES, speciesById } from '../../engine/heroes.js';
import { apiFetch } from '../firebase';
import { heroArtUrl } from '../campaignAssets';
import { STAT_KEYS, type HeroDraft, type PlayerSlot, type SheetNumbers, type StatBlock } from '../types';
import { compressImageFile } from '../utils/imageCompress';
import { usePortraitUpload, type UploadAsset } from './CharacterCreator';

interface ParsedSheet extends Partial<SheetNumbers> {
  name?: string;
  race?: string;
  className?: string;
  hp?: number;
  background?: string;
  personality?: string;
}

const START: SheetNumbers = { level: 1, stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, hpMax: 10, ac: 12, speed: '30 ft', equipmentNote: '' };

/** Baca foto character sheet dengan AI, lalu pemain memeriksa hasilnya sebelum disimpan. */
export function SheetImport({
  roomId,
  slot,
  onUploadAsset,
  onCreateHero,
  onError,
}: {
  roomId: string;
  slot: PlayerSlot;
  onUploadAsset: UploadAsset;
  onCreateHero: (slot: PlayerSlot, draft: HeroDraft) => Promise<void>;
  onError: (text: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState('');
  const [scanning, setScanning] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [classId, setClassId] = useState(CLASSES[0].id);
  const [speciesId, setSpeciesId] = useState('Manusia');
  const [nums, setNums] = useState<SheetNumbers>(START);
  const [background, setBackground] = useState('');
  const [personality, setPersonality] = useState('');
  const { custom, input, pick } = usePortraitUpload(slot, onUploadAsset, onError);
  const cls = classById(classId)!;
  const artId = `kelas-${cls.art}`;

  const readSheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onError(null);
    setScanning(true);
    try {
      const dataUrl = await compressImageFile(file, 960, 0.8);
      setPreview(dataUrl);
      await onUploadAsset('sheet', `sheet-${slot}`, dataUrl, file.name);
      const { parsed } = await apiFetch<{ parsed: ParsedSheet }>('/api/character/parse-sheet', { roomId, fileName: file.name, dataUrl });
      setName(parsed.name || '');
      setClassId(classById(parsed.className || '')?.id || CLASSES[0].id);
      setSpeciesId(speciesById(parsed.race || '')?.id || 'Manusia');
      setNums({
        level: parsed.level || 1,
        stats: { ...START.stats, ...parsed.stats },
        hpMax: parsed.hpMax || parsed.hp || START.hpMax,
        ac: parsed.ac || START.ac,
        speed: parsed.speed || START.speed,
        equipmentNote: parsed.equipmentNote || '',
      });
      setBackground(parsed.background || '');
      setPersonality(parsed.personality || '');
      setReady(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal membaca character sheet.');
    } finally {
      setScanning(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError(null);
    try {
      await onCreateHero(slot, {
        name: name.trim() || cls.id,
        portraitAssetId: custom?.id || artId,
        background,
        personality,
        build: { classId, speciesId, baseStats: nums.stats, boost: [], skillIds: buildHero({ classId, speciesId }).skillProfs },
        sheet: nums,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal menyimpan karakter.');
      setSaving(false);
    }
  };

  const setStat = (key: keyof StatBlock, raw: string) =>
    setNums({ ...nums, stats: { ...nums.stats, [key]: Math.max(1, Math.min(30, Math.round(Number(raw)) || 10)) } });

  return (
    <form className="creator-profile is-sheet" onSubmit={submit}>
      {input}
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" hidden onChange={readSheet} />
      <div>
        <button type="button" className="sheet-drop" onClick={() => fileRef.current?.click()} disabled={scanning}>
          {scanning && <span className="scan-beam" />}
          {preview.startsWith('data:image') ? <img src={preview} alt="Character sheet yang diunggah" /> : <span>Pilih foto, scan, atau PDF character sheet</span>}
        </button>
        <p className="creator-note">
          {scanning ? 'AI sedang membaca…' : ready ? 'Selesai dibaca. Periksa angkanya sebelum menyimpan.' : 'AI mengisi kolom di kanan, lalu kamu memeriksanya.'}
        </p>
      </div>

      <div className="creator-fields">
        <label>
          <span className="font-cz">NAMA</span>
          <input className="gold-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="creator-pair">
          <label>
            <span className="font-cz">KELAS</span>
            <select className="gold-input" value={classId} onChange={(e) => setClassId(e.target.value)}>
              {CLASSES.map((c) => (
                <option key={c.id}>{c.id}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="font-cz">SPESIES</span>
            <select className="gold-input" value={speciesId} onChange={(e) => setSpeciesId(e.target.value)}>
              {SPECIES.map((s) => (
                <option key={s.id}>{s.id}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="creator-six">
          {STAT_KEYS.map(({ key, label }) => (
            <label key={key}>
              <span className="font-cz">{label}</span>
              <input className="gold-input" type="number" min={1} max={30} value={nums.stats[key]} onChange={(e) => setStat(key, e.target.value)} />
            </label>
          ))}
        </div>
        <div className="creator-six is-four">
          <label>
            <span className="font-cz">LEVEL</span>
            <input className="gold-input" type="number" min={1} max={20} value={nums.level} onChange={(e) => setNums({ ...nums, level: Number(e.target.value) || 1 })} />
          </label>
          <label>
            <span className="font-cz">HP</span>
            <input className="gold-input" type="number" min={1} max={500} value={nums.hpMax} onChange={(e) => setNums({ ...nums, hpMax: Number(e.target.value) || 1 })} />
          </label>
          <label>
            <span className="font-cz">AC</span>
            <input className="gold-input" type="number" min={1} max={35} value={nums.ac} onChange={(e) => setNums({ ...nums, ac: Number(e.target.value) || 10 })} />
          </label>
          <label>
            <span className="font-cz">GERAK</span>
            <input className="gold-input" value={nums.speed} maxLength={20} onChange={(e) => setNums({ ...nums, speed: e.target.value })} />
          </label>
        </div>
        <label>
          <span className="font-cz">LATAR BELAKANG</span>
          <textarea className="gold-input" rows={3} value={background} maxLength={2000} onChange={(e) => setBackground(e.target.value)} />
        </label>
        <p className="creator-note">Skill dan perlengkapan awal mengikuti kelas {cls.id}.</p>
        <div className="creator-submit">
          <button type="submit" className="btn-gold" disabled={saving || scanning}>
            {saving ? 'MENYIMPAN…' : 'SIMPAN KARAKTER'}
          </button>
          <button type="button" className="btn-outline" onClick={pick}>
            <span>{custom ? 'GANTI POTRET' : 'UNGGAH POTRET'}</span>
          </button>
        </div>
      </div>
      <div className="creator-stage">
        <div className="hero-glow" aria-hidden="true" />
        <img src={custom?.url || heroArtUrl(artId)} alt="" />
      </div>
    </form>
  );
}
