import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  apiFetch,
  auth,
  db,
  ensureSignedInWithGoogle,
  handleFirestoreError,
  OperationType,
  signOutUser,
} from './firebase';
import type {
  AssetData,
  CharacterData,
  CombatAction,
  HeroDraft,
  RollChoice,
  MessageData,
  PlayerSlot,
  RoomData,
  TypingKind,
  TypingState,
  VoiceClip,
} from './types';
import { resolveHeroPortraitUrl, STATIC_CAMPAIGN_ASSET_URLS } from './campaignAssets';
import { AtmosphericLayers } from './components/Ornaments';
import { EntryScreen, type DemoHero } from './components/EntryScreen';
import { CharacterSelectModal } from './components/CharacterSelectModal';
import { CharacterCreator } from './components/CharacterCreator';
import { WorldSetup } from './components/WorldSetup';
import { GameRoom } from './components/GameRoom';
import { useBackHandler } from './utils/backNavigation';
import { keepListening } from './utils/keepListening';
import { isDatabaseQuotaError, quotaMessage } from './utils/quota';

type AppView = 'entry' | 'select-char' | 'character' | 'world' | 'room';

function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.localStorage.getItem('dnd_device_id');
    if (existing) return existing;
    const fresh =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem('dnd_device_id', fresh);
    return fresh;
  } catch {
    return `dev-${Date.now().toString(36)}`;
  }
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [rooms, setRooms] = useState<RoomData[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomData | null>(null);
  const [characters, setCharacters] = useState<Record<PlayerSlot, CharacterData>>({} as Record<PlayerSlot, CharacterData>);
  const [messages, setMessages] = useState<MessageData[]>([]);
  const [liveLost, setLiveLost] = useState<'retry' | 'quota' | null>(null);
  const [typing, setTyping] = useState<TypingState | null>(null);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [activeSlot, setActiveSlot] = useState<PlayerSlot>('K1');
  const [editingCharSlot, setEditingCharSlot] = useState<PlayerSlot | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 1024px)').matches
      : false
  );
  const [view, setView] = useState<AppView>('entry');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsExternalBrowser, setNeedsExternalBrowser] = useState(false);
  const [tutorialCompleted, setTutorialCompleted] = useState(false);
  const autoAppliedCampaignRoomsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1024px)');
    const handleViewportChange = (e: MediaQueryListEvent) => {
      setIsMobileViewport(e.matches);
    };
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', handleViewportChange);
    return () => mq.removeEventListener('change', handleViewportChange);
  }, []);

  useEffect(() => {
    if (isMobileViewport && (view === 'world' || view === 'character')) {
      setView('room');
    }
  }, [isMobileViewport, view]);

  const isRoomOwner = Boolean(room && user && room.ownerId === user.uid);
  const myClaimedSlot: PlayerSlot | null = useMemo(() => {
    if (!room?.claimedSlots || !user) return null;
    const mine = (['K1', 'K2', 'K3'] as const).find((s) => {
      const c = room.claimedSlots?.[s];
      return c && c.uid === user.uid && c.deviceId === deviceId;
    });
    return mine || null;
  }, [room?.claimedSlots, user, deviceId]);

  const effectiveSlot: PlayerSlot = myClaimedSlot || activeSlot;
  const k1ClaimedByOtherDevice = Boolean(
    room?.claimedSlots?.K1 &&
      (room.claimedSlots.K1.uid !== user?.uid || room.claimedSlots.K1.deviceId !== deviceId)
  );
  const canControlGm = Boolean(
    effectiveSlot === 'K1' ||
      // Demo bersama: tiap pemain mengirim antreannya sendiri ke GM
      (room?.anyoneSends && myClaimedSlot) ||
      (!isMobileViewport && isRoomOwner && !k1ClaimedByOtherDevice)
  );
  const canSwitchSlot = false; // Exclusive per-device claim: switching goes through Character Select

  // If this device's claim was forcibly released while in room, prompt character selection again
  useEffect(() => {
    if (!room || !user || view !== 'room') return;
    const currentClaim = room.claimedSlots?.[effectiveSlot];
    if (
      currentClaim &&
      (currentClaim.uid !== user.uid || currentClaim.deviceId !== deviceId)
    ) {
      setView('select-char');
    }
  }, [room, user, view, effectiveSlot, deviceId]);

  const mergedAssetUrls = useMemo(
    () => ({ ...STATIC_CAMPAIGN_ASSET_URLS, ...assetUrls }),
    [assetUrls]
  );

  // Scoped auth listener
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) {
        setRooms([]);
        setActiveRoomId(null);
        setRoom(null);
        setMessages([]);
        setAssetUrls({});
        setView('entry');
      }
    });

    return () => unsubAuth();
  }, []);

  // Daftar room hanya dipantau di layar depan. Di dalam room, setiap perubahan akan dikirim dua kali.
  useEffect(() => {
    if (!user || activeRoomId) return;
    return onSnapshot(
      query(collection(db, 'rooms'), where('memberUids', 'array-contains', user.uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RoomData, 'id'>) }))
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        setRooms(list);
      },
      (err) => {
        if (isDatabaseQuotaError(err)) {
          setError(quotaMessage());
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, 'rooms');
        } catch {
          setError('Daftar room gagal dimuat. Muat ulang halaman.');
        }
      }
    );
  }, [user, activeRoomId]);

  const reportLost = (err: unknown, operation: OperationType, path: string) => {
    setLiveLost(isDatabaseQuotaError(err) ? 'quota' : 'retry');
    try {
      handleFirestoreError(err, operation, path);
    } catch {
      // Sudah dicatat di konsol; pemain melihat pita "menyambung ulang"
    }
  };

  // Active room realtime listeners (room doc, characters, messages, assets)
  useEffect(() => {
    if (!user || !activeRoomId) {
      setRoom(null);
      setMessages([]);
      setAssetUrls({});
      return;
    }

    const path = `rooms/${activeRoomId}`;
    const stops = [
      keepListening(
        (onError) =>
          onSnapshot(
            doc(db, 'rooms', activeRoomId),
            (snap) => {
              setLiveLost(null);
              setRoom(snap.exists() ? { id: snap.id, ...(snap.data() as Omit<RoomData, 'id'>) } : null);
            },
            onError
          ),
        (err) => reportLost(err, OperationType.GET, path)
      ),
      keepListening(
        (onError) =>
          onSnapshot(
            collection(db, 'rooms', activeRoomId, 'characters'),
            (snap) => {
              const map: Partial<Record<PlayerSlot, CharacterData>> = {};
              snap.docs.forEach((d) => {
                const c = d.data() as CharacterData;
                // Slot demo yang pahlawannya belum dipilih hanya berisi ownerId
                if ((c.slot === 'K1' || c.slot === 'K2' || c.slot === 'K3') && c.name) {
                  map[c.slot] = c;
                }
              });
              setCharacters(map as Record<PlayerSlot, CharacterData>);
            },
            onError
          ),
        (err) => reportLost(err, OperationType.LIST, `${path}/characters`)
      ),
      keepListening(
        (onError) =>
          onSnapshot(
            query(collection(db, 'rooms', activeRoomId, 'messages'), orderBy('createdAt', 'asc'), limitToLast(120)),
            (snap) => {
              setLiveLost(null);
              setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MessageData, 'id'>) })));
            },
            onError
          ),
        (err) => reportLost(err, OperationType.LIST, `${path}/messages`)
      ),
      keepListening(
        (onError) =>
          onSnapshot(
            collection(db, 'rooms', activeRoomId, 'assets'),
            (snap) => {
              const urlMap: Record<string, string> = {};
              let nowTyping: TypingState = {};
              snap.docs.forEach((d) => {
                if (d.id === 'typing') nowTyping = d.data() as TypingState;
                else urlMap[d.id] = (d.data() as AssetData).dataUrl;
              });
              setTyping(nowTyping);
              // Tanda mengetik sering berubah; gambar tidak perlu ikut dimuat ulang
              setAssetUrls((prev) => {
                const ids = Object.keys(urlMap);
                return ids.length === Object.keys(prev).length && ids.every((id) => prev[id] === urlMap[id]) ? prev : urlMap;
              });
            },
            onError
          ),
        (err) => reportLost(err, OperationType.LIST, `${path}/assets`)
      ),
    ];

    return () => {
      stops.forEach((stop) => stop());
      setTyping(null);
      setLiveLost(null);
    };
  }, [user, activeRoomId]);

  const requireAuthFlow = async (): Promise<User | null> => {
    setError(null);
    setNeedsExternalBrowser(false);
    const res = await ensureSignedInWithGoogle();
    if (!res.user) {
      if (res.needsExternalBrowser) setNeedsExternalBrowser(true);
      if (res.errorMessage) setError(res.errorMessage);
      return null;
    }
    return res.user;
  };

  const handleCreateRoom = async (
    worldName: string,
    pin: string,
    seedDemo: boolean,
    players: 1 | 2 = 2
  ) => {
    setBusy(true);
    try {
      const signedUser = await requireAuthFlow();
      if (!signedUser) return;
      const res = await apiFetch<{ roomId: string; code: string; slot: PlayerSlot }>(
        '/api/rooms/create',
        { worldName, pin, seedDemo, players }
      );
      setActiveRoomId(res.roomId);
      setActiveSlot(res.slot);
      // Claim creator slot immediately if creating on PC so CharacterCreator/WorldSetup works seamlessly
      await apiFetch('/api/rooms/claim-slot', {
        roomId: res.roomId,
        slot: res.slot,
        deviceId,
      }).catch(() => {});
      setView(seedDemo || isMobileViewport ? 'select-char' : 'character');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat room.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDemo = async (hero: DemoHero, keyFromRoomId: string, players = 1, pin = '1234') => {
    setBusy(true);
    try {
      const signedUser = await requireAuthFlow();
      if (!signedUser) return;
      const res = await apiFetch<{ roomId: string; code: string; slot: PlayerSlot; needsHero: boolean }>('/api/rooms/create-demo', {
        hero,
        keyFromRoomId,
        players,
        pin,
      });
      setActiveRoomId(res.roomId);
      setActiveSlot('K1');
      await apiFetch('/api/rooms/claim-slot', { roomId: res.roomId, slot: 'K1', deviceId }).catch(() => {});
      setView(res.needsHero && !isMobileViewport ? 'character' : 'select-char');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat room demo.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickDemoHero = async (which: string) => {
    if (!activeRoomId) return;
    const res = await apiFetch<{ slot: PlayerSlot }>('/api/rooms/pick-demo-hero', { roomId: activeRoomId, which });
    // Langsung mainkan pahlawan yang baru dipilih
    await apiFetch('/api/rooms/claim-slot', { roomId: activeRoomId, slot: res.slot, deviceId });
    setActiveSlot(res.slot);
    setView('room');
  };

  const handleJoinRoom = async (code: string, pin: string) => {
    setBusy(true);
    try {
      const signedUser = await requireAuthFlow();
      if (!signedUser) return;
      const res = await apiFetch<{ roomId: string; code: string; slot: PlayerSlot }>(
        '/api/rooms/join',
        { code, pin }
      );
      setActiveRoomId(res.roomId);
      setActiveSlot(res.slot);
      setView('select-char');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke room.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimSlot = async (slot: PlayerSlot) => {
    if (!activeRoomId) return;
    await apiFetch('/api/rooms/claim-slot', {
      roomId: activeRoomId,
      slot,
      deviceId,
    });
    setActiveSlot(slot);
    setView('room');
  };

  const handleForceReleaseSlot = async (slot: PlayerSlot) => {
    if (!activeRoomId) return;
    await apiFetch('/api/rooms/release-slot', {
      roomId: activeRoomId,
      slot,
      deviceId,
      force: true,
    });
  };

  const handleLeaveRoom = async () => {
    const rid = activeRoomId;
    setActiveRoomId(null);
    setView('entry');
    if (rid) {
      await apiFetch('/api/rooms/release-slot', {
        roomId: rid,
        deviceId,
      }).catch(() => {});
    }
  };

  const handleSwitchCharacter = async () => {
    const rid = activeRoomId;
    setView('select-char');
    if (rid) {
      await apiFetch('/api/rooms/release-slot', {
        roomId: rid,
        deviceId,
      }).catch(() => {});
    }
  };

  const handleUploadAsset = async (
    kind: 'worldMap' | 'localMap' | 'monster' | 'portrait' | 'item' | 'sheet',
    refId: string,
    dataUrl: string,
    label: string
  ): Promise<string> => {
    if (!user || !activeRoomId) throw new Error('Room belum aktif.');
    const collectionPath = `rooms/${activeRoomId}/assets`;
    try {
      const docRef = await addDoc(collection(db, 'rooms', activeRoomId, 'assets'), {
        roomId: activeRoomId,
        ownerId: user.uid,
        kind,
        refId: refId.slice(0, 80),
        label: label.slice(0, 80),
        dataUrl,
        createdAt: new Date().toISOString(),
      });
      return docRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, collectionPath);
    }
  };

  const handleSaveCharacter = async (updated: CharacterData) => {
    if (!user || !activeRoomId) return;
    await apiFetch('/api/characters/save', {
      roomId: activeRoomId,
      character: updated,
    });
    setEditingCharSlot(null);
    setView(room?.ownerId === user.uid ? 'world' : 'room');
  };

  const handleCreateHero = async (slot: PlayerSlot, draft: HeroDraft) => {
    if (!user || !activeRoomId) return;
    await apiFetch('/api/characters/create', { roomId: activeRoomId, slot, ...draft });
    setEditingCharSlot(null);
    // Room yang baru dibuat lanjut ke pengaturan dunia; di tengah petualangan langsung kembali bermain
    setView(room?.ownerId === user.uid && messages.length <= 1 ? 'world' : 'room');
  };

  const handleUpdateRoom = async (patch: Partial<RoomData>) => {
    if (!activeRoomId) return;
    const { id: _id, ownerId: _o, memberUids: _m, code: _c, ...safePatch } = patch;
    await apiFetch('/api/rooms/update-world', {
      roomId: activeRoomId,
      ...safePatch,
    });
  };

  // Player chat goes into live room queue (sentToGm: false); K1 / Room Master decides which messages go to GM!
  const handleSendMessage = async (text: string, skillName?: string, voice?: VoiceClip, ooc?: boolean) => {
    if (!user || !activeRoomId) return;
    await apiFetch('/api/messages/send', {
      roomId: activeRoomId,
      slot: effectiveSlot,
      deviceId,
      text,
      skillName,
      voice,
      ooc,
    });
  };

  const handleTyping = (kind: TypingKind | null) => {
    if (!user || !activeRoomId) return;
    // Hanya hiasan: kegagalannya tidak perlu mengganggu pemain
    apiFetch('/api/rooms/typing', { roomId: activeRoomId, slot: effectiveSlot, deviceId, kind }).catch(() => {});
  };

  const handleTranscribe = async (wav: string) => {
    const res = await apiFetch<{ text: string }>('/api/voice/transcribe', { roomId: activeRoomId, wav });
    return res.text;
  };

  const handleLoadVoice = async (voiceId: string) => {
    const res = await apiFetch<{ dataUrl: string }>('/api/voice/get', { roomId: activeRoomId, voiceId });
    return res.dataUrl;
  };

  const handleDispatchToGm = async (messageIds: string[]) => {
    if (!activeRoomId || !canControlGm || messageIds.length === 0) return;
    await apiFetch('/api/gm/reply', {
      roomId: activeRoomId,
      slot: effectiveSlot,
      deviceId,
      messageIds,
    });
  };

  const handleMarkMessagesOoc = async (messageIds: string[]) => {
    if (!activeRoomId || !canControlGm || messageIds.length === 0) return;
    await apiFetch('/api/messages/mark-ooc', {
      roomId: activeRoomId,
      slot: effectiveSlot,
      deviceId,
      messageIds,
    });
  };

  const handleTriggerEncounter = async (opts: {
    kind?: 'npc' | 'monster';
    targetId?: string;
    clearEncounter?: boolean;
    vfx?: string;
    sfx?: string;
    label?: string;
    statusEffect?: string;
  }) => {
    if (!activeRoomId) return;
    await apiFetch('/api/rooms/encounter', {
      roomId: activeRoomId,
      ...opts,
    });
  };

  const handleSetGeminiKey = async (apiKey: string) => {
    if (!activeRoomId) throw new Error('Room belum aktif.');
    return apiFetch<{ ok: boolean; connected: boolean; model?: string; reply?: string }>(
      '/api/rooms/set-gemini-key',
      { roomId: activeRoomId, apiKey }
    );
  };

  const handleTestGemini = async () => {
    if (!activeRoomId) throw new Error('Room belum aktif.');
    return apiFetch<{ ok: boolean; model?: string; reply?: string }>(
      '/api/rooms/test-gemini',
      { roomId: activeRoomId }
    );
  };

  // Notasi, mode, dan target dadu ditentukan server dari permintaan GM; perangkat hanya menekan "lempar"
  const handleServerRoll = async (slot: PlayerSlot, requestId: string, choice: RollChoice) => {
    if (!activeRoomId) return;
    await apiFetch('/api/dice/roll', { roomId: activeRoomId, slot, deviceId, requestId, ...choice });
  };

  const handleGiveItem = async (itemId: string, qty: number, to?: string) => {
    if (!activeRoomId) return;
    await apiFetch('/api/items/give', { roomId: activeRoomId, slot: effectiveSlot, deviceId, itemId, qty, ...(to ? { to } : {}) });
  };

  const handleLevelUp = async (slot: PlayerSlot, pick: { choiceId: string; stats?: string[]; skillId?: string }) => {
    if (!activeRoomId) return;
    await apiFetch('/api/characters/level-up', { roomId: activeRoomId, slot, deviceId, ...pick });
  };

  const handleStartCampaign = async (campaignId: string) => {
    if (!activeRoomId) return;
    await apiFetch('/api/rooms/start-campaign', { roomId: activeRoomId, campaignId });
  };

  const handleCombatAction = async (slot: PlayerSlot, action: CombatAction) => {
    if (!activeRoomId) return;
    await apiFetch('/api/combat/action', { roomId: activeRoomId, slot, deviceId, action });
  };

  const handleMoveParty = async (locationId: string, spotName: string) => {
    if (!activeRoomId) return;
    await apiFetch('/api/rooms/move-party', {
      roomId: activeRoomId,
      locationId: locationId.slice(0, 80),
      spotName: spotName.slice(0, 80),
    });
  };

  const handleApplyLembahSenja = async (applyStarterCharacters = false) => {
    if (!activeRoomId) return;
    await apiFetch('/api/rooms/apply-campaign', {
      roomId: activeRoomId,
      applyStarterCharacters,
    });
  };

  // Automatically upgrade an existing "Misteri Lentera Lembah Senja" room that still has placeholder Desa Kabut locations,
  // or seed the 6 illustrated Lembah Senja NPCs once if missing on an older room
  useEffect(() => {
    if (!user || !room) return;
    if (room.ownerId !== user.uid || room.campaignId) return;
    const isLembahSenjaTitle = /lembah\s*senja/i.test(room.worldName || '');
    if (!isLembahSenjaTitle) return;

    const stillHasOldTemplate = (room.locations || []).some((l) => l.id === 'desa-kabut');
    if (stillHasOldTemplate && !autoAppliedCampaignRoomsRef.current.has(room.id)) {
      autoAppliedCampaignRoomsRef.current.add(room.id);
      apiFetch('/api/rooms/apply-campaign', {
        roomId: room.id,
        applyStarterCharacters: false,
      }).catch((err) => {
        console.warn('Auto-apply Lembah Senja skipped:', err?.message);
      });
      return;
    }

    const npcSeedKey = `${room.id}:npcs`;
    if ((!room.npcs || room.npcs.length === 0) && !autoAppliedCampaignRoomsRef.current.has(npcSeedKey)) {
      autoAppliedCampaignRoomsRef.current.add(npcSeedKey);
      apiFetch('/api/rooms/update-world', {
        roomId: room.id,
        npcs: [
          {
            id: 'pak-bagas',
            name: 'Pak Bagas',
            role: 'Kepala Desa Pajar',
            locationId: 'desa-pajar',
            imageAssetId: 'ls-npc-pak-bagas',
            notes: 'Cemas karena Bintang Fajar lenyap sebelum Festival Lentera Abadi; membawa Cincin Stempel Desa.',
          },
          {
            id: 'sari',
            name: 'Sari',
            role: 'Pemilik Kedai Teh Melati',
            locationId: 'desa-pajar',
            imageAssetId: 'ls-npc-sari',
            notes: 'Ramah, menjual ramuan teh melati, kue bulan madu, serbuk cahaya, dan bisa ditawar.',
          },
          {
            id: 'mbah-kirana',
            name: 'Mbah Kirana',
            role: 'Penjaga Menara Bintang',
            locationId: 'desa-pajar',
            imageAssetId: 'ls-npc-mbah-kirana',
            notes: 'Sepuh bijaksana penjaga peta langit dan legenda Sinar Tua.',
          },
          {
            id: 'paman-darma',
            name: 'Paman Darma',
            role: 'Pedagang Tambang Kristal',
            locationId: 'tambang-kristal',
            imageAssetId: 'ls-npc-paman-darma',
            notes: 'Menjual senjata, zirah, bom asap, pengait kuningan, serta membeli batu kristal mentah.',
          },
          {
            id: 'nila',
            name: 'Nila',
            role: 'Penjaga Danau Cermin',
            locationId: 'hutan-kunang',
            imageAssetId: 'ls-npc-nila',
            notes: 'Roh air lembut di Hutan Kunang yang mengetahui petunjuk Batu Bulan.',
          },
          {
            id: 'raka',
            name: 'Raka',
            role: 'Pembuat Jam Desa Pajar',
            locationId: 'pulau-mercusuar-tua',
            imageAssetId: 'ls-npc-raka',
            notes: 'Tertipu bisikan Kelam untuk membawa Bintang Fajar ke Pulau Mercusuar Tua.',
          },
        ],
      }).catch((err) => {
        console.warn('Auto-seed Lembah Senja NPCs skipped:', err?.message);
      });
    }
  }, [user, room]);

  // Room lama: sekali saja, perbarui skill bawaan, pisahkan tas, dan lengkapi lembar karakter
  useEffect(() => {
    if (!user || !room || room.campaignId || (room.contentVersion || 1) >= 3) return;
    const key = `${room.id}:content-v3`;
    if (autoAppliedCampaignRoomsRef.current.has(key)) return;
    autoAppliedCampaignRoomsRef.current.add(key);
    apiFetch('/api/rooms/upgrade-content', { roomId: room.id }).catch((err) => {
      console.warn('Upgrade isi room dilewati:', err?.message);
    });
  }, [user, room]);

  // Nama lama pahlawan diganti sekali: Kepala Prajurit Pleton Sukiharjo → Diduw, Shadow of Rongawi → Ara
  useEffect(() => {
    if (!user || !activeRoomId) return;
    const old = Object.values(characters).some((c) => /pleton sukiharjo|shadow of rongawi/i.test(c?.name || ''));
    const key = `${activeRoomId}:rename-heroes`;
    if (!old || autoAppliedCampaignRoomsRef.current.has(key)) return;
    autoAppliedCampaignRoomsRef.current.add(key);
    apiFetch('/api/rooms/rename-heroes', { roomId: activeRoomId }).catch(() => {});
  }, [user, activeRoomId, characters]);

  // Apply the user's new Paladin (Diduw) & Rogue (Ara) character sheets once to existing rooms
  useEffect(() => {
    if (!user || !room) return;
    if (room.rongawiHeroesApplied || room.campaignId) return;
    const key = `${room.id}:rongawi-heroes`;
    if (autoAppliedCampaignRoomsRef.current.has(key)) return;
    autoAppliedCampaignRoomsRef.current.add(key);
    apiFetch('/api/rooms/apply-rongawi-heroes', { roomId: room.id }).catch((err) => {
      console.warn('Auto-apply Rongawi heroes skipped:', err?.message);
    });
  }, [user, room]);

  const handleDeleteRoom = async (roomId: string) => {
    setError(null);
    try {
      await apiFetch('/api/rooms/delete', { roomId });
      if (activeRoomId === roomId) {
        setActiveRoomId(null);
        setRoom(null);
        setView('entry');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus room.');
    }
  };

  const handleResetAdventure = async () => {
    if (!activeRoomId) return;
    await apiFetch('/api/rooms/reset-adventure', { roomId: activeRoomId });
  };

  const charEditTargetSlot = editingCharSlot || effectiveSlot;

  // Hardware/browser Back button navigation across top-level screens
  useBackHandler(
    view !== 'entry' && Boolean(room),
    () => {
      void handleLeaveRoom();
    },
    10
  );
  useBackHandler(
    (view === 'room' || view === 'world' || view === 'character') && Boolean(room),
    () => {
      void handleSwitchCharacter();
    },
    15
  );
  useBackHandler(
    (view === 'world' || view === 'character') && Boolean(room),
    () => {
      setEditingCharSlot(null);
      setView(myClaimedSlot ? 'room' : 'select-char');
    },
    18
  );

  return (
    <div className="app-shell">
      <AtmosphericLayers />

      {view === 'entry' || !room ? (
        <EntryScreen
          user={user}
          rooms={rooms}
          busy={busy}
          error={error}
          needsExternalBrowser={needsExternalBrowser}
          tutorialCompleted={tutorialCompleted}
          onTutorialComplete={() => setTutorialCompleted(true)}
          onJoinRoom={handleJoinRoom}
          onCreateRoom={handleCreateRoom}
          onCreateDemo={handleCreateDemo}
          onOpenExistingRoom={(rid) => {
            setActiveRoomId(rid);
            setView('select-char');
          }}
          onDeleteRoom={handleDeleteRoom}
          onSignOut={signOutUser}
        />
      ) : view === 'select-char' && user ? (
        <CharacterSelectModal
          room={room}
          characters={characters}
          assetUrls={mergedAssetUrls}
          currentUid={user.uid}
          deviceId={deviceId}
          isRoomOwner={isRoomOwner}
          onClaimSlot={handleClaimSlot}
          onForceReleaseSlot={handleForceReleaseSlot}
          onPickHero={handlePickDemoHero}
          onLeaveRoom={handleLeaveRoom}
        />
      ) : view === 'character' && characters[charEditTargetSlot] ? (
        <CharacterCreator
          roomId={room.id}
          slot={charEditTargetSlot}
          character={characters[charEditTargetSlot]}
          portraitUrl={
            resolveHeroPortraitUrl(characters[charEditTargetSlot], mergedAssetUrls, 'full') ||
            undefined
          }
          onUploadAsset={handleUploadAsset}
          onSaveCharacter={handleSaveCharacter}
          onCreateHero={handleCreateHero}
          onSkipToWorld={() => setView('world')}
          onBackToRoom={() => setView('room')}
        />
      ) : view === 'world' ? (
        <WorldSetup
          room={room}
          characters={characters}
          assetUrls={mergedAssetUrls}
          onUploadAsset={handleUploadAsset}
          onUpdateRoom={handleUpdateRoom}
          onApplyLembahSenja={handleApplyLembahSenja}
          onSetGeminiKey={handleSetGeminiKey}
          onTestGemini={handleTestGemini}
          onResetAdventure={handleResetAdventure}
          onStartCampaign={handleStartCampaign}
          onStartAdventure={() => setView(myClaimedSlot ? 'room' : 'select-char')}
          onEditCharacter={() => setView('character')}
          onDeleteRoom={() => handleDeleteRoom(room.id)}
        />
      ) : (
        <GameRoom
          room={room}
          liveLost={liveLost}
          typing={typing}
          onTyping={handleTyping}
          characters={characters}
          messages={messages.filter(
            (m) =>
              (m.type !== 'whisper' || m.recipientSlot === effectiveSlot) &&
              // Chat petualangan sebelumnya tidak ikut tampil
              (Number(m.createdAt) || 0) >= (Number(room.adventureStartAt) || 0)
          )}
          assetUrls={mergedAssetUrls}
          activeSlot={effectiveSlot}
          canSwitchSlot={canSwitchSlot}
          canControlGm={canControlGm}
          isRoomOwner={isRoomOwner}
          canEditSlot={(slot) =>
            !isMobileViewport && (isRoomOwner || characters[slot]?.ownerId === user?.uid)
          }
          onChangeSlot={() => handleSwitchCharacter()}
          onSwitchCharacter={handleSwitchCharacter}
          onSendMessage={handleSendMessage}
          onTranscribe={handleTranscribe}
          onLoadVoice={handleLoadVoice}
          onDispatchToGm={handleDispatchToGm}
          onMarkMessagesOoc={handleMarkMessagesOoc}
          onTriggerEncounter={handleTriggerEncounter}
          onSetGeminiKey={handleSetGeminiKey}
          onTestGemini={handleTestGemini}
          onServerRoll={handleServerRoll}
          onCombatAction={handleCombatAction}
          onGiveItem={handleGiveItem}
          onMoveParty={handleMoveParty}
          onLevelUp={handleLevelUp}
          onOpenWorldSetup={() => {
            if (!isMobileViewport && isRoomOwner) setView('world');
          }}
          onOpenCharacterCreator={(slot) => {
            if (isMobileViewport) return;
            setEditingCharSlot(slot || effectiveSlot);
            setView('character');
          }}
          onLeaveRoom={handleLeaveRoom}
        />
      )}
    </div>
  );
}
export default App;
