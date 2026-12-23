import React, { useEffect, useRef, useState } from 'react';
import {
  isQuestUnlocked,
  type CharacterData,
  type MonsterData,
  type NpcData,
  type RoomData,
  type WorldLocation,
} from '../types';
import { CornerFiligree, GoldEmblem } from './Ornaments';
import { compressImageFile } from '../utils/imageCompress';
import { resolveMonsterImageUrl, resolveNpcImageUrl } from '../campaignAssets';
import { useBackHandler } from '../utils/backNavigation';

interface WorldSetupProps {
  room: RoomData;
  characters: Record<'K1' | 'K2', CharacterData>;
  assetUrls: Record<string, string>;
  onUploadAsset: (
    kind: 'worldMap' | 'localMap' | 'monster' | 'portrait',
    refId: string,
    dataUrl: string,
    label: string
  ) => Promise<string>;
  onUpdateRoom: (patch: Partial<RoomData>) => Promise<void>;
  onApplyLembahSenja: (applyStarterCharacters?: boolean) => Promise<void>;
  onSetGeminiKey: (apiKey: string) => Promise<{ ok: boolean; connected: boolean; model?: string; reply?: string }>;
  onTestGemini: () => Promise<{ ok: boolean; model?: string; reply?: string }>;
  onResetAdventure: () => Promise<void>;
  onStartCampaign: (campaignId: string) => Promise<void>;
  onStartAdventure: () => void;
  onEditCharacter: () => void;
  onDeleteRoom: () => Promise<void>;
}

export function WorldSetup({
  room,
  characters,
  assetUrls,
  onUploadAsset,
  onUpdateRoom,
  onApplyLembahSenja,
  onSetGeminiKey,
  onTestGemini,
  onResetAdventure,
  onStartCampaign,
  onStartAdventure,
  onEditCharacter,
  onDeleteRoom,
}: WorldSetupProps) {
  const [selectedLocId, setSelectedLocId] = useState<string>(
    room.locations[0]?.id || ''
  );
  const [loreNotes, setLoreNotes] = useState(room.loreNotes || '');
  const [worldName, setWorldName] = useState(room.worldName || 'Misteri Lentera Lembah Senja');
  const [chapter, setChapter] = useState(room.chapter || 1);
  const [chapterTitle, setChapterTitle] = useState(room.chapterTitle || 'Malam Tanpa Bintang');
  const [chapterTime, setChapterTime] = useState(room.chapterTime || 'Senja');
  const [summary, setSummary] = useState(room.summary || '');
  const [quests, setQuests] = useState(room.quests || []);
  const [saving, setSaving] = useState(false);
  const [applyingCampaign, setApplyingCampaign] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [addingMonster, setAddingMonster] = useState(false);
  const [monsterName, setMonsterName] = useState('');
  const [monsterHp, setMonsterHp] = useState(14);
  const [monsterAc, setMonsterAc] = useState(13);
  const [monsterInit, setMonsterInit] = useState(1);
  const [editingMonsterId, setEditingMonsterId] = useState<string | null>(null);
  const [addingNpc, setAddingNpc] = useState(false);
  const [npcName, setNpcName] = useState('');
  const [npcRole, setNpcRole] = useState('');
  const [npcLocationId, setNpcLocationId] = useState('');
  const [npcNotes, setNpcNotes] = useState('');
  const [editingNpcId, setEditingNpcId] = useState<string | null>(null);
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [geminiBusy, setGeminiBusy] = useState(false);
  const [geminiFeedback, setGeminiFeedback] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmSequel, setConfirmSequel] = useState(false);
  const [startingSequel, setStartingSequel] = useState(false);
  const isAbuMerapi = room.campaignId === 'abu-merapi';
  const isStory = Boolean(room.campaignId);
  const [resettingAdventure, setResettingAdventure] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingRoom, setDeletingRoom] = useState(false);

  const worldMapInputRef = useRef<HTMLInputElement>(null);
  const localMapInputRef = useRef<HTMLInputElement>(null);
  const monsterImgInputRef = useRef<HTMLInputElement>(null);
  const npcImgInputRef = useRef<HTMLInputElement>(null);

  const npcs: NpcData[] = Array.isArray(room.npcs) ? room.npcs : [];

  useBackHandler(confirmReset, () => {
    if (!resettingAdventure) setConfirmReset(false);
  }, 30);
  useBackHandler(confirmDelete, () => {
    if (!deletingRoom) setConfirmDelete(false);
  }, 30);
  useBackHandler(confirmSequel, () => {
    if (!startingSequel) setConfirmSequel(false);
  }, 30);
  useBackHandler(addingMonster, () => setAddingMonster(false), 30);
  useBackHandler(addingNpc, () => setAddingNpc(false), 30);

  useEffect(() => {
    setWorldName(room.worldName || 'Misteri Lentera Lembah Senja');
    setLoreNotes(room.loreNotes || '');
    setChapter(room.chapter || 1);
    setChapterTitle(room.chapterTitle || 'Malam Tanpa Bintang');
    setChapterTime(room.chapterTime || 'Senja');
    setSummary(room.summary || '');
    setQuests(room.quests || []);
    if (!room.locations.some((l) => l.id === selectedLocId)) {
      setSelectedLocId(room.locations[0]?.id || '');
    }
  }, [room.id, room.updatedAt]);

  const selectedLoc =
    room.locations.find((l) => l.id === selectedLocId) || room.locations[0];

  const handleWorldMapUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setStatusMsg('Mengunggah world map…');
      const dataUrl = await compressImageFile(file, 1024, 0.82);
      const assetId = await onUploadAsset('worldMap', 'world-map', dataUrl, 'World Map');
      await onUpdateRoom({ worldMapAssetId: assetId });
      setStatusMsg('World map berhasil diunggah.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Gagal upload world map.');
    }
  };

  const handleLocalMapUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedLoc) return;
    try {
      setStatusMsg(`Mengunggah map kecil ${selectedLoc.name}…`);
      const dataUrl = await compressImageFile(file, 960, 0.82);
      const assetId = await onUploadAsset(
        'localMap',
        `loc-${selectedLoc.id}`,
        dataUrl,
        selectedLoc.name
      );
      const nextLocs = room.locations.map((l) =>
        l.id === selectedLoc.id ? { ...l, localMapAssetId: assetId } : l
      );
      await onUpdateRoom({ locations: nextLocs });
      setStatusMsg(`Map kecil ${selectedLoc.name} tersimpan.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Gagal upload map kecil.');
    }
  };

  const handleMonsterImgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingMonsterId) return;
    try {
      const dataUrl = await compressImageFile(file, 560, 0.86);
      const m = room.monsters.find((item) => item.id === editingMonsterId);
      const assetId = await onUploadAsset(
        'monster',
        `monster-${editingMonsterId}`,
        dataUrl,
        m?.name || 'Monster'
      );
      const nextMonsters = room.monsters.map((item) =>
        item.id === editingMonsterId ? { ...item, imageAssetId: assetId } : item
      );
      await onUpdateRoom({ monsters: nextMonsters });
      setStatusMsg(`Gambar ${m?.name || 'monster'} berhasil diunggah.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Gagal upload monster.');
    } finally {
      setEditingMonsterId(null);
      e.target.value = '';
    }
  };

  const handleNpcImgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingNpcId) return;
    try {
      const dataUrl = await compressImageFile(file, 560, 0.86);
      const target = npcs.find((item) => item.id === editingNpcId);
      const assetId = await onUploadAsset(
        'portrait',
        `npc-${editingNpcId}`,
        dataUrl,
        target?.name || 'Tokoh NPC'
      );
      const nextNpcs = npcs.map((item) =>
        item.id === editingNpcId ? { ...item, imageAssetId: assetId } : item
      );
      await onUpdateRoom({ npcs: nextNpcs });
      setStatusMsg(`Ilustrasi tokoh ${target?.name || 'NPC'} berhasil diunggah.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Gagal upload gambar NPC.');
    } finally {
      setEditingNpcId(null);
      e.target.value = '';
    }
  };

  const handleCreateNpc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!npcName.trim()) return;
    const newNpc: NpcData = {
      id: `npc-${npcName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 18)}-${Date.now().toString(36).slice(-3)}`,
      name: npcName.trim().slice(0, 48),
      role: npcRole.trim().slice(0, 60) || 'Tokoh NPC',
      ...(npcLocationId ? { locationId: npcLocationId } : {}),
      imageAssetId: '',
      notes: npcNotes.trim().slice(0, 300),
    };
    await onUpdateRoom({ npcs: [...npcs, newNpc] });
    setNpcName('');
    setNpcRole('');
    setNpcLocationId('');
    setNpcNotes('');
    setAddingNpc(false);
    setStatusMsg(`Tokoh ${newNpc.name} ditambahkan. Klik kotaknya untuk upload ilustrasi.`);
  };

  const handleDeleteNpc = async (id: string) => {
    await onUpdateRoom({ npcs: npcs.filter((n) => n.id !== id) });
  };

  const handleSaveGeminiKey = async () => {
    if (!geminiKeyInput.trim()) return;
    setGeminiBusy(true);
    setGeminiFeedback(null);
    try {
      const res = await onSetGeminiKey(geminiKeyInput.trim());
      setGeminiKeyInput('');
      setGeminiFeedback(`✓ Terhubung (${res.model || 'Gemini'}): "${res.reply || 'Siap memandu!'}"`);
    } catch (err) {
      setGeminiFeedback(err instanceof Error ? err.message : 'Gagal menghubungkan Gemini.');
    } finally {
      setGeminiBusy(false);
    }
  };

  const handleRunGeminiTest = async () => {
    setGeminiBusy(true);
    setGeminiFeedback(null);
    try {
      const res = await onTestGemini();
      setGeminiFeedback(`✓ Tes berhasil (${res.model || 'Gemini'}): "${res.reply || 'OK'}"`);
    } catch (err) {
      setGeminiFeedback(err instanceof Error ? err.message : 'Tes Gemini gagal.');
    } finally {
      setGeminiBusy(false);
    }
  };

  const handleWorldMapClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Number(((e.clientX - rect.left) / rect.width).toFixed(3));
    const y = Number(((e.clientY - rect.top) / rect.height).toFixed(3));
    const locName = window.prompt('Nama lokasi baru di titik ini (mis. Menara Tua):');
    if (!locName || !locName.trim()) return;
    const rawType = window.prompt('Jenis lokasi: desa / tempat / dungeon', 'dungeon')?.toLowerCase();
    const type: WorldLocation['type'] =
      rawType === 'desa' || rawType === 'tempat' || rawType === 'dungeon' ? rawType : 'tempat';
    const id = `${locName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-3)}`;
    const newLoc: WorldLocation = {
      id,
      name: locName.trim().slice(0, 40),
      type,
      pin: { x: Math.min(0.92, Math.max(0.08, x)), y: Math.min(0.9, Math.max(0.1, y)) },
      localMapAssetId: '',
      spots: [{ name: 'Pintu Masuk', x: 0.25, y: 0.65 }],
    };
    await onUpdateRoom({ locations: [...room.locations, newLoc] });
    setSelectedLocId(id);
  };

  const handleLocalMapClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!selectedLoc) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Number(((e.clientX - rect.left) / rect.width).toFixed(3));
    const y = Number(((e.clientY - rect.top) / rect.height).toFixed(3));
    const spotName = window.prompt(`Tambah titik di dalam ${selectedLoc.name} (mis. Altar Kuno):`);
    if (!spotName || !spotName.trim()) return;
    const nextLocs = room.locations.map((l) =>
      l.id === selectedLoc.id
        ? {
            ...l,
            spots: [
              ...l.spots,
              {
                name: spotName.trim().slice(0, 36),
                x: Math.min(0.9, Math.max(0.1, x)),
                y: Math.min(0.88, Math.max(0.12, y)),
              },
            ],
          }
        : l
    );
    await onUpdateRoom({ locations: nextLocs });
  };

  const handleAddLocationQuick = async () => {
    const locName = window.prompt('Nama lokasi baru:');
    if (!locName || !locName.trim()) return;
    const id = `${locName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-3)}`;
    const newLoc: WorldLocation = {
      id,
      name: locName.trim().slice(0, 40),
      type: 'tempat',
      pin: { x: 0.45, y: 0.45 },
      localMapAssetId: '',
      spots: [{ name: 'Gerbang', x: 0.24, y: 0.62 }],
    };
    await onUpdateRoom({ locations: [...room.locations, newLoc] });
    setSelectedLocId(id);
  };

  const handleCreateMonster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!monsterName.trim()) return;
    const newMonster: MonsterData = {
      id: `m-${Date.now().toString(36)}`,
      name: monsterName.trim().slice(0, 32),
      imageAssetId: '',
      hp: monsterHp,
      hpMax: monsterHp,
      ac: monsterAc,
      attack: '1d20+4',
      damage: '1d6+2',
      initMod: monsterInit,
      revealed: false,
      spot: { x: 0.58, y: 0.44 },
    };
    await onUpdateRoom({ monsters: [...room.monsters, newMonster] });
    setMonsterName('');
    setAddingMonster(false);
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      const romanMap = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
      const numLabel = romanMap[Math.max(0, Math.min(romanMap.length - 1, chapter - 1))] || String(chapter);
      const targetIdx = Math.max(0, chapter - 1);
      const updatedChapters =
        room.chapters.length > 0
          ? room.chapters.map((c, i) =>
              i === Math.min(targetIdx, room.chapters.length - 1)
                ? { ...c, num: numLabel, title: chapterTitle.trim() || c.title, summary: summary.trim() || c.summary, active: true }
                : { ...c, active: false }
            )
          : [{ num: numLabel, title: chapterTitle.trim() || 'Bab I', summary: summary.trim(), active: true }];

      await onUpdateRoom({
        worldName: worldName.trim() || room.worldName,
        loreNotes: loreNotes.trim(),
        chapter,
        chapterTitle: chapterTitle.trim() || room.chapterTitle,
        chapterTime: chapterTime.trim() || room.chapterTime,
        summary: summary.trim(),
        chapters: updatedChapters,
        quests,
      });
      onStartAdventure();
    } finally {
      setSaving(false);
    }
  };

  const localMapsCount = room.locations.filter((l) => Boolean(l.localMapAssetId)).length;
  const portraitsCount =
    (characters.K1?.portraitAssetId ? 1 : 0) + (characters.K2?.portraitAssetId ? 1 : 0);

  const checks = [
    { label: 'World map', stat: room.worldMapAssetId ? '1 / 1' : '0 / 1', done: Boolean(room.worldMapAssetId) },
    { label: 'Pin lokasi', stat: `${room.locations.length}`, done: room.locations.length > 0 },
    { label: 'Map kecil', stat: `${localMapsCount} / ${room.locations.length}`, done: localMapsCount === room.locations.length && room.locations.length > 0 },
    { label: 'Monster', stat: `${room.monsters.length}`, done: room.monsters.length > 0 },
    { label: 'Potret karakter', stat: `${portraitsCount} / 2`, done: portraitsCount === 2 },
  ];

  const handleLoadLembahSenjaPreset = async () => {
    setApplyingCampaign(true);
    setStatusMsg('Menerapkan setup lengkap Misteri Lentera Lembah Senja…');
    try {
      await onApplyLembahSenja(false);
      setStatusMsg('Setup lengkap Misteri Lentera Lembah Senja (5 peta, 20 titik, 7 monster, 28 item & Catatan GM) berhasil dimuat!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Gagal memuat setup Lembah Senja.');
    } finally {
      setApplyingCampaign(false);
    }
  };

  return (
    <div style={{ position: 'relative', zIndex: 5, minHeight: '100dvh' }}>
      <header className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <GoldEmblem size={34} />
          <h1 className="font-cz gold-text" style={{ margin: 0, fontSize: 18, letterSpacing: '0.14em' }}>
            PERSIAPAN DUNIA
          </h1>
          <span className="font-lore" style={{ fontSize: 17, fontStyle: 'italic', color: '#A89C86' }}>
            Atur peta, monster, cerita &amp; catatan GM
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-outline"
            disabled={applyingCampaign}
            onClick={handleLoadLembahSenjaPreset}
            title="Isi otomatis seluruh peta, lokasi, monster, quest, item, dan catatan GM dari paket Misteri Lentera Lembah Senja"
          >
            <span>{applyingCampaign ? 'MEMUAT…' : '✦ MUAT SETUP LEMBAH SENJA'}</span>
          </button>
          <button type="button" className="btn-outline" onClick={onEditCharacter}>
            <span>← KARAKTER</span>
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="font-cz" style={{ fontSize: 11, color: '#A89C86' }}>LANGKAH</span>
            <span className="dia" />
            <span className="dia" />
          </div>
        </div>
      </header>

      <input ref={worldMapInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleWorldMapUpload} />
      <input ref={localMapInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLocalMapUpload} />
      <input ref={monsterImgInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleMonsterImgUpload} />
      <input ref={npcImgInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleNpcImgUpload} />

      {statusMsg && (
        <div
          style={{
            maxWidth: 1380,
            margin: '10px auto 0',
            padding: '8px 14px',
            background: 'rgba(201, 164, 92, 0.14)',
            border: '1px solid rgba(232, 207, 142, 0.38)',
            color: '#FFF3C9',
            fontSize: 12,
          }}
        >
          {statusMsg}
        </div>
      )}

      <div className="world-grid">
        {/* Left: I. World Map & II. Monster */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <h2 className="orn-divider" style={{ flex: 1 }}>
                I · WORLD MAP
              </h2>
              <button
                type="button"
                className="btn-outline"
                style={{ marginLeft: 10, minHeight: 32 }}
                onClick={() => worldMapInputRef.current?.click()}
              >
                <span style={{ minHeight: 30, padding: '0 14px' }}>
                  {room.worldMapAssetId ? 'GANTI' : 'UPLOAD'}
                </span>
              </button>
            </div>

            <div
              onClick={handleWorldMapClick}
              title="Klik di mana saja pada peta untuk menaruh pin lokasi baru"
              style={{
                position: 'relative',
                aspectRatio: '16 / 9',
                border: '1px solid rgba(232, 207, 142, 0.35)',
                background: room.worldMapAssetId && assetUrls[room.worldMapAssetId]
                  ? `#120F0C url(${assetUrls[room.worldMapAssetId]}) center/cover no-repeat`
                  : 'radial-gradient(ellipse at 50% 45%, #231C14, #100D0A 78%)',
                cursor: 'crosshair',
                overflow: 'hidden',
              }}
            >
              <CornerFiligree />
              {room.locations.map((loc) => {
                const isSel = loc.id === selectedLoc?.id;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    className="map-pin"
                    style={{ left: `${loc.pin.x * 100}%`, top: `${loc.pin.y * 100}%` }}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setSelectedLocId(loc.id);
                    }}
                  >
                    <span
                      className="dia"
                      style={{
                        width: isSel ? 9 : 7,
                        height: isSel ? 9 : 7,
                        background:
                          loc.type === 'dungeon' && !loc.localMapAssetId
                            ? 'linear-gradient(135deg, #B8DCFF, #5B88C8)'
                            : undefined,
                      }}
                    />
                    <span style={{ color: isSel ? '#FFF3C9' : '#E3D7BF' }}>{loc.name}</span>
                  </button>
                );
              })}
              <span
                className="font-cz"
                style={{
                  position: 'absolute',
                  right: 10,
                  bottom: 8,
                  fontSize: 10,
                  color: 'rgba(201,164,92,0.45)',
                  pointerEvents: 'none',
                }}
              >
                WORLD MAP
              </span>
            </div>
            <p style={{ fontSize: 12, color: '#A89C86', margin: '8px 0 0' }}>
              Klik map untuk menaruh pin lokasi.
            </p>
          </div>

          <div>
            <h2 className="orn-divider" style={{ marginBottom: 12 }}>
              II · MONSTER
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {room.monsters.map((m) => {
                const img = resolveMonsterImageUrl(m, assetUrls, 'token');
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={`Klik untuk upload gambar ${m.name} (HP ${m.hpMax}, AC ${m.ac}, Serang ${m.attack}, Dmg ${m.damage})`}
                    onClick={() => {
                      setEditingMonsterId(m.id);
                      monsterImgInputRef.current?.click();
                    }}
                    style={{
                      aspectRatio: '1 / 1',
                      border: '1px solid rgba(232, 207, 142, 0.3)',
                      background: img
                        ? `#140F0C url(${img}) center/cover no-repeat`
                        : 'radial-gradient(circle, #2A1C16, #140F0C 75%)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      padding: 4,
                      gap: 2,
                      position: 'relative',
                    }}
                  >
                    <span
                      className="font-cz"
                      style={{
                        fontSize: 8.5,
                        lineHeight: 1.15,
                        color: '#EDE6D6',
                        textShadow: '0 1px 4px #000',
                        background: img ? 'rgba(13,11,9,0.78)' : 'transparent',
                        padding: '1px 3px',
                        textAlign: 'center',
                      }}
                    >
                      {m.name}
                    </span>
                    <span style={{ fontSize: 9, color: '#C9A45C', textShadow: '0 1px 3px #000' }}>
                      HP {m.hpMax} · AC {m.ac}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                aria-label="Tambah monster"
                onClick={() => setAddingMonster(true)}
                style={{
                  aspectRatio: '1 / 1',
                  border: '1px dashed rgba(232, 207, 142, 0.42)',
                  background: 'rgba(16, 13, 10, 0.5)',
                  color: '#E8CF8E',
                  fontSize: 20,
                }}
              >
                +
              </button>
            </div>
            <p style={{ fontSize: 11, color: '#8F8470', margin: '6px 0 0' }}>
              Klik kotak monster untuk upload gambarnya, atau + untuk menambah monster baru.
            </p>
          </div>

          <div>
            <h2 className="orn-divider" style={{ marginBottom: 12 }}>
              II-B · TOKOH / NPC
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {npcs.map((n) => {
                const img = resolveNpcImageUrl(n, assetUrls);
                return (
                  <div key={n.id} style={{ position: 'relative' }}>
                    <button
                      type="button"
                      title={`Klik untuk ganti ilustrasi ${n.name} (${n.role})`}
                      onClick={() => {
                        setEditingNpcId(n.id);
                        npcImgInputRef.current?.click();
                      }}
                      style={{
                        width: '100%',
                        aspectRatio: '4 / 3',
                        border: '1px solid rgba(232, 207, 142, 0.38)',
                        background: img
                          ? `#140F0C url(${img}) center 18%/cover no-repeat`
                          : 'radial-gradient(circle, #252019, #120F0C 78%)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        padding: 4,
                        gap: 2,
                      }}
                    >
                      <span
                        className="font-cz"
                        style={{
                          fontSize: 8.5,
                          lineHeight: 1.15,
                          color: '#FFF3C9',
                          textShadow: '0 1px 4px #000',
                          background: img ? 'rgba(13,11,9,0.82)' : 'transparent',
                          padding: '1px 4px',
                          textAlign: 'center',
                        }}
                      >
                        {n.name}
                      </span>
                      <span
                        style={{
                          fontSize: 8,
                          color: '#E8CF8E',
                          textShadow: '0 1px 3px #000',
                          background: img ? 'rgba(13,11,9,0.72)' : 'transparent',
                          padding: img ? '0 3px' : 0,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          maxWidth: '100%',
                        }}
                      >
                        {n.role}
                      </span>
                    </button>
                    <button
                      type="button"
                      title={`Hapus ${n.name}`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        handleDeleteNpc(n.id);
                      }}
                      style={{
                        position: 'absolute',
                        top: 2,
                        right: 2,
                        width: 18,
                        height: 18,
                        border: 'none',
                        background: 'rgba(13,11,9,0.82)',
                        color: '#E89B8C',
                        fontSize: 11,
                        lineHeight: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                aria-label="Tambah tokoh NPC"
                onClick={() => setAddingNpc(true)}
                style={{
                  aspectRatio: '4 / 3',
                  border: '1px dashed rgba(232, 207, 142, 0.42)',
                  background: 'rgba(16, 13, 10, 0.5)',
                  color: '#E8CF8E',
                  fontSize: 20,
                }}
              >
                +
              </button>
            </div>
            <p style={{ fontSize: 11, color: '#8F8470', margin: '6px 0 0' }}>
              Klik kotak tokoh/NPC untuk upload atau ganti ilustrasinya — tampil di atas peta saat berinteraksi!
            </p>
          </div>
        </section>

        {/* Center: III. Lokasi + Map Kecil */}
        <section className="glass-panel" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <h2 className="orn-divider" style={{ flex: 1 }}>
              III · LOKASI
            </h2>
            <button type="button" className="btn-outline" style={{ minHeight: 34 }} onClick={handleAddLocationQuick}>
              <span style={{ minHeight: 32, padding: '0 14px' }}>+ TAMBAH</span>
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
            {room.locations.map((loc) => {
              const active = loc.id === selectedLoc?.id;
              const hasMap = Boolean(loc.localMapAssetId);
              const thumb = loc.localMapAssetId ? assetUrls[loc.localMapAssetId] : '';
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => setSelectedLocId(loc.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 10,
                    border: 'none',
                    textAlign: 'left',
                    background: active
                      ? 'linear-gradient(90deg, rgba(232,207,142,0.2), rgba(232,207,142,0.04))'
                      : 'rgba(13,11,9,0.55)',
                    boxShadow: active
                      ? '0 0 0 1px rgba(232,207,142,0.75), 0 0 18px rgba(232,207,142,0.16)'
                      : '0 0 0 1px rgba(232,207,142,0.18)',
                  }}
                >
                  <div
                    style={{
                      width: 52,
                      height: 34,
                      border: '1px solid rgba(232,207,142,0.28)',
                      background: thumb ? `#17130F url(${thumb}) center/cover` : '#17130F',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="font-cz" style={{ fontSize: 12, color: active ? '#FFF3C9' : '#EDE6D6' }}>
                      {loc.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#A89C86', marginTop: 2 }}>
                      {loc.type.charAt(0).toUpperCase() + loc.type.slice(1)} · {loc.spots.length} titik
                    </div>
                  </div>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: hasMap ? '#8FD16F' : '#E0A040',
                      boxShadow: hasMap ? '0 0 8px rgba(143,209,111,0.7)' : '0 0 8px rgba(224,160,64,0.7)',
                      flexShrink: 0,
                    }}
                  />
                </button>
              );
            })}
          </div>

          {selectedLoc && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="font-cz" style={{ fontSize: 12, color: '#E8CF8E' }}>
                  MAP KECIL · {selectedLoc.name.toUpperCase()}
                </span>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ minHeight: 34 }}
                  onClick={() => localMapInputRef.current?.click()}
                >
                  <span style={{ minHeight: 32, padding: '0 14px' }}>UPLOAD MAP</span>
                </button>
              </div>

              <div
                onClick={handleLocalMapClick}
                title="Klik peta untuk menambah titik di dalam lokasi"
                style={{
                  position: 'relative',
                  aspectRatio: '16 / 9',
                  border: '1px solid rgba(232, 207, 142, 0.3)',
                  background: selectedLoc.localMapAssetId && assetUrls[selectedLoc.localMapAssetId]
                    ? `#120F0C url(${assetUrls[selectedLoc.localMapAssetId]}) center/cover no-repeat`
                    : 'radial-gradient(ellipse at 50% 45%, #201A13, #110E0B 80%)',
                  cursor: 'crosshair',
                  overflow: 'hidden',
                }}
              >
                {selectedLoc.spots.map((sp, i) => (
                  <div
                    key={`${sp.name}-${i}`}
                    className="map-pin"
                    style={{ left: `${sp.x * 100}%`, top: `${sp.y * 100}%` }}
                  >
                    <span className="dia" />
                    <span>
                      {sp.name}
                      {i === 0 ? ' · masuk' : ''}
                    </span>
                  </div>
                ))}
                <span
                  className="font-cz"
                  style={{
                    position: 'absolute',
                    right: 12,
                    bottom: 8,
                    fontSize: 10,
                    color: 'rgba(201,164,92,0.45)',
                    pointerEvents: 'none',
                  }}
                >
                  MAP KECIL
                </span>
              </div>
              <p style={{ fontSize: 12, color: '#A89C86', margin: 0 }}>
                Klik map untuk menambah titik di dalam lokasi.
              </p>
            </div>
          )}
        </section>

        {/* Right: Checklist + Nama Dunia + Catatan GM + CTA */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16, justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h2 className="orn-divider" style={{ marginBottom: 10 }}>
                CHECKLIST
              </h2>
              <div className="glass-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 11 }}>
                {checks.map((c) => (
                  <div key={c.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, color: c.done ? '#EDE6D6' : '#A89C86' }}>
                      <span className={c.done ? 'dia' : 'dia-hollow'} />
                      {c.label}
                    </span>
                    <span className="font-cz" style={{ fontSize: 11, color: c.done ? '#E8CF8E' : '#8F8470' }}>
                      {c.stat}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="orn-divider" style={{ marginBottom: 8 }}>
                NAMA DUNIA
              </label>
              <input
                className="gold-input"
                value={worldName}
                maxLength={60}
                onChange={(e) => setWorldName(e.target.value)}
                placeholder="Lembah Kabut"
              />
            </div>

            <div>
              <h2 className="orn-divider" style={{ marginBottom: 10 }}>
                STORY &amp; BAB
              </h2>
              <div className="glass-panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '70px 1fr', gap: 8 }}>
                  <div>
                    <label className="font-cz" style={{ fontSize: 9, color: '#A89C86' }}>BAB</label>
                    <input
                      className="gold-input"
                      type="number"
                      min={1}
                      max={99}
                      value={chapter}
                      onChange={(e) => setChapter(Math.max(1, Math.min(99, Number(e.target.value) || 1)))}
                      style={{ minHeight: 36, padding: '6px 8px', fontSize: 14 }}
                    />
                  </div>
                  <div>
                    <label className="font-cz" style={{ fontSize: 9, color: '#A89C86' }}>WAKTU</label>
                    <input
                      className="gold-input"
                      value={chapterTime}
                      maxLength={30}
                      onChange={(e) => setChapterTime(e.target.value)}
                      placeholder="Senja"
                      style={{ minHeight: 36, padding: '6px 10px', fontSize: 14 }}
                    />
                  </div>
                </div>
                <div>
                  <label className="font-cz" style={{ fontSize: 9, color: '#A89C86' }}>JUDUL BAB</label>
                  <input
                    className="gold-input"
                    value={chapterTitle}
                    maxLength={80}
                    onChange={(e) => setChapterTitle(e.target.value)}
                    placeholder="Gerbang Reruntuhan"
                    style={{ minHeight: 36, padding: '6px 10px', fontSize: 14 }}
                  />
                </div>
                <div>
                  <label className="font-cz" style={{ fontSize: 9, color: '#A89C86' }}>RINGKASAN CERITA</label>
                  <textarea
                    rows={3}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Ringkasan bab yang sedang berjalan…"
                    className="font-lore"
                    style={{
                      width: '100%',
                      background: 'rgba(13, 11, 9, 0.8)',
                      border: '1px solid rgba(232, 207, 142, 0.22)',
                      padding: 8,
                      color: '#EDE6D6',
                      fontSize: 15,
                      resize: 'vertical',
                      outline: 'none',
                      marginTop: 4,
                    }}
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span className="font-cz" style={{ fontSize: 9, color: '#A89C86' }}>MISI / QUEST</span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuests([
                          ...quests,
                          {
                            id: `q-${Date.now().toString(36)}`,
                            title: 'Misi baru',
                            status: 'active',
                            progress: 0,
                            unlocked: false,
                          },
                        ])
                      }
                      className="font-cz"
                      style={{ background: 'none', border: 'none', color: '#E8CF8E', fontSize: 10, padding: 0 }}
                    >
                      + TAMBAH
                    </button>
                  </div>
                  <div style={{ fontSize: 10.5, color: '#8F8470', marginBottom: 8, lineHeight: 1.35 }}>
                    Quest tersembunyi tidak tampil di room sampai dibuka lewat NPC/item atau dibuka manual di sini.
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {quests.map((q, idx) => {
                      const isOpen = isQuestUnlocked(q);
                      return (
                        <div key={q.id} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <input
                              className="gold-input"
                              value={q.title}
                              onChange={(e) =>
                                setQuests(
                                  quests.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                                )
                              }
                              style={{ minHeight: 32, padding: '4px 8px', fontSize: 12.5, flex: 1 }}
                            />
                            <button
                              type="button"
                              title="Hapus quest ini"
                              onClick={() => setQuests(quests.filter((_, i) => i !== idx))}
                              style={{
                                width: 26,
                                height: 28,
                                background: 'rgba(130,32,24,0.16)',
                                border: '1px solid rgba(210,85,63,0.35)',
                                color: '#E89B8C',
                                fontSize: 13,
                                flexShrink: 0,
                              }}
                            >
                              ×
                            </button>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              className="font-cz"
                              onClick={() =>
                                setQuests(
                                  quests.map((item, i) =>
                                    i === idx ? { ...item, unlocked: !isOpen } : item
                                  )
                                )
                              }
                              style={{
                                padding: '2px 7px',
                                fontSize: 8.5,
                                letterSpacing: '0.1em',
                                flexShrink: 0,
                                border: isOpen
                                  ? '1px solid rgba(232,207,142,0.55)'
                                  : '1px solid rgba(143,132,112,0.35)',
                                background: isOpen
                                  ? 'rgba(201,164,92,0.16)'
                                  : 'rgba(18,14,11,0.75)',
                                color: isOpen ? '#FFF3C9' : '#8F8470',
                              }}
                            >
                              {isOpen ? '✦ TERBUKA' : 'TERSEMBUNYI'}
                            </button>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={q.progress}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setQuests(
                                  quests.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          progress: val,
                                          status: val >= 100 ? 'done' : 'active',
                                          unlocked: val > 0 ? true : isOpen,
                                        }
                                      : item
                                  )
                                );
                              }}
                              style={{ flex: 1, accentColor: '#C9A45C' }}
                            />
                            <span style={{ fontSize: 10, color: '#A89C86', minWidth: 28 }}>{q.progress}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="orn-divider" style={{ marginBottom: 10 }}>
                CATATAN GM
              </label>
              <textarea
                rows={4}
                value={loreNotes}
                onChange={(e) => setLoreNotes(e.target.value)}
                placeholder="Tema, sejarah singkat, NPC penting... (opsional)"
                className="font-lore"
                style={{
                  width: '100%',
                  background: 'rgba(18, 14, 11, 0.85)',
                  border: '1px solid rgba(232, 207, 142, 0.25)',
                  padding: 12,
                  color: '#EDE6D6',
                  fontSize: 16,
                  resize: 'vertical',
                  outline: 'none',
                }}
              />
            </div>
            <div>
              <label className="orn-divider" style={{ marginBottom: 10 }}>
                ✦ KONEKSI AI GEMINI
              </label>
              <div className="glass-panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className="font-cz" style={{ fontSize: 10, color: room.geminiConnected ? '#8FD16F' : '#E8CF8E', letterSpacing: '0.12em' }}>
                    {room.geminiConnected ? '● GEMINI GM AKTIF' : '○ BELUM TERHUBUNG'}
                  </span>
                  {room.geminiConnected && (
                    <button
                      type="button"
                      disabled={geminiBusy}
                      onClick={handleRunGeminiTest}
                      className="font-cz"
                      style={{
                        background: 'rgba(143,209,111,0.14)',
                        border: '1px solid rgba(143,209,111,0.45)',
                        color: '#A9E68B',
                        fontSize: 9,
                        padding: '3px 8px',
                      }}
                    >
                      {geminiBusy ? 'TES…' : 'TES GEMINI'}
                    </button>
                  )}
                </div>
                <p style={{ margin: 0, fontSize: 11.5, color: '#A89C86', lineHeight: 1.45 }}>
                  Tempel API Key gratis dari{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: '#E8CF8E', textDecoration: 'underline' }}
                  >
                    Google AI Studio
                  </a>
                  . Disimpan aman hanya di server (tidak pernah tampil di browser).
                </p>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="gold-input"
                    type="password"
                    autoComplete="off"
                    placeholder={room.geminiConnected ? 'Ganti API Key Gemini…' : 'AIzaSy…'}
                    value={geminiKeyInput}
                    onChange={(e) => setGeminiKeyInput(e.target.value)}
                    style={{ minHeight: 36, padding: '6px 10px', fontSize: 12.5, flex: 1 }}
                  />
                  <button
                    type="button"
                    disabled={geminiBusy || !geminiKeyInput.trim()}
                    onClick={handleSaveGeminiKey}
                    className="btn-gold"
                    style={{ minHeight: 36, padding: '0 14px', fontSize: 10 }}
                  >
                    {geminiBusy ? '…' : 'TES & SIMPAN'}
                  </button>
                </div>
                {geminiFeedback && (
                  <div
                    style={{
                      padding: '8px 10px',
                      fontSize: 11.5,
                      lineHeight: 1.45,
                      background: geminiFeedback.startsWith('✓')
                        ? 'rgba(143,209,111,0.12)'
                        : 'rgba(210,85,63,0.14)',
                      border: geminiFeedback.startsWith('✓')
                        ? '1px solid rgba(143,209,111,0.42)'
                        : '1px solid rgba(210,85,63,0.45)',
                      color: geminiFeedback.startsWith('✓') ? '#D6F5C4' : '#FFC4B5',
                    }}
                  >
                    {geminiFeedback}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              type="button"
              className="btn-gold"
              style={{ width: '100%', height: 54 }}
              disabled={saving}
              onClick={handleFinish}
            >
              {saving ? 'MENYIMPAN...' : 'MULAI PETUALANGAN'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="font-cz"
              style={{
                width: '100%',
                minHeight: 38,
                background: 'rgba(201, 164, 92, 0.14)',
                border: '1px solid rgba(232, 207, 142, 0.45)',
                color: '#F3DC9E',
                fontSize: 11,
                letterSpacing: '0.14em',
              }}
            >
              {isStory ? '↺ ULANGI DARI BAB I (LEVEL TETAP)' : '↺ RESET PETUALANGAN (MULAI DARI AWAL)'}
            </button>
            {!isAbuMerapi && !room.solo && (
              <button type="button" className="btn-gold" style={{ width: '100%' }} onClick={() => setConfirmSequel(true)}>
                ✦ PETUALANGAN BARU: KERAJAAN ABU MERAPI
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="font-cz"
              style={{
                width: '100%',
                minHeight: 38,
                background: 'rgba(130, 32, 24, 0.16)',
                border: '1px solid rgba(210, 85, 63, 0.42)',
                color: '#F08C6E',
                fontSize: 11,
                letterSpacing: '0.14em',
              }}
            >
              HAPUS ROOM INI
            </button>
          </div>
        </aside>
      </div>

      {/* Reset Adventure Confirmation Modal */}
      {confirmReset && (
        <div className="modal-backdrop" onClick={() => !resettingAdventure && setConfirmReset(false)}>
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: 440,
              margin: 'auto',
              padding: 24,
              border: '1px solid rgba(232, 207, 142, 0.55)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="orn-divider" style={{ marginBottom: 14, color: '#FFF3C9' }}>
              RESET PETUALANGAN?
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.55, color: '#EDE6D6' }}>
              Petualangan di <strong style={{ color: '#FFF3C9' }}>{room.worldName}</strong> akan dimulai ulang dari <strong style={{ color: '#E8CF8E' }}>Bab I</strong>:
            </p>
            <ul style={{ margin: '0 0 14px', paddingLeft: 18, fontSize: 13, lineHeight: 1.55, color: '#C9BFA8' }}>
              <li>Semua riwayat chat dihapus &amp; diganti pembukaan awal GM.</li>
              <li>Posisi party kembali ke titik awal, quest terkunci kembali, dan HP karakter, skill, serta monster dipulihkan penuh.</li>
            </ul>
            <p style={{ margin: '0 0 18px', fontSize: 12.5, lineHeight: 1.5, color: '#8FD16F' }}>
              ✓ Aman: World Map, Map Kecil, Karakter, NPC, Monster, Catatan GM, dan koneksi API Key Gemini <strong>tetap tersimpan</strong>.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn-outline"
                style={{ flex: 1 }}
                disabled={resettingAdventure}
                onClick={() => setConfirmReset(false)}
              >
                <span>BATAL</span>
              </button>
              <button
                type="button"
                className="btn-gold"
                style={{ flex: 1, height: 44 }}
                disabled={resettingAdventure}
                onClick={async () => {
                  setResettingAdventure(true);
                  setStatusMsg(null);
                  try {
                    await onResetAdventure();
                    setStatusMsg('✓ Petualangan berhasil direset ke Bab I! Klik MULAI PETUALANGAN untuk bermain dari awal.');
                    setConfirmReset(false);
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'Gagal mereset petualangan.');
                  } finally {
                    setResettingAdventure(false);
                  }
                }}
              >
                {resettingAdventure ? 'MERESET...' : 'YA, RESET'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmSequel && (
        <div className="modal-backdrop" onClick={() => !startingSequel && setConfirmSequel(false)}>
          <div
            className="glass-panel"
            style={{ width: '100%', maxWidth: 460, margin: 'auto', padding: 24, border: '1px solid rgba(232, 207, 142, 0.45)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="orn-divider" style={{ marginBottom: 14 }}>
              BARA DI KERAJAAN ABU MERAPI
            </h3>
            <ul style={{ margin: '0 0 14px', paddingLeft: 18, fontSize: 13, lineHeight: 1.55, color: '#C9BFA8' }}>
              <li>Dunia baru, 4 bab (± 1 bab per minggu), tingkat sulit.</li>
              <li>Karakter kalian ikut dan langsung naik ke Lv 2 (pilih kemampuan sendiri). Tamat sekitar Lv 5.</li>
              <li>Senjata, zirah, dan koin ikut. Barang kunci Lembah Senja ditinggal.</li>
              <li>Chat lama tetap tersimpan, tapi tidak tampil dan tidak dibaca GM lagi.</li>
            </ul>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn-outline" style={{ flex: 1 }} disabled={startingSequel} onClick={() => setConfirmSequel(false)}>
                <span>BATAL</span>
              </button>
              <button
                type="button"
                className="btn-gold"
                style={{ flex: 1, height: 44 }}
                disabled={startingSequel}
                onClick={async () => {
                  setStartingSequel(true);
                  setStatusMsg(null);
                  try {
                    await onStartCampaign('abu-merapi');
                    setStatusMsg('✓ Petualangan baru siap! Klik MULAI PETUALANGAN.');
                    setConfirmSequel(false);
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'Gagal memulai petualangan baru.');
                  } finally {
                    setStartingSequel(false);
                  }
                }}
              >
                {startingSequel ? 'MENYIAPKAN...' : 'MULAI'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Room Confirmation Modal */}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => !deletingRoom && setConfirmDelete(false)}>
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
            <h3 className="orn-divider" style={{ marginBottom: 14, color: '#F08C6E' }}>
              HAPUS ROOM?
            </h3>
            <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.55, color: '#DDD3BE' }}>
              Yakin ingin menghapus room <strong style={{ color: '#FFF3C9' }}>{room.worldName}</strong> (Kode:{' '}
              <strong style={{ color: '#E8CF8E' }}>{room.code}</strong>)? Semua chat, karakter, peta, dan aset akan dihapus permanen.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn-outline"
                style={{ flex: 1 }}
                disabled={deletingRoom}
                onClick={() => setConfirmDelete(false)}
              >
                <span>BATAL</span>
              </button>
              <button
                type="button"
                disabled={deletingRoom}
                onClick={async () => {
                  setDeletingRoom(true);
                  try {
                    await onDeleteRoom();
                  } finally {
                    setDeletingRoom(false);
                    setConfirmDelete(false);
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
                {deletingRoom ? 'MENGHAPUS...' : 'HAPUS ROOM'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Monster Modal */}
      {addingMonster && (
        <div className="modal-backdrop" onClick={() => setAddingMonster(false)}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: 380, margin: 'auto', padding: 22 }} onClick={(e) => e.stopPropagation()}>
            <h3 className="orn-divider" style={{ marginBottom: 16 }}>
              TAMBAH MONSTER
            </h3>
            <form onSubmit={handleCreateMonster} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                className="gold-input"
                placeholder="Nama monster (mis. Naga Kabut)"
                value={monsterName}
                onChange={(e) => setMonsterName(e.target.value)}
                required
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div>
                  <label className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>HP</label>
                  <input
                    className="gold-input"
                    type="number"
                    min={1}
                    max={300}
                    value={monsterHp}
                    onChange={(e) => setMonsterHp(Number(e.target.value) || 12)}
                  />
                </div>
                <div>
                  <label className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>AC</label>
                  <input
                    className="gold-input"
                    type="number"
                    min={5}
                    max={25}
                    value={monsterAc}
                    onChange={(e) => setMonsterAc(Number(e.target.value) || 13)}
                  />
                </div>
                <div>
                  <label className="font-cz" style={{ fontSize: 10, color: '#A89C86' }} title="Bonus inisiatif: makin tinggi, makin sering dapat giliran duluan">
                    LINCAH
                  </label>
                  <input
                    className="gold-input"
                    type="number"
                    min={-5}
                    max={10}
                    value={monsterInit}
                    onChange={(e) => setMonsterInit(Number(e.target.value) || 0)}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => setAddingMonster(false)}>
                  <span>BATAL</span>
                </button>
                <button type="submit" className="btn-gold" style={{ flex: 1 }}>
                  SIMPAN
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add NPC / Tokoh Modal */}
      {addingNpc && (
        <div className="modal-backdrop" onClick={() => setAddingNpc(false)}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: 400, margin: 'auto', padding: 22 }} onClick={(e) => e.stopPropagation()}>
            <h3 className="orn-divider" style={{ marginBottom: 16 }}>
              TAMBAH TOKOH / NPC
            </h3>
            <form onSubmit={handleCreateNpc} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                className="gold-input"
                placeholder="Nama tokoh (mis. Pak Bagas / Sari)"
                value={npcName}
                onChange={(e) => setNpcName(e.target.value)}
                required
              />
              <input
                className="gold-input"
                placeholder="Peran / Julukan (mis. Kepala Desa / Pemilik Kedai)"
                value={npcRole}
                onChange={(e) => setNpcRole(e.target.value)}
              />
              <div>
                <label className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>LOKASI (OPSIONAL)</label>
                <select
                  className="gold-input"
                  value={npcLocationId}
                  onChange={(e) => setNpcLocationId(e.target.value)}
                  style={{ marginTop: 4 }}
                >
                  <option value="">Bebas / Semua Lokasi</option>
                  {room.locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                className="gold-input"
                placeholder="Catatan singkat sifat / peran untuk GM (opsional)"
                value={npcNotes}
                onChange={(e) => setNpcNotes(e.target.value)}
                style={{ minHeight: 56, resize: 'vertical' }}
              />
              <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => setAddingNpc(false)}>
                  <span>BATAL</span>
                </button>
                <button type="submit" className="btn-gold" style={{ flex: 1 }}>
                  SIMPAN
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
